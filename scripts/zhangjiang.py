"""Generate the Zhangjiang campus atlas and terrain inputs.
Run from plugin root with the Geofabrik Shanghai 2026-12-09 GPKG in
artifacts/geodata. See docs/zhangjiang.md for map provenance and assumptions.
"""
from pathlib import Path
from collections import defaultdict
import sqlite3,struct,math,json
import shapely as s
from shapely.affinity import affine_transform
from shapely.ops import split

root=Path(__file__).resolve().parents[1]
data=root/'artifacts/geodata'
out=data/'zhangjiang'
out.mkdir(parents=True,exist_ok=True)
target=root/'src/atlas/zhangjiang.json'
target.parent.mkdir(parents=True,exist_ok=True)
geo=dict(lon=121.5938,lat=31.1913,x=720,y=450,sx=95300,sy=110880)
view=s.box(-750,-710,2322,2106)
to_xy=(geo['sx'],0,0,-geo['sy'],geo['x']-geo['sx']*geo['lon'],geo['y']+geo['sy']*geo['lat'])
db=sqlite3.connect((data/'city.gpkg').as_uri()+'?mode=ro',uri=True)

def extract():
    for tab in ('pois_a','buildings_a','landuse_a','water_a','waterways','roads','traffic_a','transport','railways'):
        for fid,name,k,raw in db.execute(f'select osm_id,name,fclass,geom from gis_osm_{tab}_free'):
            f=(raw[3]>>1)&7
            if f:
                x0,x1,y0,y1=struct.unpack_from('<dddd',raw,8)
            else:
                x0,y0=struct.unpack_from('<dd',raw,13);x1,y1=x0,y0
            if x1<121.577 or x0>121.612 or y0>31.203 or y1<31.175:continue
            g=affine_transform(s.from_wkb(raw[8+[0,32,48,48,64][f]:]),to_xy)
            if not g.is_valid:g=s.make_valid(g)
            if view.intersects(g):yield tab,int(fid),name or '',k,g.intersection(view)

records=list(extract())
db.close()
osm={fid:g for _,fid,_,_,g in records}
assert '复旦大学（张江校区）' in [n for _,id,n,_,_ in records if id==333555885]
def parts(g,kind='Polygon'):
    if g.is_empty:return
    if g.geom_type==kind:
        yield g
    elif hasattr(g,'geoms'):
        for q in g.geoms:yield from parts(q,kind)
def xy(points):
    return list(zip(points[::2],points[1::2]))
def poly(*points):return s.Polygon(xy(points))
def ln(*points):return s.LineString(xy(points))
def largest(g):return max(parts(g),key=lambda a:a.area)
def coords(g):
    points=g.exterior.coords if g.geom_type=='Polygon' else g.coords
    return [round(v,1) for pt in points for v in pt]
def trace(line):
    return 'M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in line.coords)

# Hand-registered survey points on the 2024 campus plan. Map features in the
# two phases use separate affine transforms (see measured residuals in docs).
north_fit=(.379375835,-.000943627,.000356833,.379603228,406.458540,98.253475)
south_fit=(.376909859,-.000751612,-.004313815,.378375268,704.365272,443.847810)
def N(*points):return affine_transform(poly(*points),north_fit)
def S(*points):return affine_transform(poly(*points),south_fit)
def northline(*points):return affine_transform(ln(*points),north_fit)
def southline(*points):return affine_transform(ln(*points),south_fit)

# Exclude the Zhangheng carriageways, off-campus parcels to the south-east
# and neighboring buildings. The two teaching sites meet via an underpass.
north=poly(423,205,738,136,780,130,837,121,982,110,995,355,992,370,987,381,973,393,945,402,780,446,679,474,478,526,463,442)
south=poly(697,511,800,484,972,437,988,445,994,460,999,531,989,541,994,626,987,637,832,680,840,719,781,738)
campus=north.union(south)
# Subdivide by the river and the main corridors for the schematic inset.
west_div=ln(533,91,549,165,566,201,594,219,621,232,626,269,641,291,666,314,673,344,662,394,672,465,695,540)
west,east=sorted(split(north,west_div).geoms,key=lambda a:a.centroid.x)
teaching,innovation=sorted(split(east,ln(575,300,651,275,737,250,809,231,895,209,984,186,1010,180)).geoms,key=lambda a:a.centroid.y)
s_west,s_east=sorted(split(south,ln(853,447,865,500,880,559,914,684)).geoms,key=lambda a:a.centroid.x)
zones={'一期西区':west,'一期教学区':teaching,'一期创新区':innovation,'二期西区':s_west,'二期东区':s_east}
def zone(point):return min(zones,key=lambda z:zones[z].distance(point))
def region(p):return [' '.join(str(v) for v in coords(p))]
regions={n:region(p) for n,p in zones.items()}
plate={k:[] for k in ['academy','building','buildingLevels','trees','lawn','water','sport','blocks','minor','road','boulevard','path','stream','rail','plaza','pitches']}
plate['academy']=[coords(north),coords(south)]
def add(layer,g,min_area=.3):
    for piece in parts(g):
        if piece.area>=min_area:plate[layer].append(coords(piece))
def stroke(layer,g):
    for piece in parts(g,'LineString'):
        if piece.length>=1:plate[layer].append(coords(piece))
def roof(g,storeys=None):
    if not g.is_valid:g=s.make_valid(g)
    for q in parts(g):
        if q.area<3:continue
        plate['building'].append(coords(q));plate['buildingLevels'].append(storeys)
def streetside(classification):
    if classification in ('motorway','trunk','primary'):return 'boulevard'
    if classification in ('secondary','tertiary'):return 'road'
    if classification in ('minor','residential','unclassified','service','living_street'):return 'minor'
    if classification in ('pedestrian','track','footway','cycleway','path','steps'):return 'path'
for tab,fid,name,k,g in records:
    if tab=='buildings_a' and not g.intersects(campus):roof(g)
    if tab=='roads' and streetside(k) and not (k in ('service','footway') and g.intersects(campus)):
        stroke(streetside(k),g)
    if tab=='railways' and k in ('rail','subway','light_rail'):stroke('rail',g)
    if tab=='water_a':add('water',g)
    if tab=='waterways' and fid!=89024703 and k in ('river','canal','stream'):stroke('stream',g)
    if tab=='landuse_a' and not g.intersects(campus):
        if k in ('grass','park','forest','meadow','scrub','recreation_ground'):add('trees',g)
        elif k in ('commercial','residential','industrial','retail'):add('blocks',g)
    if tab=='pois_a' and k in ('track','pitch','stadium') and not g.intersects(campus):add('sport',g)

# The wider curve of the Sanxing River is delineated by its two banks on
# the campus plan. Extend the two ends along the OSM center line outside.
river=N(363,-125,414,-125,412,169,425,214,455,241,502,279,553,300,581,328,598,361,605,404,601,435,618,462,663,491,701,511,736,552,753,609,744,673,717,728,698,772,689,808,697,858,717,906,724,946,718,992,753,1080,700,1096,664,1004,671,953,656,895,639,842,641,794,660,733,663,681,658,627,630,572,590,525,551,493,541,455,552,393,541,359,518,332,479,321,428,300,391,286,367,259,351,236,361,186)
# Taper both banks to the exterior river rather than creating a second line.
river=river.intersection(s.box(0,162,1600,510)).difference(
    s.union_all([osm[333243630],osm[333243635]]).buffer(1.5))
north_outer=ln(384,-272,445,-127,462,-81,477,-63,513,-59,532,-48,534,-38,533,-17,541,31,540,72,554,120,543,146,551,172)
south_outer=ln(673,494,699,562,723,628,747,695,769,757,793,817,815,874)
add('water',s.union_all([river,north_outer.buffer(9),south_outer.buffer(9)]))

# The campus map gives a continuous four-sided Riyue loop, plus 3
# crossings of the Sanxing. Keep bridge decks contiguous with their roads.
loopN=ln(536,220,562,213,590,204,626,194,696,174,730,165,785.5,151,808,145,870,129,879,129,885,132,888,136)
loopW=ln(536,220,558,302,587,411)
loopS=ln(587,411,650.5,393.5,679.6,385.1,704,378,754,366,764,363,798,353,858,333,903,322,929,315)
loopE=ln(888,136,902,204,906,230,921,287,929,315)
cross=ln(558,302,610,288,651,275,737,250,809,231,831,225,852,219)
access=ln(463,442,587,411)
front=ln(754,366,770,422,780,439,781,419,764,363)
connection=ln(780,439,790,471,795,496,797,502)
eastway=ln(880,559,882,568,910,561,966,547,997,538)
southpath=ln(865,500,880,559,824,574,742,598,729,592,709,525,797,502,801,516,865,500)
spine=ln(865,500,935,480,941,483,945,487,963,555,984,629,976,637,908,656,882,568)
named=[
    ('日月环路（北）',loopN,'日月环路北 日月环路北段 二号桥',False),
    ('日月环路（东）',loopE,'日月环路东 日月环路东段',False),
    ('日月环路（南）',loopS,'日月环路南 日月环路南段 一号桥',False),
    ('日月环路（西）',loopW,'日月环路西 日月环路西段',False),
    ('三号桥至微电子楼通道',cross,'三号桥通道',True),
    ('二号门至环路通道',access,'西门通道',True),
    ('张衡路地下通道',connection,'一号门至五号门 一二期地下通道 张衡路地道',False),
    ('四号门至化学南楼通道',eastway,'东门通道',True),
]
for _,g,_,_ in named:stroke('minor',g)
for g in [southpath,spine,front,osm[333554701],osm[333554698],ln(780,439,765,441,760,445,757,452,762,478),ln(780,439,808,435,814,444,818,462)]:
    stroke('minor',g)
paths=[]
for fid in (333554696,333554702,333554703,333554704,333554705,334161273,334161274,575314268,579904058):
    paths.append(osm[fid])
paths.extend([
  northline(164,865,78,444,80,402,321,333,346,352,367,402),
  northline(331,330,385,568,460,799,455,822,190,901),
  northline(293,885,354,1060),northline(453,845,492,1018),
  northline(486,820,511,839),northline(492,837,818,760),
  northline(780,252,999,192,1009,166,1238,111),
  northline(882,454,944,440,988,594,864,630,806,492,882,454),
  northline(996,449,1010,437,1043,572,990,593,1034,750),
  northline(834,475,890,689),northline(896,453,922,533,940,567,981,580),
  northline(1061,450,1116,435,1121,427,1156,419),
  northline(1289,582,1331,559,1442,529,1457,554,1494,608,1499,664,1459,713),
  northline(1242,227,1400,182,1425,188,1430,222),
  northline(1455,100,1459,208,1435,229,1311,262),
  northline(153,353,371,300,382,257,408,255),
  southline(30,222,28,200,41,185,250,131,328,146,451,110,477,93,637,67,658,125,713,255),
  southline(460,141,481,82),southline(524,160,555,252),
  southline(510,367,489,346,456,331),southline(692,312,711,395,725,501),
  southline(287,632,493,577,528,555),southline(270,550,404,508,436,509,447,530),
  southline(591,270,638,252,654,256,674,277),
  ln(759,596,823,574,865,562),ln(771,625,821,610,862,598),ln(778,670,823,658,858,650,906,639),
  ln(825,658,839,700,835,714,810,719,789,725,780,707,797,701,821,695),
  ln(876,352,882,363,888,368,913,359),ln(790,279,812,270,835,261),
])

# Reconstruct dormitory slabs and links at the former athletics field, not
# the outdated OSM track. Do not assign unknown room numbers to a slab.
slabs=[
 N(91,409,256,363,270,408,104,456),
 N(145,531,313,484,326,530,158,578),
 N(164,677,317,629,331,674,177,723),
 N(222,788,385,747,397,795,235,842)]
links=[
 N(103,456,159,441,181,522,146,531,158,578,147,583,170,675,164,677,178,723,209,714,229,788,222,788,235,842,185,855),
 N(256,363,279,357,314,483,276,494,248,416,270,408),
 N(314,483,344,516,369,622,386,747,353,756,331,674,317,629,340,623,317,533,326,530)]
for g in slabs:roof(g,18)
for g in links:roof(g)
# Open the courtyards that were filled in the OSM geometry. Retain true
# outer hit shapes, but split the rendered roofs away from the atria.
def quad(g,court):
    b=court.centroid
    foot=g.difference(court)
    for q in split(foot,ln(b.x-100,b.y+27,b.x+100,b.y-27)).geoms:
        roof(q)
    add('lawn',court)
quad(osm[332816085],N(881,261,968,235,990,320,906,344))
quad(osm[332816081],N(1121,194,1205,171,1228,254,1143,278))
quad(osm[332815769],N(1178,409,1264,386,1289,469,1205,493))
quad(osm[308348694],N(679,321,750,298,774,381,702,399))
# Precise footprint of the two large podiums, with separately extruded towers.
b1=N(1314,282,1442,248,1459,520,1432,530,1433,524,1387,544,1378,500,1366,502)
b2=N(727,824,756,814,739,777,864,737,861,728,902,727,909,798,929,874,759,927)
b3=S(29,221,205,173,245,314,264,310,271,331,87,383,62,281,48,286)
for podium,tower,count in [(b1,N(1316,284,1442,248,1457,473,1367,501),10),
  (b2,N(741,780,883,743,905,857,779,891),16),(b3,S(54,269,197,230,229,344,87,383),16)]:
    roof(podium)
    roof(podium.intersection(tower),count)
for t,i,n,k,g in records:
    if t!='buildings_a' or not g.intersects(campus):continue
    if i in [333286656,1423515320,1423515321,332816085,332816081,332815769,308348694]:continue
    if not n:continue
    roof(g)
# Latest plan names the old OSM sports hall as the multiscale institute.
roof(osm[333090261])
roof(N(1430,597,1499,575,1501,654,1475,661,1481,689,1459,694))
brain=N(1075,677,1394,589,1405,618,1331,638,1346,701,1245,725,1222,662,1088,714)
roof(brain)
roof(s.Point(881,352).buffer(13,quad_segs=12))
roof(N(1453,147,1470,146,1471,212,1455,213))
# Court markings, garden quadrants, riverbank trees, gate plazas.
def court(g,kind):
    add('sport',g)
    plate['pitches'].append(dict(kind=kind,outline=coords(g)))
for i in range(4):
    x,y=510.4+i*15.9,442.3-i*4.1
    court(poly(x+.7,y+.6,x+15.2,y-3.2,x+23.4,y+28,x+8.9,y+31.8),'basketball')
for p in [
  (520,477,531,474,536,493,525,496),
  (535,473,546,470,551,489,540,492),
  (555,470,578,464,581,475,558,481)]:
    court(poly(*p),'tennis')
hard=[
    N(780,448,1019,379,1086,630,861,690), N(442,550,465,533,564,502,601,504,615,542,455,593),
    N(1038,382,1116,359,1171,546,1124,610,1089,626),N(642,482,741,452,798,694,700,720),
    S(265,172,373,140,453,312,309,353),S(523,420,675,370,723,507,557,557)]
for lawn in hard:add('lawn',lawn.difference(river))
for plaza in [
 N(969,890,892,661,925,651,991,879), N(470,818,614,770,626,826,477,868),
 N(152,586,309,542,333,624,171,667), N(1246,560,1319,534,1335,568,1249,594),
 N(792,497,875,468,897,413,834,424), N(911,490,941,482,953,536,911,543),
 N(459,543,476,610,502,703,460,716,417,551),
 S(285,244,326,230,340,272,298,285), S(201,401,315,362,331,415,237,438),
 S(282,533,440,500,452,531,292,581),S(324,406,347,454,360,448,341,398)
]:add('plaza',plaza)
for t,i,n,k,g in records:
    if t=='traffic_a' and k=='parking' and g.intersects(campus) and i!=334161281 and g.area>65:
        add('plaza',g)
for grove in [
    N(418,300,513,312,545,347,542,406,518,438,511,367,454,365),
    N(427,561,447,633,466,699,487,755,479,797,650,747,660,715,532,752),
    N(648,479,706,532,763,585,782,682,747,716,783,709,791,637,765,531,740,475),
    N(81,476,106,489,127,709,177,858,160,872,131,777),
    N(34,370,405,278,434,272,392,292,52,386),
    N(740,194,913,141,894,91,841,134,728,154),
    N(1223,70,1456,44,1456,29,1245,53),
    S(321,603,467,559,450,575,331,616),
    S(112,453,151,510,191,616,240,629,175,439),
    S(584,408,643,389,678,408,621,473),
    S(759,367,773,473,731,514,730,382),
    S(85,162,225,129,222,141,148,160),
]:
    add('trees',s.make_valid(grove).intersection(campus))
# Thin courtyards and paths avoid overlapping the building mass.
structures=s.union_all([s.make_valid(s.Polygon(xy(p))) for p in plate['building'] if 375< p[0] <1050 and 80<p[1]<770])
walkways=[]
for path in paths:
    for l in parts(path.difference(structures.buffer(.3)),'LineString'):
        if l.length>6:
            stroke('path',l);walkways.append(l)
# Clip paved aprons and tree strips along the outer faces of buildings.
for key in ['lawn','trees','plaza']:
    shapes=plate[key]
    plate[key]=[]
    for arr in shapes:
        g=s.Polygon(xy(arr))
        if not g.intersects(campus):
            plate[key].append(arr)
            continue
        for closed in parts(s.make_valid(g).difference(structures.buffer(.35))):
            if closed.area<3:continue
            for piece in parts(s.set_precision(closed,.1)):
                if piece.area>3:add(key,piece)
for p in [loopN,loopS,loopE,loopW,cross,front,southpath,spine]:
    for line in parts(p.offset_curve(7).buffer(1.8).intersection(campus).difference(structures.buffer(1)).difference(river),'Polygon'):
        if line.area>18:add('trees',line)
for line in [front,southpath,spine,osm[333554701],osm[333554698]]:
    walkways.append(line)

places=[]
study,service,venue,sport,gate,dorm='教学科研','生活服务','场馆文化','运动园景','出入口','宿舍'
def place(label,anchor,kind=study,alias='',address='',approx=False):
    shape=anchor if hasattr(anchor,'geom_type') else osm[anchor] if isinstance(anchor,int) else None
    if shape is None:
        p=s.Point(*anchor);approx=True
    elif shape.geom_type=='Point':p=shape
    else:p=shape.centroid if shape.contains(shape.centroid) else shape.representative_point()
    point=dict(name='张江'+label,label=label,kind=kind,zone=zone(p),x=round(p.x,1),y=round(p.y,1))
    if label.startswith('张衡路金科路站'):
        point['name']='张江校区'+label
        alias+=' '+label
    if alias:point['aliases']=alias
    if address:point['address']=address
    if approx:point['approx']=True
    if shape is not None and shape.geom_type=='Polygon':point['outline']=coords(shape)
    places.append(point)
    return point
place('第二教学楼',332816085,study,'张江二教 张江2教 张江二教学楼 张江2号教学楼 Z2 Z2104 Z2204 Z2304','一期 · Z2')
place('计算机楼',308348694,study,'张江计算机学院 张江计算机大楼 张江计楼')
place('图书馆',(651,219),venue,'张江馆 张江校区图书馆 张江图书馆101 张江读者服务中心 张江开架书库','计算机楼一层西侧 101 室')
place('软件楼',332816081,study,'张江软件学院 张江软件大楼 张江密集仓储书库')
place('信息机房',333554687,study,'张江计算机机房')
place('微分析楼',333089064,study,'张江微分析中心 张江国家微电子材料与元器件微分析中心')
place('微电子楼',332815769,study,'张江微电子学院 张江微电楼 张江微电子大楼')
place('微电子院办',332816088,study,'张江微电子学院院办')
place('一号科研楼',b1,study,'张江1号科研楼 张江科研一号楼 张江微纳电子与量子科技融合创新大楼 张江复旦国际创新中心一号科研楼','一期 · 微纳电子与量子科技融合创新大楼',True)
place('二号科研楼',b2,study,'张江2号科研楼 张江科研二号楼 张江生物与医学科技融合创新大楼 张江复旦国际创新中心二号科研楼 张江申城物业','一期 · 生物与医学科技融合创新大楼',True)
place('三号科研楼',b3,study,'张江3号科研楼 张江科研三号楼 张江复旦国际创新中心三号科研楼 张江信息办 张江资产处 张江总务处 张江财务办公室','二期 · 总务及资产服务 317 室',True)
place('行政楼',333090259,study,'张江人类表型组研究院 张江行政大楼 张江报告厅')
place('国际脑影像中心',brain,study,'张江脑影像中心 张江国际脑影像中心设备平台','一期 · 行政楼北侧',True)
place('类脑研究院',333243630,study,'张江类脑智能科学与技术研究院 张江类脑院 张江原图书馆')
place('复杂体系多尺度研究院',333090261,study,'张江复杂体系多尺度研究院 张江多尺度研究院 张江原体育馆','一期 · 西南角',True)
place('学生餐厅',333090260,service,'张江食堂 张江餐厅 张江校区食堂 张江学生食堂 张江学生活动中心','一期 · 学生活动中心')
place('图书馆自习空间',(632,446),venue,'张江自习室 张江阅览室','学生餐厅二楼')
place('保障楼',333243635,service,'张江保卫处 张江锦炜物业 张江保健室 张江保建室','一期 · 保健室 103 室')
place('后勤楼',333243634,service,'张江后勤')
place('专家楼',333243633,service,'张江物资仓库')
place('生活组团',s.convex_hull(s.union_all(slabs)),dorm,'张江生活组团 张江学生公寓 张江宿舍 张江学生事务服务大厅 '+' '.join('张江'+s+str(i)+'号楼' for s in ('生活组团','宿舍','学生公寓','') for i in range(1,5)),'一期 · 学生公寓 1–4 号楼，学生事务服务大厅在 2 号楼 116 室',True)
place('学生事务服务大厅',(535,327),service,'张江学生生活园区服务大厅 张江宿管','生活组团 2 号楼 116 室（仅定位至组团附近）')
place('篮球场',333090262,sport,'张江篮球')
place('网球场',333554686,sport,'张江网球')
place('中心草坪',(780,306),sport,'张江大草坪 张江中央草坪','一期 · 第二教学楼以南，示意位置')
place('三星河',(669,342),sport,'张江河 三星河','跨越一、二期的水系')
for label,x,y,alias in [('一号桥',665,390,'张江1号桥'),('二号桥',566,211,'张江2号桥'),('三号桥',632,281,'张江3号桥 张江彩虹桥')]:
    place(label,(x,y),sport,alias,'一期 · 三星河')
place('化学北楼',333555894,study,'张江化北 张江实验北楼')
place('化学南楼',333555895,study,'张江化南 张江实验南楼')
place('动物实验楼',333555896,study,'张江动物实验中心')
place('特种化学实验室',333555891,study,'张江特化实验室')
place('教学实验楼',333555889,study,'张江药学院教学实验楼 张江药学院教学楼 张江药学教学楼 张江药学教学实验楼')
place('药学科研楼',333244155,study,'张江药学院科研楼 张江药学院 张江药学楼 张江药学院报告厅')
place('青年教师公寓',333555888,dorm,'张江青教公寓 张江青年公寓')
place('1号门',(780,439),gate,'张江一号门 张江南门 张江校区南门 张江正门 张江一期南门 张衡路825号','一期 · 张衡路825号')
place('2号门',(463,442),gate,'张江二号门 张江西门 张江校区西门 张江华佗路门','一期 · 华佗路')
place('3号门',(779,130),gate,'张江三号门 张江北门 张江校区北门 张江蔡伦路门 蔡伦路1159号','一期 · 蔡伦路1159号')
place('4号门',(992,532),gate,'张江四号门 张江东门 张江二期东门 张江金科路门','二期 · 金科路')
place('5号门',(794,486),gate,'张江五号门 张江西北门 张江二期西北门 张江药学院西北门 张衡路826号','二期 · 张衡路826号')
place('一期校车站',(893,310),service,'张江校车站 张江一期班车站 张江班车站 张江一期校车站','一期 · 微电子楼南侧')
place('二期校车站',(906,562),service,'张江二期班车站 张江药学院校车站','二期 · 化学南楼南侧')
place('一期地下通道口',(773,411),gate,'张江地道北口 张江地下通道北口','1号门附近')
place('二期地下通道口',(812,516),gate,'张江地道南口 张江地下通道南口','5号门附近')
for label,fid,alias in [
 ('蔡伦路华佗路站',9926718795,'张江北门公交站'),('华佗路张衡路站',9926679907,'张江西门公交站'),
 ('金科路张衡路站',11303735204,'张江金科路公交站'),('张衡路金科路站（北侧）',10017615424,'张江张衡路金科路北站'),
 ('张衡路金科路站（南侧）',10017615425,'张江张衡路金科路南站')]:
    place(label,fid,service,alias,'校外公交站点')
for label,pt in [('生活组团西侧停车点',(442,286)),('二期东侧停车点',(964,527)),('教学实验楼东侧停车点',(978,582)),('三号科研楼南侧停车点',(767,590))]:
    place(label,pt,service,'张江停车场','校内停车位置示意')

streets=[]
for label,line,alias,approx in named:
    pos=[]
    for frac in (.5,.36,.64,.21,.79,.1,.9,.28,.72,.43,.57):
        m=line.length*frac
        p=line.interpolate(m)
        a,b=line.interpolate(max(0,m-15)).coords[0]
        c,e=line.interpolate(min(line.length,m+15)).coords[0]
        pos.append([round(p.x,1),round(p.y,1),round((math.degrees(math.atan2(e-b,c-a))+90)%180-90,1)])
    near=sorted((line.distance(s.Point(p['x'],p['y'])),p['name']) for p in places if p['kind'] not in [gate] and not p['label'].endswith('站点') and '停车点' not in p['label'])
    row=dict(name='张江'+label,label=label,aliases=alias,x=pos[0][0],y=pos[0][1],zone=zone(line.interpolate(.5,normalized=True)),kind='校内道路',line=trace(line),bounds=[round(v,1)for v in line.bounds],near=[n for d,n in near if d<85][:5],placements=pos,level=0 if line.length>310 else 1 if line.length>135 else 2)
    if label=='张衡路地下通道':row['name']='张江校区地下通道';row['aliases']+=' 张衡路地下通道 张江地下通道'
    if approx:row.update(approx=True,address='示意通道，按两端地标标记')
    if label=='张衡路地下通道':row['zone']='一期与二期';row['address']='连接 1 号门与 5 号门附近，仅示意地道走向';row['approx']=True
    streets.append(row)
major=['第二教学楼','图书馆','学生餐厅','三号科研楼','生活组团','药学科研楼','一号科研楼','1号门','3号门','二号科研楼','微电子楼','软件楼','5号门','2号门','行政楼','4号门','化学南楼','教学实验楼','计算机楼','一期校车站','二期校车站','类脑研究院','微分析楼','复杂体系多尺度研究院','网球场','保障楼','青年教师公寓','三号桥','化学北楼','国际脑影像中心','篮球场']
anchor=['生活组团','第二教学楼','二号科研楼','三号科研楼','教学实验楼']
atlas=dict(geo=geo,places=places,streets=streets,paths=''.join(trace(l) for l in walkways),regions=regions,focus=dict(x=706,y=414,zoom=1.10),anchors=['张江'+a for a in anchor],major=['张江'+n for n in major])
def test():
    assert len(set(p['name'] for p in places+streets))==len(places)+len(streets)
    assert len(plate['building'])==len(plate['buildingLevels'])
    assert all(row['name'].startswith('张江') for row in places+streets)
    names={p['name']:p for p in places}
    assert all(n in names for n in atlas['major'])
    for area,name in zip(regions,atlas['anchors']):
        assert names[name]['zone']==area,(area,name,names[name]['zone'])
    assert all(p['near'] and all(n in names for n in p['near']) for p in streets)
    for p in places+streets:
        assert view.contains(s.Point(p['x'],p['y']))
        if p.get('outline'):
            border=s.Polygon(xy(p['outline']))
            assert border.is_valid and border.buffer(.3).covers(s.Point(p['x'],p['y'])),p['name']
    for layer in ['academy','building','plaza','trees','lawn','sport','water','blocks']:
        assert all(len(p)>=8 and len(p)%2==0 and s.Polygon(xy(p)).is_valid for p in plate[layer]),layer
    assert all(g.intersection(structures).length<.1 for _,g,_,_ in named)
    assert all(q['near'] for q in streets)
    assert abs(s.union_all(list(zones.values())).area-campus.area)<1e-4
    print(f'{len(places)} points ({sum("outline" in p for p in places)} outlines), {len(streets)} named/descriptive roads, {len(walkways)} paths')
    print('Areas:',[(z,sum(p['zone']==z for p in places)) for z in zones])
    print('Plate:',[(k,len(v)) for k,v in plate.items()])
    print('Estimated campus area:',round(campus.area))
test()
def save(file,obj):
    file.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf8')
save(out/'plate.json',plate)
save(target,atlas)
