"""Curate OSM records by campus polygon; retain subdistrict in numbered building names.
Indices correspond to the Shanghai 2026-12-09 extract only. Extra labels are
approximate cartographic points read against Fudan's 2026-06-05 campus plan.
"""
from pathlib import Path
import json, shapely as s, re
data=Path('artifacts/geodata')
plate=json.loads((data/'plate.json').read_text())
raw=json.loads((data/'raw.json').read_text(encoding='utf8'))
blocks=[s.Polygon(list(zip(a[::2],a[1::2]))) for a in plate['academy']]
assert len(blocks)==17 and blocks[4].contains(s.Point(981,262)) and blocks[5].contains(s.Point(431,1221))
polys=[(p,d) for d in plate['building'] if len(d)>=8 for p in [s.Polygon(list(zip(d[::2],d[1::2])))]]
records={}
names={'复旦大学理科图书馆':'理科图书馆','旦苑餐厅（本部食堂）':'旦苑','北区食堂（科文时光中心）':'北区食堂','复旦南区食堂':'南区食堂','Fudan Foreign Student Dormitory':'留学生公寓','亚洲青年交流中心（青书馆）':'青书馆','博物馆（相伯堂）100#':'相伯堂','博物馆（简公堂）200#':'简公堂','博物馆（景莱堂）300#':'景莱堂','校友馆（奕住堂） 700#':'奕住堂','复旦大学北区学生公寓北门':'北区北门','复旦大学北区学生公寓南门':'北区南门','东区艺术馆（杨泳曼楼）':'东区艺术馆','复旦第四宿舍':'第四宿舍','南区学生活动中心28#':'南区学生活动中心28号楼','南区学生活动中心29#':'南区学生活动中心29号楼','邯郸路足球场':'本部田径场'}
aliases={'光华楼':'光华 光楼 光华东 光华西 东辅楼 西辅楼 东主楼 西主楼 光东 光西 光华楼东辅楼 光华楼西辅楼 HGD HGX HGDZ HGDX','旦苑':'旦苑餐厅 本部食堂','光华楼前草坪':'光草','理科图书馆':'理图 理科馆 理科图','文科图书馆':'文图 文科馆 文科图','校医院':'复旦大学医院 医务室','正大体育馆':'正体','恒隆物理楼':'物理楼','北区食堂':'北食 科文时光中心','南区食堂':'南食','复旦大学站':'轨交 地铁 18号线','本部正门':'正门 邯郸路220号 复旦大学正门','本部东门':'国定路校门 东门','南区正门':'国权路校门 南区大门','本部田径场':'本部操场 足球场','南区田径场':'南操 南区操场','南区游泳馆':'游泳馆'}
for i,x in enumerate('一二三四五六',1):aliases['第'+x+'教学楼']=x+'教 '+str(i)+'教 H'+str(i)
def add(n,x,y,z,kind='',original='',approx=False):
 if n=='游泳馆':n='南区游泳馆'
 if n in records:return
 if not kind:
    kind='教学科研' if re.search('教学|学院|研究|实验|学楼|逸夫|光华楼$|文科楼|计算|生物|物理|材料|微电子|遗传|电光源|外文|智库|李达三|光学|科学楼|学术',n) else '生活服务'
    if re.search('食堂|酒店|服务|浴室|医院|中心$|宾馆|学生|餐厅|招待|书局|旦苑|邮局',n) and '研究' not in n and n!='计算中心':kind='生活服务'
    if re.search('图书馆|档案馆|科技成果馆|史馆|剧场|艺术馆|校友馆|相辉堂$|简公堂|景莱堂|相伯堂|奕住堂|青书馆|博物馆',n):kind='场馆文化'
    if re.search('体育|运动|游泳|草坪|田径|球场|广场|园$|坪$|主席像|步道',n):kind='运动园景'
    if re.search('宿舍|公寓|号楼$',n) and '活动中心' not in n:kind='宿舍'
    if n.endswith('门') or n.endswith('站') and '服务' not in n:kind='出入口'
 a=aliases.get(n,'')
 if original and n!=original and not original.endswith('#'):a+=' '+original
 r=dict(name=n,x=x,y=y,zone=z,kind=kind)
 if a:r['aliases']=a.strip()
 if approx:r['approx']=True
 if kind not in ('出入口','运动园景'):
    p=s.Point(x,y)
    close=[(g.centroid.distance(p),arr) for g,arr in polys if g.contains(p) or g.centroid.distance(p)<2.5]
    if close:r['outline']=min(close)[1]
 records[n]=r
for name,x,y,k,t in sorted(raw,key=lambda v:v[4]!='buildings_a'):
 name=name.replace('\u200c','')
 i=next((i for i,a in enumerate(blocks) if i>=4 and a.contains(s.Point(x,y))),None)
 if i is None:continue
 z='北区' if i==4 and x<343 and y<363 else '本部' if i==4 else '南区' if i==5 else '东区' if i in (14,15) else '邯郸路以南'
 if t=='buildings_a':
    if re.match(r'^\d+#$',name):
        number=int(name[:-1])
        if z=='南区' and x>605 and y<1160:z='南区二期'
        if z=='南区' and number==38 and x<540:number=39
        n=z+str(number)+'号楼'
        if z=='本部' and number in (1,2,3,6,7):aliases[n]='复旦书院'+str(number)+'号楼'
        add(n,x,y,z,'宿舍' if z!='本部' else '生活服务');continue
 elif t=='pois_a' and k not in ['park','library','sports_hall','pitch']:continue
 elif t=='transport' and k=='railway_station':name+='站'
 elif t=='pois' and (k in ['museum','theatre'] or name in names or name=='主席像'):pass
 elif t=='landuse_a' and k=='grass':pass
 elif t not in ('pois_a',):continue
 if name=='复旦大学' or k=='university':continue
 add(names.get(name,name),x,y,z,original=name)
for n,x,y,z,k in [
 ('本部正门',830,654,'本部','出入口'),('国顺路门',965,609,'本部','出入口'),('国权路门',667,718,'本部','出入口'),
 ('本部东门',1148,126,'本部','出入口'),('东二门',1129,90,'本部','出入口'),
 ('南区正门',793,1419,'南区','出入口'),('南区松花江路门',480,1390,'南区','出入口'),
 ('南区田径场',754,1298,'南区','运动园景'),('本部篮球场',1085,538,'本部','运动园景'),
 ('本部漫步道',480,311,'本部','运动园景'),
 ('复旦大学站',417,707,'本部','出入口'),('元·创中心',931,174,'本部','教学科研')]:
 add(n,x,y,z,k,approx=True)
print(len(records),[(k,len([p for p in records.values() if p['zone']==k])) for k in sorted(set(v['zone'] for v in records.values()))])
print(' '.join(n for n in records if not re.search('号楼$',n)))
a=plate['academy'][4]
cut=a.index(343.8)
outline=lambda d:' '.join(str(round(v)) for v in d)
areas={'本部':[outline(a[8:cut+2])],'北区':[outline(a[cut:]+a[:10])],'东区':[outline(plate['academy'][i]) for i in (14,15)],'邯郸路以南':[outline(plate['academy'][i]) for i in [6,7,8,9,10,11,12,13,16]],'南区':[outline(plate['academy'][5])]}
Path('src/regions.json').write_text(json.dumps(areas,ensure_ascii=False),encoding='utf8')
Path('src/places.json').write_text(json.dumps(list(records.values()),ensure_ascii=False,separators=(',',':')),encoding='utf8')
