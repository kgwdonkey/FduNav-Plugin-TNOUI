"""Run in artifacts/geodata with Geofabrik Shanghai city.gpkg. World coordinates match the 1.0 atlas."""
from pathlib import Path
from collections import defaultdict
import shapely, json, sqlite3, struct
from shapely import box
from shapely.affinity import affine_transform

db=sqlite3.connect('file:city.gpkg?mode=ro',uri=True)
X,Y,W,H=-750,-710,3072,2816
clip=box(X,Y,X+W,Y+H)
def geo(tab):
    for label,kind,blob in db.execute('select name,fclass,geom from gis_osm_'+tab+'_free'):
        fmt=blob[3]>>1&7
        if fmt:
            a,b,c,d=struct.unpack_from('<dddd',blob,8)
        else:
            a,c=struct.unpack_from('<dd',blob,13);b,d=a,c
        if b<121.483 or a>121.515 or c>31.311 or d<31.285:continue
        shape=shapely.from_wkb(blob[8+[0,32,48,48,64][fmt]:])
        g=affine_transform(shape,[103000,0,0,-120000,852-103000*121.4996,426+120000*31.3006])
        if not g.is_valid:g=shapely.make_valid(g)
        if g.is_empty or not g.intersects(clip):continue
        yield label,kind,g
def lines(g):
    if hasattr(g,'geoms'):
        for sub in g.geoms: yield from lines(sub)
    elif g.geom_type in ['Polygon','LineString']:
        points=g.exterior.coords if g.geom_type=='Polygon' else g.coords
        yield [round(v,1) for p in points for v in p]
d=defaultdict(list)
pois=[]
for tab in ['landuse_a','water_a','waterways','roads','railways','pois_a','pois','transport','traffic','buildings_a']:
    for name,k,g in geo(tab):
        tag=None
        if tab=='landuse_a': tag='trees' if k in ('forest','park','meadow','grass','scrub','recreation_ground') else 'blocks' if k in ('commercial','residential','retail','industrial') else None
        if tab=='roads':
            if k in ('motorway','trunk','primary'):tag='boulevard'
            elif k in ('secondary','tertiary'):tag='road'
            elif k in ('minor','residential','unclassified','service','living_street'):tag='minor'
            elif k in ('pedestrian','track','footway','cycleway','path','steps'):tag='path'
        if tab=='railways' and k in ('rail','subway','light_rail'):tag='rail'
        if tab=='water_a':tag='water'
        if tab=='waterways' and k in ('river','canal','stream'):tag='stream'
        if tab=='buildings_a':tag='building'
        if tab=='pois_a' and k in ('pitch','track','stadium'):tag='sport'
        if tab=='pois_a' and k in ('university','school') and name and '复旦大学' in name:tag='academy'
        q=g.centroid
        if name and clip.contains(q):
            item=[name,round(q.x,1),round(q.y,1),k,tab]
            if tab in ['buildings_a','pois','pois_a','transport','traffic','landuse_a']:pois.append(item)
        if tag:
            d[tag].extend(lines(g.intersection(clip)))
Path('raw.json').write_text(json.dumps(pois,ensure_ascii=False),encoding='utf8')
Path('plate.json').write_text(json.dumps(d,separators=(',',':')),encoding='utf8')
print([(k,len(v)) for k,v in d.items()])
