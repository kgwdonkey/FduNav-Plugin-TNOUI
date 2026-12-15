"""Compound and heritage geometry, keyed to the June 2026 plan.
The staff housing reference frame starts at page (1030,635), at 2.45x.
Use the centroid of each individually modelled building within the measured
compound. The selection is the set of roofs, never the campus polygon itself.
"""
import math
import shapely as s
import numpy as np

def buildings_and_halls(g,records,alignment,flat,poly,pos):
    def xy(x,y):return alignment@[1030+x/2.45,635+y/2.45,1]
    def area(values):return s.Polygon([xy(x,y)for x,y in zip(values[::2],values[1::2])])
    def add(structure,floors):
        assert structure.is_valid and structure.area>30
        g['building'].append(flat(structure))
        g['buildingLevels'].append(floors)
        g['buildingHoles'].append([])
        return len(g['building'])-1
    # Small houses in Jiuyuan were too small for the earlier colour threshold.
    old=[]
    for name,rect in [
        ('谈家桢旧居',[596,194,592,184,623,172,627,183]),
        ('苏步青旧居',[611,224,641,211,647,223,617,236]),
        ('陈望道旧居',[651,295,676,284,682,301,658,311])]:
        p=area(rect)
        old.append(add(p,2))
        records[name].update(outline=flat(p),x=round(p.centroid.x,1),y=round(p.centroid.y,1))
    for rect in [
        [562,759,609,708,622,721,576,772],
        [686,792,709,758,723,767,702,802],
        [800,813,823,823,811,856,789,847],
        [814,869,831,852,843,862,826,884],
        [854,870,870,856,882,865,869,887],
        [809,900,823,877,839,884,826,908],
        [844,916,861,894,874,903,862,925]]:
        p=area(rect)
        if all(poly(a).intersection(p).area<1 for a in g['building'] if len(a)>5):add(p,3)
    units=[poly(a)for a in g['building']]
    g['housing']=[]
    g['heritage']={}
    def group(name,members,hint,keys,anchor=None,kind='宿舍'):
        where=records.get(name,{}).get('zone','邯郸路以南')
        assert members, name
        pts=[units[i] for i in members]
        center=s.union_all(pts).centroid
        main=min(pts,key=lambda p:p.distance(center))
        loc=main.representative_point() if anchor is None else s.Point(*anchor)
        records[name]=dict(name=name,kind=kind,zone=where,x=round(loc.x,1),y=round(loc.y,1),
                           address=hint,aliases=keys,approx=True,outline=flat(main),
                           members=[flat(p)for p in pts])
        if kind=='宿舍':
            g['housing']+=members
            for i in members:
                if not g['buildingLevels'][i]:g['buildingLevels'][i]=5 if units[i].area>=265 else 3
        return records[name]
    # Sunken gardens, markets, primary schools, restaurants and the guesthouse
    # are excluded even when they share the same city block.
    groups=[
        ('一', [463,968,565,856,680,928,834,996,752,1122,480,1017]),
        ('二', [567,829,678,715,922,821,850,953,687,885]),
        ('三', [355,842,483,771,531,832,405,946]),
        ('四', [64,943,145,904,207,1045,114,1091]),
        ('五', [427,607,573,528,665,706,555,804]),
        ('六', [212,638,369,550,479,763,349,840]),
        ('七', [65,684,210,623,350,888,219,921,157,773,99,780]),
        ('八', [277,314,416,243,461,337,323,401]),
        ('九', [432,164,551,127,632,378,549,420]),
        ('十', [566,434,741,359,836,562,695,668]),
        ('国福路教师公寓',[709,223,855,153,904,248,742,310]),
        ('十二',[808,393,940,349,994,425,851,505])]
    assigned=set()
    for i,(key,corners) in enumerate(groups,1):
        name=key+'舍' if i!=11 else key
        mask=area(corners)
        indices=[j for j,p in enumerate(units)if mask.contains(p.centroid) and p.area>75 and j not in old]
        # The two long housing blocks are distinct from the guesthouse to their south.
        if i==8:indices=[j for j in indices if units[j].area>750 and units[j].centroid.y<850]
        assert not assigned.intersection(indices),(name,assigned.intersection(indices))
        assigned.update(indices)
        keys=f'第{key}宿舍 第{key}教师宿舍 {i}舍 教职工宿舍 教师宿舍 教工宿舍'
        if i==11:keys='十一舍 第十一宿舍 11舍 国福路教工公寓 教职工宿舍 教工宿舍'
        if i==9:keys+=' 九舍住宅 国顺路650弄'
        rec=group(name,indices,'教职工住宅 · 按校图标示同组楼体',keys)
        if i==11:rec.update(label='十一舍',address='国福路教师公寓 · 十一舍')
        print(name,len(indices),indices)
    assert len(records['五舍']['members'])==11 and len(records['十舍']['members'])==10
    group('玖园',old,'国福路 · 三处旧居','玖园爱国主义教育建筑群 玖园旧居',xy(639,251),'场馆文化')
    for code in old:g['heritage'][code]='historic'
    teacher=[s.Point(*pos(x,y,'east')) for x,y in [(719,159),(585,199),(630,134),(428,249),(422,201)]]
    sel=[i for i,p in enumerate(units)if 1150<p.centroid.x<1400 and -40<p.centroid.y<129 and min(p.distance(pt) for pt in teacher)<9]
    group('国定路教师公寓',sel,'东区 · 国定路、政通路附近','国定路教工公寓 教师公寓 教工宿舍 教职工宿舍')
    print('教工公寓',sel)
    # Distinguish open space from the adjoining buildings in the Fudanyuan precinct.
    grass=records['复旦源']
    records['相辉堂草坪']=dict(grass,name='相辉堂草坪',aliases='相草 相辉堂前草坪 复旦源草坪',address='复旦源 · 相辉堂南侧')
    def index(n):return g['building'].index(records[n]['outline'])
    blocks=['中华文明资源中心A楼','中华文明资源中心B楼','奕住堂','相伯堂','简公堂','景莱堂']
    rec=group('复旦源',[index(n) for n in blocks],'相辉堂草坪周边 · 一源六馆','一源六馆 复旦源文化育人功能区',(grass['x'],grass['y']),'场馆文化')
    rec.update(ground=True,approx=True)
    for n,theme,floors in [
        ('相辉堂','hall',3),('中华文明资源中心A楼','garden',4),('中华文明资源中心B楼','garden',4),
        ('奕住堂','historic',2),('相伯堂','historic',2),('简公堂','historic',2),('景莱堂','historic',2),
        ('子彬院','historic',2)]:
        j=index(n);g['heritage'][j]=theme;g['buildingLevels'][j]=floors
    for name,building,location in [
        ('校史馆','中华文明资源中心A楼',(350,834)),
        ('科技成果馆','中华文明资源中心A楼',(413,916)),
        ('特藏档案馆','中华文明资源中心B楼',(520,952)),
        ('艺术馆','中华文明资源中心B楼',(612,953))]:
        main=units[index(building)]
        x,y=pos(*location,'center')
        from shapely.ops import nearest_points
        point=nearest_points(s.Point(x,y),main.buffer(-1))[1]
        records[name].update(x=round(point.x,1),y=round(point.y,1),address=f'复旦源 · {building}，选区为共用楼体',approx=True)
    # Symmetric paths and low plane-tree rows along the central quad.
    g['quad']=grass['outline']
    court=s.Polygon([(445,614),(510,577),(542,634),(480,672)])
    g['lawn'].append(flat(court.buffer(-3)))
    # Follow the approach from the gate to the square, and the passage behind
    # the museum halls. Do not cover the green roofs with the garden texture.
    g['walks']=[[333,586,383,673,414,727],[433,717,479,689,490,681],[419,581,435,600,483,672]]
    g['avenue']=[[370,601,429,697],[422,573,481,671],[439,604,500,571],[476,674,550,631]]


def campus_gates(records):
    def mark(name,x,y,zone,address,aliases,label=''):
        p=records.setdefault(name,dict(name=name))
        p.update(x=x,y=y,zone=zone,kind='出入口',gate=True,approx=True,address=address,aliases=aliases+' 校门 入口 大门')
        if label:p['label']=label
        p.pop('outline',None)
    mark('本部正门',840.6,645.2,'本部','邯郸路220号，日月路南端','邯郸路正门 本部南门 复旦大学正门 正大门 复旦正门')
    mark('国顺路门',980.8,604.6,'本部','邯郸路与国顺路交叉口北侧','国顺路校门 本部国顺路门')
    mark('国权路门',676.1,704.5,'本部','邯郸路与国权路交叉口北侧','国权路校门 本部国权路门')
    mark('老校门',509.8,707,'本部','复旦源东南侧，历史校门地标','复旦老校门 百年老校门')
    mark('本部东门',1178.6,188.3,'本部','国定路近政通路，正对东区','国定路校门 东门 东一门 东1门 国定路东一门 国定路东1门','东一门')
    mark('东二门',1158,141.6,'本部','国定路与政通路交会处，旦苑东侧','国定路东二门 国定路东2门 东2门')
    mark('复旦大学站1号口',459,760,'本部','地铁18号线站内通往校内的出入口','地铁口 地铁校门 复旦大学站一号口 18号线1号口 地铁站1号口','地铁1号口')
    mark('北区北门',174.2,-.2,'北区','武东路57号，北苑北侧','武东路门 北区武东路门 北苑北门 北区后门','武东路门')
    mark('北区南门',142.5,357.2,'北区','北区宿舍与本部之间，近本北通道','复旦大学北区学生公寓南门 北区1号门 北区一号门 北苑南门')
    mark('武川路门',-149.2,152.1,'北区','武川路78弄，北区西侧','北区武川路门 北区西门 北苑西门')
    mark('东区国定路440号门',1211,185,'东区','国定路440号，13号楼西侧','东区门 东区宿舍门 国定路440号校门','东区440号门')
    mark('东区17、18号楼铁门',1284,198,'东区','17、18号楼与东区宿舍之间','东区17/18号楼铁门 东区铁门 17号楼铁门','东区铁门')
    mark('政通路280号门',1357,66,'东区','政通路北侧，教师公寓附近','政通路宿舍门 政通路门 教师公寓门')
    mark('新闻学院国定路400号门',1255,272,'东区','国定路400号，新闻学院西侧','新闻学院西门 国定路400号门 新闻学院正门','新闻学院西门')
    mark('新闻学院邯郸路440号门',1417,432,'东区','邯郸路440号，新闻学院南侧','新闻学院南门 邯郸路440号门 新闻学院南入口','新闻学院南门')
    z='邯郸路以南'
    mark('经济学院西门',763,858,z,'国权路600号，经济学院西侧','经院西门 国权路600号门 国权路600号经济学院西侧大门')
    mark('五六教国年路门',965,827,z,'国年路275弄，第五、第六教学楼东侧','国年路门 五六教电动门 国年路五六教电动门 六教入口 国年路275弄','五六教东门')
    mark('文科图书馆东门',1011,728,z,'国顺路西侧，文科图书馆东侧通道','文图国顺路门 文图东门')
    mark('管理学院国顺路门',1043,700,z,'国顺路东侧，管理学院西侧','管院国顺路门 管院西门','管院西门')
    mark('管理学院国福路门',1132,681,z,'国福路西侧，史带楼南侧','管院国福路门 管院东门','管院东门')
    mark('玖园国福路入口',1218,781,z,'国福路，玖园旧居一侧','玖园入口 国福路玖园 玖园东门','玖园入口')
    mark('南区正门',841,1045,'南区','国权路与政肃路交叉口，南区大道东端','南区大门 国权路政肃路门 南区国权路门 南区政肃路门 政肃路校门 政肃路门 南区北门','南区正门')
    mark('南区松花江路门',467.6,1387.3,'南区','松花江路2500弄一侧','南区西南门 松花江路校门 南区后门 松花江路门')
    mark('政修路停车场南门',877,1343,'南区','政修路停车场临街侧，近第二附属中学','南区政修路门 政修路门 政修路停车场门 南区停车场南门','政修路门')
    mark('南区国权后路门',789,1423,'南区','政修路与国权后路口','国权后路门 南区国权后路校门','国权后路门')
    mark('正大体育馆东门',887,1124,'南区','正大体育馆东侧，国权路505号一带','国权路505号门 正大体育馆VIP门 正大东门 VIP门','正大东门')
    # The station POI and campus exit are different. Neither indicates admission.
    records['复旦大学站'].update(x=461.4,y=778,aliases='轨交 地铁 18号线 复旦大学地铁站')
    records['复旦大学站'].pop('outline',None)


def extend_roads(d,g,streets,records,poly):
    from shapely.affinity import affine_transform
    import sqlite3,struct
    campus=s.union_all([poly(a) for a in g['academy']])
    region=campus.buffer(105)
    walls=s.union_all([poly(a).buffer(0)for a in g['building'] if len(a)>5]).buffer(.55)
    aliases={
      '国权路':'南区门口 国权路政肃路口 南区门口的路',
      '政肃路':'政肃路小吃街 吃饭一条街 小吃街 南区门口 南区门口的路 南区门前 政肃路口',
      '国福路':'玖园路口 国福路教师公寓路口',
      '政修路':'南区停车场门前 政修路口',
      '国年路':'五六教门口 国年路275弄口',
      '邯郸路':'本部正门口 邯郸路220号门前',
      '国顺路':'管院门口 国顺路口',
      '国定路':'东一门门口 东二门门口 新闻学院西侧',
      '松花江路':'南区西南门口 南区后门口',
      '政通路':'东区宿舍北侧','武东路':'北区北门口 北区后门口',
      '武川路':'北区西门口','政民路':'本部北侧','大学路':'大学路街区',
      '国权后路':'南区田径场东南侧','国达路':'本部田径场东侧',
      '政熙路':'一舍二舍东侧','学府街':'武川路门外'
    }
    roads={name:[] for name in aliases}
    with sqlite3.connect((d/'city.gpkg').resolve().as_uri()+'?mode=ro',uri=True) as db:
        query='select name,fclass,geom from gis_osm_roads_free where name in ('+','.join(['?']*len(aliases))+')'
        for name,k,blob in db.execute(query,list(aliases)):
            if k.endswith('link'):continue
            fmt=blob[3]>>1&7
            raw=s.from_wkb(blob[8+[0,32,48,48,64][fmt]:])
            ln=affine_transform(raw,[103000,0,0,-120000,852-103000*121.4996,426+120000*31.3006])
            if region.intersects(ln):roads[name].append(ln)
    old={r['name']:r for r in streets['streets']}
    old['本部北区通道'].update(label='本北高速',aliases='本北高速 本北 本部北区通道 本北路')
    old['登辉环路'].update(aliases='复旦源环路 相辉堂草坪环路 登辉路')
    old['光华大道'].update(aliases='光华大道 光华楼前路 光草南侧')
    def add(name,lines,zone,keys,level,outer=False,description=''):
        merged=s.line_merge(s.union_all(lines).intersection(region).difference(walls))
        segs=sorted([c.simplify(.25) for c in s.get_parts(merged)if c.length>10 and c.geom_type=='LineString'],key=lambda c:-c.length)
        if not segs:return
        geom=s.union_all(segs)
        path=''.join('M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in part.coords) for part in segs)
        positions=[]
        for seg in segs[:3]:
            if len(positions) and seg.length<60:continue
            for frac in (.5,.38,.62,.24,.77,.12,.87,.32,.68):
                m=frac*seg.length
                p=seg.interpolate(m)
                a,b=seg.interpolate(max(m-12,0)),seg.interpolate(min(m+12,seg.length))
                theta=(math.degrees(math.atan2(b.y-a.y,b.x-a.x))+90)%180-90
                positions.append([round(p.x,1),round(p.y,1),round(theta,1)])
        if name=='政肃路':
            # Keep a label on both sides of the gate, with an independent label for the inner avenue.
            positions=[[951,989,-27.1],[1086,922,-27.1]]+positions
        x,y,_=positions[0]
        nearest=sorted((geom.distance(s.Point(p['x'],p['y']))-(12 if p.get('gate') else 0),n)for n,p in records.items())
        old[name]=dict(name=name,aliases=keys,zone=zone,kind='周边道路' if outer else '校内道路',x=x,y=y,
            line=path,bounds=[round(t,1) for t in geom.bounds],near=[n for dist,n in nearest[:6]],placements=positions,level=level)
        if description:old[name]['address']=description
    for name,lines in roads.items():
        if not lines:continue
        if name=='政肃路':
            # In the university plan the section west of the gate is 南区大道.
            lines=[ln for ln in lines if ln.centroid.x>848]
        add(name,lines,'校区周边',aliases[name],0 if name in ('政肃路','国权路','邯郸路','国定路','松花江路','政修路','国年路','国顺路','武东路','武川路') else 1,
            True,'南区正门外 · 常称吃饭一条街、小吃街' if name=='政肃路' else '')
    def named(name,coords,zone,keys,level=1):
        add(name,[s.LineString(coords)],zone,keys,level)
    named('南区大道',[(584.4,1178.8),(842,1044.8)],'南区','南区主干道 南区门口 南区校内政肃路 政肃路延伸段',0)
    named('北区一条街',[(183,433),(143,362),(140,300),(137,182)],'北区','北区南门通道 北苑一条街',1)
    old['登辉环路']['aliases']+=' 复旦源西侧通道 博物馆前 相辉堂草坪西侧通道'
    streets['streets']=list(old.values())
    return streets


def reconcile_buildings(g,records,alignment,flat,poly,pos):
    """Resolve landmarks by the actual plan silhouette, including indoor sports halls."""
    from shapely.ops import nearest_points
    def link(name,mask,level=None):
        p=records[name]
        p['outline']=flat(mask)
        if level:
            g['buildingLevels'][g['building'].index(p['outline'])]=level
        pt=s.Point(p['x'],p['y'])
        if not mask.buffer(-.6).contains(pt):
            spot=mask.representative_point()
            p.update(x=round(spot.x,1),y=round(spot.y,1))
    footprints=[poly(a)for a in g['building']]
    for name,level in [('正大体育馆',4),('南区游泳馆',3),('北区体育馆',3),('南区田径场看台',2)]:
        p=records[name];pt=s.Point(p['x'],p['y'])
        direct=[a for a in footprints if a.covers(pt)]
        assert len(direct)==1 and direct[0].area>1800,name
        link(name,direct[0],level)
        p['structure']=True
    for name,x,y in [('经济学院',267,536),('复旦大学附设幼儿园',405,620)]:
        pt=s.Point(*pos(x,y,'southeast'))
        matches=[a for a in footprints if a.buffer(3).contains(pt)]
        assert len(matches)==1,name
        link(name,matches[0])
    def house(a):
        return s.Polygon([alignment@[1030+x/2.45,635+y/2.45,1] for x,y in zip(a[::2],a[1::2])])
    # The small dining and market parcel touches the housing block but is not part of it.
    new=house([378,530,548,448,586,543,432,626])
    area6=poly(g['academy'][6]).union(new)
    assert area6.geom_type=='Polygon'
    g['academy'][6]=flat(area6)
    for name,a in [('南苑食堂',[432,548,521,504,540,546,452,589]),
                   ('南苑菜场',[432,496,495,466,512,501,447,533])]:
        footprint=house(a)
        assert all(footprint.intersection(p).area<1 for p in footprints)
        g['building'].append(flat(footprint))
        g['buildingHoles'].append([])
        g['buildingLevels'].append(2)
        link(name,footprint)
    # A narrow paved strip between the two greenhouses was isolated as a third roof.
    near_garden=[i for i,p in enumerate(footprints) if p.distance(s.Point(*pos(277,314,'center')))<11]
    glasshouses=[footprints[i] for i in near_garden if footprints[i].area>200]
    assert len(glasshouses)==2
    greenhouse=records['花房']
    greenhouse.update(kind='生活服务',members=[flat(p) for p in glasshouses],address='本部北侧 · 两处花房')
    link('花房',glasshouses[0],1)
    for name in ['邮局','颐云轩','工会','老年活动中心','相辉堂','郑裕彤剧场']:
        records[name]['shared']=True
    for name,p in records.items():
        if not p.get('outline') or p.get('members') or p['kind'] in ['出入口','运动园景']:continue
        footprint=poly(p['outline'])
        pt=s.Point(p['x'],p['y'])
        if not footprint.covers(pt):
            near=nearest_points(pt,footprint.buffer(-1))[1]
            p.update(x=round(near.x,1),y=round(near.y,1))
    for i in sorted(near_garden,reverse=True):
        if footprints[i].area<160:
            for k in ('building','buildingHoles','buildingLevels'):g[k].pop(i)
            g['heritage']={n-int(n>i):v for n,v in g['heritage'].items()}
            g['housing']=[n-int(n>i) for n in g['housing']]
    g['sportsHall']={g['building'].index(records[n]['outline']):n
                     for n in ['正大体育馆','北区体育馆','南区游泳馆','南区田径场看台']}
