"""Build Jiangwan survey layers from the shared Geofabrik Shanghai 2026-12-09 extract.

Distances are approximate metres in a campus-scale WGS84 tangent plane.
Supplemental observations and sources are documented in docs/jiangwan.md.
Use python scripts/jiangwan.py from any directory, after obtaining city.gpkg.
"""
from pathlib import Path
from collections import Counter,defaultdict
import json,struct,math,sqlite3,shapely as s
from shapely.affinity import affine_transform, rotate
ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'artifacts'/'geodata'
DEST=DATA/'jiangwan'
DEST.mkdir(parents=True,exist_ok=True)
( ROOT / 'src' / 'atlas' ).mkdir(parents=True,exist_ok=True)
db=sqlite3.connect((DATA/'city.gpkg').as_uri()+'?mode=ro',uri=True)
clip=s.box(-750,-710,2322,2106)
transform=[95200,0,0,-110900,720-121.5019*95200,450+31.3384*110900]
def geoms(table):
    for fid,name,kind,blob in db.execute(f'select fid,name,fclass,geom from gis_osm_{table}_free'):
        fmt=blob[3]>>1&7
        if fmt:
            l,r,b,t=struct.unpack_from('<dddd',blob,8)
        else:
            l,b=struct.unpack_from('<dd',blob,13); r,t=l,b
        if r<121.485 or l>121.519 or b>31.35 or t<31.323:continue
        g=affine_transform(s.from_wkb(blob[8+[0,32,48,48,64][fmt]:]),transform)
        if not g.is_valid:g=s.make_valid(g)
        if not g.is_empty and g.intersects(clip):yield fid,name or '',kind,g.intersection(clip)
tables=['pois_a','buildings_a','roads','landuse_a','water_a','waterways','railways','traffic','traffic_a','transport','transport_a','pois','natural_a']
data={q:list(geoms(q)) for q in tables}
db.close()
uni=next(g for i,n,k,g in data['pois_a'] if n=='复旦大学（江湾校区）')

def flat(coords):
    return [round(z,1) for p in coords for z in p[:2]]

def split(shape):
    if shape.is_empty:return
    if hasattr(shape,'geoms'):
        for item in shape.geoms:yield from split(item)
    else:yield shape

def polygons(shape):
    return [p for p in split(shape) if p.geom_type=='Polygon' and p.area>2]

def lines(shape):
    return [g for g in split(shape) if g.geom_type=='LineString' and g.length>1]

def poly(*pts):
    return s.Polygon(list(zip(pts[::2],pts[1::2])))

def polyline(*pts):
    return s.LineString(list(zip(pts[::2],pts[1::2])))

def path(line):
    return 'M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in line.coords)

def lookup(table):
    return {i:g for i,n,k,g in data[table]}

land=lookup('landuse_a')
water=lookup('water_a')
road=lookup('roads')
sport=lookup('pois_a')
buildings=lookup('buildings_a')
# Official campus plan includes the residential compound west of Guoquan North Road.
west=land[6563]
assert west.area>40000 and west.contains(s.Point(21,777)) and uni.contains(s.Point(824,373))
campus=s.union_all([uni,west])
plate={q:[] for q in ('building','buildingLevels','academy','water','trees','lawn','plaza','sport','blocks','minor','road','boulevard','path','stream','rail','pitches')}
def draw(key,shape):
    for p in polygons(shape):
        plate[key].append(flat(p.exterior.coords))

draw('academy',campus)
level={23405:4, 98396:19,98394:19,98486:19,98397:19,98487:3}
# Approximate plan-derived footprints where OSM is blank. 0# at the
# residence entrance is now marked 复苑阁 by OSM, formerly 光华餐厅.
extras={
    -1:poly(657,145,697,110,749,170,710,205),
    -2:poly(590,995,633,995,639,1000,639,1010,633,1016,590,1016,585,1010,585,1000),
    -3:poly(717,903,755,903,755,930,717,930),
    -4:poly(968,-116,975,-113,953,-64,945,-67),
}
level[-1]=9
buildings.update(extras)
from jiangwan_survey import modify_models,supplement,streets_and_access
modify_models(buildings,level,plate)
def emit_building(idx,g):
    for p in polygons(g):
        if p.area<12:continue
        ring=p.simplify(.22)
        plate['building'].append(flat(ring.exterior.coords))
        plate['buildingLevels'].append(level.get(idx))
        plate['buildingHoles'].append([flat(h.coords) for h in ring.interiors])

for i,g in buildings.items():emit_building(i,g)

for i,n,k,g in data['landuse_a']:
    if i==6563:continue
    if k in ('forest','park','meadow','grass','scrub','recreation_ground'):
        if g.intersects(campus):
            # Avoid grass under recent construction and sports halls.
            for j in (62988,5724,98487,-1,-2,-3):
                if g.intersects(buildings[j]):g=g.difference(buildings[j].buffer(3))
            if i==6156:g=g.difference(water[301])
            if i==6161:g=g.difference(sport[651])
            draw('lawn',g)
        else:draw('trees',g)
    elif k in ('commercial','residential','retail','industrial'):draw('blocks',g)
for i,n,k,g in data['water_a']:
    if i==301:continue # duplicate filled polygon of the lotus pond
    draw('water',g)
for i,n,k,g in data['waterways']:
    if k in ('river','canal','stream'):plate['stream'].extend(flat(l.coords) for l in lines(g))
for _,_,k,g in data['railways']:
    if k in ('rail','subway','light_rail'):plate['rail'].extend(flat(l.coords) for l in lines(g))
# Measured control points on the official plan: circular forecourt, axial promenade, fountain.
forecourt=s.Point(738,409).buffer(42,quad_segs=18)
draw('plaza',forecourt)
draw('plaza',poly(765,450,785,414,989,539,965,578))
# Rounded forecourt at the main gate, with a narrower landscaped approach.
draw('plaza',poly(951,561,964,532,987,530,995,543,1015,537,1027,545,1016,560,990,583,971,604,959,594,956,582))
draw('plaza',poly(793,421,861,452,887,374,837,300,816,314,858,368,850,429))
draw('plaza',poly(391,827,527,833,526,696,400,699))
draw('plaza',poly(356,474,441,476,442,490,356,488))
draw('plaza',poly(649,-29,725,-48,757,10,688,56))
draw('water',s.Point(738,409).buffer(4))
draw('trees',s.Polygon(polygons(water[300])[0].interiors[0]))
draw('lawn',sport[651]) # circular lawn, not a ball court
# Rows of plane trees flanking the approach to the gate and canal-side paths.
for a in [
    (785,416,973,530),(765,449,952,561),
    (274,700,395,464,525,246,620,35,778,-173),
    (155,1003,234,877,346,932,444,987,583,1019),
    (631,290,573,367,556,405),(758,167,653,263),
    (434,503,419,623,411,705),(432,467,471,362,548,222),
    (477,586,520,587,520,661,456,667),(693,506,745,522),
    (702,658,748,658,754,570),(787,692,846,714),
    (843,349,873,429,849,467),(873,-172,948,-139),
    (-165,698,-22,776),(47,764,88,705),(751,899,712,943),
    (902,-85,1004,-72,1153,-41,1329,8),
    (1241,311,1143,302,1094,313,1017,310),
    (1088,67,1009,74,962,87),(1086,163,1009,171),
    (911,10,922,43),(710,709,737,747,746,785),
]:
    shape=polyline(*a).buffer(3.8,cap_style='round')
    draw('trees',shape)

# Sites 945/948 overlap by design, denoting football inside a running track.
def pitch(kind,shape):
    for p in polygons(shape):
        ring=flat(p.exterior.coords)
        plate['pitches'].append({'kind':kind,'outline':ring})
        plate['sport'].append(ring)

pitch('track',sport[948])
pitch('football',sport[945])
def court_grid(g,cols,rows,kind):
    v=list(g.minimum_rotated_rectangle.exterior.coords)
    p=min(v,key=lambda a: a[0]+a[1])
    other=sorted(set(v)-{p},key=lambda a:math.dist(p,a))[:2]
    right,bottom=sorted(other,key=lambda a:a[1]-a[0])
    def at(x,y):return (p[0]+(right[0]-p[0])*x+(bottom[0]-p[0])*y,p[1]+(right[1]-p[1])*x+(bottom[1]-p[1])*y)
    for row in range(rows):
        for col in range(cols):
            x0=(col+.055)/cols; x1=(col+.945)/cols
            y0=(row+.055)/rows; y1=(row+.945)/rows
            pitch(kind,s.Polygon([at(x0,y0),at(x1,y0),at(x1,y1),at(x0,y1)]))
court_grid(sport[946],3,2,'basketball')
court_grid(sport[365],1,6,'volleyball')
court_grid(sport[366],2,1,'tennis')
draw('sport',poly(297,747,328,753,337,772,300,780))

# Five practical browsing regions, separate from administrative divisions.
north=uni.intersection(poly(375,-500,885,-500,862,-212,846,-165,845,-82,828,-40,799,0,714,68,690,88,465,-48))
south=uni.intersection(poly(-300,469,361,477,550,483,620,490,675,502,779,538,946,633,1100,478,1700,750,1700,1300,-300,1300))
east=uni.difference(north.union(south)).intersection(poly(391,-500,1600,-500,1600,653,969,549,912,469,877,371,729,56,626,-15))
middle=uni.difference(s.union_all([north,east,south]))
zones={'教学中心':middle,'科研区':east,'体育与月湖':south,'北园区':north,'生活园区':west}
# Keep the N campus dormitory area on the west side of Jing 1 and the canal.
def zone_for(point):
    return min(zones,key=lambda z:zones[z].distance(point))
def region(g):
    return [' '.join(str(v) for v in flat(p.simplify(1.6).exterior.coords)) for p in polygons(g) if p.area>200]
regions={z:region(g) for z,g in zones.items()}

# Keep exact searchable names globally unique, and short forms for the map.
places=[]
def add(label,kind,obj,alias='',approx=False,name=None,address='',point=None,zone=None):
    g=buildings[obj] if isinstance(obj,int) else obj
    if isinstance(g,s.MultiPolygon):g=max(polygons(g),key=lambda part:part.area)
    if isinstance(g,tuple):g=s.Point(*g)
    if point:p=s.Point(*point)
    else:
        p=g.centroid
        if not g.covers(p):p=g.representative_point()
    full='江湾'+(name or label)
    d={'name':full,'label':label,'x':round(p.x,1),'y':round(p.y,1),'kind':kind,'zone':zone or zone_for(p)}
    variants=(label+' '+alias).split()
    aliases=list(dict.fromkeys(variants+['江湾'+word for word in variants if not word.startswith('江湾') and not word.isascii()]))
    d['aliases']=' '.join(aliases)
    if address:d['address']=address
    if approx:d['approx']=True
    if g.area>1:
        part=max(polygons(g),key=lambda x:x.area)
        d['outline']=flat(part.simplify(.3).exterior.coords)
    places.append(d)
    return full

edu='教学科研'
life='生活服务'
dorm='宿舍'
cult='场馆文化'
sport_kind='运动园景'
gate='出入口'
for idx,label,alias in [
    (5727,'A教学楼','江湾教学楼A楼 教学A楼 A楼 JA J-A 江湾A 江湾教学楼A 湾A'),
    (5725,'智华楼','江湾B教学楼 教学B楼 B楼 JB J-B 江湾B 江湾教学楼B 湾B B教学楼'),
    (23406,'廖凯原法学楼','法学楼 法学院 廖凯原楼 廖凯原法学院 法学楼报告厅 校区管委会 法学楼南楼 法学楼北楼'),
    (23407,'生命科学学院','生命科学学院教学科研楼 生科楼 生科院 生命科学楼 生命科学院'),
    (23408,'物理科研楼','物理楼 江湾物理楼 物理学系 物理系 现代物理研究所 物理楼报告厅'),
    (23409,'先进材料楼','先进材料实验楼 先进材料实验室 先进材料研究院 新能源研究院 先材楼'),
    (23410,'化学楼','化学高分子楼 化学系 高分子科学系 高分子楼'),
    (23411,'温室','暖房 植物温室'),
    (37650,'一号交叉学科楼','一号交叉科研楼 1号交叉学科楼 交叉一号楼 一叉 交叉楼1号楼'),
    (37651,'林太钰环境楼','环境楼 环境科学楼 环境科学与工程系 大气与海洋科学系'),
    (37652,'上海数学中心','上海数学研究中心 数学中心 数院'),
    (61567,'发育生物所','发育生物学研究所 发育生物学研究院'),
    (61569,'二号交叉学科楼','二号交叉科研楼 2号交叉学科楼 交叉二号楼 二叉 交叉楼2号楼'),
    (-1,'融合创新二号楼','融合创新2号楼 融创二号科研楼 融创二号楼 融合创新研究大楼')
]:add(label,edu,idx,alias,idx<0)
add('李兆基图书馆',cult,23405,'江湾馆 江图 江湾图书馆 李兆基馆 图书馆 自习室 Akimbo',name='图书馆')
add('综合保障楼',life,12839,'保障楼 综合服务楼 保健站 医疗点 校医院 江湾校区医院')
add('数学中心专家楼',life,-2,'专家楼',True)
add('变电站',life,-3,'110kV变电站',True)
add('变电站（北）',life,61568,'北侧变电站',True)
add('后勤宿舍楼',dorm,s.union_all([buildings[98395],buildings[98398]]),'后勤宿舍',True)
add('食堂',life,5724,'江湾食堂 教学区食堂 江湾老食堂 江湾第一食堂 一食堂 江湾餐厅')
add('第二食堂',life,98487,'江湾北食堂 江湾二食堂 北食堂 新食堂 新园区食堂')
add('光华餐厅',life,12932,'生活园区0号楼 复苑阁 光华Mall 光华mall 生活园区食堂 光华餐厅')
for j,i in enumerate([98396,98394,98486,98397],1):
    add('新园区%d号楼'%j,dorm,i,'新园区%d# 北园区%d号楼 江湾北区%d号楼 新宿舍%d号楼 新园区宿舍%d号楼 宿舍一期%d号楼'%((j,)*6),zone='北园区')
for j,i in enumerate([12908,29115,29116,29117],1):
    add('生活园区%d号楼'%j,dorm if j!=4 else life,i,'生活园区%d# 老园区%d号楼 '%(j,j)+('江湾园区学生活动中心 学生活动中心' if j==4 else '学生公寓%d号楼 旧园区%d号楼'%(j,j)),zone='生活园区')
for j,i in enumerate([29114,29113,12853,29112,29111],15):
    add('生活园区%d号楼'%j,dorm,i,'江湾%d号楼 生活园区%d# 老园区%d号楼 学生公寓%d号楼'%((j,)*4),zone='生活园区')
for j,i in enumerate([29118,29119,29120,29121,29122]):
    g=buildings[i]
    x=g.centroid.x
    for side in range(2):
        number=5+2*j+side
        half=g.intersection(s.box(x if side==0 else x-50,510,x+50 if side==0 else x,740))
        add(f'教师公寓{number}号楼',dorm,half,f'生活园区{number}号楼 教师公寓{number}# 江湾{number}号楼',True,zone='生活园区')

add('综合体育馆',sport_kind,62988,'江湾体育馆 篮球馆 羽毛球馆 健身房 乒乓球馆 游泳馆 体育馆')
add('田径场',sport_kind,sport[948],'操场 跑道 运动场 江湾操场',point=(350,588))
add('足球场',sport_kind,sport[945],'大足球场')
add('篮球场',sport_kind,sport[946],'露天篮球场 室外篮球场')
add('排球场',sport_kind,sport[365],'室外排球场')
add('网球场',sport_kind,sport[366],'室外网球场',True)
add('热身区',sport_kind,(315,764),'热身区域',True)
add('日湖',sport_kind,water[93],'日月湖 东湖')
add('月湖',sport_kind,water[94],'日月湖 南湖')
add('荷花池',sport_kind,water[300],'莲花池 荷塘')
add('荷花池小岛',sport_kind,(722,586),'荷花池亭子 湖心亭',True)
add('卿云河',sport_kind,(354,451),'经一河',True)
add('月华河',sport_kind,(682,61),'纬四河',True)
add('韶华河',sport_kind,(846,273),'纬五河',True)
add('中心广场',sport_kind,forecourt,'校门广场 图书馆广场 中心圆环 喷泉',True)
add('圆形草坪',sport_kind,sport[651],'环形草地',True)
add('月湖南岸草坪',sport_kind,(377,1017),'月湖草坪',True)
for j,(x,y,address,alias) in enumerate([
    (991,563,'淞沪路2005号','正门 东南门 主校门'),
    (1326,213,'淞沪路近国帆路','东门 国帆路站3号口'),
    (677,946,'学德路近淞沪路','南门 学德路门'),
    (862,-211,'国帆路近恒耀路','北门 国帆路门'),
    (306,476,'国权北路近国学路','西门 国权北路门'),
    (135,830,'国权北路近国政路','生活园区门 地道口 西南门')
],1):
    add(f'{j}号门',gate,(x,y),f'{"一二三四五六"[j-1]}号门 江湾校区{j}号门 '+alias,True,address=address)
add('生活园区地道',gate,(97,791),'人行地道 地下通道 六号门地道',True,zone='生活园区')
add('国帆路站3号口',gate,(1331,149),'地铁十号线 国帆路地铁站 10号线国帆路站 国帆路站',True,address='轨道交通10号线 · 国帆路站')
add('校门公交站',life,(1044,576),'复旦大学江湾城新校区 公交站',address='淞沪路')
add('教学楼校车站',life,(613,487),'教学楼班车 校车站 校车乘车点 宣传栏',True)
add('五号门经停点',life,(435,480),'五号门校车站 5号门停靠点',True,address='经一路与纬七路交口 · 以当期班车表为准')
add('数学科学楼（在建）',edu,(767,250),'数学科学楼 数学科学楼项目',True,address='经二路与经三路之间 · 地块示意')
add('学生宿舍二期地块',dorm,(303,1006),'学生宿舍二期 月湖南侧',True,address='项目用地示意 · 非已开放楼宇')
add('实验物资服务站',life,-4,'实验物资站',True)
# Place gate markers on their adjoining campus side when the gate lies in a street.
for p in places:
    if p['name']=='江湾4号门':p['zone']='北园区'

index_by_name=supplement(plate,places,add,buildings,campus,zone_for)

# Use the campus plan to join long university roads split at junctions in OSM.
# The same name can cover a short separate stretch on the other side of a plaza.
grouping = {
  '经一路':[14292,14273,64316,14289,14279,14286],
  '经二路':[14295,14297,60944,60943,14299],
  '经三路':[6685,64312,64311,14283,14276,6687],
  '经四路':[14301,64314,64315],
  '经五路':[26707],
  '纬二路':[14308,64313],
  '纬三路':[14307,64310],
  '纬五路':[14300],
  '纬六路':[14302],
  '纬七路':[14284,14288],
  '纬八路':[14277],
  '韶华大道':[14291,155069]
}
# 绕体育馆、生活园区、月湖的补充步行段。只作线示意，不杜撰路名。
manual=[
    polyline(522,493,547,486,552,481,558,468),
    polyline(550,478,574,477,611,479),
    polyline(454,499,447,470,448,444,460,400,476,369),
    polyline(438,480,437,499,450,535),
    polyline(532,199,578,185),polyline(622,123,650,105,666,91),
    polyline(707,39,672,71,640,92),polyline(646,87,670,60,684,39),
    polyline(703,50,739,14,746,-7),
    polyline(720,22,756,-20,836,-124),
    polyline(828,-40,865,2,901,16),polyline(797,151,824,131,856,119),
    polyline(785,-178,826,-153,845,-135),polyline(728,-103,823,-21),
    polyline(706,-77,776,-156),polyline(739,4,821,-80),
    polyline(985,512,938,486,867,444,874,391,835,286),
    polyline(839,293,831,279,810,290),
    polyline(938,542,881,505,848,529,835,560,846,612,869,646,911,688),
    polyline(804,629,800,584,781,565),polyline(811,708,814,753,795,792),
    polyline(983,595,923,665,883,694,861,746,829,792),
    polyline(763,760,728,782,688,799),polyline(760,875,724,880,675,889),
    polyline(671,919,624,905,583,929,564,939),polyline(606,975,599,1002,567,1008),
    polyline(266,815,319,797,360,747),
    polyline(110,791,136,808,159,824),
    polyline(-156,632,-105,633,-80,627,-42,630),
    polyline(-29,656,21,660,73,663,109,676,81,721),
    polyline(-168,688,-123,626,-105,564),
    polyline(245,632,278,556,312,482,368,406,482,243,560,79),
]
roadKey={i:key for key,ids in grouping.items() for i in ids}
unnamed=[]
for i,n,k,g in data['roads']:
    tag=('boulevard' if k in ('motorway','trunk','primary') else 'road' if k in ('secondary','tertiary') else 'minor' if k in ('minor','residential','unclassified','service','living_street') else 'path' if k in ('pedestrian','path','footway','track','cycleway','steps') else None)
    if not tag:continue
    for line in lines(g):
        plate[tag].append(flat(line.coords))
    if i not in roadKey and tag in ('minor','path') and not n and i!=6686:
        unnamed.extend(path(l) for l in lines(g.intersection(campus)) if l.length>10)
mask=s.union_all([g for g in buildings.values() if g.intersects(campus)]+[water[300],water[93],water[94]]).buffer(.75)
for l in manual:
    for piece in lines(l.difference(mask)):
        if piece.length<4:continue
        plate['path'].append(flat(piece.coords))
        unnamed.append(path(piece))
streets=[]
for label,ids in grouping.items():
    rr=s.line_merge(s.MultiLineString([list(road[i].coords) for i in ids]))
    # Keep the selected surface line off the roof of the A-B link building.
    if label=='经二路':
        connector=next((b for b in buildings.values() if b.contains(s.Point(564,435))),None)
        if connector is not None:rr=rr.difference(connector.buffer(.5))
    parts=sorted(lines(rr),key=lambda l:-l.length)
    placements=[]
    for l in parts:
        if l.length<36: continue
        for frac in [.5,.35,.65,.22,.78,.12,.88]:
            n=l.length*frac
            pt=l.interpolate(n)
            a,b=l.interpolate(max(0,n-13)),l.interpolate(min(l.length,n+13))
            deg=(math.degrees(math.atan2(b.y-a.y,b.x-a.x))+90)%180-90
            placements.append([round(pt.x,1),round(pt.y,1),round(deg)])
    x,y,_=placements[0]
    nearby=sorted((rr.distance(s.Point(p['x'],p['y'])),p['name']) for p in places if p['kind'] not in ('出入口',) or p['name'].endswith('号门'))
    near=[n for d,n in nearby[:5] if d<110]
    aliases=label+' '+label.translate(str.maketrans('一二三四五六七八','12345678'))
    if label=='韶华大道':aliases='韶华大道 校门大道'
    if label=='经四路':aliases+=' 纬四路 纬4路'
    streets.append(dict(name='江湾'+label,label=label,x=x,y=y,kind='校内道路',aliases=aliases,zone=zone_for(s.Point(x,y)),
         line=''.join(path(l) for l in parts),bounds=[round(n,1) for n in rr.bounds],placements=placements,
         near=near,level=0 if label in ('经一路','经二路','经三路','韶华大道','纬七路') else 1))
major='图书馆 A教学楼 智华楼 廖凯原法学楼 食堂 综合体育馆 第二食堂 生命科学学院 一号交叉学科楼 1号门 化学楼 物理科研楼 二号交叉学科楼 日湖 月湖 荷花池 田径场 5号门 国帆路站3号口 林太钰环境楼 2号门 光华餐厅 上海数学中心 4号门 先进材料楼 3号门 新园区1号楼 生活园区4号楼 融合创新二号楼 6号门'.split()
streets_and_access(data,plate,streets,unnamed,places,add,campus,zone_for)
major=['江湾'+x for x in major]
major[7:7]=['江湾数学科学楼（在建）','江湾学生宿舍二期地块','江湾融合创新二号楼','江湾生活园区地道']
major=list(dict.fromkeys(major+['江湾校区快递服务中心','江湾医疗服务点','江湾生活园区快递中心','江湾校园生活服务平台','江湾生活园区国权北路门','江湾月湖水上码头项目','江湾新园区物业服务点']))
print('Zones:', Counter(p['zone'] for p in places))
for k,v in zones.items():print(k,round(v.area),len(regions[k]),[p['label'] for p in places if p['zone']==k])
anchors=['江湾图书馆','江湾一号交叉学科楼','江湾综合体育馆','江湾第二食堂','江湾生活园区4号楼']
result=dict(geo=dict(lon=121.5019,lat=31.3384,x=720,y=450,sx=95200,sy=110900),places=places,streets=streets,paths=''.join(unnamed),
    regions=regions,anchors=anchors,major=major,focus=dict(x=590,y=421,zoom=.72))
assert len(set(p['name'] for p in places))==len(places)
assert len(plate['building'])==len(plate['buildingLevels'])
assert all(p['name'].startswith('江湾') and clip.contains(s.Point(p['x'],p['y'])) for p in places+streets)
assert set(anchors+major).issubset({p['name'] for p in places})
assert all(r['near'] and r['placements'] for r in streets)
assert all(any(place['zone']==key and place['name']==anchor for place in places) for key,anchor in zip(zones,anchors))
for p in places:
    if 'outline' in p:
        ring=p['outline']
        outline=s.Polygon(list(zip(ring[::2],ring[1::2])))
        assert outline.is_valid and outline.buffer(.25).contains(s.Point(p['x'],p['y'])),p['name']
    assert p.get('approx') or campus.buffer(25).contains(s.Point(p['x'],p['y'])),p['name']
for name,d in [(DEST/'plate.json',plate),(ROOT/'src'/'atlas'/'jiangwan.json',result)]:
    name.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Places',len(places),'outlines',sum(bool(p.get('outline')) for p in places),'streets',len(streets),'unnamed segments',len(unnamed))
print('Plate',[(k,len(v)) for k,v in plate.items()])
