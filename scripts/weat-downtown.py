#!/usr/bin/env python3
"""Draws the plan of downtown San José that the page shows who will not tell where they are (src/components/WeatRefused.tsx).

  uv venv && uv pip install numpy pillow shapely pyproj requests
  python scripts/weat-downtown.py fetch <folder>   what is there, of OpenStreetMap (ODbL), into a folder
  python scripts/weat-downtown.py make <folder>    the plan out of it: public/weat/downtown.png, and src/weat/downtown.json:
                                                    the names written on it, and places on its streets (shares of it)

A pixel to a metre, in the colours the world's own map has, turned as that is. It is the square of the world CORNER and
SIDE tell, the same as in src/weat/downtown.ts.
"""
import json, math, os, sys

# Of the world's cells (x, z), and the world's middle and turn as scripts/weat-map.py has them.
CORNER, SIDE = (4608, -256), 1024
CENTRE, TURN_DEG = (594362, 4134887), 31.88
# What each is called there, and here where that is not how it is known.
NAMES = {'Saint James Park': 'St. James Park', 'San José City Hall': None, 'San Pedro Square': None, 'Plaza de San José': None, 'San José State University Main Campus': 'San José State University'}
# So many places a pin is put down at, so far from the edges (of the side).
PLACES, MARGIN = 40, 0.12
# Drawn so many times larger, then made smaller: a pixel is of the tone most of it has.
OVER = 3
PIXELS = 1024
ROOT = os.path.join(os.path.dirname(__file__), '..')

GROUND, GRASS, WATER, LOT, PLAZA = '#b9b4a8', '#5c8f3d', '#2f86a8', '#8f9094', '#cbbf9f'
ROAD, PATH, RAIL, TREE = '#54575c', '#d3ccbe', '#5c5048', '#4b7d37'
ROOFS, EDGE = ('#dedad1', '#d2cec5', '#e6e3dc', '#c9c2b4'), '#8b867b'
# How wide each kind of street is, where the map does not say (m).
WIDE = {'motorway': 14, 'motorway_link': 7, 'trunk': 14, 'primary': 17, 'secondary': 15, 'tertiary': 13, 'residential': 10, 'unclassified': 10, 'living_street': 7, 'service': 4.5, 'busway': 7}
ON_FOOT = {'footway': 2, 'path': 2, 'pedestrian': 5, 'cycleway': 2.5, 'steps': 2}

def fetch(folder):
    import requests
    around = '37.3275,-121.8990,37.3435,-121.8790'
    kinds = ['building', 'highway', 'railway', 'leisure', 'natural', 'waterway', 'landuse', 'amenity=parking', 'amenity=university']
    asked = ''.join(f'way[{k}]({around});relation[{k}]({around});' for k in kinds)
    r = requests.post('https://overpass-api.de/api/interpreter', headers={'User-Agent': 'voxel-map-maker/1.0'}, data={'data': f'[out:json][timeout:120];({asked}node[natural=tree]({around}););out geom;'})
    r.raise_for_status()
    open(f'{folder}/osm.json', 'wb').write(r.content)

def make(folder):
    from PIL import Image, ImageDraw
    from pyproj import Transformer
    from shapely.geometry import LineString, MultiPolygon, Polygon
    from shapely.ops import polygonize, unary_union
    to_utm = Transformer.from_crs(4326, 32610, always_xy=True).transform
    cos, sin = math.cos(math.radians(TURN_DEG)), math.sin(math.radians(TURN_DEG))
    k = PIXELS * OVER / SIDE
    def at(p):
        x, y = to_utm(p['lon'], p['lat'])
        e, n = x - CENTRE[0], y - CENTRE[1]
        return (e * cos - n * sin + 512 - CORNER[0]) * k, (-e * sin - n * cos + 512 - CORNER[1]) * k
    picture = Image.new('RGB', (PIXELS * OVER,) * 2, GROUND)
    pen = ImageDraw.Draw(picture)

    def shapes(e):
        """The ground a way or a relation covers."""
        if e['type'] == 'way':
            ring = [at(p) for p in e.get('geometry', [])]
            return [Polygon(ring).buffer(0)] if len(ring) > 3 and ring[0] == ring[-1] else []
        def rings(role):
            lines = [LineString([at(p) for p in m['geometry']]) for m in e.get('members', []) if m['type'] == 'way' and m.get('role') == role and len(m.get('geometry', [])) > 1]
            return unary_union(list(polygonize(unary_union(lines)))) if lines else Polygon()
        return [rings('outer').difference(rings('inner'))]
    def fill(shape, tone, edge=None):
        for part in shape.geoms if isinstance(shape, MultiPolygon) else [shape]:
            if part.is_empty or part.geom_type != 'Polygon': continue
            if not part.interiors:
                pen.polygon(list(part.exterior.coords), fill=tone)
            else:
                mask = Image.new('1', picture.size)
                on = ImageDraw.Draw(mask)
                on.polygon(list(part.exterior.coords), fill=1)
                for hole in part.interiors: on.polygon(list(hole.coords), fill=0)
                picture.paste(tone, mask=mask)
            if edge: [pen.line(list(r.coords), fill=edge, width=round(1.4 * k)) for r in (part.exterior, *part.interiors)]
    def line(e, wide, tone):
        points = [at(p) for p in e['geometry']]
        w = max(1, round(wide * k))
        pen.line(points, fill=tone, width=w, joint='curve')
        for x, y in points: pen.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=tone)

    all_ = json.load(open(f'{folder}/osm.json'))['elements']
    of = lambda key, *values: [e for e in all_ if e['type'] != 'node' and (e.get('tags', {}).get(key) in values if values else key in e.get('tags', {}))]
    under = lambda e: e['tags'].get('tunnel') not in (None, 'no') or str(e['tags'].get('layer', '0')).startswith('-') or e['tags'].get('indoor') == 'yes'
    for e in of('amenity', 'parking'):
        if e['tags'].get('parking') in (None, 'surface'): [fill(s, LOT) for s in shapes(e)]
    for e in of('landuse', 'grass', 'recreation_ground', 'village_green') + of('leisure', 'park', 'garden', 'pitch') + of('natural', 'wood', 'scrub', 'grassland'): [fill(s, GRASS) for s in shapes(e)]
    for e in of('natural', 'water'): [fill(s, WATER) for s in shapes(e)]
    for e in of('waterway', 'river', 'stream'):
        if e['type'] == 'way' and not under(e): line(e, 9, WATER)
    ways = [e for e in of('highway') if e['type'] == 'way' and not under(e)]
    for e in ways:
        kind = e['tags']['highway']
        if kind not in ON_FOOT: continue
        if e['tags'].get('area') == 'yes': [fill(s, PLAZA) for s in shapes(e)]
        else: line(e, ON_FOOT[kind], PATH)
    for e in sorted((e for e in ways if e['tags']['highway'] in WIDE), key=lambda e: WIDE[e['tags']['highway']]): line(e, WIDE[e['tags']['highway']], ROAD)
    for e in of('railway', 'light_rail', 'rail', 'tram'):
        if e['type'] == 'way' and not under(e): line(e, 1.6, RAIL)
    for e in of('building'):
        if not under(e): [fill(s, ROOFS[e['id'] % len(ROOFS)], EDGE) for s in shapes(e)]
    # (The freeway goes over what is below it.)
    for e in ways:
        if e['tags']['highway'].startswith('motorway') and e['tags'].get('bridge'): line(e, WIDE[e['tags']['highway']], ROAD)
    for e in all_:
        if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'tree':
            x, y = at(e)
            r = 2.6 * k
            pen.ellipse([x - r, y - r, x + r, y + r], fill=TREE)
    out = picture.resize((PIXELS,) * 2, Image.BOX).quantize(48, dither=Image.Dither.NONE)
    out.save(f'{ROOT}/public/weat/downtown.png', optimize=True)

    share = lambda v: round(v / (PIXELS * OVER), 3)
    names = []
    for name, known in NAMES.items():
        found = [s for e in all_ if e['type'] != 'node' and e.get('tags', {}).get('name') == name for s in shapes(e)]
        if not found: print('not on the map:', name); continue
        shape = max(found, key=lambda s: s.area).intersection(Polygon([(0, 0), (0, PIXELS * OVER), (PIXELS * OVER,) * 2, (PIXELS * OVER, 0)]))
        names.append([known or name, share(shape.centroid.x), share(shape.centroid.y)])
    streets = [LineString([at(p) for p in e['geometry']]) for e in ways if e['tags']['highway'] in ('primary', 'secondary', 'tertiary', 'residential')]
    inside = lambda p: all(MARGIN < share(v) < 1 - MARGIN for v in (p.x, p.y))
    points = [p for l in sorted(streets, key=lambda l: l.wkt) for p in (l.interpolate(0.5, normalized=True),) if inside(p)]
    # (One at a time, each the farthest from those there are; and then by turns from all over.)
    chosen = points[:1]
    while len(chosen) < PLACES: chosen.append(max(points, key=lambda p: min(p.distance(q) for q in chosen)))
    json.dump({'names': names, 'places': [[share(p.x), share(p.y)] for p in chosen]}, open(f'{ROOT}/src/weat/downtown.json', 'w'), ensure_ascii=False)

if __name__ == '__main__':
    {'fetch': fetch, 'make': make}[sys.argv[1]](sys.argv[2])
