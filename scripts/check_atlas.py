"""Offline checks for every drawn building, every mapped label and both projections."""
import csv
import json
import math
from collections import Counter
from pathlib import Path
import shapely as s
from shapely.affinity import translate

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts'/'building-audit'
OUT.mkdir(parents=True,exist_ok=True)
def read(f):return json.loads(f.read_text('utf8'))
def ring(a):return list(zip(a[::2],a[1::2]))
def poly(a):return s.Polygon(ring(a))
def region(rings):
    total=s.Polygon()
    for points in rings:
        assert len(points)>=6 and len(points)%2==0 and all(math.isfinite(v) for v in points)
        piece=poly(points)
        assert piece.is_valid and piece.area>.05,('invalid ring',points[:8])
        total=total.symmetric_difference(piece)
    return total

# Independent screen sweep: each edge spans a trapezoid from base to roof.
def silhouette(part,z,base=0):
    faces=[translate(part,yoff=-z),translate(part,yoff=-base)]
    for wall in (part.exterior,*part.interiors):
        pairs=list(wall.coords)
        for (x,y),(u,v) in zip(pairs,pairs[1:]):
            if x!=u:faces.append(s.Polygon([(x,y-z),(u,v-z),(u,v-base),(x,y-base)]))
    return s.union_all(faces,grid_size=.01)

def csv_report(stem,entries):
    with (OUT/(stem+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerows(entries)

def main():
    src=ROOT/'src'/'atlas'
    proj=read(src/'projections.json')
    locations=[['校区','地名','分类','轮廓类型','平面面积','斜俯面积','平面未匹配面积比','斜俯未匹配面积比','定位说明']]
    models=[['校区','模型序号','分组','投影高度','基底面积','抬高面积','是否有对应地名']]
    summary={}
    issues=[]
    for site in ('handan','jiangwan','fenglin','zhangjiang'):
        folder=ROOT/'artifacts'/'geodata'/site
        data=read(src/(site+'.json'))
        heights=read(src/(site+'-heights.json'))
        plate=read(folder/'plate.json')
        raw=read(folder/'solids.json')
        parts=[s.Polygon(ring(q['a']),[ring(a)for a in q.get('holes',[])]) for q in raw]
        assert all(p.area>0 and p.is_valid and p.within(s.box(-750,-710,2322,2106)) for p in parts)
        assert all(math.isfinite(b['z']) and b['z']>b['from']>=0 for b in raw)
        faces=[silhouette(part,b['z'],b['from'])for part,b in zip(parts,raw)]
        index=s.STRtree(parts)
        hit=set()
        campus=s.union_all([poly(v).buffer(0) for v in plate['academy']])
        drawn={tuple(q['a']) for q in raw}
        # Also scan the surrounding city geometry, which is dimmed and not an interactive layer.
        scoped=0
        for i,a in enumerate(plate['building']):
            p=poly(a)
            if not p.is_valid or p.area<=0:issues.append([site,str(i),'底图几何异常'])
            if not campus.contains(p.representative_point()):continue
            scoped+=1
            if tuple(a) not in drawn:issues.append([site,str(i),'校内基底缺少立体记录'])
        paths=data['paths']+''.join(r['line']for r in data['streets'])
        interior=s.union_all(parts).buffer(-1)
        crossing=0
        for path in paths.split('M')[1:]:
            line=s.LineString([tuple(map(float,t.split(',')))for t in path.split()])
            crossing+=line.intersection(interior).length
        if crossing>1:issues.append([site,'roads',round(crossing,2)])
        count=Counter()
        for p in data['places']:
            n=p['name']
            p.update(proj['markers'].get(n,{}))
            pt=s.Point(p['x'],p['y'])
            assert s.box(-750,-710,2322,2106).contains(pt),n
            kind=p['kind']
            if not p.get('outline'):
                if index.query(pt,predicate='intersects').size>0 and kind not in ('出入口','运动园景'):
                    issues.append([site,n,'楼体上未绑定的点位'])
                count['point']+=1
                locations.append([site,n,kind,'点位','','','','',p.get('address','')])
                continue
            plan=region(proj['plan'].get(n,[p['outline']]))
            air=region(proj['air'].get(n,[p['outline']]))
            assert plan.area>0 and air.area>0
            if n not in proj['air'] or p.get('islands'):
                if (kind!='运动园景' and not p.get('ground')) or p.get('structure'):issues.append([site,n,'楼体缺少立体选区'])
                count['ground']+=1
                locations.append([site,n,kind,'场地',round(plan.area,1),round(air.area,1),'','',p.get('address','')])
                continue
            count['building']+=1
            chosen=[i for i in index.query(plan) if plan.intersection(parts[i]).area>min(.48*parts[i].area,.15*plan.area)]
            if p.get('members'):
                chosen=[j for j,b in enumerate(raw) if b['a'] in p['members']]
                if len(chosen)!=len(p['members']):issues.append([site,n,'楼群数量不一致'])
            if not chosen:
                issues.append([site,n,'没有对应建筑物']);continue
            hit.update(chosen)
            base=s.union_all([parts[i] for i in chosen])
            rendered=s.union_all([faces[i] for i in chosen])
            z=heights.get(n,0)
            d=plan.difference(base.buffer(.5)).area/plan.area
            e=air.difference(rendered.buffer(.5)).area/air.area
            if d>.003 or e>.003:issues.append([site,n,'选区越界',round(d,4),round(e,4)])
            if not p.get('ground') and (not plan.covers(pt) or not air.covers(translate(pt,yoff=-z))):
                issues.append([site,n,'标注未落在可选区域'])
            if p.get('members'):
                if not base.difference(plan.buffer(.55)).is_empty or not rendered.difference(air.buffer(.55)).is_empty:
                    issues.append([site,n,'楼群范围不完整'])
            if p.get('onRoof') and air.symmetric_difference(translate(plan,yoff=-z)).area/plan.area>.01:
                issues.append([site,n,'屋面错位'])
            locations.append([site,n,kind,'楼群' if p.get('members') else '楼体',round(plan.area,1),round(air.area,1),round(d,5),round(e,5),p.get('address','')])
        for i,(b,part,face) in enumerate(zip(raw,parts,faces)):
            if not face.is_valid or face.area+.1<part.area:issues.append([site,i,'侧面或楼顶投影异常'])
            models.append([site,i,'光华楼分层'if b.get('hub')else'建筑',round(b['z'],2),round(part.area,1),round(face.area,1),int(i in hit)])
        summary[site]={**dict(count),'allGeometry':len(plate['building']),'campus':scoped,'solids':len(raw),'namedSolids':len(hit),'checks':len(data['places']),'crossing':round(crossing,2)}
    csv_report('places',locations)
    csv_report('models',models)
    result=dict(summary=summary,issues=issues)
    (OUT/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(summary)
    print('Check failures:',len(issues),issues[:20])
    if issues:raise SystemExit(1)
if __name__=='__main__':main()
