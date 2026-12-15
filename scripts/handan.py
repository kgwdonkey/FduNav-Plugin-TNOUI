"""Handan detail pass. Run at project root after scripts/places.py and scripts/roads.py.
Reference: https://jijian.fudan.edu.cn/_t315/ef/9d/c6542a782237/page.htm
The extracted campus plan supplies geographic measurements, never texture pixels.
"""
import json,math,sys,collections
from pathlib import Path
import cv2,fitz,shapely as s,numpy as np
from shapely.affinity import rotate
from handan.controls import marks

root=Path(__file__).resolve().parent.parent
src=root/'src'
geo=root/'artifacts/geodata'
wd=geo/'handan'
def read(p):return json.loads(p.read_text('utf8'))
def dump(p,doc):p.write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':')),encoding='utf8')
g=read(geo/'plate.json')
records={p['name']:p for p in read(src/'places.json')}
poly=lambda arr:s.Polygon(list(zip(arr[::2],arr[1::2])))
def flat(shape):
    return [round(float(v),1) for xy in (shape.exterior.coords if shape.geom_type=='Polygon' else shape.coords) for v in xy[:2]]
def parts(shape,limit=1):
    if shape.is_empty:return []
    if shape.geom_type=='Polygon':return [shape] if shape.area>=limit else []
    return [sub for p in getattr(shape,'geoms',[]) for sub in parts(p,limit)]
def valid(arr):
    p=poly(arr)
    return max(parts(p if p.is_valid else s.make_valid(p),0),key=lambda x:x.area)
campus=s.union_all([valid(a) for a in g['academy'][4:]])
g['academy']=g['academy'][4:]
pts=[(n,[xx+x/z,yy+y/z],[records[n]['x'],records[n]['y']]) for xx,yy,z,items in marks.values() for n,(x,y) in items.items() if n in records]
P=np.array([p for n,p,q in pts]);Q=np.array([q for n,p,q in pts])
M,inliers=cv2.estimateAffine2D(P,Q,ransacReprojThreshold=14,maxIters=2000,refineIters=35)
err=np.linalg.norm(np.hstack((P,np.ones((len(P),1))))@M.T-Q,axis=1)
print('Tie points',len(pts),int(inliers.sum()),'inliers. Residual median/p90, map units',np.percentile(err,[50,90]))
def pos(x,y,frame):
    xx,yy,z,_=marks[frame]
    return M@[xx+x/z,yy+y/z,1]
def digitize(frame,rows):return s.Polygon([pos(x,y,frame) for x,y in zip(rows[::2],rows[1::2])])
pdf=fitz.open(wd/'official.pdf')
page=pdf[0]
raw=cv2.imdecode(np.frombuffer(pdf.extract_image(page.get_images()[0][0])['image'],np.uint8),1)
assert raw.shape[:2]==(5904,7680)
T=M.copy()
T[:,:2]*=.24
def shapes(rgb,tolerance,minarea,close=6):
    color=np.array(rgb[::-1])
    mask=cv2.inRange(raw, np.maximum(0,color-tolerance).astype(np.uint8),np.minimum(255,color+tolerance).astype(np.uint8))
    mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(close,close)))
    mask=cv2.morphologyEx(mask,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
    contours,parents=cv2.findContours(mask,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    def coords(c):return cv2.transform(cv2.approxPolyDP(c,2.2,True).astype(np.float64),T).reshape(-1,2)
    if parents is None:return
    for j,c in enumerate(contours):
        if parents[0,j,3]>=0 or cv2.contourArea(c)<minarea*8:continue
        points=coords(c)
        if len(points)<3:continue
        # Preserve enclosed islands or courtyards, skip isolated glyph fragments.
        holes=[]
        h=parents[0,j,2]
        while h!=-1:
            if cv2.contourArea(contours[h])>540:
                hole=coords(contours[h])
                if len(hole)>2:holes.append(hole)
            h=parents[0,h,0]
        p=s.make_valid(s.Polygon(points,holes))
        if not p.intersects(campus):continue
        for foot in parts(s.intersection(p,campus),minarea):
            if foot.area>minarea and foot.is_valid:yield foot.simplify(.85)
def rings(shapes):
    return [[flat(g)]+[flat(r) for r in g.interiors] for g in shapes]
park=list(shapes([215,233,195],10,37,9))
paves=list(shapes([240,239,219],7,42,6))
lakes=list(shapes([193,244,235],16,22,9))
fields=list(shapes([146,204,146],10,90,8))
g['parcels']=rings(park)
g['hardscape']=rings(paves)
g['lakes']=rings(lakes)
print('Grass islands, paved, water, sport:',len(park),len(paves),len(lakes),len(fields))
# Keep the surrounding city, including its streams. Replace on-campus coverage
# with the surveyed islands from the newer plan.
for key in ['trees','sport','water']:
    g[key]=[arr for arr in g[key] if len(arr)>5 and not campus.contains(poly(arr).representative_point())]
g['trees'] += [flat(p) for p in park if p.area>60]
g['water'] += [flat(p) for p in lakes]
g['sport'] += [flat(p) for p in fields]
buildings=[valid(arr) for arr in g['building'] if len(arr)>5]
extras=[]
for color in [(136,199,191),(234,175,145),(196,173,132),(254,251,198),(187,158,186),(192,191,145)]:
    for p in shapes(color,9,68,8):
        if p.area<80 or p.area/s.oriented_envelope(p).area<.36:continue
        extras.append(p)
def clean(p):
    if p.is_empty:return p
    m=p.minimum_rotated_rectangle
    return m if m.area and p.area/m.area>.89 else p.simplify(1.4)
# Reconcile additions with existing OSM outlines. Do not replace an existing
# building merely because the facsimile and OSM are offset by a few units.
basefoot=s.union_all([p for p in buildings if campus.intersects(p)]).buffer(2.2)
new=[clean(p) for p in extras if (p.area>130 and basefoot.intersection(p).area/p.area<.22)]
additions=[]
for shape in new:
    # The light shape at the end of Riyue Road is the entrance apron.
    if shape.distance(s.Point(840,638))<4:continue
    free=shape.difference(basefoot)
    for footprint in parts(free,100):
        candidate=footprint.simplify(1.1)
        if candidate.area>shape.area*.7:
            additions.append(candidate)
            buildings.append(candidate)
print('Footprints supplemented',len(additions))
if '--inspect' in sys.argv:
    for name,items in [('new',additions),('water',lakes),('sport',fields)]:
        print(name,' '.join(','.join(str(round(t)) for t in [*p.bounds,p.area]) for p in items))

# Facilities and greens measured in the plan clips. Approximate points remain
# marked, including entrances and positions shared by a complex.
records.pop('宿舍0号楼',None) # Spurious import in the Jiuyuan housing cluster.
def feature(frame,n,x,y,kind,zone,aliases='',hint=None,outline=None):
    u,v=pos(x,y,frame)
    d=dict(name=n,x=round(u,1),y=round(v,1),zone=zone,kind=kind,approx=True)
    if aliases:d['aliases']=aliases
    if hint:d['address']=hint
    if outline is not None:d['outline']=flat(outline)
    records[n]=d
def listing(frame,zone,kind,rows):
    for n,x,y,*a in rows:feature(frame,n,x,y,kind,zone,*a)
listing('center','本部','出入口',[
 ('本部正门',1174,811,'正门 邯郸路220号 复旦大学正门 正大门'),('国顺路门',1400,746,'国顺路校门'),('国权路门',909,906,'国权路校门'),('复旦大学站',563,1005,'轨交 地铁 18号线 复旦大学地铁站')])
listing('east','本部','出入口',[('本部东门',389,396,'国定路校门 东门 东一门 国定路东一门'),('东二门',357,324,'国定路东二门')])
listing('north','北区','出入口',[('武东路门',794,205,'北区武东路门'),('武川路门',173,497,'北区武川路门')])
# Keep just one record for each gate.
records['北区北门'].update(aliases='武东路门 北区武东路门')
records.pop('武东路门')
listing('south','南区','出入口',[('南区正门',983,717,'国权路校门 南区大门 南区国权路门'),('南区松花江路门',411,650,'南区西南门 松花江路校门')])
listing('center','本部','运动园景',[
 ('光华楼前台阶',1418,258,'光阶 光华楼大台阶'),('望道园',1074,810,'陈望道雕塑 望道园步道'),('花房',277,314,'本部花房'),
 ('本北网球场',343,331,'本北高速网球场 本部网球场'),('本北篮球场',224,380,'本北高速篮球场 北区南门篮球场'),
 ('本部漫步道',471,312,'漫步道 本北漫步道'),('本部漫步道东段',662,241,'漫步道东段'),('二三教庭院',1249,603,'二教庭院 三教庭院 二三教花园')])
listing('center','本部','生活服务',[
 ('校园生活服务平台',788,551,'本部生活服务平台 校园生活服务中心'),('中国银行',1222,769,'中行'),('农业银行',1252,792,'农行'),('颐云轩',1104,850,'邮局旁颐云轩'),
 ('光华楼北侧停车场',1460,37,'光北停车场 光华北侧停车场'),('元·创中心',1342,77,'元创中心 元创')])
records['元·创中心']['kind']='教学科研'
listing('center','本部','教学科研',[('外国留学生工作处',952,881,'留学生工作处 留学生办公室')])
listing('center','本部','场馆文化',[('一教庭院',796,682,'第一教学楼庭院')])
records['一教庭院']['kind']='运动园景'
# Preserve pre-renovation hall names for saved selections and course links.
for n,alias,caption,label in [
    ('相辉堂','登辉堂 相辉堂剧场','复旦源 · 相辉堂草坪北端','相辉堂'),
    ('相伯堂','复旦源 博物馆 复旦大学博物馆 博物馆100号 100号相伯堂','复旦源 · 博物馆 100 号','相伯堂'),
    ('简公堂','复旦源 博物馆 复旦大学博物馆 博物馆200号 200号简公堂 董顾丽真艺术博物馆','复旦源 · 博物馆 200 号','简公堂'),
    ('景莱堂','复旦源 博物馆 复旦大学博物馆 博物馆300号 300号景来堂 景来堂 蔡冠深人文馆','复旦源 · 博物馆 300 号','景来堂'),
    ('奕住堂','复旦源 校友馆 复旦大学校友馆','复旦源 · 校友馆（奕住堂）','校友馆'),
    ('校史馆','复旦源 复旦大学校史馆 新校史馆','复旦源 · 中华文明资源中心 A 楼','校史馆'),
    ('科技成果馆','复旦源 科技成果展示馆','复旦源 · 中华文明资源中心 A 楼','科技成果馆'),
    ('艺术馆','复旦源 复旦大学艺术馆','复旦源 · 老校门西侧','艺术馆'),
    ('特藏档案馆','复旦源 特藏档案','复旦源 · 中华文明资源中心 B 楼','特藏档案馆')]:
    records[n].update(aliases=alias,address=caption,label=label)
for n in ['子彬院','寒冰馆','中华文明资源中心A楼','中华文明资源中心B楼']:records[n]['kind']='场馆文化'
records['光华楼']['aliases']='光华 光楼 光华东 光华西 光东 光西 HGD HGX'
records['光华楼']['address']='本部 · 主楼分东、西双塔，两侧为辅楼'
listing('north','北区','教学科研',[('风洞实验室',201,660),('航空航天实验室',257,687,'航天实验室'),('力学实验室',251,755)])
listing('north','北区','运动园景',[('北区门球场',463,856,'门球场'),('北区篮球场',561,417),('北区食堂南池',697,492,'北区水池')])
listing('north','北区','生活服务',[('体教部',221,583,'体育教学部'),('北区停车场',405,755)])
listing('east','本部','运动园景',[('宣言广场',344,576),('复旦书院篮球场',350,715,'书院篮球场')])
listing('east','东区','运动园景',[('东区篮球场',896,447),('新闻学院草坪',827,712,'新闻学院前草坪')])
listing('east','东区','生活服务',[('新闻学院培训中心',672,690,'复宣酒店')])
listing('east','东区','宿舍',[('国定路教师公寓',452,231,'国定路教工公寓 教师公寓')])
listing('southeast','邯郸路以南','场馆文化',[
 ('玖园',800,435,'第九宿舍 九舍 玖园爱国主义教育建筑群 国顺路650弄'),
 ('陈望道旧居',891,423,'共产党宣言展示馆 望道旧居'),('苏步青旧居',882,381,'苏步青故居'),('谈家桢旧居',852,344,'陈建功旧居 谈家桢陈建功旧居')])
listing('southeast','邯郸路以南','生活服务',[
 ('经济学院',295,557,'经院'),('工会',526,532,'校工会'),('老年活动中心',551,563),('教工食堂',454,587,'南区教工食堂 教职工食堂'),('经世书局',556,399),('复华科技楼',253,787),
 ('南苑食堂',752,669,'南苑'),('南苑菜场',758,633,'菜场'),('国福路教师公寓',1051,396,'十一舍 十一宿舍'),('复旦大学附设幼儿园',412,641,'幼儿园')])
for n in ['经济学院','复华科技楼']:records[n]['kind']='教学科研'
listing('southeast','邯郸路以南','宿舍',[
 ('八舍',651,460,'第八宿舍'),('七舍',568,874,'第七宿舍'),('六舍',679,812,'第六宿舍'),('五舍',797,750,'第五宿舍'),('四舍',436,1072,'第四教师宿舍'),('十舍',922,626,'第十宿舍')])
listing('southeast','邯郸路以南','运动园景',[('六教南侧网球场',425,708,'第六教学楼网球场'),('六教南侧篮球场',541,662,'第六教学楼篮球场')])
listing('south','南区','运动园景',[
 ('南区排球场',641,376,'排球场 H南区排球场'),('南区网球场',692,510,'南网'),('南区篮球场',738,781,'南篮'),('南区小足球场',909,730,'南区五人制足球场'),
 ('南区田径场看台',821,496,'南操看台'),('南区二期网球场',632,144,'南区北侧网球场'),('南区水池',501,590,'南区小池塘')])
# Form distinct polygons for playing areas. Some groups subdivide into marked courts.
pitchDefs=[
 ('south','track','南区田径场',[859,320,1047,320,1047,671,859,671],1,1),
 ('southeast','track','本部田径场',[802,135,967,54,1095,310,930,393],1,1),
 ('center','basketball','本部篮球场',[1453,608,1655,539,1684,616,1484,692],3,1),
 ('center','basketball','本北篮球场',[181,364,251,338,269,388,199,412],2,1),
 ('center','tennis','本北网球场',[305,353,352,333,362,356,314,375],1,1),
 ('north','basketball','北区篮球场',[552,348,624,377,573,505,503,477],1,3),
 ('north','basketball','北区门球场',[450,833,490,842,477,893,438,884],1,1),
 ('east','basketball','东区篮球场',[869,424,898,414,918,468,888,479],1,1),
 ('east','basketball','复旦书院篮球场',[322,695,351,683,373,740,341,750],1,1),
 ('south','tennis','南区二期网球场',[599,75,666,75,666,224,599,224],2,2),
 ('south','volleyball','南区排球场',[640,345,735,345,735,398,640,398],3,1),
 ('south','tennis','南区网球场',[666,446,730,446,730,592,666,592],2,3),
 ('south','basketball','南区篮球场',[701,676,776,676,776,870,701,870],2,3),
 ('south','basketball','',[655,596,729,596,729,666,655,666],2,1),
 ('south','football','南区小足球场',[854,702,948,703,961,733,864,757],1,1),
 ('southeast','tennis','六教南侧网球场',[368,713,440,675,465,723,393,763],3,1),
 ('southeast','basketball','六教南侧篮球场',[448,674,582,617,608,660,469,723],2,1),
 ('center','trackwalk','本部漫步道',[370,339,554,263,569,284,382,359],1,1),
 ('center','trackwalk','本部漫步道东段',[574,258,751,185,767,209,589,277],1,1)]
g['pitches']=[]
for f,kind,n,rect,nx,ny in pitchDefs:
    arr=digitize(f,rect)
    if n:
        records[n].update(outline=flat(arr),x=round(arr.centroid.x,1),y=round(arr.centroid.y,1))
    if n!='北区门球场':g['pitches'].append(dict(outline=flat(arr),kind=kind,nx=nx,ny=ny))
g['plaza']=[flat(digitize('center',line)) for line in [
 [1347,245,1472,201,1486,232,1361,277],
 [1325,291,1366,267,1485,230,1518,236,1535,255,1360,314],
 [1098,647,1137,634,1155,680,1120,699],
 [1191,597,1275,564,1294,616,1213,646],
 [773,677,802,655,820,684,790,705]]]
g['lawn']=[flat(digitize('center',p)) for p in [
 [1356,328,1516,274,1553,380,1393,433],
 [1001,463,1092,430,1130,552,1041,580]]]
# The large green parcel south of Xianghui Hall is an open lawn, not a grove.
garden=next(p for p in park if p.contains(s.Point(*pos(524,781,'center'))))
lawn=garden.buffer(-4, join_style='mitre').simplify(1.5)
g['lawn'].append(flat(lawn))
feature('center','复旦源',524,781,'运动园景','本部','相辉堂草坪 相辉堂前草坪 一源六馆 复旦源草坪 相草','相辉堂前草坪 · 西侧为博物馆三座展馆',lawn)
# Snap point symbols to the feature they describe where the source gives a
# clear outline. Open space and gate anchors are intentionally kept separate.
for n in ['光华楼前草坪','国旗坪']:
    p=poly(g['lawn'][int(n=='国旗坪')])
    records[n].update(outline=flat(p),x=round(p.centroid.x,1),y=round(p.centroid.y,1))
for n in ['曦园','燕园','望道园','复旦烈士雕塑纪念广场','宣言广场','北区食堂南池','南区水池']:
    r=records[n];pt=s.Point(r['x'],r['y'])
    ps=[p for p in park if p.area>250 and p.distance(pt)<10]
    if ps:r['outline']=flat(min(ps,key=lambda p:p.distance(pt)))
for p in records.values():
    if p.get('outline') or p['kind'] in ['运动园景','出入口']:continue
    q=s.Point(p['x'],p['y'])
    nearest=min(buildings,key=lambda a:a.distance(q))
    if nearest.distance(q)<6.5:p['outline']=flat(nearest)
for p in records.values():
    if not p.get('outline'): continue
    footprint=valid(p['outline'])
    pt=s.Point(p['x'],p['y'])
    if footprint.distance(pt)>3:
        from shapely.ops import nearest_points
        inner=footprint.buffer(-1.2)
        snap=nearest_points(pt,inner if not inner.is_empty else footprint)[1]
        p.update(x=round(snap.x,1),y=round(snap.y,1))
# Make the main block and the four teaching/office wings individually searchable.
# Reference proportions from the plan and the twin tower photograph.
hub=poly(records['光华楼']['outline'])
def gh(u,v,w,h):
    p=rotate(s.box(u,v,u+w,v+h),-19.25,origin=(0,0))
    return s.affinity.translate(p,xoff=981.3,yoff=262.1)
for n,(u,v,w,h),aka in [
  ('光华楼西主楼',(-34,-23,22,48),'光华西主楼 光西主 HGXZ'),('光华楼东主楼',(12,-23,22,48),'光华东主楼 光东主 HGDZ'),
  ('光华楼西辅楼',(-104,-25,32,51),'光华西辅楼 光西辅 HGXF'),('光华楼东辅楼',(56,-26,39,51),'光华东辅楼 光东辅 HGDF')]:
    p=gh(u,v,w,h).intersection(hub)
    records[n]=dict(name=n,x=round(p.centroid.x,1),y=round(p.centroid.y,1),kind='教学科研',zone='本部',outline=flat(max(parts(p),key=lambda q:q.area)),approx=True,aliases=aka+' '+n[3:])
# Preserve the surveyed tower footprints. Suppress duplicated OSM subparts
# underneath the explicit model so a second roof never covers the towers.
for n in ('光华楼东主楼','光华楼西主楼'):
    p=records[n]; mask=valid(p['outline'])
    best=max((q for q in buildings if 850<q.area<1500),key=lambda v:v.intersection(mask).area)
    if best.intersection(mask).area>600:p['outline']=flat(best)
buildings=[q for q in buildings if q.area>7800 or not q.intersects(hub) or q.intersection(hub).area < q.area*.95]
# Keep the strongest tie points. Do not infer residences from every numeral.
g['building']=[flat(p) for p in buildings]
g['buildingHoles']=[[flat(r) for r in p.interiors] for p in buildings]
g['buildingLevels']=[None]*len(buildings)
for n,floors in [('陈望道旧居',2),('谈家桢旧居',2),('苏步青旧居',2)]:
    r=records[n]
    if 'outline' in r and r['outline'] in g['building']:
        g['buildingLevels'][g['building'].index(r['outline'])]=floors
from handan.detail import buildings_and_halls,campus_gates,extend_roads,reconcile_buildings
buildings_and_halls(g,records,M,flat,poly,pos)
campus_gates(records)
reconcile_buildings(g,records,M,flat,poly,pos)
dump(wd/'plate.json',g)
regions=read(src/'regions.json')
streets=read(src/'roads.json')
# Covered passages beneath the Guanghua complex do not go over its roof.
from shapely.geometry import LineString
def cutpaths(value):
    result=[]
    for v in value.split('M')[1:]:
        l=LineString([tuple(map(float,a.split(','))) for a in v.split()])
        for part in s.get_parts(l.difference(hub.buffer(.4))):
            if part.geom_type=='LineString' and part.length>3:result.append('M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in part.coords))
    return ''.join(result)
streets['paths']=cutpaths(streets['paths'])
for road in streets['streets']:
    if road['name']=='光华大道':road['aliases']='光华大道 光华楼前路'
    if road['name']=='日月路':road['near']=['本部正门','主席像','邮局','望道园']
major='光华楼 第三教学楼 理科图书馆 逸夫楼 第二教学楼 第四教学楼 第一教学楼 第五教学楼 第六教学楼 旦苑 校医院 复旦大学站 正大体育馆 北区食堂 南区食堂 新闻学院教学楼 本部正门 相辉堂 复旦源 文科图书馆 化学楼 老校门 北区体育馆 光华楼前草坪 南区正门 学生活动中心 东区艺术馆 本部东门 北区南门 文科楼 燕园 南区游泳馆 子彬院 玖园 校史馆 奕住堂 相伯堂 简公堂 景莱堂 登辉环路 北区北门'.split()
streets=extend_roads(geo,g,streets,records,poly)
major+=['南区松花江路门','正大体育馆东门','新闻学院国定路400号门','经济学院西门','武川路门','国顺路门','五舍','十舍','一舍','二舍','三舍','四舍','六舍','七舍','八舍','九舍','国福路教师公寓','十二舍']
data=dict(places=list(records.values()),regions=regions,streets=streets['streets'],paths=streets['paths'],
    focus=dict(x=720,y=450,zoom=1),geo=dict(x=852,y=426,lon=121.4996,lat=31.3006,sx=103000,sy=120000),
    anchors=['光华楼','北区食堂','新闻学院教学楼','第六教学楼','正大体育馆'],major=[n for n in major if n in records])
dump(src/'atlas/handan.json',data)
print('Locations',len(records),'outlines',sum('outline' in p for p in records.values()),len(g['building']))
