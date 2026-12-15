"""Jiangwan supplemental geometry. Sources and positioning limits in docs/jiangwan.md."""
from pathlib import Path
from collections import defaultdict
import math
import numpy as np
import cv2
import fitz
import shapely as s
from shapely.affinity import rotate

ROOT=Path(__file__).resolve().parents[1]
source=ROOT/'artifacts/geodata/jiangwan/jw0.pdf'
# Matching control points on the 1630 x 1254 overview and the north-up local grid.
marks=[
 (881,615,738,409),(932,797,819,668),(571,664,306,476),(966,189,862,-211),
 (839,983,677,946),(1286,475,1326,213),(1060,720,991,563),
 (703,705,488,534),(857,332,699,3),(413,843,66,730),(422,808,78,678),
 (374,782,10,644),(299,733,-104,568),(864,286,713,-67),(893,238,758,-135),
 (905,314,776,-24),(926,264,809,-99),(794,1031,612,1006),(938,592,824,373),
 (1230,405,1242,108),(836,580,669,365),(781,646,600,450),(726,624,514,420),
 (788,404,605,104),(986,446,891,165),(1027,538,951,298),(1217,482,1227,220)]
points=np.asarray(marks,float)
transform,inliers=cv2.estimateAffinePartial2D(points[:,:2].copy(),points[:,2:].copy(),ransacReprojThreshold=12,refineIters=30)
def shape(a):return s.Polygon(zip(a[::2],a[1::2]))
def parts(g):
    if g.is_empty:return
    if hasattr(g,'geoms'):
        for part in g.geoms:yield from parts(part)
    else:yield g
def coords(g):
    return [round(value,1) for pt in (g.exterior.coords if g.geom_type=='Polygon' else g.coords) for value in pt[:2]]

def greens(plate,campus):
    # Colour classification is confined to ground cover. No text, imagery
    # or unreferenced buildings from the raster are carried into the plates.
    err=np.linalg.norm(np.column_stack((points[:,:2],np.ones(len(points))))@transform.T-points[:,2:],axis=1)
    with fitz.open(source) as doc:
        page=doc[0]
        img=page.get_pixmap(matrix=fitz.Matrix(3.5,3.5),colorspace=fitz.csRGB,alpha=False)
    raster=np.frombuffer(img.samples,dtype=np.uint8).reshape(img.height,img.width,3)
    matrix=transform.copy()
    matrix[:,0]*=1630/img.width
    matrix[:,1]*=1254/img.height
    # Retain OSM water edges and courtyards and leave a gap beside building walls.
    mask=s.union_all([shape(a).buffer(.8) for a in plate['building'] if campus.intersects(shape(a))]
                      +[shape(a).buffer(.4) for a in plate['water']])
    land=campus.buffer(-1).difference(mask)
    def extract(color,delta,minimum):
        rgb=np.array(color)
        mask=cv2.inRange(raster,(rgb-delta).astype('uint8'),(rgb+delta).astype('uint8'))
        mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
        mask=cv2.morphologyEx(mask,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
        polys,h=cv2.findContours(mask,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
        def project(path):
            v=cv2.approxPolyDP(path,1.85,True).astype(float)
            return cv2.transform(v,matrix).reshape(-1,2)
        for i,contour in enumerate(polys):
            if h[0,i,3]>=0 or cv2.contourArea(contour)<minimum*6:continue
            exterior=project(contour)
            if len(exterior)<3:continue
            holes=[]
            j=h[0,i,2]
            while j!=-1:
                if cv2.contourArea(polys[j])>350:
                    hole=project(polys[j])
                    if len(hole)>2:holes.append(hole)
                j=h[0,j,0]
            g=s.make_valid(s.Polygon(exterior,holes))
            if not g.intersects(campus):continue
            for p in parts(land.intersection(g)):
                if p.geom_type=='Polygon' and p.area>=minimum:
                    p=p.simplify(.72)
                    yield [coords(p)]+[coords(r) for r in p.interiors if s.Polygon(r).area>8]
    plate['parcels']=list(extract((211,228,192),9,30))
    plate['hardscape']=list(extract((239,237,218),6,42))
    plate['lawn']=[ring for ring in plate['lawn'] if not campus.covers(shape(ring).representative_point())]
    print('Registration:',len(marks),int(inliers.sum()),'median/p90',np.round(np.percentile(err,[50,90]),2))
    print('Survey islands',len(plate['parcels']),'paved areas',len(plate['hardscape']))
    assert len(plate['parcels'])>90

def modify_models(buildings,level,plate):
    # Insets inside existing contours; the renderer and the click-projection
    # generator consume exactly the same shell and courtyard rings.
    plate['buildingHoles']=[]
    for idx,holes in [
        (5725,[rotate(s.box(490,405,502,418),21)]),
        (37650,[shape([1066,209,1086,207,1086,240,1072,243])]),
        (23408,[rotate(s.box(887,155,897,164),-17)])]:
        shell=buildings[idx]
        for void in holes:
            if shell.buffer(-1).contains(void):
                shell=shell.difference(void)
        buildings[idx]=shell
    # Protect the three open courts in the chemistry block from the previous
    # opaque rectangular roof and the spurious facades along the split line.
    shape_chem=buildings[23410]
    for x,y in [(1193,11),(1238,23),(1284,35)]:
        void=rotate(s.box(x-13,y-11,x+13,y+11),14)
        if shape_chem.buffer(-1).covers(void):shape_chem=shape_chem.difference(void)
    buildings[23410]=shape_chem
    # Peripheral rooms south of the experimental building and the detached
    # north wing, referenced to the campus plan. Use one named multi-part site.
    buildings[-5]=shape([910,-107,933,-96,921,-72,900,-83])
    buildings[-6]=shape([876,-178,903,-165,898,-156,871,-168])
    buildings[-7]=shape([548,851,560,849,562,861,550,863])
    # Small gatehouses shown separately from their entrance markers.
    buildings[-8]=shape([381,453,392,452,392,463,381,464])
    # East of chemistry, north of Gate 2: the service point is a building-side
    # marker. No extent inferred from a street address.
    level.update({-5:2,-6:1,-7:1,-8:1,5724:3,98487:3,23411:1})
    # Detached domed rooms against the classroom fronts are part of their own
    # building footprints. Keep the corridor between A and B independently selectable.
    for idx in (29118,29119,29120,29121,29122):
        p=buildings[idx]
        x,y=p.centroid.coords[0]
        # Paired units with two shallow stairwell projections on the south.
        w=p.bounds[2]-p.bounds[0]
        extras=[s.box(x+a*w-2.8,p.bounds[3]-.6,x+a*w+2.8,p.bounds[3]+2.2)for a in [-.29,.29]]
        buildings[idx]=s.union_all([p,*extras])
        level[idx]=5


def supplement(plate,places,add,buildings,campus,zone_for):
    from shapely.ops import nearest_points
    greens(plate,campus)
    pindex={p['name'][2:]:p for p in places}
    def new(canonical,kind,item,alias='',address='',point=None,**attrs):
        add(canonical,kind,item,alias,True,address=address,point=point)
        pindex[canonical]=places[-1]
        places[-1].update(attrs)
        return places[-1]
    def amend(canonical,extra='',**attrs):
        p=pindex[canonical]
        if extra:p['aliases']+=' '+extra
        p.update(attrs)
    def shared(host,label,layer,description,alias='',pct=(.5,.5)):
        parent=pindex[host]
        g=shape(parent['outline'])
        l,t,r,b=g.bounds
        anchor=s.Point(l+(r-l)*pct[0],t+(b-t)*pct[1])
        avoid=g.buffer(-2)
        if avoid.is_empty:avoid=g
        q=nearest_points(anchor,avoid)[1]
        return new(label,'生活服务' if layer not in ['academic','sports','library'] else
                  {'sports':'运动园景','academic':'教学科研','library':'场馆文化'}[layer],g,alias,description,
                  point=(q.x,q.y),layer=layer,shared=True,hostName=parent['name'],structure=True,
                  zone=parent['zone'],outline=parent['outline'])
    # Verify separately named venues against campus service lists. Service
    # markers use their host building, not invented rooms or separate roofs.
    amend('图书馆','李兆基 江湾图书馆自习室 江湾馆 江湾图文中心',address='中心广场东侧 · 日湖西岸')
    amend('A教学楼','教学楼A JA教室',address='纬七路北侧 · 教室代码 JA')
    amend('智华楼','教学楼B JB教室',address='纬七路北侧 · 教室代码 JB')
    amend('一号交叉学科楼','交叉学科一号楼 交叉学科1号楼 一号交叉楼 B5009 一叉B区 一号交叉学科楼B区')
    amend('二号交叉学科楼','交叉学科二号楼 交叉学科2号楼 二号交叉楼 交叉二号楼 二叉A区')
    amend('发育生物所','发育生物所实验动物房',label='发育生物所实验动物房')
    amend('食堂','江湾南食堂 南食堂 江湾一食堂',label='江湾食堂',address='教学楼以南 · 一至三楼餐厅、面包房')
    amend('第二食堂','江湾北食堂 江湾新园区食堂 江湾北区食堂',label='北食堂',address='新园区宿舍南侧 · 一至三楼餐厅、民族餐厅')
    amend('光华餐厅','复苑阁 江湾生活园区零号楼',label='光华餐厅',address='国政路一侧 · 生活园区 0 号楼')
    amend('综合保障楼','后勤保障楼 医疗服务',address='3 号门以北 · 校区医疗服务点所在楼')
    amend('生活园区地道','六号门人行地道 生活园区地下通道',address='国权北路下方 · 通往 6 号门',layer='parking',x=102,y=797)
    amend('生活园区4号楼','四号楼活动中心 学生园区活动中心',label='4号楼活动中心',address='生活园区 4 号楼 · 学生活动中心')
    amend('校门公交站','复旦大学江湾城新校区站 淞沪路公交站',layer='transit')
    amend('后勤宿舍楼',members=[coords(buildings[98395]),coords(buildings[98398])],layer='faculty')
    amend('实验物资服务站','物资仓库',layer='service')
    amend('5号门','国权北路西门')
    amend('6号门','生活园区地道东口',x=138,y=823,address='国权北路近国政路，生活园区地道东侧')
    for j in range(1,5):
        amend('新园区%d号楼'%j, f'新园区宿舍{j}号楼 新{j}号楼 新{j} 北区学生公寓{j}号楼',address=f'北园区 · 学生宿舍 {j} 号楼')
    for j in range(5,15):amend('教师公寓%d号楼'%j,layer='faculty',address='生活园区 · 同一楼体的门牌分界为示意')
    for j in [1,2,3,15,16,17,18,19]:
        amend('生活园区%d号楼'%j, f'老{j}号楼 西区{j}号楼 老园区{j}号楼',address=f'国权北路西侧 · 生活园区 {j} 号楼')
    new('教学楼连廊','教学科研',next(p for p in buildings.values() if p.contains(s.Point(564,435))),
        'AB楼连廊 智华楼连廊 经二路连廊','连接智华楼和 A 教学楼')
    new('月湖泵房','生活服务',-7,'泵房','月湖北岸')
    new('发育生物所附楼','教学科研',-5,'发育生物所南翼','发育生物所实验动物房南侧')
    # Official fall 2026 postal and dining arrangements.
    new('校区快递服务中心','生活服务',(1320,55),'快递中心 主站 2号门北侧快递中心 化学楼快递站 菜鸟驿站','2 号门北侧 · 化学楼东侧',layer='delivery',label='快递中心')
    new('生活园区快递中心','生活服务',(-48,823),'国政路6号 菜鸟驿站 生活园区快递站','国政路 6 号 · 园区临街位置示意',layer='delivery')
    new('校园生活服务平台','生活服务',(527,533),'生活服务平台 一站式服务 服务平台 生活服务平台快递分站 一卡通','江湾食堂东侧 · 含快递服务中心分站',label='生活服务平台')
    new('生活服务平台快递分站','生活服务',(529,544),'食堂快递站 无人驿站','校区生活服务平台内 · 与校园快递主站分开',layer='delivery',label='平台快递分站')
    for host,name,loc,aliases,u,v in [
        ('图书馆','图书馆咖啡厅','李兆基图书馆 B1','Akimbo Young Café 咖啡',.72,.8),
        ('物理科研楼','物理楼抹云咖啡厅','物理科研楼内','物理楼咖啡 抹云',.33,.32),
        ('二号交叉学科楼','二叉抹云咖啡厅','二号交叉学科楼内','交叉二号楼抹云咖啡厅 二号交叉学科楼咖啡',.81,.24),
        ('廖凯原法学楼','法学楼抹云咖啡厅','廖凯原法学楼内','法学院咖啡',.52,.73),
        ('第二食堂','北食堂星巴克','江湾北食堂内','北食堂咖啡 星巴克咖啡厅',.21,.48),
        ('食堂','食堂面包房','江湾食堂内','面包店 烘焙 面包房',.72,.43)]:
        shared(host,name,'shops',loc,aliases,(u,v))
    shared('综合保障楼','医疗服务点','health','综合保障楼内 · 就诊安排以校方为准','保健站 医疗点 校医院 门诊',(0.42,0.26))
    shared('新园区3号楼','新园区物业服务点','service','新园区 3 号楼 109 室','北园区物业 新园区报修',(.29,.31))
    shared('生活园区15号楼','生活园区物业服务点','service','生活园区 15 号楼 126 室','生活园区物业 老园区报修',(.24,.32))
    shared('新园区3号楼','宿舍网络服务办公室','service','新园区 3 号楼一楼','宿舍宽带 网络报修 网络服务点',(.7,.68))
    shared('智华楼','教学楼物业服务点','service','智华楼 210 室 · 值班安排以校方为准','教学楼物业 智华楼210',(.8,.5))
    shared('一号交叉学科楼','一叉B5009会议室','academic','一号交叉学科楼 B 区五层','B5009 一叉B5009',(.7,.35))
    shared('二号交叉学科楼','软件学院办公室','academic','二号交叉学科楼 A1007 室','软件学院 A1007',(.24,.3))
    shared('综合体育馆','游泳馆','sports','综合体育馆内','游泳池 泳池',(.4,.76))
    shared('综合体育馆','室内球馆','sports','综合体育馆内 · 羽毛球、篮球等','篮球馆 羽毛球馆',(.68,.27))
    # Delimit the verified parts of a building rather than a second full slab.
    for label,host,box in [
        ('法学楼北楼','廖凯原法学楼',(655,294,739,337)),
        ('法学楼南楼','廖凯原法学楼',(601,380,680,442))]:
        p=max((v for v in parts(shape(pindex[host]['outline']).intersection(s.box(*box)))if v.area),key=lambda v:v.area)
        new(label,'教学科研',p,host+label[-2:],'廖凯原法学楼 · 翼楼分界示意',hostName=pindex[host]['name'])
    # Water axes, pedestrian connections and plazas.
    for n,i in [('卿云河',0),('月华河',1),('韶华河',2)]:
        p=pindex[n]
        pond=shape(plate['water'][[14,15,21][i]])
        mark=s.Point(p['x'],p['y'])
        point=nearest_points(mark,pond.buffer(-1))[1]
        # Do not include the long section past campus in the pick mask.
        p['outline']=coords(max((v for v in parts(pond.intersection(s.box(270,-263,948,474))) if v.area),key=lambda v:v.area).simplify(.3))
        p.update(x=round(point.x,1),y=round(point.y,1),ground=True,layer='water')
    island=next(shape(a)for a in plate['trees']if shape(a).contains(s.Point(722,586))and shape(a).area<900)
    amend('荷花池小岛',outline=coords(island),layer='water',ground=True)
    for label,xy,alias,address in [
        ('1号门广场',(988,577),'校门广场 正门广场','淞沪路与韶华大道之间'),
        ('韶华大道景观池',(843,519),'图书馆南侧水景 景观喷泉','韶华大道南侧'),
        ('图书馆北侧水池',(831,292),'北侧水景','李兆基图书馆北侧'),
        ('生科楼内庭院',(837,50),'生命科学学院庭院','生命科学学院教学科研楼内庭'),
        ('生活园区中心花园',(-43,679),'园区花园 园区绿地','学生公寓与教师公寓之间'),
        ('日湖滨水平台',(879,427),'日湖观景台 图书馆东侧平台','图书馆与日湖之间'),
        ('月湖北岸步道',(472,834),'月湖步道','综合体育馆南侧')]:
        new(label,'运动园景',xy,alias,address,layer='water' if '池' in label or '湖' in label else 'landscape')
    for label,xy,alias,description in [
      ('新园区车库入口',(810,-152),'新园区地下车库','新园区北侧'),
      ('北食堂车库入口',(648,-8),'北食堂地下车库','北食堂西侧'),
      ('二叉车库入口',(963,-43),'二号交叉学科楼地下车库','二号交叉学科楼北侧'),
      ('物理楼车库入口',(866,105),'物理科研楼地下车库','物理科研楼北侧'),
      ('法学楼车库入口',(727,322),'法学院地下车库','廖凯原法学楼北端'),
      ('一叉车库入口',(1126,236),'一号交叉学科楼地下车库','一号交叉学科楼东侧'),
      ('体育馆北车库入口',(443,692),'体育馆北入口','综合体育馆北侧'),
      ('体育馆东车库入口',(525,742),'体育馆东入口','综合体育馆东侧'),
      ('生活园区车库入口',(-112,669),'教师公寓地下车库','中心绿地西侧'),
      ('教学楼停车区',(459,450),'教学楼停车场 智华楼停车','教学楼西南侧')]:
        new(label,'生活服务',xy,alias,description,layer='parking',ground=True)
    # Show known project areas instead of unverified as-built buildings.
    amend('融合创新二号楼','融创二号科研楼',layer='project',phase='装修项目',
       address='经一路东侧 · 2026 年 11 月公布功能化装修工程，未确认开放')
    sites=[
        ('数学科学楼（在建）',[667,268,710,219,770,176,821,252,766,309,735,323,706,307],'在建','经二路、经三路之间，北临韶华河 · 施工边界示意'),
        ('学生宿舍二期地块',[150,1044,188,923,236,928,294,945,354,969,399,1000,397,1052,151,1052],'二期建设用地','月湖以南，政青路与学德路一带 · 规划三栋宿舍及一栋配套用房'),
    ]
    plate['works']=[]
    occupied=s.union_all([shape(a)for k in ['building','water'] for a in plate[k] if campus.intersects(shape(a))]).buffer(4)
    for name,v,phase,address in sites:
        patch=max((q for q in parts(shape(v).intersection(campus.buffer(-6)).difference(occupied)) if q.area>50),key=lambda q:q.area)
        pt=patch.representative_point()
        amend(name,layer='project',phase=phase,ground=True,address=address,outline=coords(patch),x=round(pt.x,1),y=round(pt.y,1))
        plate['works'].append(coords(patch))
    new('一叉二叉间地块','运动园景',(1063,123),'交叉楼之间空地 环境整治','一号及二号交叉学科楼之间 · 整治方案讨论中',phase='方案阶段',layer='project',ground=True)
    new('月湖水上码头项目','运动园景',(526,856),'水上运动码头 月湖码头','仅定位至月湖 · 具体位置和开放时间待校方确认',phase='建设项目',layer='project',ground=True)
    # Leave the islands as holes in lake selections.
    pindex['荷花池']['islands']=[coords(island)]
    return pindex


def streets_and_access(data,plate,streets,unnamed,places,add,campus,zone_for):
    bounds=campus.buffer(164)
    footprints=s.union_all([shape(a)for a in plate['building']if shape(a).distance(campus)<170])
    water=s.union_all([shape(a).buffer(0) for a in plate['water']])
    line_mask=footprints.buffer(.8)
    work_mask=s.union_all([shape(v)for v in plate['works']])
    def splitline(g):
        return sorted((p for p in parts(g) if p.geom_type=='LineString'and p.length>6),key=lambda l:-l.length)
    def trace(line):
        return 'M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in line.coords)
    def line(a):
        return s.LineString(zip(a[::2],a[1::2]))
    def bus(label,xy,aka):
        add(label,'生活服务',xy,aka,True,address='校外公交站 · 按街道位置标注')
        places[-1]['layer']='transit'
    for fid,n,k,p in data['transport']:
        if fid in (87,291,292,293,294,14528,14529,14530,14575):
            name=n+('（对向）' if fid in (87,293,14530,14575) else '')
            bus(name+'站',(p.x,p.y),n+' 公交站')
    for label,point,description in [
       ('生活园区国权北路门',(82,786),'国权北路西侧 · 生活园区地道附近'),
       ('生活园区国政路门',(-24,827),'生活园区南侧 · 国政路支路，近光华餐厅')]:
        add(label,'出入口',point,label+' 生活园区门 老园区门',True,address=description,zone='生活园区')
        places[-1]['gate']=True
    # Walkway paths follow ground visible on the university plan. A path
    # intersection with a modeled building, project footprint or pond is not drawn.
    paths=[
       [-212,707,-196,671,-172,633,-144,597,-110,584,-69,581,-30,587,23,618,85,652,132,682,101,736,83,781],
       [-207,718,-169,730,-152,707,-132,681,-114,653,-100,646,-65,640,-33,642,-1,655,18,672],
       [-191,685,-156,686,-132,636,-91,631,-90,578],[-62,624,-60,649,-36,686,-52,717],
       [-139,636,-139,614,-153,603],[-95,587,-97,597,-75,599,-47,601],
       [91,767,50,752,32,712,67,705,101,707,106,662],
       [-202,711,-160,734,-115,784,-86,798,-43,821,-28,814,-11,795,2,777],
       [-125,671,-35,721,2,741,36,757,76,781],[30,735,2,738,-36,783,-46,817],
       [101,755,70,746,47,743,23,750,11,763,-7,802],
       [399,686,417,685,440,685,443,700,425,716,411,730,393,769,387,806,393,826,437,831,469,829,510,808,531,789],
       [451,699,450,679,524,677,528,704],[493,766,513,763,535,767],
       [286,803,306,814,323,830,347,847,391,847,433,834,476,830,535,841,546,861,561,880,590,898,628,900,673,884],
       [542,861,588,851,626,818,669,808,685,809,738,794,765,803,784,823,798,846],
       [760,685,772,629,800,630,826,625,863,672,838,717,801,721,766,699],
       [719,661,686,667,673,634,674,553,701,534,747,534,759,549,754,626,747,657,719,661],
       [681,529,741,543,766,557],[398,471,418,416,458,356,485,308],
       [447,471,452,448,462,441,476,445,477,461,456,464],[530,476,546,455,565,449],
       [554,455,551,478,635,487,646,484,653,475,657,457,642,440],
       [676,455,703,454,720,457,738,461,747,459,760,451,780,462,847,501],
       [856,297,862,309,873,343,879,377,880,406,873,442,852,464],
       [717,350,734,349,750,352,773,369],[764,365,775,380,779,403,775,422],
       [645,284,673,269,708,315,703,329],[622,372,603,362,585,395,565,384],
       [609,152,643,117,660,116,680,94],[672,203,646,169,615,139,601,144,590,164],
       [728,157,765,130,786,129,815,99],[635,85,652,66,661,42,679,47],
       [662,-37,694,-77,706,-109,741,-148,787,-182,820,-189,836,-174],
       [646,-8,689,-50,749,-110,795,-164,838,-131],
       [668,37,684,48,699,42,739,5,796,-45,838,-100],
       [875,-189,850,-139,854,-105,903,-82,951,-57,1006,-36,1030,-31,1070,-58],
       [920,-60,947,-93,957,-114,970,-114,1016,-96],
       [767,49,802,43,824,62,842,70,864,56,879,41,873,27,851,26,817,49,801,65,801,94],
       [827,126,855,119,922,98,944,98,964,131,969,163,944,179,930,173],
       [826,198,845,179,867,161],[867,126,860,148,868,156],
       [974,-9,988,1,1013,-9,1020,15,996,28],
       [1149,65,1178,62,1211,65,1246,79,1308,93,1321,48,1323,19,1288,4],
       [1160,140,1199,148,1270,165,1305,168,1320,105],
       [1167,163,1160,104,1172,83,1191,90],
       [1190,268,1201,226,1246,240,1241,270,1190,268],
       [1142,280,1140,244,1132,201,1082,186,1012,198,1027,250,1043,285,1109,281,1142,280],
       [1066,274,1079,290,1087,289,1090,259],
       [1147,58,1100,62,1040,71,972,94,996,175,1146,161,1148,118],
       [1102,293,1121,302,1205,321,1245,341,1262,306],
       [781,304,800,304,848,278],[299,813,305,787,272,780,228,793]]
    # Place each bridge deck where its actual road crosses the riverbanks.
    # These are decks on the same centreline, not separate nearby paths.
    def segment_paths(value):
        for part in value.split('M')[1:]:
            yield s.LineString([tuple(map(float,a.split(','))) for a in part.split()])
    plate['links']=[]
    internal=[]
    for street in streets:
        for l in segment_paths(street['line']):
            internal.append(l)
            if street['label'] in ['经一路','经二路','经三路','纬七路']:
                plate['links'] += [coords(p)for p in splitline(l.intersection(water.buffer(3.2)))]
    plate['links'] += [[134.5,830.2,169,850],[142,817,177,837]]
    # Survey hatching denotes approximate project limits, not a closure.
    # Retain the full width of roads, including Wei 5 at the math site.
    right_of_way=s.union_all(internal).buffer(6.5)
    patch=max((q for q in parts(shape(plate['works'][0]).difference(right_of_way)) if q.area>0),key=lambda g:g.area)
    plate['works'][0]=coords(patch.simplify(.3))
    label=next(p for p in places if p['name']=='江湾数学科学楼（在建）')
    label.update(outline=plate['works'][0],x=round(patch.centroid.x,1),y=round(patch.centroid.y,1))
    work_mask=s.union_all([shape(v)for v in plate['works']])
    cut=line_mask.union(water.buffer(1)).union(work_mask.buffer(2))
    # Old through-paths should not run through a construction site.
    for group in ['minor','path']:
        plate[group]=[coords(piece)for a in plate[group] for piece in splitline(line(a).difference(work_mask.buffer(1)))]
    old=list(segment_paths(''.join(unnamed)))
    unnamed.clear()
    for g in old:
        unnamed.extend(trace(t)for t in splitline(g.difference(line_mask.union(work_mask.buffer(1)))))
    for path in paths:
        g=line(path).intersection(campus).difference(cut)
        for part in splitline(g):
            if part.length<9:continue
            plate['path'].append(coords(part))
            unnamed.append(trace(part))
    # Ground features beyond the campus wall: nearby roads are separate
    # searchable objects, with side streets clipped at the campus map frame.
    nearby=defaultdict(list)
    for i,n,k,g in data['roads']:
        if n in ('淞沪路','国权北路','国帆路','国学路','国政路','学德路','政青路','国秀路','国浩路','恒耀路','恒学路','睿达路','扶苏路') and bounds.intersects(g):
            nearby[n].append(g)
    for name,geo in nearby.items():
        portions=splitline(s.line_merge(s.union_all(geo).intersection(bounds).difference(line_mask)))
        if not portions:continue
        curve=portions[0]
        pos=[]
        for f in (.5,.28,.72,.17,.83,.40,.61,.08,.92):
            distance=curve.length*f
            a=curve.interpolate(max(0,distance-16))
            b=curve.interpolate(min(curve.length,distance+16))
            p=curve.interpolate(distance)
            angle=(math.degrees(math.atan2(b.y-a.y,b.x-a.x))+90)%180-90
            pos.append([round(p.x,1),round(p.y,1),round(angle,1)])
        merged=s.union_all(portions)
        nearest=sorted((merged.distance(s.Point(p['x'],p['y'])),p['name'])for p in places)
        streets.append(dict(name='江湾'+name,label=name,zone='校区周边',kind='周边道路',aliases=name,
            x=pos[0][0],y=pos[0][1],line=''.join(trace(p)for p in portions),placements=pos,
            bounds=[round(v,1)for v in merged.bounds],near=[n for _,n in nearest[:5]],
            level=0 if merged.length>400 else 1))
    for p in streets:
        if p['label']=='韶华大道':p['nickname']='校门大道'
        if p['label']=='经四路':p['address']='接纬四路 · 依校图连续标示'
        if p['label']=='扶苏路':p['address']='3 号门至淞沪路短段，校方导览常按学德路口指引'
    # Gaps in the access layers are explicit: no route finding is inferred.
    plate['passage']=[82,786,102,797,138,823]
    assert all(sum(g.intersection(v).length for v in internal)<0.01 for g in map(shape,plate['works']))
