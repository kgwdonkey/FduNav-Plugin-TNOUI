"""Generate Fenglin Campus. Run python scripts/fenglin.py from the plugin root.
Source: Geofabrik Shanghai 2026-12-09 + Fudan official plan (2024-03-12).
The plan shows four independent panels; never georeference its insets as one map.
"""
from pathlib import Path
from collections import defaultdict,Counter
import json,math,sqlite3,struct,re
import shapely as s
from shapely.affinity import affine_transform
d=Path(__file__).resolve().parents[1]/'artifacts/geodata'
db=sqlite3.connect((d/'city.gpkg').as_uri()+'?mode=ro',uri=True)
X,Y,W,H=-750,-710,3072,2816
clip=s.box(X,Y,X+W,Y+H)
LON,LAT=121.448,31.19710
def geo(tab):
    for id,name,kind,blob in db.execute('select osm_id, name,fclass,geom from gis_osm_'+tab+'_free'):
        fmt=blob[3]>>1&7
        if fmt:
            a,b,c,e=struct.unpack_from('<dddd',blob,8)
        else:
            a,c=struct.unpack_from('<dd',blob,13);b,e=a,c
        if b<121.431 or a>121.466 or c>31.209 or e<31.181:continue
        g=s.from_wkb(blob[8+[0,32,48,48,64][fmt]:])
        g=affine_transform(g,[103000,0,0,-120000,720-103000*LON,450+120000*LAT])
        if not g.is_valid:g=s.make_valid(g)
        if g.is_empty or not g.intersects(clip):continue
        yield id,name or '',kind,g

out=d/'fenglin'
out.mkdir(parents=True,exist_ok=True)
dest=d.parents[1]/'src'/'atlas'
dest.mkdir(parents=True,exist_ok=True)
zoneIds={'西苑':'294618101','东苑':'790296262','护理学院':'296002100','放射医学研究所':'1423518825'}
zones={}
pitches=[]
plate=defaultdict(list)
records={}
footprints={}
geometry={}
streetParts=defaultdict(list)
names={'west':'西苑','east':'东苑','nurse':'护理学院','rad':'放射医学研究所'}

def pathpoints(g):
    points=g.exterior.coords if g.geom_type=='Polygon' else g.coords
    return [round(c,1) for x,y in points for c in (x,y)]
def coords(g):
    return ' '.join(str(v) for v in pathpoints(g))
def paths(g,target):
    if g.is_empty: return
    if hasattr(g,'geoms'):
        for part in g.geoms: paths(part,target)
    elif g.geom_type=='Polygon' and g.area>.4:
        plate[target].append(pathpoints(g))
    elif g.geom_type=='LineString' and g.length>.3:
        plate[target].append(pathpoints(g))
def xy(points):
    return list(zip(points[::2],points[1::2]))
def poly(points):
    return s.Polygon(xy(points))
def feature(id,tag,points):
    g=poly(points)
    assert g.is_valid,(id,s.is_valid_reason(g))
    geometry[str(id)]=g
    if tag=='building':footprints[str(id)]=g
    else:paths(g,tag)
    return g
def record(zone,label,kind,loc,alias='',*,name=None,approx=False,address='',at=None):
    code='枫林'+(name or label)
    assert code not in records,code
    obj={'name':code,'label':label,'zone':zone,'kind':kind}
    if alias:obj['aliases']=' '.join(dict.fromkeys(alias.split()))
    if address:obj['address']=address
    if approx:obj['approx']=True
    if isinstance(loc,(str,int)):
        g=geometry[str(loc)]
        obj['outline']=pathpoints(g)
        p=s.Point(at) if at else g.centroid
        if not g.covers(p):p=g.representative_point()
        x,y=p.coords[0]
    else:x,y=loc
    obj.update(x=round(x,1),y=round(y,1))
    records[code]=obj
    return obj

poisa=list(geo('pois_a'))
for z,id in zoneIds.items():
    a=next(g for key,n,k,g in poisa if key==id)
    a=max(s.get_parts(a),key=lambda g:g.area)
    assert a.geom_type=='Polygon'
    zones[z]=a
    paths(a,'academy')
campus=s.union_all(list(zones.values()))
# Keep the separate campus parcels. The neighbouring hospitals are not part of
# these four polygons, even when their names include the university's name.
for key,_,_,g in geo('buildings_a'):
    if key=='294625600': continue  # The base map joins two distinct buildings.
    for i,part in enumerate(s.get_parts(g.intersection(clip))):
        if part.geom_type!='Polygon' or part.area<2:continue
        idx=key if i==0 else key+'.'+str(i)
        footprints[idx]=geometry[idx]=part
for key,_,k,g in geo('landuse_a'):
    if key in ('294618145','294618157','1423518829'):
        geometry[key]=max(s.get_parts(g),key=lambda p:p.area)
        paths(g,'lawn')
    elif key=='571607270':continue # lawn, pond and plaza replace this generic park
    elif k in ('forest','park','meadow','grass','scrub','recreation_ground'):
        paths(g.intersection(clip),'trees')
    elif k in ('commercial','residential','retail','industrial'):
        paths(g.intersection(clip),'blocks')
for key,n,k,g in poisa:
    if k=='pitch':
        geometry[key]=max(s.get_parts(g),key=lambda p:p.area)
        paths(g.intersection(clip),'sport')
        if key=='296002085':
            pitches.append({'kind':'track','outline':pathpoints(geometry[key])})
for key,n,k,g in geo('water_a'):paths(g.intersection(clip),'water')
for key,n,k,g in geo('waterways'):
    if k in ('river','canal','stream'): paths(g.intersection(clip),'stream')
for key,n,k,g in geo('railways'):
    if k in ('subway','rail','light_rail'):paths(g.intersection(clip),'rail')
for key,n,k,g in geo('roads'):
    if k in ('motorway','trunk','primary'):tag='boulevard'
    elif k in ('secondary','tertiary'):tag='road'
    elif k in ('residential','service','living_street','unclassified','minor'):tag='minor'
    elif k in ('pedestrian','footway','cycleway','path','steps','track'):tag='path'
    else:continue
    # East Campus's long approach to the research buildings has local bends
    # not present in OSM. Retain the official street name only as far as the bend.
    if key=='328123219':g=s.LineString([(349,324),(320,253),(208,301),(232,370)])
    if key=='294618131':g=s.LineString([(548,236),(571,228),(609,213),(622,208),(693,181)])
    paths(g.intersection(clip),tag)
    if tag in ('minor','path') and campus.intersects(g):
        name=n if n in ('同生东路','同生西路','正谊路','福庆路') else ''
        streetParts[name].append(g.intersection(campus))
db.close()

# Extra geometry digitised against the reference plan and rectified into the
# base-map frame. Register separately at the teaching blocks and each institute.
def road(points,name='',tag='path'):
    g=s.LineString(xy(points))
    paths(g,tag)
    streetParts[name].append(g.intersection(campus))
def lawn(points): paths(poly(points),'lawn')
def trees(points): paths(poly(points),'trees')
def plaza(points): paths(poly(points),'plaza')
def water(points): paths(poly(points),'water')
# WEST: the two matching accommodation towers and their shared low podium.
# Keep sports roof as one raised building, not as a second ground-level field.
gym=footprints['294618167']
roof=s.Polygon([(548,398),(598,373),(655,489),(606,514)])
roof=roof.intersection(gym.buffer(-2))
pitches.append({'kind':'track','outline':pathpoints(roof),'roof':True,'building':pathpoints(gym)})
# Western edge and west gate of the teaching area. The courtyard on the
# original campus diagram has a void between two wings of the same building.
feature('w25','building',[200,281,246,264,251,277,206,295])
feature('w24','building',[255,261,284,250,289,259,259,271])
feature('w8wing','building',[218,306,260,290,263,299,229,312,231,314,218,319,216,311])
feature('w13e','building',[338,505,362,495,365,502,341,512])
feature('wguard','building',[402,227,430,216,433,222,404,233])
# The official plan's half-rectangular Tongsheng lawn, maple-leaf pavement
# and pavilion pool face the medical library, visible in the university's
# aerial views. Their outlines indicate the landscape only.
lawn([405,307,519,263,564,355,441,405])
feature('plaza','plaza',[474,279,483,285,482,276,497,281,503,270,511,279,
    525,275,523,286,535,291,521,301,523,311,509,306,508,317,497,305,
    480,312,484,299,466,291,477,289])
feature('pool','water',[546,318,551,325,549,330,554,334,553,343,
    546,349,540,346,538,341,533,341,529,337,532,332,531,327,534,319,
    540,318,542,322])
feature('pavilion','building',[526,339,533,337,536,344,529,347])
water([474,284,478,282,485,298,481,300])
trees([517,273,525,269,546,315,536,317])
trees([521,352,545,348,539,358,515,369])
trees([423,374,433,371,445,404,432,407])
trees([259,361,316,338,318,346,261,366])
trees([331,318,346,312,362,352,355,352])
trees([314,490,352,476,357,490,324,503])
plaza([264,293,296,281,300,294,269,306])
road([520,254,526,262,534,282,562,344,586,343])
road([254,371,257,365,281,355])
road([251,417,263,446,273,469,278,477,292,471,306,466])
road([285,349,288,359,303,399,321,391])
road([327,417,371,399,378,417])
road([322,465,363,449])
road([354,446,366,479,383,487,533,426])
road([442,409,444,415,449,431])
road([531,380,547,371,574,360])
road([548,437,570,487,596,536,626,521,639,544])
road([626,521,663,504,672,500])
road([523,353,520,344,524,334,520,325,526,313])
road([485,265,489,278,506,287,513,291,531,286])
road([329,420,342,409,366,405])
road([380,308,414,295,502,260])
road([316,244,316,252,324,265])
road([205,298,198,284,189,287])
# EAST: the official plan distinguishes the forensic medicine wing from East 9.
feature('east-forensic','building',[695,161,719,151,727,172,707,180,702,169,698,171])
feature('east9','building',[704,185,731,174,739,193,711,205])
feature('east-power','building',[718,222,743,213,748,228,723,237])
feature('east1-front','lawn',[627,136,672,118,670,128,666,135,658,142,647,145,637,144])
feature('east1-pond','water',[642,137,645,133,650,132,654,135,654,138,650,141,645,141])
lawn([627,215,631,214,635,222,630,224])
lawn([631,219,625,209,632,206,635,210,634,214])
trees([683,192,702,190,707,208,693,213])
trees([563,228,570,225,605,298,595,300])
trees([576,113,584,120,602,130,588,136,578,129])
plaza([590,117,625,103,634,112,620,119,612,119,600,125])
# Cross-check extended east-west street with its name on the Fudan plan.
road([580,141,625,124,666,108,685,100,710,90],'福庆路')
road([580,141,569,103,570,97,575,92,646,63,660,102,668,107,674,105,709,89])
road([623,124,632,137,645,146,658,144,672,134,675,111])
road([627,124,635,143,639,151])
road([693,181,698,191,705,210,717,235,722,250,732,281,760,382,772,425,790,440,815,438,832,430,847,415,851,396,805,269,788,249,762,238,735,244,719,249])
road([705,210,737,198,744,199,759,233,747,239,719,249])
road([576,255,630,232,642,261])
road([586,276,646,253,658,281,668,283,716,263])
road([622,208,626,222,630,228,638,225,636,217,629,205])
road([751,337,813,314])
road([811,438,821,464,831,478])
road([705,91,714,87,725,86])
trees([798,427,827,414,841,413,827,427])
trees([781,326,816,313,819,318,783,331])
plaza([766,330,786,323,787,328,768,335])
# EAST 1 colonnade, central fountain and two types of greenery.
for x,y in [(558,190),(565,192),(571,192),(577,191),(580,186)]:
    paths(s.Point(x,y).buffer(.75,quad_segs=4),'plaza')
# Nursing: keep the running track and separate the two small teaching blocks.
road([1190,565,1246,547,1257,578])
road([1204,590,1259,571])
road([1183,537,1238,519])
lawn([1187,619,1206,612,1212,636,1197,641])
lawn([1212,594,1242,583,1246,592,1216,602])
trees([1201,539,1235,526,1236,532,1203,544])
trees([1252,566,1263,597,1258,598,1247,570])
# Radiation institute: the GPKG contains the parcel only. Use its outline
# and the separate inset, not the misleading spacing of the three panels.
feature('r6','building',[535,819,542,816,548,830,541,832])
feature('r5','building',[531,841,550,832,554,841,536,849])
feature('r3','building',[536,849,545,846,550,858,562,852,571,870,552,879])
feature('r2','building',[565,841,585,831,591,842,571,851])
feature('r7','building',[638,794,646,791,652,802,644,806])
feature('r1','building',[589,831,653,803,659,816,595,845])
feature('r8','building',[582,886,624,866,629,876,587,895])
feature('rwing','building',[606,842,614,839,623,859,615,862])
road([489,682,513,740,552,829,559,839,578,875,583,888])
road([552,829,561,832,625,804,639,799])
road([567,859,595,848])
road([578,875,610,861])
road([590,842,598,861])
lawn([571,857,589,849,597,863,578,871])
lawn([593,849,605,844,611,856,601,860])
# Main campus building names from the official plan. The student dining
# podium and two apartment towers intentionally have separate selectable parts.
T='教学科研'
L='生活服务'
C='场馆文化'
S='运动园景'
H='宿舍'
G='出入口'
west,east,nurse,rad=zoneIds
def at(z,n,k,g,a='',**kw):
    if z==nurse:kw.setdefault('address','枫林路305号')
    if z==rad:kw.setdefault('address','斜土路2094号')
    return record(z,n,k,g,a,**kw)
at(west,'康泉图书馆',C,541889934,'复旦大学图书馆医科馆 医科图书馆 医科馆 医图 枫林医科图书馆 康泉图书馆大楼 综合图书馆 医学图书馆 上医人文库 上医图书馆 医科馆B1 医科馆1-6层 枫林校区管委会',address='东安路130号')
at(west,'第一教学楼',T,294618151,'第一教学楼 1教 一教 F1 枫林一教 第一教学大楼 枫林1教 西一教')
at(west,'第二教学楼',T,294618153,'第二教学楼 2教 二教 F2 枫林二教 第二教学大楼 枫林2教 西二教')
at(west,'继续教育学院',T,1375537327,'继续教育学院 成教院 成人教育学院 成教楼')
at(west,'西6号楼',C,294618173,'西六号楼 西6 西六 上海医学院文化中心 文化中心 上医文化中心')
at(west,'西7号楼',T,294618178,'西七号楼 西7 西七')
at(west,'西8号楼',T,294618180,'西八号楼 西8 西八 公共卫生学院 公卫学院 公卫楼')
at(west,'西13号楼',T,294618160,'西十三号楼 西13 西十三')
at(west,'实验动物科学部',T,294618162,'实验动物科学部 实验动物楼 实验动物中心 动物楼')
at(west,'学生体育活动中心',S,294618118,'体育活动中心 学生活动中心 学生体育活动中心 羽毛球馆')
at(west,'综合体育馆',S,294618167,'枫林综合体育馆 体育馆 综合游泳馆 枫林综合游泳馆 游泳馆 游泳池 室内篮球场 舞蹈房 健身房',address='东安路130号')
at(west,'屋顶田径场',S,(599,444),'露天操场 屋顶操场 露天足球场 楼顶足球场 体育馆顶层 田径场 屋顶田径场',approx=True,address='综合体育馆顶层')
at(west,'学生公寓东楼',H,1375537330,'学生公寓东楼 西16号楼 西十六号楼 东楼宿舍 枫林东楼 二号书院楼东楼')
at(west,'学生公寓西楼',H,541889936,'学生公寓西楼 西17号楼 西十七号楼 西楼宿舍 枫林西楼 二号书院楼西楼')
at(west,'书院楼食堂',L,1423518827,'二号书院楼 枫林食堂 学生食堂 书院楼食堂 西苑食堂 书院楼餐厅 克卿书院 一卡通服务中心 充值中心 书院楼报告厅',at=(444,440))
at(west,'西20号楼',H,1375533467,'西20 西二十号楼 20号学生公寓')
at(west,'西21号楼',H,294618147,'西21 西二十一号楼 21号学生公寓')
at(west,'西24号楼',T,'w24','西24 西二十四号楼',approx=True)
at(west,'西25号楼',T,'w25','西25 西二十五号楼',approx=True)
at(west,'留学生公寓',H,294618176,'留学生公寓 国际学生公寓 民族餐厅 留学生楼',address='东安路130号')
at(west,'保卫处',L,'wguard','枫林保卫处 保卫处',approx=True)
at(west,'同生广场',S,'plaza','同生广场 枫叶广场 枫叶地坪 五角枫叶 枫林草坪',approx=True)
at(west,'院铭石',C,(496,301),'院铭石 上医院训 同生广场院铭石',approx=True)
at(west,'景观池',S,'pool','池塘 水池 水榭 景观水池',approx=True)
at(west,'水榭凉亭',S,'pavilion','水榭亭台 亭台 凉亭',approx=True)
at(west,'图书馆下沉庭院',S,(424,366),'下沉庭院 医图下沉庭院',approx=True)
at(west,'体育馆西侧连廊',L,(566,458),'报到连廊 体育馆连廊 综合体育馆西侧连廊',approx=True)
at(west,'东安路130号门',G,(537,250),'西苑正门 东安路130号 枫林西区正门 西区正门 130号门',approx=True,address='东安路130号')
at(west,'东安路150号门',G,(586,347),'西苑东南门 东安路150号 150号门 西区150号门',approx=True,address='东安路150号')
at(east,'肇嘉浜路站3号口',G,(521,86),'肇嘉浜路站 地铁7号线 地铁9号线 肇嘉浜路3号口 轨交肇嘉浜路站',approx=True,address='校外 · 东安路近肇嘉浜路')
at(east,'东1号楼',T,294625597,'东一号楼 东一 东1 上海医科大学原校舍 东一楼',address='医学院路138号')
at(east,'东3号楼',L,294625601,'东三 东三号楼 东3')
at(east,'东4号楼',L,294625602,'东四 东四号楼 东4')
at(east,'东5号楼',L,294625603,'东五 东五号楼 东5')
at(east,'东9号楼',T,'east9','东九 东九号楼 东9',approx=True)
at(east,'东11号楼',T,1423518828,'东十一号楼 东11')
at(east,'法医楼',T,'east-forensic','法医楼 法医学楼 法医解剖楼 解剖楼',approx=True)
at(east,'明道楼',T,294625599,'明道楼 明道楼报告厅 生命科学研究院 脑科学研究院',address='医学院路138号')
at(east,'治道楼',L,294625598,'治道楼 和汉堂')
at(east,'复星楼',T,541889933,'复星楼 一号医学科研楼 1号医学科研楼 一号科研楼')
at(east,'二号医学科研楼A栋',T,1423518830,'二号医学科研楼A栋 新科研楼A栋 二号医学科研楼A座 二号科研楼A栋 2号医学科研楼A栋')
at(east,'二号医学科研楼B栋',T,1423518831,'二号医学科研楼B栋 新科研楼B栋 二号医学科研楼B座 二号科研楼B栋 2号医学科研楼B栋')
at(east,'颜福庆草坪',S,1423518829,'颜福庆草坪 颜福庆广场 福庆广场 福庆草坪',address='东一号楼北侧')
at(east,'颜福庆像',C,(622,110),'颜福庆石像 颜福庆雕像 颜福庆像',approx=True)
at(east,'医学生誓言碑',C,(576,188),'医学生誓言碑 誓言碑',approx=True)
at(east,'东一号楼喷水池',S,'east1-pond','东一庭院 喷水池',approx=True)
at(east,'东安路131号门',G,(558,233),'东安路131号 131号门 东苑西门 枫林东区西门',approx=True,address='东安路131号')
at(east,'医学院路138号门',G,(708,90),'医学院路138号 东苑正门 枫林东区正门 正门 医学院路门',approx=True,address='医学院路138号')
at(east,'斜土路入口',G,(817,452),'科研楼南侧 斜土路口',approx=True,address='二号医学科研楼南侧 · 示意')
at(nurse,'行政楼（1号楼）',L,296002096,'护理学院 护理学院行政楼 护理1号楼 护理一号楼',name='护理学院行政楼')
at(nurse,'教学楼（2号楼）',T,296002099,'护理学院2号楼 护理二号楼 护理学院第二教学楼',name='护理学院2号楼')
at(nurse,'教学楼（3号楼）',T,296002092,'护理学院3号楼 护理三号楼 护理学院第三教学楼',name='护理学院3号楼')
at(nurse,'宿舍楼（4号楼）',H,296002091,'护理学院4号楼 护理四号楼 护理4号宿舍',name='护理学院4号楼')
at(nurse,'宿舍楼（5号楼）',H,1423518826,'护理学院5号楼 护理五号楼 护理5号宿舍',name='护理学院5号楼')
at(nurse,'实验楼（6号楼）',T,296002087,'护理学院6号楼 护理六号楼 护理学院实验楼',name='护理学院6号楼')
at(nurse,'综合楼（8号楼）',T,296002094,'护理学院8号楼 护理八号楼 护理学院综合楼',name='护理学院8号楼')
at(nurse,'护理学院体育馆',S,296002097,'护理学院体育馆 护理体育馆')
at(nurse,'护理学院食堂',L,296002089,'护理学院食堂 护院食堂')
at(nurse,'护理学院田径场',S,296002085,'护理学院田径场 护理学院操场')
at(nurse,'护理学院校门',G,(1165,620),'枫林路305号 护理学院正门 护院正门',approx=True)
at(rad,'科研楼（1号楼）',T,'r1','放射医学研究所 放医所 放射医学研究所1号楼 放医所一号楼',name='放射医学研究所科研楼',approx=True)
at(rad,'行政楼（2号楼）',L,'r2','放射医学研究所2号楼 放医所二号楼 放医所行政楼',name='放医所行政楼',approx=True)
for m in (3,5,7):
    at(rad,str(m)+'号楼',T,'r'+str(m),'放射医学研究所'+str(m)+'号楼',name='放医所'+str(m)+'号楼',approx=True)
at(rad,'所史陈列室（6号楼）',C,'r6','所史陈列室 放医所6号楼 放射医学研究所6号楼',name='放医所所史陈列室',approx=True)
at(rad,'枫园学生公寓（8号楼）',H,'r8','枫园学生公寓 放医所8号楼 放射医学专科门诊部 放射医学研究所8号楼',name='放医所枫园学生公寓',approx=True)
at(rad,'放医所入口',G,(492,681),'放射医学研究所入口 斜土路2094号',approx=True)
# Align manually traced paths to building edges, keeping all outlines selectable.
solid=s.union_all([g for g in footprints.values() if campus.intersects(g)])
margin=solid.buffer(.6,quad_segs=2)
for tag in ('path','minor','trees','plaza'):
    original=plate[tag]
    plate[tag]=[]
    for part in original:
        obj=s.LineString(xy(part)) if tag in ('path','minor') else poly(part)
        if margin.intersects(obj):
            paths(obj.difference(margin),tag)
        else:plate[tag].append(part)
# Known above-ground floor counts only; the two dorm towers and low dining
# section are modelled separately. Do not infer heights from arbitrary areas.
levels={'541889934':18,'541889936':19,'1375537330':19,'1423518827':2,
        '294618176':6,'294625599':13}
for id,g in footprints.items():
    paths(g,'building')
    plate['buildingLevels'].append(levels.get(id))
assert len(plate['building'])==len(plate['buildingLevels'])
plate['pitches']=pitches
for tag in ['trees','lawn','water','stream','sport','blocks','minor','path','road','boulevard','rail','plaza']:plate.setdefault(tag,[])
def path(g):
    return 'M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in g.coords)
streets=[]
shortcuts=[]
for name,curves in sorted(streetParts.items()):
    merged=s.line_merge(s.union_all(curves).difference(margin))
    lines=sorted([g.simplify(.35) for g in s.get_parts(merged) if g.length>2],key=lambda g:-g.length)
    if not lines:continue
    if not name:
        shortcuts.extend(path(g) for g in lines)
        continue
    line=lines[0]
    poses=[]
    for f in [.5,.33,.67,.21,.79,.13,.87,.4,.6]:
        p=line.length*f
        x,y=line.interpolate(p).coords[0]
        a,b=line.interpolate(max(0,p-13)).coords[0]
        c,e=line.interpolate(min(line.length,p+13)).coords[0]
        angle=(math.degrees(math.atan2(e-b,c-a))+90)%180-90
        poses.append([round(x,1),round(y,1),round(angle)])
    nearby=sorted((merged.distance(s.Point(place['x'],place['y'])),place['name']) for place in records.values() if place['kind'] not in [G,H])
    z=west if name=='同生西路' else east
    aliases={'正谊路':'正谊路','同生西路':'同生路西段','同生东路':'同生路东段'}
    streets.append(dict(name='枫林'+name,label=name,aliases=aliases.get(name,name),zone=z,kind='校内道路',
        x=poses[0][0],y=poses[0][1],line=''.join(path(g) for g in lines),bounds=[round(v,1) for v in merged.bounds],
        near=[n for dist,n in nearby if dist<80][:5],placements=poses,level=0 if merged.length>135 else 1))
anchors=['枫林康泉图书馆','枫林东1号楼','枫林护理学院行政楼','枫林放射医学研究所科研楼']
major=anchors+['枫林第二教学楼','枫林综合体育馆','枫林明道楼','枫林同生广场','枫林书院楼食堂','枫林复星楼',
               '枫林第一教学楼','枫林东安路130号门','枫林东安路131号门','枫林医学院路138号门',
               '枫林东安路150号门','枫林二号医学科研楼A栋','枫林西7号楼','枫林西8号楼',
               '枫林西6号楼','枫林治道楼','枫林护理学院田径场','枫林护理学院校门','枫林放医所入口',
               '枫林肇嘉浜路站3号口','枫林学生公寓东楼','枫林学生公寓西楼','枫林医学生誓言碑',
               '枫林颜福庆草坪','枫林二号医学科研楼B栋','枫林屋顶田径场','枫林学生体育活动中心',
               '枫林西13号楼','枫林继续教育学院','枫林留学生公寓','枫林护理学院食堂','枫林护理学院3号楼']
export=dict(places=list(records.values()),streets=streets,paths=''.join(shortcuts),
    regions={k:[coords(v)] for k,v in zones.items()},focus=dict(x=615,y=428,zoom=.88),
    anchors=anchors,major=major,geo=dict(lon=LON,lat=LAT,x=720,y=450,sx=103000,sy=120000))
assert all(n in records for n in major)
assert len(set(major))==len(major)
assert all(records[n]['zone']==z for z,n in zip(zones,anchors))
assert all(p['name'].startswith('枫林') and p['kind'] in (T,L,C,S,H,G) and clip.covers(s.Point(p['x'],p['y'])) for p in records.values())
assert all(p['label'] and p['near'] and set(p['near'])<=records.keys() and p['name'] not in records for p in streets)
for p in records.values():
    if 'outline' in p:
        g=poly(p['outline'])
        assert g.is_valid and g.buffer(.15).covers(s.Point(p['x'],p['y'])),p['name']
    if not p.get('approx'):assert zones[p['zone']].buffer(5).covers(s.Point(p['x'],p['y'])),p['name']
for name,obj in [(out/'plate.json',plate),(dest/'fenglin.json',export)]:
    name.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
print('Fenglin:',len(records),'places,',len(major),'major,',len(streets),'named roads,',len(shortcuts),'unnamed segments')
print('places by zone',Counter(x['zone'] for x in records.values()))
print('type counts',Counter(x['kind'] for x in records.values()))
print('locations with geometry',sum('outline' in p for p in records.values()),'approximate positions',sum(bool(p.get('approx')) for p in records.values()))
print('plate',[(k,len(v)) for k,v in plate.items()])
