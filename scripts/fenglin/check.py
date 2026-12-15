"""Offline integrity checks for the two Fenglin JSON products."""
from pathlib import Path
import json
import math
import re
import shapely as s

root = Path(__file__).resolve().parents[2]
atlas = json.loads((root / 'src/atlas/fenglin.json').read_text('utf8'))
plate = json.loads((root / 'artifacts/geodata/fenglin/plate.json').read_text('utf8'))


def points(array):
    assert len(array) % 2 == 0 and all(math.isfinite(v) for v in array)
    return list(zip(array[::2], array[1::2]))


def poly(array):
    shape = s.Polygon(points(array))
    assert shape.is_valid and shape.area > 0
    return shape


places = {p['name']: p for p in atlas['places']}
assert len(places) == len(atlas['places'])
assert set(atlas['major']) <= places.keys()
assert len(atlas['anchors']) == len(atlas['regions']) == 4
assert all(places[anchor]['zone'] == zone
           for zone, anchor in zip(atlas['regions'], atlas['anchors']))
for key in ('academy', 'building', 'plaza', 'trees', 'blocks', 'lawn', 'water', 'sport'):
    for vector in plate[key]:
        poly(vector)

regions = {zone: s.union_all([poly([float(n) for n in section.split()])
                              for section in parts])
           for zone, parts in atlas['regions'].items()}
for label, place in places.items():
    point = s.Point(place['x'], place['y'])
    assert 'id' not in place and label.startswith('枫林')
    if 'outline' in place:
        assert poly(place['outline']).buffer(.15).covers(point), label
    if not place.get('address','').startswith('校外'):
        assert regions[place['zone']].buffer(.25).covers(point), label
for road in atlas['streets']:
    assert set(road['near']) <= places.keys() and road['near']
    assert re.fullmatch(r'(M-?[\d.]+,-?[\d.]+(?: -?[\d.]+,-?[\d.]+)+)+',road['line'])
    left, top, right, bottom = road['bounds']
    assert all(left <= x <= right and top <= y <= bottom and -90 <= a <= 90
               for x, y, a in road['placements'])
assert len(plate['building']) == len(plate['buildingLevels'])
campus = s.union_all(list(regions.values()))
buildings = [poly(x) for x in plate['building']]
campus_buildings = [g for g in buildings if campus.intersects(g) and
                    g.intersection(campus).area > .5*g.area]
for i, shape in enumerate(campus_buildings):
    assert all(shape.intersection(other).area <= .5 for other in campus_buildings[i+1:])
solid = s.union_all(campus_buildings)
for road_class in ('path','minor','road','boulevard'):
    for segment in plate[road_class]:
        line=s.LineString(points(segment))
        if campus.intersects(line):
            assert line.intersection(solid).length <= .5
for pitch in plate['pitches']:
    if pitch.get('roof'):
        assert poly(pitch['building']).buffer(.1).covers(poly(pitch['outline']))
assert sum(1 for q in plate['pitches'] if q.get('roof')) == 1
print('Fenglin OK:',len(places),'places,',len(campus_buildings),'campus buildings,',
      len(atlas['streets']),'named streets,',atlas['paths'].count('M'),'unnamed segments')
