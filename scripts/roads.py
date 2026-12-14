"""Build read-only Handan road geometry from the same local Geofabrik/OSM
snapshot and academic polygons as the building atlas. No live routing."""
from pathlib import Path
from collections import defaultdict, Counter
import shapely as s, sqlite3, struct, json
from shapely.affinity import affine_transform
d=Path(__file__).resolve().parents[1]/'artifacts'/'geodata'
plate=json.loads((d/'plate.json').read_text())
blocks=[s.Polygon(list(zip(a[::2],a[1::2]))) for a in plate['academy']]
assert len(blocks)==17 and blocks[4].contains(s.Point(981,262))
campus=s.union_all(blocks[4:]).buffer(1)
outline=campus.buffer(30)
db=sqlite3.connect((d/'city.gpkg').as_uri()+'?mode=ro',uri=True)
roads=defaultdict(list)
for name,kind,blob in db.execute('select name,fclass,geom from gis_osm_roads_free'):
    fmt=blob[3]>>1&7
    if fmt:
        x,r,y,t=struct.unpack_from('<dddd',blob,8)
        if r<121.488 or x>121.507 or y>31.307 or t<31.289:continue
    raw=s.from_wkb(blob[8+[0,32,48,48,64][fmt]:])
    line=affine_transform(raw,[103000,0,0,-120000,852-103000*121.4996,426+120000*31.3006])
    if outline.intersects(line):roads[name,kind].append(line)
db.close()

import math
def parts(lines,minimum=1):
    shape=s.line_merge(s.union_all(lines).intersection(campus))
    return sorted([g.simplify(.6) for g in s.get_parts(shape) if g.geom_type=='LineString' and g.length>=minimum],key=lambda g:-g.length)
def path(g):
    return 'M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in g.coords)
root=d.parents[1]
places=json.loads((root/'src/places.json').read_text('utf8'))
streets=[]
shortcuts=[]
for (name,kind),curves in sorted(roads.items(),key=lambda row:str(row[0])):
    if kind not in ('service','footway','steps','path','pedestrian'):continue
    lines=parts(curves,8)
    if not lines:continue
    if not name:
        shortcuts.extend(path(g) for g in lines if g.length>12)
        continue
    line=lines[0]
    positions=[]
    for pct in (.5,.36,.64,.21,.79,.1,.9,.28,.72,.43,.57):
        m=line.length*pct
        x,y=line.interpolate(m).coords[0]
        a,b=line.interpolate(max(0,m-15)).coords[0]
        c,e=line.interpolate(min(line.length,m+15)).coords[0]
        angle=math.degrees(math.atan2(e-b,c-a))
        angle=(angle+90)%180-90
        positions.append([round(x,1),round(y,1),round(angle)])
    x,y,_=positions[0]
    merged=s.union_all(lines)
    near=[]
    for p in places:
        if p.get('approx') or p['kind']=='出入口' or len(p['name'])>15:continue
        delta=merged.distance(s.Point(p['x'],p['y']))
        if delta<=80:near.append((delta,p['name']))
    aliases=''
    zone='本部'
    if name=='政肃路':zone='南区'
    if name=='国福路':zone='邯郸路以南'
    if name=='本北高速':
        name='本部北区通道'
        aliases='本北高速'
        zone='本部至北区'
    streets.append(dict(name=name,aliases=aliases,zone=zone,kind='校内道路',x=x,y=y,
        line=''.join(path(g) for g in lines),bounds=list(map(lambda n:round(n,1),merged.bounds)),
        near=[n for _,n in sorted(near)[:5]],placements=positions,
        level=0 if merged.length>480 else 1 if merged.length>130 else 2))
print('Campus roads:',len(streets),'unnamed segments:',len(shortcuts))
for road in streets:print(road['name'],road['zone'],road['near'])
(root/'src/roads.json').write_text(json.dumps(dict(streets=streets,paths=''.join(shortcuts)),ensure_ascii=False,separators=(',',':')),encoding='utf8')
