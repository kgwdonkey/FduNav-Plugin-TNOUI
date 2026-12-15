"""Derive selectable plan and oblique geometry from the same solids as the plates."""
import json
from pathlib import Path
import shapely as s
from shapely.affinity import translate
from shapely.ops import nearest_points

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "atlas"

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def coords(a):
    return list(zip(a[::2], a[1::2]))

def shape(a, holes=()):
    return s.make_valid(s.Polygon(coords(a), [coords(h) for h in holes]))

def polygons(geom):
    if geom.geom_type == 'Polygon':
        if geom.area > 0.25:
            yield geom
    elif hasattr(geom, "geoms"):
        for child in geom.geoms:
            yield from polygons(child)

def project(solid, base, top):
    """Orthographic roof, floor and projected faces including courtyard returns."""
    for part in polygons(solid):
        yield translate(part, yoff=-base)
        yield translate(part, yoff=-top)
        for ring in [part.exterior, *part.interiors]:
            for (x, y), (u, v) in zip(ring.coords, list(ring.coords)[1:]):
                if abs(u-x) > .001:
                    yield s.Polygon([(x, y-base), (u, v-base), (u, v-top), (x, y-top)])

def rings(faces):
    union = s.union_all(faces, grid_size=.02).simplify(.38, preserve_topology=True)
    return [[round(value, 1) for pt in list(r.coords)[:-1] for value in pt]
            for part in polygons(union) for r in [part.exterior, *part.interiors]
            if s.Polygon(r).area > .5]

def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n', encoding="utf8")

def build(site):
    data = read(OUT / (site + ".json"))
    heights_file = OUT / (site + "-heights.json")
    heights = read(heights_file)
    solids = read(ROOT / "artifacts" / "geodata" / site / "solids.json")
    shapes = [shape(b['a'], b.get('holes') or []) for b in solids]
    index = s.STRtree(shapes)
    plan, air, markers = {}, {}, {}
    if site=='fenglin':
        sports=read(ROOT/'artifacts'/'geodata'/site/'plate.json')['pitches']
        roof=next(p for p in sports if p.get('roof'))
        f='枫林屋顶田径场'
        markers[f]={'outline':roof['outline'],'onRoof':True}
        plan[f]=[roof['outline']]
        air[f]=rings([translate(shape(roof['outline']),yoff=-heights[f])])
    for p in data['places']:
        name = p['name']
        if not p.get('outline'):
            continue
        if p.get('islands'):
            plan[name]=[p['outline'],*p['islands']]
            air[name]=plan[name]
            continue
        if p.get('ground') and not p.get('members'):continue
        if not p.get('structure') and p['kind'] == '运动园景' and not any(k in name for k in ('体育馆', '体育活动中心','凉亭')):
            continue
        if p.get('members'):
            # A compound's selected area is the exact union of the solid roofs
            # and wall projections. Keep the gaps and unrelated buildings clear.
            roofs=[]
            sides=[]
            for a in p['members']:
                j=next(j for j,b in enumerate(solids) if b['a']==a)
                roofs.append(shapes[j])
                sides.extend(project(shapes[j],solids[j]['from'],solids[j]['z']))
            plan[name]=rings(roofs)
            air[name]=rings(sides)
            if p.get('ground'):heights.pop(name,None)
            assert len(plan[name])>=len(p['members']),name
            continue
        mask = shape(p['outline'])
        top, sides, z = [], [], 0
        for i in sorted(index.query(mask)):
            part, solid = shapes[i], solids[i]
            if solid.get("hub") and name == '光华楼':
                clipped = part
            else:
                clipped = part.intersection(mask)
                if clipped.area < max(.5, .45 * min(mask.area, part.area)):
                    continue
            if not solid.get('hub'):
                top.append(clipped)
            sides.extend(project(clipped, solid['from'], solid['z']))
            if not solid.get("hub") and (part.covers(s.Point(p['x'], p['y'])) or z == 0):
                z = max(z, solid['z'])
        if not sides:
            raise ValueError('No model under selectable building: '+name)
        if z and not name.startswith("光华楼"):
            heights[name] = round(z, 1)
        if top and (len(top) > 1 or not top[0].equals(mask)):
            plan[name] = rings(top)
        air[name] = rings(sides)
        assert air[name], name
    # Indoor service locations select the known parent structure. Never invent
    # floor plans or a specific tower within an unnumbered housing compound.
    if site=='zhangjiang':
        for n,host in [('张江图书馆','张江计算机楼'),('张江图书馆自习空间','张江学生餐厅'),('张江学生事务服务大厅','张江生活组团')]:
            source=next(p for p in data['places'] if p['name']==host)
            markers[n]={'outline':source['outline'],'hostName':host,'shared':True}
            plan[n]=plan.get(host,[source['outline']])
            air[n]=air[host]
            heights[n]=heights[host]
    # A geometric centroid can fall inside a courtyard. Locate the nearest
    # interior point valid for both projections, retaining the old anchor
    # where possible. The Fudanyuan pin deliberately represents its lawn.
    def region(rings):
        result=s.Polygon()
        for ring in rings: result=result.symmetric_difference(shape(ring))
        return result
    for p in data['places']:
        n=p['name']
        if n not in air or p.get('ground') or p.get('islands'):continue
        z=round(heights.get(n,0),1)
        base=region(plan[n] if n in plan else [p['outline']])
        displayed=translate(region(air[n]),yoff=z)
        target=base.intersection(displayed)
        assert target.area>1,(n,target.area,z)
        pt=s.Point(p['x'],p['y'])
        if not target.covers(pt):
            safe=target.buffer(-1.5)
            if safe.is_empty:safe=target.buffer(-.2)
            u=nearest_points(pt,safe)[1] if not safe.is_empty else target.representative_point()
            markers.setdefault(n,{}).update(x=round(u.x,1),y=round(u.y,1))
    write(heights_file, {name: round(value, 1) for name, value in heights.items()})
    print(site, len(air), 'building silhouettes,', len(plan), 'split or hollow plans')
    return plan, air, markers

if __name__ == "__main__":
    result = {'plan':{}, 'air':{}, 'markers':{}}
    for site in ['handan', 'jiangwan', 'fenglin', 'zhangjiang']:
        plan, air, markers = build(site)
        result['markers'].update(markers)
        result['air'].update(air)
        result['plan'].update(plan)
    write(OUT / 'projections.json', result)
