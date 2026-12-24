#!/usr/bin/env python3
"""
What lies round Weat's land, for the maps of its admin pages (src/components/WeatAdminLandView.tsx): one photograph from the air,
north up, of all its parts and MARGINS_M more round them, and what the roads and the places on it are called.

  python scripts/weat_aerial.py picture   public/weat/air/around.webp, and where it lies: src/weat/around.json
  python scripts/weat_aerial.py names     its roads and places: src/weat/around.json

The photograph is USDA's (NAIP, 2024, public domain), by Microsoft's Planetary Computer; the names are OpenStreetMap's (ODbL).
To be made anew once there is land where there was none.
"""
import json, math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from importlib import import_module
land = import_module('weat-map')

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = f'{ROOT}/src/weat/around.json'
# So much more to the west and east, and to the south and north: a wide screen shows as much beside the land.
MARGINS_M = (5000, 3000)
YEAR = '2024'
# So many metres of the ground to a point of the photograph.
METRES = 6
# How far a road's line may stray from the real one (m).
STRAY_M = 6
CLASSES = ('motorway', 'trunk', 'primary', 'secondary')
# A site has its name from so large on (m²); one that is but a firm's or a trade park's, from the second.
SITE_M2, FIRM_M2 = 60_000, 200_000

def bounds():
    """From where to where it goes, in whole points of it (UTM metres): west, south, east, north."""
    corners = [(0, 0), *((p['x'], p['z']) for p in json.load(open(f'{ROOT}/src/weat/land.json'))['parts'])]
    at = np.array([land.to_utm(x + dx, z + dz) for x, z in corners for dx in (0, land.PART_SIZE) for dz in (0, land.PART_SIZE)])
    lo, hi = at.min(0) - MARGINS_M, at.max(0) + MARGINS_M
    return (*(math.floor(v / METRES) * METRES for v in lo), *(math.ceil(v / METRES) * METRES for v in hi))

def degrees(west, south, east, north):
    from pyproj import Transformer
    back = Transformer.from_crs(32610, 4326, always_xy=True)
    lon, lat = back.transform([west, west, east, east], [south, north, south, north])
    return min(lon), min(lat), max(lon), max(lat)

def session():
    import requests
    from requests.adapters import HTTPAdapter, Retry
    s = requests.Session()
    s.headers['User-Agent'] = 'voxel-map-maker/1.0'
    s.mount('https://', HTTPAdapter(max_retries=Retry(6, backoff_factor=4, status_forcelist=(429, 500, 502, 503, 504), allowed_methods=None)))
    return s

def keep(**more):
    told = {**(json.load(open(OUT)) if os.path.exists(OUT) else {}), **more}
    row = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    rows = lambda v: '[\n' + ',\n'.join('    ' + row(q) for q in v) + '\n  ]' if isinstance(v, list) and v and not isinstance(v[0], (int, float)) else row(v)
    with open(OUT, 'w') as f: f.write('{\n' + ',\n'.join(f'  "{k}": {rows(told[k])}' for k in ('picture', 'places', 'roads') if k in told) + '\n}\n')

def picture():
    import rasterio
    from PIL import Image
    from rasterio.enums import Resampling
    from rasterio.transform import from_origin
    from rasterio.warp import reproject
    west, south, east, north = bounds()
    s = session()
    r = s.post('https://planetarycomputer.microsoft.com/api/stac/v1/search', json={'collections': ['naip'], 'bbox': degrees(west, south, east, north), 'datetime': f'{YEAR}-01-01T00:00:00Z/{YEAR}-12-31T23:59:59Z', 'limit': 100})
    r.raise_for_status()
    out = np.zeros((3, (north - south) // METRES, (east - west) // METRES), np.uint8)
    for item in sorted(r.json()['features'], key=lambda i: i['properties']['datetime'], reverse=True):
        signed = s.get('https://planetarycomputer.microsoft.com/api/sas/v1/sign', params={'href': item['assets']['image']['href']})
        signed.raise_for_status()
        with rasterio.open(signed.json()['href']) as d:
            # (Read as small as it is wanted: its file holds it so.)
            k = METRES / d.res[0]
            small = d.read((1, 2, 3), out_shape=(3, round(d.height / k), round(d.width / k)), resampling=Resampling.average)
            at = d.transform * d.transform.scale(d.width / small.shape[2], d.height / small.shape[1])
            part = np.zeros_like(out)
            reproject(small, part, src_transform=at, src_crs=d.crs, src_nodata=0, dst_transform=from_origin(west, north, METRES, METRES), dst_crs='EPSG:32610', dst_nodata=0, resampling=Resampling.bilinear)
        bare = ~out.any(0)
        out[:, bare] = part[:, bare]
        print(item['id'], f'{(~out.any(0)).mean():.1%} still bare', flush=True)
    os.makedirs(f'{ROOT}/public/weat/air', exist_ok=True)
    path = f'{ROOT}/public/weat/air/around.webp'
    Image.fromarray(out.transpose(1, 2, 0)).save(path, quality=62, method=6)
    x, z = land.to_cells(west, north)
    # (Its corner in the world's metres, and how far it goes to the east and to the south.)
    keep(picture=dict(x=round(x, 1), z=round(z, 1), w=east - west, h=north - south))
    print(out.shape, f'{os.path.getsize(path) / 1e6:.2f} MB')

def names():
    from pyproj import Transformer
    from shapely.geometry import LineString, MultiLineString, Polygon, box
    from shapely.ops import linemerge, polygonize, unary_union
    lon0, lat0, lon1, lat1 = degrees(*bounds())
    r = session().post('https://overpass-api.de/api/interpreter', data={'data': f'''[out:json][timeout:180][bbox:{lat0},{lon0},{lat1},{lon1}];(
        way[highway~"^({'|'.join(CLASSES)})$"];node[place~"^(city|town|suburb|neighbourhood)$"][name];
        wr[aeroway=aerodrome][name];wr[leisure=stadium][name];wr[amenity=university][name];wr[tourism=theme_park][name];wr[shop=mall][name];wr[landuse=commercial][name];);out geom;'''})
    r.raise_for_status()
    if 'remark' in r.json(): raise SystemExit(f"overpass: {r.json()['remark']}")
    project = Transformer.from_crs(4326, 32610, always_xy=True)
    cells = lambda geometry: [land.to_cells(*project.transform(p['lon'], p['lat'])) for p in geometry if p]
    west, south, east, north = bounds()
    whole = Polygon([land.to_cells(*p) for p in ((west, south), (west, north), (east, north), (east, south))])
    roads, places = {}, []
    for e in r.json()['elements']:
        t = e['tags']
        if t.get('highway'):
            # A freeway goes by its number.
            name = t['ref'].split(';')[0].replace('CA ', 'SR ') if t['highway'] == 'motorway' and t.get('ref') else t.get('name')
            if name: roads.setdefault((CLASSES.index(t['highway']), name), []).append(LineString(cells(e['geometry'])))
        elif t.get('place'): places.append((t['place'], t['name'], *land.to_cells(*project.transform(e['lon'], e['lat']))))
        else:
            rings = [cells(e['geometry'])] if e['type'] == 'way' else [list(g.exterior.coords) for g in polygonize(unary_union([LineString(cells(w['geometry'])) for w in e['members'] if w.get('role') == 'outer' and len(w.get('geometry') or []) > 1]))]
            shapes = [g for ring in rings if len(ring) > 3 for g in [Polygon(ring).buffer(0)] if not g.is_empty]
            size = sum(g.area for g in shapes)
            if size >= (FIRM_M2 if 'landuse' in t else SITE_M2):
                at = max(shapes, key=lambda g: g.area).centroid
                places.append(('site', t['name'], at.x, at.y, size))
    lines = []
    for (level, name), ways in sorted(roads.items()):
        g = unary_union(ways)
        g = (linemerge(g) if isinstance(g, MultiLineString) else g).intersection(whole)
        for l in getattr(g, 'geoms', [g]):
            if l.geom_type == 'LineString' and l.length > 60: lines.append(dict(name=name, level=level, at=[round(v) for p in l.simplify(STRAY_M).coords for v in p]))
    from shapely.geometry import Point
    ORDER = ('city', 'town', 'site', 'suburb', 'neighbourhood')
    # (The largest first: where there is no room for all, the others are left out.)
    places.sort(key=lambda p: (ORDER.index(p[0]), -sum(p[4:]), p[1]))
    once = {n: dict(name=n, kind=k, x=round(x), z=round(z)) for k, n, x, z, *_ in reversed(places) if whole.contains(Point(x, z))}
    keep(roads=lines, places=list(once.values())[::-1])
    print(len(lines), 'lines,', len(once), 'places,', os.path.getsize(OUT) // 1000, 'KB')

if __name__ == '__main__':
    DO = {'picture': picture, 'names': names}
    if len(sys.argv) != 2 or sys.argv[1] not in DO: sys.exit(__doc__)
    DO[sys.argv[1]]()
