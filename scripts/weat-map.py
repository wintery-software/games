#!/usr/bin/env python3
"""Makes Weat's land: a square kilometre of a real town, a cell to a metre (src/weat/grid.ts), out of open data.

  uv venv && uv pip install numpy scipy pillow shapely pyproj requests laspy lazrs rasterio contourpy duckdb
  python scripts/weat-map.py fetch <folder>   what is there, into a folder (some 750 MB); what the folder has already is not asked for again
  python scripts/weat-map.py make <folder>    the land out of it: public/weat/<id>.bin (or public/weat/city, see PART_FOLDER) and src/weat/land.json
  python scripts/weat-map.py block <folder>   the same, only what is drawn finely (weat_town.py, weat_block.py) made anew
  python scripts/weat-map.py checks <folder>    what there is to look through of it on Weat's admin page: src/weat/mapChecks.json (`make` does this too)
  python scripts/weat-map.py facts <folder>   what is told of the part on the admin page: src/weat/landFacts.json (`make` and `block` do this too)
  python scripts/weat-map.py calibrate <folder> what the map has wrong there: scripts/weat-calibrated.json (weat_calibrate.py)
  python scripts/weat-map.py places <folder…> what each place is called, for the maps: src/weat/places.json
  python scripts/weat-map.py fences <folder…> where its fences and walls go, as lines: src/weat/fences.json (weat-fences.mjs)

The land is several such squares side by side: WEAT_PART says which (weat_part.py), each with a folder of its own.

What it is made from:
  OpenStreetMap (ODbL), by the Overpass API: where the buildings, streets, paths, rails, lines and trees are.
  USGS 3DEP lidar, 2020 (public domain): how high the ground, the roofs and the trees are.
  USDA NAIP aerial photographs (public domain), by USGS and by Microsoft's Planetary Computer: what covers the ground and
  the roofs where the map does not say.
  Overture Maps (ODbL and CC BY), by its release on AWS: buildings that cities, counties and Microsoft know and the map does not.
  What these tell together of buildings that the map lacks or has otherwise (weat_calibrate.py), and what was told by hand
  after looking (weat_corrections.py).

Where it lies is told by CENTRE and TURN_DEG, the same as in src/weat/geo.ts: metres of UTM zone 10 north, turned so
that the town's streets go along x and z.
"""
import gzip, hashlib, io, json, math, os, pickle, struct, sys
from collections import defaultdict
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import weat_sure  # (before any shape is cut)
from weat_corrections import corrected, raised
from weat_part import IS_FIRST, PAD, PART, PART_SIZE, risen, sea_at, SIZE
from weat_fine import ease, pass_under, ramp

CENTRE = (594362, 4134887)
TURN_DEG = 31.88
COS, SIN = math.cos(math.radians(TURN_DEG)), math.sin(math.radians(TURN_DEG))
HEIGHT, CHUNK = 64, 16
# Where a part's own first cell lies from the first part's middle.
# In public/weat: the first six parts are kept with the code; the city's others are too large for that, and lie in a folder of their own (.gitignore).
PART_FOLDER = '' if tuple(PART) in ((0, 0), (-1024, 0), (-1024, -1024), (-2048, -1024), (-3072, -1024), (4608, -256)) else 'city/'
FROM = tuple(PART_SIZE / 2 - p + PAD for p in PART)
ROOT = os.path.join(os.path.dirname(__file__), '..')
MARGIN = 48

def to_cells(east, north):
    e, n = east - CENTRE[0], north - CENTRE[1]
    return e * COS - n * SIN + FROM[0], -e * SIN - n * COS + FROM[1]
def to_utm(x, z):
    a, b = x - FROM[0], z - FROM[1]
    return CENTRE[0] + a * COS - b * SIN, CENTRE[1] - a * SIN - b * COS

# ── Fetching ──

def fetch(folder):
    import concurrent.futures as cf
    import laspy, requests
    from pyproj import Transformer
    from requests.adapters import HTTPAdapter, Retry
    s = requests.Session()
    s.headers['User-Agent'] = 'voxel-map-maker/1.0'
    s.mount('https://', HTTPAdapter(pool_maxsize=16, max_retries=Retry(6, backoff_factor=4, status_forcelist=(429, 500, 502, 503, 504), allowed_methods=None)))
    os.makedirs(folder, exist_ok=True)
    lacks = lambda name: not os.path.exists(f'{folder}/{name}')
    def keep(name, write):
        # (Whole or not at all: one broken off is asked for again.)
        ext = os.path.splitext(name)[1]
        write(f'{folder}/coming{ext}')
        os.replace(f'{folder}/coming{ext}', f'{folder}/{name}')
    def keep_bytes(name, b): keep(name, lambda path: open(path, 'wb').write(b))
    back = Transformer.from_crs(32610, 4326, always_xy=True)
    ends = [to_utm(x, z) for x in (-MARGIN, SIZE + MARGIN) for z in (-MARGIN, SIZE + MARGIN)]
    west, east = (round(f(e for e, _ in ends)) for f in (min, max))
    south, north = (round(f(n for _, n in ends)) for f in (min, max))
    corners = [back.transform(x, y) for x in (west, east) for y in (south, north)]
    lon0, lon1 = min(c[0] for c in corners), max(c[0] for c in corners)
    lat0, lat1 = min(c[1] for c in corners), max(c[1] for c in corners)
    if lacks('osm.json'):
        r = s.post('https://overpass-api.de/api/interpreter', data={'data': f'[out:json][timeout:120];nwr({lat0},{lon0},{lat1},{lon1});out geom;'})
        r.raise_for_status()
        if 'remark' in r.json(): raise SystemExit(f"overpass: {r.json()['remark']}")
        keep_bytes('osm.json', r.content)
    w, h = east - west, north - south
    if lacks('naip.tif'):
        r = s.get('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage', params={'bbox': f'{west},{south},{east},{north}', 'bboxSR': 32610, 'imageSR': 32610, 'size': f'{w},{h}', 'format': 'tiff', 'f': 'image'})
        r.raise_for_status()
        keep_bytes('naip.tif', r.content)
    json.dump([west, north], open(f'{folder}/naip.json', 'w'))
    # The lidar: an octree of files (Entwine), of which those that meet the area are read.
    if lacks('lidar.npy'):
        base = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/CA_SantaClaraCounty_2020/'
        b = s.get(base + 'ept.json').json()['bounds']
        side = b[3] - b[0]
        to_web = Transformer.from_crs(32610, 3857, always_xy=True)
        from_web = Transformer.from_crs(3857, 32610, always_xy=True)
        web = [to_web.transform(x, y) for x in (west, east) for y in (south, north)]
        x0, x1 = min(p[0] for p in web), max(p[0] for p in web)
        y0, y1 = min(p[1] for p in web), max(p[1] for p in web)
        nodes = []
        def walk(key):
            for k, n in s.get(f'{base}ept-hierarchy/{key}.json').json().items():
                d, x, y, _ = map(int, k.split('-'))
                w = side / 2 ** d
                if b[0] + x * w > x1 or b[0] + (x + 1) * w < x0 or b[1] + y * w > y1 or b[1] + (y + 1) * w < y0: continue
                if n == -1 and k != key: walk(k)
                elif n > 0: nodes.append(k)
        walk('0-0-0-0')
        def points(k):
            l = laspy.read(io.BytesIO(s.get(f'{base}ept-data/{k}.laz', timeout=90).content))
            x, z = to_cells(*from_web.transform(np.array(l.x), np.array(l.y)))
            q = (x > -MARGIN) & (x < SIZE + MARGIN) & (z > -MARGIN) & (z < SIZE + MARGIN)
            return np.stack([x[q], z[q], np.array(l.z)[q], np.array(l.classification)[q]]).astype(np.float32)
        with cf.ThreadPoolExecutor(16) as pool:
            keep('lidar.npy', lambda path: np.save(path, np.concatenate(list(pool.map(points, nodes)), 1)))

    if lacks('air.npy'): fetch_air(folder, s, [lon0, lat0, lon1, lat1])
    if lacks('air-then.npy'): fetch_air(folder, s, [lon0, lat0, lon1, lat1], LIDAR_YEAR, 'air-then')
    if lacks('overture.json'): fetch_others(folder, s, [lon0, lat0, lon1, lat1])

# How many of the fine photograph's points lie in a metre, and of the roofs' heights.
AIR = 2

# When the lidar was flown.
LIDAR_YEAR = '2020'

def fetch_others(folder, s, around):
    """The buildings of Overture's newest release: overture.json, each its shape, where it is from, and its height."""
    import re
    import duckdb
    base = 'overturemaps-us-west-2'
    r = s.get(f'https://{base}.s3.amazonaws.com/', params={'list-type': 2, 'prefix': 'release/', 'delimiter': '/'})
    r.raise_for_status()
    newest = max(re.findall(r'release/(\d[^/<]*)/', r.text))
    db = duckdb.connect()
    db.execute("install httpfs; load httpfs; install spatial; load spatial; set s3_region='us-west-2'")
    lon0, lat0, lon1, lat1 = around
    found = db.execute(f"""select id, ST_AsGeoJSON(geometry), sources, height from read_parquet('s3://{base}/release/{newest}/theme=buildings/type=building/*')
        where bbox.xmin < ? and bbox.xmax > ? and bbox.ymin < ? and bbox.ymax > ? and not coalesce(is_underground, false)""", [lon1, lon0, lat1, lat0]).fetchall()
    with open(f'{folder}/overture.json', 'w') as f:
        json.dump([dict(id=i, geometry=json.loads(g), sources=[dict(d=q['dataset'], p=q['property'], r=q['record_id']) for q in o], height=h) for i, g, o, h in found], f)
    print('overture', newest, len(found))

def fetch_air(folder, s, around, year=None, name='air'):
    """The newest photograph there is of each place, or that of a year, red, green, blue and near infrared, laid along x and z: air.npy."""
    import rasterio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import Affine
    r = s.post('https://planetarycomputer.microsoft.com/api/stac/v1/search', json={'collections': ['naip'], 'bbox': around, 'limit': 100})
    r.raise_for_status()
    out = np.zeros((4, SIZE * AIR, SIZE * AIR), np.uint8)
    # From a point of the grid (z by row, x by column) to metres.
    west, north = to_utm(0, 0)
    grid = Affine(COS / AIR, -SIN / AIR, west, -SIN / AIR, -COS / AIR, north)
    for item in sorted(r.json()['features'], key=lambda i: i['properties']['datetime'], reverse=True):
        if year and item['properties']['datetime'][:4] != year: continue
        bare = ~out.any(0)
        if not bare.any(): break
        signed = s.get('https://planetarycomputer.microsoft.com/api/sas/v1/sign', params={'href': item['assets']['image']['href']})
        signed.raise_for_status()
        part = np.zeros_like(out)
        with rasterio.open(signed.json()['href']) as d:
            reproject(rasterio.band(d, (1, 2, 3, 4)), part, dst_transform=grid, dst_crs='EPSG:32610', dst_nodata=0, resampling=Resampling.bilinear)
        out[:, bare] = part[:, bare]
        print(item['id'], f'{bare.mean():.1%} bare before, {(~out.any(0)).mean():.1%} after')
    np.save(f'{folder}/{name}.npy', out.transpose(2, 1, 0))

# So many of the lidar's points are taken at a time: a part has some 35 million.
STRETCH = 1 << 21

def measured(folder, areas, only=None):
    """The lidar's points (those of the class `only`), a stretch of them at a time, each at its height on the land (y); a building's roof all from the same y = 0, that of its middle, so that a level one stays level."""
    from PIL import Image, ImageDraw
    points = np.load(f'{folder}/lidar.npy', mmap_mode='r')
    own = None
    if np.ptp(sea_at(*np.mgrid[0:SIZE + 1:16, 0:SIZE + 1:16])) > 0:
        im = Image.new('F', (SIZE * AIR, SIZE * AIR), float('nan'))
        d = ImageDraw.Draw(im)
        for t, g, _ in areas:
            if t.get('building') in (None, 'no') or g.is_empty: continue
            at = float(sea_at(g.centroid.x, g.centroid.y))
            for p in getattr(g, 'geoms', [g]):
                if p.geom_type == 'Polygon': d.polygon([(x * AIR, z * AIR) for x, z in p.buffer(1).exterior.coords], fill=at)
        own = np.asarray(im)
    for n in range(0, points.shape[1], STRETCH):
        X, Z, H, C = np.array(points[:, n:n + STRETCH])
        q = (X >= 0) & (X < SIZE) & (Z >= 0) & (Z < SIZE)
        if only is not None: q &= C == only
        X, Z, H, C = X[q], Z[q], H[q], C[q]
        sea = sea_at(X, Z)
        if own is not None:
            roof = C == 6
            of = own[(Z[roof] * AIR).astype(int), (X[roof] * AIR).astype(int)]
            sea[roof] = np.where(np.isnan(of), sea[roof], of)
        yield X, Z, risen(H - sea).astype(np.float32), C

def roofs(folder, areas):
    """How high the roofs are (y), at each point of a fine grid that the lidar has a roof's point in."""
    top = np.full((SIZE * AIR, SIZE * AIR), -np.inf, np.float32)
    for X, Z, H, _ in measured(folder, areas, 6): np.maximum.at(top, ((X * AIR).astype(int), (Z * AIR).astype(int)), H)
    top[~np.isfinite(top)] = np.nan
    return top

# ── The cells (src/weat/kinds.ts) ──

IDS = dict(dirt=1, sand=2, stone=3, wood=4, straw=5, brick=6, glass=7, iron=8, steel=9, alloy=10, crystal=11, asphalt=12, concrete=13, gravel=14, plaster=15, panel=16, tile=17, window=18, lamp=41, powder=42, tablet=43, tree=50, pine=51, bush=52, wheat=53, car=54, carBody=55, palm=56)
SHAPES = dict(block=0, slab=1, pillar=2, wall=3, roof=4)
def cell(kind, look=0, shape='block'): return IDS[kind] | SHAPES[shape] << 6 | look << 9
SLAB = 1 << 6
GRASS, SOIL, DRY = cell('dirt', 1), cell('dirt', 2), cell('dirt', 3)
DIRT, STONE = cell('dirt'), cell('stone')
ROAD, LOT, OLD, GREEN = (cell('asphalt', i) for i in range(4))
PAVED, WALL, PALE, DARK = (cell('concrete', i) for i in range(4))
BALLAST, PATH, PEBBLE, MULCH = (cell('gravel', i) for i in range(4))
GREENS = (GRASS, DRY, MULCH)

def tree_cell(h, r, kind='tree'):
    return IDS[kind] | int(np.clip(round((r - 0.8) / 0.8), 0, 7)) << 6 | 0 | int(np.clip(round(h), 3, 31)) << 11

rng = np.random.default_rng(7)

# How wide a street's lanes are, and how many it has where that is not told.
WIDE = {'primary': 3.4, 'secondary': 3.5, 'tertiary': 3.6, 'primary_link': 4.6, 'unclassified': 3.7, 'residential': 3.9}
LANES = {'primary': 2, 'secondary': 2, 'tertiary': 2, 'primary_link': 1, 'unclassified': 2, 'residential': 2}
# (And those the first part of the land has none of.)
WIDE_FAR = {'motorway': 3.65, 'trunk': 3.6, 'motorway_link': 4.6, 'trunk_link': 4.6, 'secondary_link': 4.6, 'tertiary_link': 4.6}
LANES_FAR = {'motorway': 3, 'trunk': 2, 'motorway_link': 1, 'trunk_link': 1, 'secondary_link': 1, 'tertiary_link': 1}
if not IS_FIRST: WIDE, LANES = WIDE | WIDE_FAR, LANES | LANES_FAR
BIG = ('primary', 'secondary', 'tertiary', 'trunk', 'motorway')
def width_of(t):
    k = t['highway']
    if k == 'service': return {'parking_aisle': 6.2, 'driveway': 5.5, 'alley': 5, 'drive-through': 3.4}.get(t.get('service'), 6.4)
    lanes = int(t.get('lanes') or (1 if t.get('oneway') == 'yes' and k not in ('primary', 'trunk', 'motorway') else LANES[k]))
    return max(4.6, lanes * WIDE[k] + (4 if k == 'motorway' else 1.2 if k in BIG else 0.6))

def elements(folders):
    """What OpenStreetMap has in one part of the land, or in several: each thing once."""
    all_ = {}
    for folder in folders:
        for e in json.load(open(f'{folder}/osm.json'))['elements']: all_.setdefault((e['type'], e['id']), e)
    return all_.values()

def whole_land():
    """All that is made of the land, from the first part's corner."""
    from shapely.geometry import box
    from shapely.ops import unary_union
    corners = [(0, 0), *((p['x'], p['z']) for p in json.load(open(os.path.join(ROOT, 'src/weat/land.json')))['parts'])]
    return unary_union([box(x, z, x + PART_SIZE, z + PART_SIZE) for x, z in corners])

def read_map(*folders, as_mapped=False):
    """What OpenStreetMap has, in cells: its lines, its areas (each with its tags and its number), and its places; put right, unless it is wanted as it is."""
    from pyproj import Transformer
    from shapely.geometry import LineString, Polygon
    from shapely.ops import polygonize, unary_union
    project = Transformer.from_crs(4326, 32610, always_xy=True)
    def at(p): return to_cells(*project.transform(p['lon'], p['lat']))

    # ── What the map has ──
    ways, areas, nodes = [], [], []
    for e in elements(folders):
        t = e.get('tags')
        if not t: continue
        if e['type'] == 'node': nodes.append((t, at(e)))
        elif e['type'] == 'way':
            g = [at(p) for p in e.get('geometry', []) if p]
            if len(g) < 2: continue
            ways.append((t, LineString(g), e['id']))
            if len(g) > 3 and g[0] == g[-1]: areas.append((t, Polygon(g).buffer(0), e['id']))
        else:
            parts = {'outer': [], 'inner': []}
            for m in e.get('members', []):
                g = [at(p) for p in m.get('geometry') or [] if p]
                if len(g) > 1 and m.get('role') in parts: parts[m['role']].append(LineString(g))
            if parts['outer'] and t.get('type') == 'multipolygon':
                outer = unary_union(list(polygonize(unary_union(parts['outer']))))
                inner = unary_union(list(polygonize(unary_union(parts['inner'])))) if parts['inner'] else Polygon()
                areas.append((t, outer.difference(inner), e['id']))
    return (ways, areas, nodes) if as_mapped else (ways, *corrected(areas, nodes))

# ── Calibrating ──

def calibrate(folder):
    import re
    import shapely
    from pyproj import Transformer
    from shapely.geometry import Point, shape
    import weat_block, weat_calibrate, weat_near
    ways, areas, _ = read_map(folder, as_mapped=True)
    project = Transformer.from_crs(4326, 32610, always_xy=True)
    others = []
    with open(f'{folder}/overture.json') as f:
        for o in json.load(f):
            g = shapely.transform(shape(o['geometry']), lambda a: np.stack(to_cells(*project.transform(a[:, 0], a[:, 1])), 1)).buffer(0)
            if not g.is_empty: others.append((g, o))
    # Never moved: what is drawn by hand, and what has a door told by its place.
    doors = []
    for name in ('shops', 'sites'):
        with open(f'{ROOT}/src/weat/rooms/{name}.ts') as f:
            doors += [Point(float(x) - PART[0] + PAD, float(z) - PART[1] + PAD) for x, z in re.findall(r'\{ x: (-?[\d.]+), z: (-?[\d.]+), faces', f.read())]
    near = weat_block.region() if IS_FIRST else None
    kept = {i for t, g, i in areas if weat_calibrate.is_built(t) and (i in weat_near.NEAR['models'] or near and g.intersects(near) or any(g.distance(d) < 4 for d in doors))}
    found = weat_calibrate.calibrate(folder, areas, ways, others, kept)
    path = os.path.join(os.path.dirname(__file__), 'weat-calibrated.json')
    told = json.load(open(path)) if os.path.exists(path) else {}
    told[','.join(map(str, PART))] = found
    row = lambda v: json.dumps(v, separators=(',', ':'))
    with open(path, 'w') as f:
        f.write('{\n' + ',\n'.join(f' {row(p)}: {{\n' + ',\n'.join(f'  {row(k)}: ' + (row(v) if isinstance(v, dict) else '[\n' + ',\n'.join('   ' + row(q) for q in v) + '\n  ]') for k, v in d.items()) + '\n }' for p, d in sorted(told.items())) + '\n}\n')
    print('calibrated', PART, 'kept', len(kept), {k: len(v) for k, v in found.items()})

# ── What there is to look through ──

def checks(folder):
    """All that the land has otherwise than OpenStreetMap, or might, each with its shape: src/weat/mapChecks.json; and the
    photographs to hold it against, of then and of now: public/weat/air. Weat's admin page shows them (WeatAdminMap.tsx)."""
    from PIL import Image
    from shapely import affinity
    from shapely.geometry import Polygon
    from weat_calibrate import is_built
    from weat_corrections import FOUND, is_wanted
    _, areas, _ = read_map(folder, as_mapped=True)
    mapped = {str(i): max(getattr(g, 'geoms', [g]), key=lambda p: p.area) for t, g, i in areas if is_built(t) and not g.is_empty}
    there = lambda g: affinity.translate(g, PART[0] - PAD, PART[1] - PAD)
    ring = lambda g: [[round(x, 1), round(z, 1)] for x, z in g.simplify(0.1).exterior.coords[:-1]]
    out = []
    for name, f in FOUND.items():
        v, was = f['value'], None
        if f['what'] in ('new', 'joined'): g = Polygon(v['shape'])
        else:
            g = mapped.get(name.split('/')[1])
            if g is None: continue
            g = there(g)
            if f['what'] == 'moved': g, was = affinity.translate(g, *v), g
        at = g.representative_point()
        if not (PART[0] <= at.x < PART[0] + PART_SIZE and PART[1] <= at.y < PART[1] + PART_SIZE): continue
        high = max(q['high'] for q in v) if f['what'] == 'height' and v else v.get('high') if f['what'] == 'new' else f.get('high')
        more = dict(was=was and ring(was), high=high or f.get('high'), by=f.get('by'), isByHand=f['isByHand'] or None, isSure=f['isSure'] or None, isIn=is_wanted(name, f) or None)
        out.append(dict(id=name, x=round(at.x, 1), z=round(at.y, 1), area=round(g.area), shape=ring(g), **{k: q for k, q in more.items() if q is not None}))
    path = f'{ROOT}/src/weat/mapChecks.json'
    told = json.load(open(path)) if os.path.exists(path) else {}
    told[','.join(map(str, PART))] = sorted(out, key=lambda q: (q['z'] // 60, q['x']))
    row = lambda v: json.dumps(v, separators=(',', ':'), ensure_ascii=False)
    with open(path, 'w') as f: f.write('{\n' + ',\n'.join(f' {row(p)}: [\n' + ',\n'.join('  ' + row(q) for q in l) + '\n ]' for p, l in sorted(told.items())) + '\n}\n')
    air = f'{ROOT}/public/weat/{PART_FOLDER}air'
    os.makedirs(air, exist_ok=True)
    for year, name in (('2020', 'air-then'), ('2024', 'air')):
        a = np.load(f'{folder}/{name}.npy', mmap_mode='r')
        q = slice(PAD * AIR, (PAD + PART_SIZE) * AIR)
        Image.fromarray(np.ascontiguousarray(a[q, q, :3].transpose(1, 0, 2))).save(f'{air}/{PART[0]}_{PART[1]}-{year}.webp', quality=70, method=6)
    print('checks', PART, len(out), sum('isIn' in q for q in out), 'in the land')

def facts(folder):
    """What the part is made of and how much is on it: src/weat/landFacts.json. Weat's admin page tells it (WeatAdminLand.tsx)."""
    import datetime
    from shapely.geometry import box
    from weat_calibrate import is_built
    ways, areas, _ = read_map(folder)
    square = box(PAD, PAD, PAD + PART_SIZE, PAD + PART_SIZE)
    names = defaultdict(float)
    length = 0
    for t, g, _ in ways:
        # (The ways one drives on, but not those to a door or among parked cars.)
        if t.get('highway') not in {**WIDE, **WIDE_FAR} or not g.intersects(square): continue
        m = g.intersection(square).length
        length += m
        kind = t['highway'].removesuffix('_link')
        if t.get('name'): names[t['name'], GREATEST.index(kind) if kind in GREATEST else len(GREATEST)] += m
    best = {}
    for (n, rank), m in names.items(): best[n] = max(best.get(n, (-9, 0)), (-rank, m))
    file = next((p['file'] for p in LAND_TOLD()['parts'] if (p['x'], p['z']) == PART), LAND_TOLD()['file'])
    path = f'{ROOT}/src/weat/landFacts.json'
    all_ = json.load(open(path)) if os.path.exists(path) else {}
    was = all_.get(','.join(map(str, PART)), {})
    # (Of what has not changed it is not told that it was made anew.)
    made_at = datetime.datetime.fromtimestamp(os.path.getmtime(f'{ROOT}/public/weat/{file}'), datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    with open(f'{folder}/osm.json') as f: head = f.read(2000)
    told = dict(
        file=file,
        bytes=os.path.getsize(f'{ROOT}/public/weat/{file}'),
        madeAt=was['madeAt'] if was.get('file') == file else made_at,
        buildings=sum(is_built(t) and not g.is_empty and square.contains(g.representative_point()) for t, g, _ in areas),
        corrected=sum('isIn' in c for c in json.load(open(f'{ROOT}/src/weat/mapChecks.json')).get(','.join(map(str, PART)), [])),
        roadsKm=round(length / 1000, 1),
        roads=sorted(best, key=lambda n: best[n], reverse=True)[:ROADS_TOLD],
        osmOn=json.loads('"' + head.split('"timestamp_osm_base": "')[1][:10] + '"'),
        photoOn=photographed(folder),
        lidarIn=int(LIDAR_YEAR),
    )
    all_[','.join(map(str, PART))] = told
    with open(path, 'w') as f: f.write('{\n' + ',\n'.join(f'  {json.dumps(p)}: {json.dumps(v, ensure_ascii=False)}' for p, v in sorted(all_.items())) + '\n}\n')
    print('facts', PART, {k: v for k, v in told.items() if k not in ('file', 'lidarIn')})

ROADS_TOLD = 4
GREATEST = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')
LAND_TOLD = lambda: json.load(open(f'{ROOT}/src/weat/land.json'))

def photographed(folder):
    """The days the newest photographs of the part were taken, the last first (fetch_air takes them so)."""
    import requests
    from pyproj import Transformer
    from shapely.geometry import Polygon, shape
    back = Transformer.from_crs(32610, 4326, always_xy=True)
    ring = [back.transform(*to_utm(x, z)) for x, z in ((PAD, PAD), (PAD + PART_SIZE, PAD), (PAD + PART_SIZE, PAD + PART_SIZE), (PAD, PAD + PART_SIZE))]
    left = whole = Polygon(ring)
    r = requests.post('https://planetarycomputer.microsoft.com/api/stac/v1/search', json={'collections': ['naip'], 'bbox': whole.bounds, 'limit': 100}, headers={'User-Agent': 'voxel-map-maker/1.0'}, timeout=60)
    r.raise_for_status()
    days = []
    for item in sorted(r.json()['features'], key=lambda i: i['properties']['datetime'], reverse=True):
        more = left.intersection(shape(item['geometry']))
        # (Of a sliver at the edge of a photograph nothing is told.)
        if more.area > 0.001 * whole.area and item['properties']['datetime'][:10] not in days: days.append(item['properties']['datetime'][:10])
        left = left.difference(more)
        if left.is_empty: break
    return days

# ── Making ──

def make(folder):
    from PIL import Image, ImageDraw
    from pyproj import Transformer
    from scipy import ndimage as nd
    from shapely import affinity
    from shapely.geometry import LineString, Point, Polygon, MultiPolygon, box
    from shapely.ops import linemerge, polygonize, unary_union
    from shapely.strtree import STRtree

    ways, areas, nodes = read_map(folder)

    def raster(g, least=0.5):
        """Which cells a shape covers, at least so much of: where it begins, and a grid of them. (By x, then z.)"""
        g = g.intersection(box(0, 0, SIZE, SIZE))
        if g.is_empty: return None
        x0, z0, x1, z1 = g.bounds
        x0, z0, x1, z1 = max(0, int(x0) - 1), max(0, int(z0) - 1), min(SIZE, int(x1) + 2), min(SIZE, int(z1) + 2)
        K = 4
        im = Image.new('L', ((x1 - x0) * K, (z1 - z0) * K))
        d = ImageDraw.Draw(im)
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type != 'Polygon': continue
            q = lambda ring: [((x - x0) * K - 0.5, (z - z0) * K - 0.5) for x, z in ring.coords]
            d.polygon(q(p.exterior), fill=1)
            for hole in p.interiors: d.polygon(q(hole), fill=0)
        a = np.asarray(im, np.float32).reshape(z1 - z0, K, x1 - x0, K).mean((1, 3)).T
        return (slice(x0, x1), slice(z0, z1)), a >= least

    # ── How high it is ──
    KINDS = dict(ground=(2,), deck=(17,), roof=(6,), leaf=(3, 4, 5))
    count, total = {k: np.zeros(SIZE * SIZE) for k in ('ground', 'deck')}, {k: np.zeros(SIZE * SIZE) for k in ('ground', 'deck')}
    highest = {k: np.full(SIZE * SIZE, -np.inf) for k in ('roof', 'leaf', 'any')}
    for X, Z, H, C in measured(folder, areas):
        I = X.astype(np.int64) * SIZE + Z.astype(np.int64)
        for k in count:
            m = np.isin(C, KINDS[k])
            np.add.at(count[k], I[m], 1), np.add.at(total[k], I[m], H[m])
        for k in highest:
            m = np.isin(C, KINDS[k]) if k in KINDS else ~np.isin(C, (7, 18))
            np.maximum.at(highest[k], I[m], H[m])
    mean_of = lambda k: np.where(count[k] > 0, total[k] / np.maximum(count[k], 1), np.nan).reshape(SIZE, SIZE)
    top_of = lambda k: np.where(np.isfinite(highest[k]), highest[k], np.nan).reshape(SIZE, SIZE)
    def filled(g):
        """Where nothing was measured, as it is round there."""
        g = g.copy()
        for s in (1, 2, 4, 8, 16, 32, 64, 200):
            gap = np.isnan(g)
            if not gap.any(): break
            w = nd.gaussian_filter((~gap).astype(float), s)
            v = nd.gaussian_filter(np.where(gap, 0, g), s)
            q = gap & (w > 0.02)
            g[q] = v[q] / w[q]
        return g
    ground = filled(mean_of('ground'))
    smooth = nd.gaussian_filter(nd.median_filter(ground, 5), 2)
    deck_z = mean_of('deck')
    roof_z = top_of('roof')
    leaf_z = top_of('leaf')
    any_z = top_of('any')

    # ── What covers the ground ──
    naip = np.asarray(Image.open(f'{folder}/naip.tif'), np.float32)
    west, north = json.load(open(f'{folder}/naip.json'))
    e, n = to_utm(*(np.mgrid[0:SIZE, 0:SIZE] + 0.5))
    red, green, blue, near = (nd.map_coordinates(naip[..., i], [north - n - 0.5, e - west - 0.5], order=1) for i in range(4))
    ndvi = nd.gaussian_filter((near - red) / (near + red + 1), 0.8)
    bright = nd.gaussian_filter((red + green + blue) / 3, 0.8)
    warm = nd.gaussian_filter(red - blue, 1.2)
    cover = np.where(ndvi > 0.12, GRASS, np.where((warm > 22) & (bright > 95), DRY, np.where(bright > 165, PALE, np.where(bright > 128, OLD, LOT))))
    cover = mode_filter(cover, nd)
    def lay(g, what, only=None):
        r = raster(g)
        if r is None: return
        s, m = r
        if only is not None: m = m & only[s]
        cover[s][m] = what
    is_green = ndvi > 0.06
    for t, g, _ in areas:
        k = t.get('landuse') or t.get('leisure') or t.get('natural')
        if k == 'construction': lay(g, DIRT, ~is_green & np.isin(cover, (OLD, LOT, PALE)))
        elif k == 'railway': lay(g, BALLAST, ~is_green)
        elif k in ('grass', 'park', 'garden', 'grassland', 'pitch', 'scrub', 'village_green'):
            lay(g, GRASS)
            if k in ('grass', 'grassland', 'scrub'): lay(g, DRY, ndvi < 0.02)
    for t, g, _ in areas:
        if t.get('aeroway') == 'apron': lay(g, OLD)
        if t.get('amenity') == 'parking' and t.get('parking') in (None, 'surface', 'street_side') and 'building' not in t: lay(g, LOT, ~np.isin(cover, GREENS) | (ndvi < 0.1))
        if t.get('amenity') == 'parking_space': lay(g, LOT)
        if t.get('leisure') == 'swimming_pool': pass
    # (Where cars stand is paved, whatever the trees over it look like from the air; but not the beds that are on the map.)
    beds = np.zeros((SIZE, SIZE), bool)
    for t, g, _ in areas:
        if t.get('landuse') in ('grass', 'flowerbed') or t.get('natural') == 'scrub' or t.get('leisure') in ('park', 'garden'):
            r = raster(g)
            if r: beds[r[0]] |= r[1]
    for t, g, _ in ways:
        if t.get('service') == 'parking_aisle' and not t.get('bridge') and not t.get('layer'): lay(g.buffer(8.4, cap_style='flat'), LOT, ~beds)
    for t, g, _ in ways:
        if t.get('aeroway') in ('taxiway', 'taxilane'): lay(g.buffer(9 if t['aeroway'] == 'taxiway' else 6), OLD)
        if t.get('aeroway') == 'runway': lay(g.buffer(23), OLD)
    roads = [(t, g, i) for t, g, i in ways if t.get('highway') == 'service' or t.get('highway') in WIDE]
    is_up = lambda t: t.get('bridge') == 'yes'
    for t, g, _ in areas:
        if t.get('highway') in ('pedestrian', 'footway') and t.get('area') == 'yes' or t.get('area:highway') == 'footway': lay(g, PAVED)
    for t, g, _ in ways:
        if t.get('highway') in ('footway', 'pedestrian', 'steps', 'path', 'cycleway') and t.get('footway') not in ('crossing', 'access_aisle') and t.get('area') != 'yes' and not is_up(t):
            lay(g.buffer(2.2 if t['highway'] == 'pedestrian' else 1.1), PATH if t.get('surface') in ('gravel', 'ground', 'fine_gravel', 'dirt') else PAVED)
    order = ['service', 'residential', 'unclassified', 'tertiary_link', 'secondary_link', 'primary_link', 'trunk_link', 'motorway_link', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']
    street = np.zeros((SIZE, SIZE), bool)
    for t, g, _ in sorted(roads, key=lambda r: order.index(r[0]['highway'])):
        if is_up(t) or t.get('tunnel'): continue
        b = g.buffer(width_of(t) / 2, cap_style='flat' if t['highway'] == 'service' else 'round')
        lay(b, LOT if t['highway'] == 'service' else ROAD)
        r = raster(b)
        if r: street[r[0]] |= r[1]
    for t, g, _ in areas:
        if t.get('area:highway') == 'traffic_island': lay(g, PALE)
    rails = [(t, g) for t, g, _ in ways if t.get('railway') == 'rail']
    lay(unary_union([g for t, g in rails if not t.get('bridge')]).buffer(2.3), BALLAST, ~street)
    for t, g, _ in areas:
        if t.get('railway') == 'platform': lay(g, PALE)

    # ── The ground's own height, in half cells ──
    level = np.round(smooth * 2) / 2
    # (A lone cell half a step up or down is only the measuring.)
    level = np.round(nd.median_filter(level, 5) * 2) / 2
    # (Nor is a small patch of it, all at one height: it is as the ground round it.)
    for h in np.unique(level):
        parts, n = nd.label(level == h)
        sizes = np.bincount(parts.ravel())
        for i, at in enumerate(nd.find_objects(parts), 1):
            if sizes[i] > 260: continue
            at = tuple(slice(max(0, s.start - 1), s.stop + 1) for s in at)
            patch = parts[at] == i
            rim = nd.binary_dilation(patch) & ~patch
            r = level[at][rim]
            # (One of the steps of a ramp has lower ground on one side of it and higher on the other.)
            if rim.any() and not ((r < h).mean() > 0.12 and (r > h).mean() > 0.12): level[at][patch] = np.median(level[at][rim] * 2).round() / 2
    # (The deepest of the ways under the rails lie lower than there are cells.)
    level = np.maximum(level, 1)
    # (Beside the first part, which has no margin, the ground goes on from that one's: WEAT_FIRST is its folder.)
    if PART in ((-1024, 0), (0, 1024)):
        with open(f"{os.environ['WEAT_FIRST']}/land.pickle", 'rb') as f: first = pickle.load(f)[3]
        # (A view of the ground from that edge on.)
        own, theirs = (level[PAD:SIZE - PAD][::-1], first) if PART[0] else (level[PAD:SIZE - PAD, PAD:SIZE - PAD].T, first.T[::-1])
        if PART[0]: own = own[:, PAD:SIZE - PAD]
        by = theirs[0] - own[0]
        for i in range(24): own[i] = np.round((own[i] + by * (1 - i / 24)) * 2) / 2
    platforms = []
    for t, g, _ in areas:
        if t.get('railway') == 'platform':
            r = raster(g)
            if r: level[r[0]][r[1]] = np.round(np.median(smooth[r[0]][r[1]]) * 2) / 2 + 0.5

    cells = np.zeros((SIZE, SIZE, HEIGHT), np.uint16)
    built = np.zeros((SIZE, SIZE), bool)
    lines = []

    # ── The buildings ──
    houses = STRtree([g for t, g, _ in ways if t.get('highway') == 'residential' or t.get('service') == 'driveway'])
    parts = [(t, g, i) for t, g, i in areas if 'building:part' in t and t['building:part'] != 'no']
    whole = [(t, g, i) for t, g, i in areas if t.get('building') not in (None, 'no', 'train')]
    def kind_of(t, g, h):
        b = t['building']
        if b == 'roof': return 'canopy'
        if b in ('parking', 'garage') or t.get('parking') == 'multi-storey': return 'parking'
        if b in ('apartments', 'dormitory', 'hotel') or t.get('tourism') == 'hotel': return 'flats'
        if b in ('hangar', 'warehouse', 'industrial', 'retail', 'shed', 'storage_tank', 'deck', 'machines') or 'car_repair' in t.get('shop', '') + t.get('trade', ''): return 'shed'
        if b in ('university', 'school', 'train_station') or t.get('operator') == 'Santa Clara University' or t.get('tourism') == 'museum': return 'college'
        if b == 'control_tower': return 'tower'
        if b == 'grandstand': return 'stand'
        if b == 'house' or (g.area < 420 and h < 9.5 and len(houses.query(g.buffer(35), 'intersects'))): return 'house'
        if g.area > 2600 and h < 11: return 'shed'
        return 'office'
    jobs = []
    for t, g, i in whole:
        inside = [(pt, pg) for pt, pg, _ in parts if pg.intersection(g).area > pg.area * 0.6]
        jobs.append((t, g, i, inside))
    seen = []
    stairs_at, doors_at = [], []
    for t, g, i, inside in sorted(jobs, key=lambda j: j[1].area):
        r = raster(g)
        if r is None or r[1].sum() < 6: continue
        s, m = r
        m = m & ~built[s]
        if m.sum() < 6: continue
        local = np.random.default_rng(i)
        ring = nd.binary_dilation(m, iterations=2) & ~m
        base = float(np.round(np.median(smooth[s][ring if ring.any() else m])))
        # How high its roof is, cell by cell: as measured; for one built since, by its storeys.
        z = np.where(m, roof_z[s], np.nan)
        known = np.isfinite(z) & (z > base + 1.8)
        storeys = int(float(t.get('building:levels', 0) or 0))
        is_new = known[m].mean() < 0.35 or t.get('start_date', '') >= '2020' or i in (1257695493,)
        if is_new:
            top = np.full(m.shape, base + (storeys or 2) * 3.2 + 1)
            for pt, pg in inside:
                pr = raster(pg)
                if pr is None: continue
                full = np.zeros((SIZE, SIZE), bool); full[pr[0]] = pr[1]
                top[full[s]] = base + int(float(pt.get('building:levels', storeys or 2))) * 3.2 + 1
        else:
            z = np.where(known, z, np.nan)
            pad = np.where(m, z, np.nan)
            top = filled(pad) if np.isnan(pad).any() else pad
            top = nd.median_filter(top, 5 if m.sum() > 200 else 3)
        h = float(np.median(top[m]) - base)
        kind = kind_of(t, g, h)
        built[s] |= m if kind != 'canopy' else False
        raise_building(cells, level, cover, s, m, g, base, top, kind, t, local, nd, storeys if is_new else 0, stairs_at, doors_at, street)
        seen.append((kind, int(m.sum()), round(h, 1), t.get('name', '')))
    print('buildings', len(seen))
    # The gardens and the pools on their roofs.
    for t, g, _ in areas:
        k = GRASS if t.get('landuse') == 'grass' or t.get('leisure') in ('garden', 'park') else cell('asphalt', 3) if t.get('leisure') == 'swimming_pool' else None
        r = k and raster(g)
        if not r: continue
        if k != GRASS: lay(g, k)
        X_, Z_ = np.nonzero(r[1] & built[r[0]])
        for x, z in zip(X_ + r[0][0].start, Z_ + r[0][1].start):
            top_ = int(np.flatnonzero(cells[x, z])[-1])
            if (cells[x, z, top_] & 63) == IDS['gravel']:
                cells[x, z, top_] = k
                if k == GRASS and x % 6 == 0 and z % 5 == 0: cells[x, z, top_ + 1] = tree_cell(rng.uniform(3, 5), 1.3)
    by = {}
    for k, a, h, _ in seen: by.setdefault(k, []).append((a, h))
    for k, v in by.items(): print(' ', k, len(v), 'median height', np.median([h for _, h in v]))

    # ── Where the bridges are, and how high ──
    # (Each is told by its layer: where one goes over another, the lower is as high under it as it is beside it.)
    of_layer = lambda t: int(t['layer']) if t.get('layer', '').isdigit() else 1
    railways = [(t, g) for t, g in rails if t.get('bridge')]
    decks = [(of_layer(t), g.buffer(width_of(t) / 2 + 0.6, cap_style='flat'), g) for t, g, _ in roads if is_up(t)]
    decks += [(of_layer(t), g.buffer(1.5, cap_style='flat'), g) for t, g, _ in ways if t.get('highway') == 'footway' and is_up(t)]
    decks += [(of_layer(t), g.buffer(2.9, cap_style='flat'), g) for t, g in railways]
    def cells_of(shapes):
        m = np.zeros((SIZE, SIZE), bool)
        for g in shapes:
            r = raster(g)
            if r: m[r[0]] |= r[1]
        return m
    railway = cells_of([g.buffer(2.9, cap_style='flat') for _, g in railways])
    masks = {}
    for l in sorted({l for l, _, _ in decks}):
        # (Two halves of a street side by side are on one bridge.)
        masks[l] = cells_of([unary_union([b for k, b, _ in decks if k == l]).buffer(1.3, join_style='mitre').buffer(-1.3, join_style='mitre')])
    highs = {}
    for l, mask in masks.items():
        over = nd.binary_dilation(np.logical_or.reduce([masks[k] for k in masks if k > l] or [np.zeros_like(mask)]), iterations=2)
        seen_ = np.where(mask & ~over, deck_z, np.nan)
        highs[l] = np.round(nd.gaussian_filter(filled(seen_), 1.5) * 2) / 2
        mask &= nd.binary_dilation(np.isfinite(seen_), iterations=3) | over
    if not IS_FIRST:
        # (Pieces of one street after another are one, however wide each: a bridge may begin where one ends.)
        below = defaultdict(list)
        for t, g, _ in ways:
            if is_up(t) or t.get('tunnel') or t.get('area') == 'yes': continue
            k = t.get('highway')
            if k == 'service' or k in WIDE: below[t.get('name', k)].append((g, width_of(t)))
            elif k in ('footway', 'cycleway', 'path', 'pedestrian'): below['on foot'].append((g, 2.2))
            elif t.get('railway') == 'rail': below['rail'].append((g, 5))
        joined = lambda gs: linemerge(gs) if len(gs) > 1 else gs[0]
        below = [(m, max(w for _, w in gs)) for gs in below.values() for q in [joined([g for g, _ in gs])] for m in getattr(q, 'geoms', [q])]
        lowest = np.full((SIZE, SIZE), np.inf)
        for l, mask in masks.items(): lowest[mask] = np.minimum(lowest[mask], highs[l][mask])
        pass_under(level, np.where(np.isfinite(lowest), lowest, np.nan), below)
        ups = [np.where(mask & (highs[l] - level >= 0.6), highs[l], np.nan) for l, mask in masks.items()]
        ease(level, street & ~np.logical_or.reduce([np.isfinite(d) for d in ups] or [np.zeros_like(street)]))
        for d in ups: ramp(level, street, d)

    # ── The ground, up to its height ──
    full = np.floor(level).astype(int)
    half = level - full >= 0.5
    yy = np.arange(HEIGHT)
    solid = yy[None, None, :] < full[..., None]
    cells[solid & (cells == 0)] = DIRT
    cells[(yy[None, None, :] < full[..., None] - 4)] = STONE
    xs, zs = np.mgrid[0:SIZE, 0:SIZE]
    free = ~built
    surface = np.where(half, full, full - 1)
    # (Under paving, what it is laid on; a slab of it lies on a block of the same.)
    cells[xs[free], zs[free], full[free] - 1] = np.where(half[free] & np.isin(cover[free], GREENS), DIRT, cover[free])
    q = free & half
    cells[xs[q], zs[q], full[q]] = cover[q] | SLAB

    # ── The bridges ──
    deck = np.zeros((SIZE, SIZE), bool)
    laid = deck.copy()
    walk_tops = {0: level}
    walk_top = level
    # The walls along their edges, in pieces a metre long: from where to where, and how high the bridge is there.
    bridge_walls = []
    for l, mask in masks.items():
        high = highs[l]
        is_up_there = mask & (high - level >= 0.6)
        for x, z in zip(*np.nonzero(is_up_there)):
            d = high[x, z]
            f = int(d)
            top = WALL if railway[x, z] else ROAD
            cells[x, z, f - 1] = top
            if d - f >= 0.5: cells[x, z, f] = top | SLAB
            if f - 2 > level[x, z]: cells[x, z, f - 2] = WALL
            # Its piers.
            if (x * 0.5 + z * 0.87) % 26 < 1.6 and nd_inner(mask, x, z) and not street[x, z] and cover[x, z] != BALLAST and not cells[x, z, int(np.ceil(level[x, z])):f - 2].any(): cells[x, z, int(np.ceil(level[x, z])):f - 2] = WALL
        walk_tops[l] = np.where(is_up_there, high, level)
        walk_top = np.where(is_up_there, high, walk_top)
        deck |= mask
        laid |= is_up_there
        ends = unary_union([LineString([g.interpolate(d - 0.4 if d else 0), g.interpolate(d if d else 0.4)]).buffer(b.area / g.length / 2 - 0.5, cap_style='flat') for k, b, g in decks if k == l and g.length > 1 for d in (0, g.length)])
        shape = unary_union([b for k, b, _ in decks if k == l]).buffer(1.3, join_style='mitre').buffer(-1.6, join_style='mitre')
        for p in getattr(shape, 'geoms', [shape]):
            for ring in (p.exterior, *p.interiors) if p.geom_type == 'Polygon' else ():
                ring = LineString(ring.coords)
                n = max(1, round(ring.length))
                for i in range(n):
                    a, b = ring.interpolate(i / n, True), ring.interpolate((i + 1) / n, True)
                    mx, mz = (a.x + b.x) / 2, (a.y + b.y) / 2
                    x, z = math.floor(mx), math.floor(mz)
                    if not (1 < x < SIZE - 2 and 1 < z < SIZE - 2) or not is_up_there[x, z] or ends.buffer(0.3).contains(Point(mx, mz)): continue
                    # (None where one steps off it onto ground as high.)
                    if (~mask[x - 1:x + 2, z - 1:z + 2] & (level[x - 1:x + 2, z - 1:z + 2] > high[x, z] - 1.2)).any(): continue
                    bridge_walls.append((a.x, a.y, b.x, b.y, float(high[x, z])))

    # ── The lines on the ground ──
    crossing = [(t, g) for t, g, _ in ways if t.get('footway') == 'crossing']
    junctions = {}
    for t, g, _ in roads:
        if t['highway'] == 'service' and t.get('service') == 'parking_aisle': continue
        for p in (g.coords[0], g.coords[-1]): junctions.setdefault((round(p[0], 1), round(p[1], 1)), []).append(g)
        for p in g.coords[1:-1]: junctions.setdefault((round(p[0], 1), round(p[1], 1)), []).extend([g, g])
    busy = [Point(p).buffer(9) for p, w in junctions.items() if len(w) > 2]
    keep_off = unary_union(busy + [g.buffer(2.6) for _, g in crossing])
    KIND = dict(white=0, yellow=1, blue=2, rail=3, sleeper=4)
    def line(a, b, w, kind, tops=walk_top):
        """One straight line, cut where it goes from one cell to the next."""
        (x0, z0), (x1, z1) = a, b
        far = math.hypot(x1 - x0, z1 - z0)
        if far < 0.05: return
        cuts = {0.0, 1.0}
        for p, d in ((x0, x1 - x0), (z0, z1 - z0)):
            if abs(d) > 1e-6:
                for k in range(math.ceil(min(p, p + d)), math.floor(max(p, p + d)) + 1): cuts.add((k - p) / d)
        cuts = sorted(c for c in cuts if 0 <= c <= 1)
        for c0, c1 in zip(cuts, cuts[1:]):
            if (c1 - c0) * far < 0.04: continue
            mx, mz = x0 + (x1 - x0) * (c0 + c1) / 2, z0 + (z1 - z0) * (c0 + c1) / 2
            X, Z = math.floor(mx), math.floor(mz)
            if not (0 <= X < SIZE and 0 <= Z < SIZE) or built[X, Z]: continue
            if kind not in ('rail', 'sleeper') and cover[X, Z] in GREENS and tops[X, Z] == level[X, Z]: continue
            lines.append((X, Z, x0 + (x1 - x0) * c0, z0 + (z1 - z0) * c0, x0 + (x1 - x0) * c1, z0 + (z1 - z0) * c1, tops[X, Z], w, KIND[kind]))
    def along(g, w, kind, dash=None, off=None, tops=walk_top):
        g = g.difference(off) if off is not None else g
        for p in getattr(g, 'geoms', [g]):
            if p.is_empty or p.geom_type != 'LineString': continue
            if dash:
                on, gap = dash
                d = 0
                while d < p.length:
                    a, b = p.interpolate(d), p.interpolate(min(p.length, d + on))
                    line((a.x, a.y), (b.x, b.y), w, kind, tops)
                    d += on + gap
            else:
                c = list(p.coords)
                for a, b in zip(c, c[1:]): line(a, b, w, kind, tops)
    def beside_of(g, d):
        o = g.parallel_offset(abs(d), 'right' if d > 0 else 'left', join_style=2) if abs(d) > 0.01 else g
        return o
    for t, g, _ in roads:
        k = t['highway']
        if k == 'service': continue
        lanes = int(t.get('lanes') or 0)
        one = t.get('oneway') == 'yes'
        n_ = lanes or (1 if one else 2)
        w = WIDE[k]
        tops = walk_tops[of_layer(t) if is_up(t) else 0]
        if n_ < 2 and k == 'residential': continue
        middle = None if one else (n_ // 2 if not t.get('lanes:forward') else n_ - int(t['lanes:forward']))
        for j in range(1, n_):
            d = (j - n_ / 2) * w
            if middle is not None and j == middle:
                for e in (-0.14, 0.14): along(beside_of(g, d + e), 0.12, 'yellow', None, keep_off, tops)
            elif middle is not None and n_ % 2 and j == middle + 1: along(beside_of(g, d), 0.12, 'yellow', None, keep_off, tops)
            else: along(beside_of(g, d), 0.12, 'white', (3, 6), keep_off, tops)
        if k in BIG and n_ > 1:
            for sgn in (-1, 1): along(beside_of(g, sgn * (n_ / 2 * w - 0.1)), 0.12, 'white' if not one or sgn > 0 else 'yellow', None, keep_off, tops)
    for t, g in crossing:
        k = t.get('crossing:markings', 'lines')
        if k in ('no', 'surface'): continue
        r = g.intersection(unary_union([x.buffer(width_of(rt) / 2 - 0.3) for rt, x, _ in roads if x.intersects(g)]))
        for p in getattr(r, 'geoms', [r]):
            if p.is_empty or p.geom_type != 'LineString': continue
            if k == 'lines':
                for d in (-1.4, 1.4): along(beside_of(p, d), 0.3, 'white')
            else:
                d = 0.5
                while d < p.length:
                    a, b = p.interpolate(max(0, d - 0.1)), p.interpolate(min(p.length, d + 0.1))
                    ux, uz = b.x - a.x, b.y - a.y
                    l = math.hypot(ux, uz) or 1
                    ux, uz = -uz / l, ux / l
                    c = p.interpolate(d)
                    line((c.x - ux * 1.5, c.y - uz * 1.5), (c.x + ux * 1.5, c.y + uz * 1.5), 0.55, 'white')
                    d += 1.2
    # (Those of the trams lie in the street.)
    for t, g, _ in ways:
        if t.get('railway') in ('light_rail', 'tram') and not t.get('bridge') and not t.get('tunnel'):
            for d in (-0.72, 0.72): along(beside_of(g, d), 0.09, 'rail')
    for t, g in rails:
        tops = walk_tops[of_layer(t) if t.get('bridge') else 0]
        for d in (-0.72, 0.72): along(beside_of(g, d), 0.09, 'rail', tops=tops)
        d = 0.4
        while d < g.length:
            a, b = g.interpolate(d), g.interpolate(min(g.length, d + 0.2))
            ux, uz = b.x - a.x, b.y - a.y
            l = math.hypot(ux, uz)
            if l > 0.01:
                ux, uz = -uz / l, ux / l
                line((a.x - ux * 1.25, a.y - uz * 1.25), (a.x + ux * 1.25, a.y + uz * 1.25), 0.24, 'sleeper', tops)
            d += 0.9

    # ── Cars, parked ──
    taken = built | deck
    def put_car(x, z, way, y, look, floor=None):
        """A car with its middle at (x, z), its front to `way` (rad from +z to +x); whether there was room."""
        X, Z = math.floor(x), math.floor(z)
        ux, uz = math.sin(way), math.cos(way)
        found = []
        for i in range(X - 3, X + 4):
            for k in range(Z - 3, Z + 4):
                dx, dz = i - X, k - Z
                a, b = dx * ux + dz * uz, dx * uz - dz * ux
                if abs(a) < 2.35 and abs(b) < 0.95: found.append((i, k))
        for i, k in found:
            if not (0 <= i < SIZE and 0 <= k < SIZE) or cells[i, k, y]: return False
            if floor is None and (taken[i, k] or math.ceil(level[i, k]) != y or cover[i, k] in GREENS): return False
        for i, k in found: cells[i, k, y] = IDS['carBody'] | (X - i + 3) << 6 | (Z - k + 3) << 9
        cells[X, Z, y] = IDS['car'] | look << 6 | (round(way * 16 / math.pi) % 32) << 11
        return True
    def car_look(): return int(rng.choice(8, p=[0.24, 0.17, 0.14, 0.14, 0.12, 0.08, 0.05, 0.06])) | (8 if rng.random() < 0.48 else 0)
    lots = [(t, g) for t, g, _ in areas if t.get('amenity') == 'parking' and t.get('parking') in (None, 'surface', 'street_side') and 'building' not in t and g.area > 60]
    lot_tree = STRtree([g for _, g in lots])
    stalls = np.zeros((SIZE, SIZE), bool)
    n_cars = n_stalls = 0
    not_roads = unary_union([g.buffer(width_of(t) / 2 - 0.4) for t, g, _ in roads if not is_up(t)])
    for t, g, _ in roads:
        if t.get('service') != 'parking_aisle' or is_up(t) or t.get('layer') == '1': continue
        inside = [lots[j] for j in lot_tree.query(g, 'intersects')]
        lot = unary_union([x.buffer(0.8) for _, x in inside]) if inside else g.buffer(9)
        busy_ = 0.8 if any(x.area > 9000 for _, x in inside) else 0.55
        for a, b in zip(g.coords, g.coords[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 4: continue
            ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            for side in (-1, 1):
                nx, nz = -uz * side, ux * side
                k = int((L - 1) // 2.7)
                begin = (L - k * 2.7) / 2
                last = False
                for j in range(k + 1):
                    p = lambda s_, o_: (a[0] + ux * s_ + nx * o_, a[1] + uz * s_ + nz * o_)
                    s0 = begin + j * 2.7
                    ok = False
                    if j < k:
                        c = Polygon([p(s0 + 0.2, 3.5), p(s0 + 2.5, 3.5), p(s0 + 2.5, 8), p(s0 + 0.2, 8)])
                        r = raster(c, 0.3)
                        ok = lot.contains(c) and r is not None and not (stalls[r[0]] & r[1]).any() and not (taken[r[0]] & r[1]).any() and not np.isin(cover[r[0]][r[1]], (*GREENS, PAVED, PALE)).any() and c.intersection(not_roads).area < 0.5
                    if ok or last: line(p(s0, 3.3), p(s0, 8.2), 0.1, 'white')
                    if ok:
                        stalls[r[0]] |= r[1]
                        n_stalls += 1
                        if rng.random() < busy_:
                            x, z = p(s0 + 1.35, 5.75)
                            way = math.atan2(nx, nz) + (0 if rng.random() < 0.7 else math.pi)
                            X_, Z_ = math.floor(x), math.floor(z)
                            if 0 <= X_ < SIZE and 0 <= Z_ < SIZE: n_cars += put_car(x, z, way, math.ceil(level[X_, Z_]), car_look())
                    last = ok
    # (On the decks of the parking structures too.)
    for x, z, way, y in doors_at:
        if rng.random() < 0.5: n_cars += put_car(x, z, way, y, car_look(), floor=True)
    print('stalls', n_stalls, 'cars', n_cars)

    # ── What grows ──
    tall = nd.gaussian_filter(np.nan_to_num(leaf_z - smooth, nan=0).clip(0, 30), 0.7)
    tall[built | street | deck | (ndvi < 0.03)] = 0
    crown = nd.maximum_filter(tall, 5)
    peaks = np.argwhere((tall == crown) & (tall > 2.6))
    trees = []
    planted = np.zeros((SIZE, SIZE), bool)
    for x, z in sorted(map(tuple, peaks), key=lambda p: -tall[p]):
        h = float(np.nanmax(leaf_z[max(0, x - 1):x + 2, max(0, z - 1):z + 2]) - smooth[x, z])
        r_ = 0.75 + h * 0.2
        R = max(1, int(r_ * 1.05))
        if planted[max(0, x - R):x + R + 1, max(0, z - R):z + R + 1].any(): continue
        # Its crown is as wide as the leaves go on round it.
        spread = np.mean([next((d for d in range(1, 8) if not (0 <= x + int(ux * d) < SIZE and 0 <= z + int(uz * d) < SIZE) or tall[x + int(ux * d), z + int(uz * d)] < h * 0.4), 8) for ux, uz in ((1, 0), (-1, 0), (0, 1), (0, -1), (0.7, 0.7), (-0.7, 0.7), (0.7, -0.7), (-0.7, -0.7))])
        r_ = float(np.clip(spread * 0.95, 0.9, max(1.4, h * 0.42)))
        y = math.ceil(level[x, z])
        if built[x, z] or cells[x, z, y] or cover[x, z] in (ROAD, BALLAST): continue
        planted[x, z] = True
        trees.append((x, z, h, r_))
        cells[x, z, y] = tree_cell(h, r_, 'pine' if h / r_ > 4.2 and h > 7 else 'tree')
        if cover[x, z] not in GREENS:
            # A tree in paving stands in a square of earth.
            f, hf = full[x, z], half[x, z]
            cells[x, z, f - 1] = MULCH if not hf else DIRT
            if hf: cells[x, z, f] = MULCH | SLAB
    # Along the pavements where none was measured (they were laid since): young ones.
    def is_open(x, z, r=1): return 0 <= x - r and x + r < SIZE and 0 <= z - r and z + r < SIZE and not built[x - r:x + r + 1, z - r:z + r + 1].any()
    rows = 0
    for t, g, _ in ways:
        if t.get('footway') != 'sidewalk' or is_up(t): continue
        d = 5.0
        while d < g.length - 3:
            a, b = g.interpolate(d), g.interpolate(d + 0.5)
            l = math.hypot(b.x - a.x, b.y - a.y) or 1
            for sgn in (1, -1):
                x, z = math.floor(a.x - (b.y - a.y) / l * 2.1 * sgn), math.floor(a.y + (b.x - a.x) / l * 2.1 * sgn)
                if not is_open(x, z, 2) or street[x, z] or deck[x, z] or cover[x, z] == ROAD: continue
                y = math.ceil(level[x, z])
                if cells[x, z, y] or planted[max(0, x - 5):x + 6, max(0, z - 5):z + 6].any() or tall[max(0, x - 3):x + 4, max(0, z - 3):z + 4].max() > 2: continue
                if rng.random() < 0.75:
                    planted[x, z] = True; rows += 1
                    cells[x, z, y] = tree_cell(rng.uniform(4.5, 7), rng.uniform(1.4, 2.4))
                    if cover[x, z] not in GREENS:
                        f, hf = full[x, z], half[x, z]
                        cells[x, z, f - 1] = MULCH if not hf else DIRT
                        if hf: cells[x, z, f] = MULCH | SLAB
                break
            d += 9
    low = np.nan_to_num(leaf_z - smooth, nan=0)
    bushes = 0
    for x, z in np.argwhere((low > 0.5) & (low < 2.4) & ~built & ~street & ~deck & np.isin(cover, GREENS) & (ndvi > 0.1)):
        y = math.ceil(level[x, z])
        if not cells[x, z, y] and rng.random() < 0.34: cells[x, z, y] = cell('bush'); bushes += 1
    print('trees', len(trees), '+', rows, 'bushes', bushes)

    # ── Lamps, masts, fences ──
    lamps = 0
    def post(x, z, h, what, head=None):
        y = math.ceil(walk_top[x, z])
        if not (2 <= x < SIZE - 2 and 2 <= z < SIZE - 2) or cells[x, z, y:y + h].any() or built[x, z]: return False
        cells[x, z, y:y + h] = what
        if head: cells[x, z, y + h] = head
        return True
    lit = []
    POLE = cell('steel', 0, 'pillar')
    for t, g, _ in roads:
        k = t['highway']
        if is_up(t) or (k == 'service' and t.get('service') != 'parking_aisle'): continue
        gap, out = (26, 1.2) if k == 'service' else (30, 1.6)
        d = 10.0
        side = 1
        while d < g.length:
            a, b = g.interpolate(d), g.interpolate(min(g.length, d + 0.5))
            l = math.hypot(b.x - a.x, b.y - a.y) or 1
            for o in (out, out + 1, out + 2, out + 3):
                w = (width_of(t) / 2 + o) * side
                x, z = math.floor(a.x - (b.y - a.y) / l * w), math.floor(a.y + (b.x - a.x) / l * w)
                if not (0 <= x < SIZE and 0 <= z < SIZE) or street[x, z] or stalls[x, z] or deck[x, z]: continue
                if any(math.hypot(x - p, z - q_) < 17 for p, q_ in lit): break
                if post(x, z, 5, POLE, cell('lamp')): lit.append((x, z)); lamps += 1
                break
            side = -side
            d += gap
    for t, (x, z) in nodes:
        x, z = math.floor(x), math.floor(z)
        if t.get('power') == 'catenary_mast' and 0 < x < SIZE and 0 < z < SIZE: post(x, z, 8, POLE)
        elif t.get('man_made') == 'flagpole' and 0 < x < SIZE and 0 < z < SIZE: post(x, z, 9, POLE)
    for t, g, _ in ways:
        if t.get('barrier') not in ('fence', 'wall', 'retaining_wall'): continue
        c = list(g.coords)
        for a, b in zip(c, c[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            for k in range(int(L * 2) + 1):
                x, z = math.floor(a[0] + (b[0] - a[0]) * k / (L * 2 + 1e-9)), math.floor(a[1] + (b[1] - a[1]) * k / (L * 2 + 1e-9))
                if not (0 <= x < SIZE and 0 <= z < SIZE) or built[x, z] or street[x, z] or deck[x, z]: continue
                y = math.ceil(level[x, z])
                if cells[x, z, y] and (cells[x, z, y] & 63) not in (IDS['bush'], IDS['steel']): continue
                is_x = abs(b[0] - a[0]) > abs(b[1] - a[1])
                cells[x, z, y:y + (2 if t['barrier'] == 'fence' else 1)] = cell('steel', 0 if is_x else 1, 'wall') if t['barrier'] == 'fence' else WALL
    print('lamps', lamps)

    # ── Where players come in, and what is there for them ──
    meta = dict(birthplace=None, pasture=None, sheep=[], tablets=[])
    if IS_FIRST:
        # (The middle of the park in the middle of it.)
        park = max((g for t, g, _ in areas if t.get('leisure') == 'park' and g.distance(Point(SIZE / 2, SIZE / 2)) < 60), key=lambda g: g.area)
        birth = park.centroid.coords[0]
        def dry(x, z, r): 
            a = level[x - r:x + r + 1, z - r:z + r + 1]
            y = math.ceil(level[x, z])
            return is_open(x, z, r) and np.ptp(a) <= 0.5 and not cells[x - r:x + r + 1, z - r:z + r + 1, y:y + 4].any() and np.isin(cover[x - r:x + r + 1, z - r:z + r + 1], GREENS).all()
        def nearest(x, z, r, far=60):
            best = None
            for i in range(max(r, x - far), min(SIZE - r - 1, x + far + 1)):
                for k in range(max(r, z - far), min(SIZE - r - 1, z + far + 1)):
                    d = math.hypot(i - x, k - z)
                    if d <= far and (best is None or d < best[0]) and dry(i, k, r): best = (d, i, k)
            return best and best[1:]
        bx, bz = nearest(int(birth[0]), int(birth[1]), 2)
        print('birthplace', bx, bz, 'level', level[bx, bz])
        open_ = nd.binary_erosion(np.isin(cover, GREENS) & ~built & (cells[xs, zs, np.ceil(level).astype(int)] == 0), np.ones((3, 3)), iterations=6)
        lab, k = nd.label(open_)
        sizes = nd.sum(open_, lab, range(1, k + 1))
        fields = []
        for j in np.argsort(-sizes)[:12]:
            c = np.argwhere(lab == j + 1)
            near_ = c[np.argmin(np.hypot(c[:, 0] - bx, c[:, 1] - bz))]
            fields.append((float(np.hypot(near_[0] - bx, near_[1] - bz)), int(sizes[j]), tuple(map(int, near_))))
        fields.sort()
        print('fields', fields[:8])
        tablets, first = [], []
        def stone(p, example):
            x, z = p
            y = math.ceil(level[x, z])
            cells[x, z, y] = cell('tablet')
            tablets.append(dict(x=int(x), y=int(y), z=int(z), example=example))
        px, pz = fields[0][2]
        pasture = dict(x=int(px - 5), z=int(pz - 5), w=10, d=10)
        sheep = []
        for _ in range(400):
            x, z = int(px + rng.integers(-9, 10)), int(pz + rng.integers(-9, 10))
            if 2 < x < SIZE - 2 and 2 < z < SIZE - 2 and not built[x, z] and not cells[x, z, math.ceil(level[x, z])] and cover[x, z] in GREENS and len(sheep) < 12: sheep.append(dict(x=x + 0.5, z=z + 0.5))
        for (d_x, d_z), example in (((8, 3), 'scarecrow'), ((-9, 6), 'drone')):
            p = nearest(bx + d_x, bz + d_z, 2)
            if p: stone(p, example)
        # (The fort shoots at whoever comes near, and walks about: well away from where they come in.)
        far = next(f[2] for f in fields if f[0] > 55)
        p = nearest(*far, 5, 30) or far
        print('fort', p)
        stone(p, 'fort')
        # Crystals, in open ground here and there: nothing in a town gives them.
        heaps = 0
        spots = np.argwhere(open_ | ((cover == BALLAST) & ~nd.binary_dilation(street, iterations=3)))
        rng.shuffle(spots)
        chosen = []
        for x, z in spots:
            if heaps >= 60: break
            if any(math.hypot(x - a, z - b) < 55 for a, b in chosen) or math.hypot(x - bx, z - bz) < 14: continue
            if cover[x, z] == BALLAST and unary_union([g for _, g in rails]).distance(Point(x, z)) < 3: continue
            chosen.append((x, z)); heaps += 1
            for _ in range(4):
                i, k = x + int(rng.integers(-1, 2)), z + int(rng.integers(-1, 2))
                if not (0 <= i < SIZE and 0 <= k < SIZE): continue
                y = math.ceil(level[i, k])
                if not cells[i, k, y]: cells[i, k, y] = cell('crystal', int(rng.integers(0, 4)))
        meta = dict(birthplace=dict(x=bx + 0.5, z=bz + 0.5), pasture=pasture, sheep=sheep, tablets=tablets)
        print('crystals', heaps)
    # Where one who is near by comes in: on the pavements of its public streets, or at their side.
    ways_in = []
    for t, g, _ in ways:
        k = t.get('highway')
        if t.get('access') in ('private', 'permit', 'no', 'customers', 'permissive') or is_up(t) or t.get('tunnel') or t.get('indoor'): continue
        if not (t.get('footway') == 'sidewalk' or k == 'residential'): continue
        d = 4.0
        while d < g.length:
            p = g.interpolate(d)
            x, z = math.floor(p.x), math.floor(p.y)
            d += 13
            if not (6 < x < SIZE - 6 and 6 < z < SIZE - 6) or built[x, z] or deck[x, z]: continue
            y = math.ceil(level[x, z])
            if cells[x - 1:x + 2, z - 1:z + 2, y:y + 3].any() or np.ptp(level[x - 1:x + 2, z - 1:z + 2]) > 0.5: continue
            ways_in.append([int(x), int(z)])
    print('ways in', len(ways_in), 'lines', len(lines))
    meta['roads'] = ways_in
    meta['bridgeWalls'] = bridge_walls
    meta['streets'] = street & ~deck
    meta['decks'] = laid
    with open(f'{folder}/land.pickle', 'wb') as f: pickle.dump((cells, lines, meta, level), f)

def block(folder):
    """All that is drawn finer than its cells (weat_town.py, and the part told by hand, weat_block.py), laid into the land `make` left in the folder; and the land's file."""
    from scipy import ndimage as nd
    from shapely.geometry import box
    import weat_block, weat_smooth, weat_town, weat_under
    from weat_fine import Fine
    with open(f'{folder}/land.pickle', 'rb') as f: cells, lines, meta, level = pickle.load(f)
    tools = dict(nd=nd, cell=cell, tree=tree_cell, stairs=stairs, stone=STONE, floor=PALE, lamp=cell('lamp'), tube=cell('lamp', 0, 'slab'))
    fine = Fine(weat_block.tones_of(cell))
    ways, areas, nodes = read_map(folder)
    town = weat_town.make(fine, cells, lines, meta, level, tools, dict(ways=ways, areas=areas, nodes=nodes, width_of=width_of, WIDE=WIDE), np.load(f'{folder}/air.npy'), raised(roofs(folder, areas), areas, level), weat_block.region() if IS_FIRST else box(0, 0, 0.1, 0.1))
    if IS_FIRST:
        weat_block.make(fine, cells, lines, meta, level, tools, town)
        dug, ramps, edge = weat_under.make(fine, cells, lines, meta, level, tools)
        town['flat'] = town['flat'] | dug
    fine.corners, fine.over = weat_smooth.surfaces(level, town['flat'], town['ways_on'], town['bridges'])
    # (Of a surface of their own: the ground beside them is higher, and goes by its own corners.)
    if IS_FIRST:
        fine.over.append(ramps)
        for q, y in edge.items(): fine.corners[q] = y
    meta.pop('bridgeWalls', None)
    lines = weat_smooth.draw(fine, cells, lines, level, town['bridges'], town['under'])
    write(cells, lines, {**meta, 'tones': fine.tones.list, 'trims': {k: fine.tones[k] for k in ('glass', 'coping', 'louvre', 'shutter', 'frame', 'metal', 'bronze', 'bay')}}, fine.bytes())


def mode_filter(a, nd):
    """Each cell as most of those round it are."""
    kinds = np.unique(a)
    n = np.stack([nd.uniform_filter((a == k).astype(np.float32), 5) for k in kinds])
    return kinds[n.argmax(0)]

def nd_inner(m, x, z): return m[max(0, x - 1):x + 2, max(0, z - 1):z + 2].all()

def raise_building(cells, level, cover, s, m, g, base, top, kind, t, rnd, nd, storeys, stairs_at, decks, street):
    """One building: its walls with their windows and doors, its floors with the stairs between them, and its roof."""
    x0, z0 = s[0].start, s[1].start
    ground = int(base)
    height = top - base
    four = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], bool)
    pitched = kind in ('house', 'college') and m.sum() < 1800 and np.std(height[m]) > 0.55 or kind == 'house'
    R = np.clip(np.round(height * 2) / 2 if pitched else np.round(height), 3, HEIGHT - ground - 3)
    if not pitched:
        # Roofs that are nearly as high as a larger one beside them are that one's.
        v, n = np.unique(R[m], return_counts=True)
        for a in v[np.argsort(-n)]:
            if (R[m] == a).any(): R[m & (np.abs(R - a) == 1)] = a
    put = lambda x, z, y, c: cells.__setitem__((x + x0, z + z0, y), c)
    pick = lambda *a: a[int(rnd.integers(len(a)))]
    pts = np.argwhere(m)
    if kind == 'canopy':
        lid = cell('panel', pick(0, 1))
        for x, z in pts:
            put(x, z, ground + int(R[x, z]) - 1, lid)
        inner = nd.binary_erosion(m, np.ones((3, 3)))
        q = g.minimum_rotated_rectangle.exterior.coords
        a = math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0])
        done = []
        for x, z in np.argwhere(inner & ~nd.binary_erosion(inner)):
            if all(math.hypot(x - i, z - k) > 7 for i, k in done) and not street[x + x0, z + z0]:
                done.append((x, z))
                y = math.ceil(level[x + x0, z + z0])
                cells[x + x0, z + z0, y:ground + int(R[x, z]) - 1] = cell('steel', 0, 'pillar')
        return
    level[s][m] = ground
    cells[s][m] = 0
    if kind == 'stand':
        for x, z in pts: cells[x + x0, z + z0, ground - 1:ground + int(R[x, z])] = PALE
        return
    # What it is of.
    walls, panes, roof, floor, storey = {
        'flats': ([cell('plaster', 0), cell('plaster', 2), cell('plaster', 1), cell('tile', 3), cell('plaster', 0)], (cell('window', 0),), PEBBLE, cell('wood'), 3),
        'office': ([pick(cell('concrete', 1), cell('panel', 0), cell('concrete', 2), cell('panel', 1), cell('brick'))], (cell('window', 2), cell('window', 3)), PEBBLE, cell('concrete', 2), 4),
        'college': ([cell('plaster', 1)], (cell('window', 1),), cell('tile', 0), cell('wood'), 4),
        'house': ([pick(cell('plaster', 0), cell('plaster', 1), cell('plaster', 2), cell('wood'))], (cell('window', 0),), cell('tile', pick(1, 1, 2, 0)), cell('wood'), 3),
        'shed': ([pick(cell('panel', 0), cell('panel', 3), cell('concrete', 2), cell('concrete', 1), cell('panel', 1))], (cell('window', 0),), cell('panel', 0), cell('concrete', 1), 60),
        'parking': ([cell('concrete', 2)], (), cell('concrete', 3), cell('concrete', 3), 3),
        'tower': ([cell('concrete', 2)], (cell('window', 2),), cell('concrete', 1), cell('concrete', 1), 4),
    }[kind]
    if pitched and kind == 'college': storey = 4
    if kind == 'office' and np.median(R[m]) < 5: panes = (cell('window', 0),)
    roof_y = ground + np.floor(R).astype(int)
    peak = int(roof_y[m].max())
    # The floors: each at so high, where the roof leaves room to stand on it.
    main = int(np.median(R[m]))
    n = max(1, int((main - 1) / storey + 0.35)) if storey < 60 else 1
    if kind == 'parking': n = max(1, round((main - 1) / storey)) + 1
    tops = int(R[m].max())
    many = max(n, int((tops - 1) / storey + 0.35)) if storey < 60 and kind != 'parking' else n
    floors = [ground + k * storey for k in range(many)]
    outside = ~m
    edge = m & nd.binary_dilation(np.pad(outside, 1, constant_values=True), four)[1:-1, 1:-1]
    # Along which of its sides each cell of its wall is, and how far.
    sides = []
    for p in getattr(g, 'geoms', [g]):
        for ring in (p.exterior, *p.interiors):
            c = list(ring.coords)
            sides += [(a, b) for a, b in zip(c, c[1:]) if math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3]
    A = np.array([a for a, _ in sides]); B = np.array([b for _, b in sides])
    D = B - A
    L = np.hypot(*D.T)
    wall_at = np.argwhere(edge)
    P = wall_at + [x0 + 0.5, z0 + 0.5]
    u = np.clip(((P[:, None] - A) * D).sum(-1) / L ** 2, 0, 1)
    d = np.hypot(*(P[:, None] - A - u[..., None] * D).transpose(2, 0, 1))
    side = d.argmin(1)
    where = u[np.arange(len(P)), side] * L[side]
    info = {tuple(w): (int(j), float(q), float(L[j])) for w, j, q in zip(wall_at, side, where)}
    if kind == 'parking':
        put_floor = [f for f in floors]
        for k, f in enumerate(put_floor):
            for x, z in pts:
                put(x, z, f - 1, floor)
                if edge[x, z]: put(x, z, f, walls[0])
            for (x, z), (j, q, l) in info.items():
                if q % 8 < 1 and k < len(put_floor) - 1: cells[x + x0, z + z0, f:f + storey - 1] = walls[0]
        inner = nd.binary_erosion(m, np.ones((3, 3)))
        for x, z in np.argwhere(inner):
            if (x + x0) % 9 == 0 and (z + z0) % 9 == 0: cells[x + x0, z + z0, floors[0]:floors[-1] - 1] = WALL
        for f in put_floor:
            for j, (a, b) in enumerate(sides):
                l = L[j]
                if l < 9: continue
                ux, uz = D[j] / l
                for sgn in (1, -1):
                    nx, nz = -uz * sgn, ux * sgn
                    mx, mz = (a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + nz * 3
                    if g.contains(__import__('shapely').Point(mx, mz)): break
                q = 4.0
                while q < l - 4:
                    decks.append((a[0] + ux * q + nx * 4, a[1] + uz * q + nz * 4, math.atan2(-nx, -nz), f))
                    q += 2.9
        doors(cells, info, ground, 3, 3, max(2, int(L.sum() / 70)), x0, z0, cover, street, rnd, inner)
        stairs(cells, m, floors, storey, [m] * len(floors), x0, z0, nd, WALL, False)
        return
    # The floors, the roof, and the walls.
    rooms = []
    for k, f in enumerate(floors):
        room = m & (roof_y - f >= (2 if k else 0))
        rooms.append(room)
        for x, z in np.argwhere(room): put(x, z, f - 1, floor)
    for x, z in pts:
        y = roof_y[x, z] - 1
        put(x, z, y, roof)
        if pitched and R[x, z] % 1: put(x, z, y + 1, roof | SLAB)
    wide = 9 if kind == 'flats' else 1e9
    shift = [int(rnd.integers(len(walls))) for _ in range(len(sides) + 4)]
    pane = pick(*panes)
    def skin(x, z, y, j, q, l):
        """What a wall is of at a height: `q` along its side `j`, which is `l` long."""
        wall = walls[(int(q // wide) + shift[j]) % len(walls)]
        f = max((f for f in floors if f <= y), default=ground)
        up = y - f
        room_ = (roof_y[x, z] if roof_y[x, z] - f < storey else f + storey) - f - 1
        if y < ground or not 0.9 < q < l - 0.9 or y >= roof_y[x, z] - 1: return wall
        if kind == 'flats':
            if f == ground and storeys and up < 2 and 1 < q % 9 < 7: return cell('window', 2)
            if up == 1 and q % 4.5 > 1.6 and room_ > 1: return cell('window', 1 if wall == cell('plaster', 1) else 0)
        elif kind == 'office' and 1 <= up < max(2, room_) and (pane != cell('window', 0) or q % 5 > 2) and q % 9 > 0.9: return pane
        elif kind == 'college' and up in (1, 2) and up < room_ and q % 4 > 2.2: return pane
        elif kind == 'house' and up == 1 and q % 4.4 > 2.2: return pane
        elif kind == 'shed' and up == int(height[x, z]) - 3 and up > 2 and q % 7 > 3: return pane
        elif kind == 'tower' and up in (1, 2) and f == floors[-1]: return pane
        return wall
    parapet = 0 if pitched or kind == 'shed' else 1
    faces = []
    for (x, z), (j, q, l) in info.items():
        for y in range(ground - 1, roof_y[x, z] + parapet): put(x, z, y, skin(x, z, y, j, q, l))
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            i, k = x + dx, z + dz
            if not (0 <= i < m.shape[0] and 0 <= k < m.shape[1] and m[i, k]): faces.append((x, z, dx, dz, j, q, l, ground)); break
    # Where a lower roof meets a higher part of it, that part's wall.
    for n_, (dx, dz) in enumerate(((1, 0), (-1, 0), (0, 1), (0, -1))):
        for x, z in pts:
            i, k = x + dx, z + dz
            if not (0 <= i < m.shape[0] and 0 <= k < m.shape[1]) or not m[i, k] or roof_y[i, k] >= roof_y[x, z] or edge[x, z]: continue
            q = float((z if dx else x) + 100)
            for y in range(roof_y[i, k] - 1, roof_y[x, z] + parapet):
                put(x, z, y, skin(x, z, y, len(sides) + n_, q, 1e9) if not pitched else roof if y < roof_y[x, z] else 0)
            if not pitched: faces.append((x, z, dx, dz, len(sides) + n_, q, 1e9, roof_y[i, k]))
    if kind == 'flats':
        # Balconies: a floor out from the wall, a railing round it, and a way out to it.
        for x, z, dx, dz, j, q, l, low in faces:
            bay = int(q // 9) + shift[j]
            if bay % 2 or not 3 <= q % 9 < 7 or not 3 < q < l - 3: continue
            X, Z = x + x0 + dx, z + z0 + dz
            if not (0 <= X < SIZE and 0 <= Z < SIZE) or street[X, Z]: continue
            for f in floors[1:]:
                if f < low + 2 or f + 2 >= roof_y[x, z] or cells[X, Z, f - 1:f + 2].any(): continue
                cells[X, Z, f - 1] = cell('concrete', 2)
                cells[X, Z, f] = cell('steel', 0 if dz else 1, 'wall')
                if 4 <= q % 9 < 5: cells[x + x0, z + z0, f:f + 2] = 0
    if storeys or kind == 'office':
        # What stands on a flat roof.
        top_ = nd.binary_erosion(m & (roof_y == peak), np.ones((3, 3)), iterations=3)
        for x, z in np.argwhere(top_):
            if (x + x0) % 11 < 2 and (z + z0) % 13 < 3 and ((x + x0) // 11 * 7 + (z + z0) // 13 * 5) % 9 < 5: put(x, z, roof_y[x, z], cell('panel', 0))
    # Panels to the sun, on the flat roofs of the larger ones.
    inner = nd.binary_erosion(m, np.ones((3, 3)))
    if kind == 'shed':
        doors(cells, info, ground, 4 if main > 6 else 3, 2.2, max(1, int(L.sum() / 60)), x0, z0, cover, street, rnd, inner)
        for x, z in np.argwhere(inner):
            if (x + x0) % 14 == 0 and (z + z0) % 14 == 0: cells[x + x0, z + z0, ground:roof_y[x, z] - 1] = cell('steel', 0, 'pillar')
            elif (x + x0) % 14 == 7 and (z + z0) % 14 == 7 and roof_y[x, z] - 2 > ground + 1: put(x, z, roof_y[x, z] - 2, cell('lamp'))
        return
    doors(cells, info, ground, 2 if kind in ('house', 'flats') else 3, 0.8 if kind == 'house' else 1.3, max(1, int(L.sum() / (28 if kind == 'house' else 45))), x0, z0, cover, street, rnd, inner)
    for k, f in enumerate(floors):
        for x, z in np.argwhere(rooms[k] & inner):
            if (x + x0) % 10 == 5 and (z + z0) % 10 == 5:
                lid = min(f + storey, roof_y[x, z]) - 2
                if lid - f >= 2 and not cells[x + x0, z + z0, lid]: put(x, z, lid, cell('lamp'))
    if many > 1 or not pitched: stairs(cells, m, floors + ([ground + main] if not pitched and ground + main > floors[-1] else []), storey, rooms, x0, z0, nd, floor, not pitched)


def doors(cells, info, ground, high, r, n, x0, z0, cover, street, rnd, inner):
    """Ways in through the wall: where there is paving before it sooner than not, and well apart."""
    rated = []
    for (x, z), (j, q, l) in info.items():
        if l < 3 or q < 1.6 or q > l - 1.6: continue
        a = cover[max(0, x + x0 - 3):x + x0 + 4, max(0, z + z0 - 3):z + z0 + 4]
        rated.append((-(np.isin(a, (PAVED, PALE, LOT, ROAD)).mean() + 0.8 * (a == PAVED).any() + rnd.random() * 0.4), x, z))
    done = []
    for far in (18, 6):
        for _, x, z in sorted(rated):
            if len(done) >= n or (done and far == 6): break
            if any(math.hypot(x - i, z - k) < far for i, k in done): continue
            done.append((x, z))
            for (i, k) in info:
                if math.hypot(i - x, k - z) <= r: cells[i + x0, k + z0, ground:ground + high] = 0


def stairs(cells, m, floors, storey, rooms, x0, z0, nd, what, to_roof):
    """Stairs from each floor to the next, and out onto the roof: two flights side by side, one up the way and the next back."""
    most = max((b - a for a, b in zip(floors, floors[1:])), default=0)
    if not most: return
    long = most * 2 + 2
    # Where there is room for them on every floor, by a wall.
    last = [r for r in rooms if r.any()][-1]
    room = nd.binary_erosion(np.pad(m & rooms[0] & last, 1), np.ones((3, 3)))[1:-1, 1:-1]
    found = []
    for w, l in ((2, long), (long, 2)):
        fit = nd.minimum_filter(room.astype(np.uint8), size=(w, l), origin=(-(w // 2), -(l // 2)), mode='constant')
        c = np.argwhere(fit)
        if len(c): found.append((w, l, c))
    if not found: return
    mid = np.argwhere(m).mean(0)
    want = max(1, min(5, int(m.sum() / 900)))
    done = []
    options = [(math.hypot(x + w / 2 - mid[0], z + l / 2 - mid[1]), x, z, w, l) for w, l, c in found for x, z in c[:: max(1, len(c) // 4000)]]
    options.sort()
    step = max(1, len(options) // 3000)
    for _, x, z, w, l in options[::step]:
        if len(done) >= want: break
        if any(math.hypot(x - i, z - k) < 30 for i, k in done): continue
        done.append((x, z))
        cell_at = (lambda s, lane: (x + x0 + s, z + z0 + lane)) if w > l else (lambda s, lane: (x + x0 + lane, z + z0 + s))
        for k, (a, b) in enumerate(zip(floors, floors[1:])):
            rise = b - a
            lane = k % 2
            n = rise * 2
            for j in range(n):
                # Its step `j`, so high over the floor; over all but the last, the next floor is open.
                s = 1 + j if lane == 0 else long - 2 - j
                i, q = cell_at(s, lane)
                h = (j + 1) / 2
                if j < n - 1:
                    cells[i, q, b - 1:b + 1] = 0
                    cells[i, q, a:b - 1] = 0
                    y = a + int(math.ceil(h)) - 1
                    cells[i, q, y] = IDS['concrete'] | (SLAB if h % 1 else 0) | 1 << 9
            # (Open over where one comes to its first step from too: a head is higher there already.)
            i, q = cell_at(0 if lane == 0 else long - 1, lane)
            cells[i, q, b - 1:b + 1] = 0
            for s in (0, long - 1):
                for lane_ in (0, 1):
                    i, q = cell_at(s, lane_)
                    cells[i, q, a:min(a + 2, b - 1)] = 0


# ── The file (src/weat/land.ts) ──

# Lands a world may still be kept on: what its players made is carried over from them (src/weat/carry.ts).
LANDS_BEFORE = ['0e12a83c3608.bin', '3301a62b48b1.bin', '292ca1652f5c.bin', 'c499b5d18f8b.bin', 'ba9464432ff4.bin', 'f834b902785a.bin', '93b3a84cb150.bin', '6571f6351631.bin', '36dd4f383c06.bin', '9195c693ed20.bin']

def cropped(cells, lines, meta, fine):
    """A part without the margin it was made with."""
    from weat_town import whole_cars
    n, m, p = SIZE // CHUNK, PART_SIZE // CHUNK, PAD // CHUNK
    # (A car that stands across an edge is in neither.)
    for x, z, y in np.argwhere((cells & 63) == 54):
        if min(x, z) < PAD + 3 or max(x, z) >= SIZE - PAD - 3: cells[x, z, y] = 0
    whole_cars(cells)
    cells = cells[PAD:SIZE - PAD, PAD:SIZE - PAD]
    is_in = lambda x, z: 0 <= x < PART_SIZE and 0 <= z < PART_SIZE
    lines = [(x - PAD, z - PAD, a - PAD, b - PAD, c - PAD, d - PAD, *more) for x, z, a, b, c, d, *more in lines if is_in(x - PAD, z - PAD)]
    meta = {**meta, 'roads': [[x - PAD, z - PAD] for x, z in meta['roads'] if is_in(x - PAD, z - PAD)]}
    fine = [fine[(i + p) * n + k + p] for i in range(m) for k in range(m)]
    return cells, lines, meta, fine

def write(cells, lines, meta, fine):
    if not IS_FIRST: cells, lines, meta, fine = cropped(cells, lines, meta, fine)
    n = PART_SIZE // CHUNK
    tops, packed, painted = bytearray(), [], []
    by = [bytearray() for _ in range(n * n)]
    for X, Z, a, b, c, d, y, w, kind in lines:
        x0, z0 = X // CHUNK * CHUNK, Z // CHUNK * CHUNK
        q = lambda v, o: max(0, min(255, round((v - o) * 15.9375)))
        by[X // CHUNK * n + Z // CHUNK] += bytes([q(a, x0), q(b, z0), q(c, x0), q(d, z0), round(y * 2), round(w * 100), kind])
    for i in range(n):
        for k in range(n):
            part = cells[i * CHUNK:(i + 1) * CHUNK, k * CHUNK:(k + 1) * CHUNK].reshape(-1, HEIGHT)
            out = bytearray()
            last = None
            top = 0
            for column in part:
                filled = np.flatnonzero(column)
                h = int(filled[-1]) + 1 if len(filled) else 0
                c = column[:h]
                key = c.tobytes()
                for y in filled[-1:]:
                    v = int(c[y])
                    top = max(top, h + (v >> 11 if v & 63 in (IDS['tree'], IDS['pine'], IDS['palm']) else 0))
                if key == last:
                    out.append(0)
                    continue
                last = key
                cuts = [0, *(np.flatnonzero(np.diff(c)) + 1).tolist(), h] if h else []
                out.append(len(cuts) - 1 if h else 255)
                for a, b in zip(cuts, cuts[1:]): out += struct.pack('<BH', b - a, int(c[a]))
            packed.append(bytes(out))
            tops.append(min(255, top))
            painted.append(bytes(by[i * n + k]))
    def part_of(blobs):
        offsets = np.cumsum([0] + [len(b) for b in blobs]).astype('<u4').tobytes()
        return offsets + b''.join(blobs)
    text = json.dumps(meta, separators=(',', ':')).encode()
    data = struct.pack('<I', len(text)) + text + bytes(tops) + part_of(packed) + part_of(painted) + part_of(fine)
    small = gzip.compress(data, 9, mtime=0)
    name = f'{PART_FOLDER}{hashlib.sha256(data).hexdigest()[:12]}.bin'
    folder = os.path.join(ROOT, 'public/weat')
    os.makedirs(os.path.join(folder, PART_FOLDER), exist_ok=True)
    # (The first is the land's own file; the others are its parts.)
    told = os.path.join(ROOT, 'src/weat/land.json')
    land = json.load(open(told))
    parts = [p for p in land.get('parts', []) if (p['x'], p['z']) != PART]
    if IS_FIRST: land['file'] = name
    else: parts.append(dict(x=PART[0], z=PART[1], file=name, roads=[[x + PART[0], z + PART[1]] for x, z in meta['roads']]))
    parts.sort(key=lambda p: (-p['x'], -p['z']))
    used = {land['file'], *(p['file'] for p in parts), *LANDS_BEFORE}
    open(os.path.join(folder, name), 'wb').write(small)
    for old in os.listdir(os.path.join(folder, PART_FOLDER)):
        if old.endswith('.bin') and PART_FOLDER + old not in used: os.remove(os.path.join(folder, PART_FOLDER + old))
    row = lambda v: json.dumps(v, separators=(',', ':'))
    open(told, 'w').write('{\n  "file": ' + row(land['file']) + (f',\n  "whole": {row(land["whole"])}' if 'whole' in land else '') + ',\n  "parts": [\n' + ',\n'.join('    ' + row(p) for p in parts) + '\n  ]\n}\n')
    print(name, f'{len(data) / 1e6:.1f} MB, {len(small) / 1e6:.2f} MB zipped')

# ── What its places are called (src/weat/places.ts) ──

# Businesses there are none of in the game (the user, 2026-12-24): their buildings have no name.
GONE = {
    'AT&T', 'AT&T Building', 'Lexus of Stevens Creek', 'SI-BONE', 'German Auto Body', '101 Collision Center', 'Masco Sweepers',
    'Joseph George Distributor', 'City Lights Limousines', 'Coleman Family Dental', 'Airfield Supply Company',
}


def places(*folders):
    """The streets' own lines, and round each named building, park and the like: x and z by turns, whole cells."""
    from pyproj import Transformer
    from shapely.geometry import LineString, MultiLineString, Polygon, box
    from shapely.ops import linemerge, polygonize, unary_union
    project = Transformer.from_crs(4326, 32610, always_xy=True)
    cells = lambda geometry: [to_cells(*project.transform(p['lon'], p['lat'])) for p in geometry]
    flat = lambda g: [round(v) for p in g.coords for v in p]
    land = whole_land()
    streets, areas = {}, []
    for e in elements(folders):
        t = e.get('tags') or {}
        name = t.get('name')
        if not name or name in GONE: continue
        if e['type'] == 'way' and t.get('highway') not in (None, 'proposed', 'construction'):
            streets.setdefault(name, []).append(LineString(cells(e['geometry'])))
        elif any(k in t for k in ('building', 'leisure', 'amenity', 'shop', 'office', 'landuse')) and 'boundary' not in t:
            if e['type'] == 'way': rings = [cells(e['geometry'])]
            elif e['type'] == 'relation': rings = [list(g.exterior.coords) for g in polygonize(unary_union([LineString(cells(w['geometry'])) for w in e['members'] if w.get('role') == 'outer' and len(w.get('geometry') or []) > 1]))]
            else: continue
            for ring in rings:
                if len(ring) < 4: continue
                g = Polygon(ring).buffer(0)
                if g.intersects(land): areas.append((g.area, name, max(getattr(g, 'geoms', [g]), key=lambda q: q.area).simplify(0.5).exterior))
    # The smallest first: what is within another is what a place is called.
    areas.sort(key=lambda a: a[0])
    lines = []
    for name, parts in sorted(streets.items()):
        whole = unary_union(parts)
        whole = (linemerge(whole) if isinstance(whole, MultiLineString) else whole).intersection(land)
        for g in getattr(whole, 'geoms', [whole]):
            if g.geom_type == 'LineString' and g.length > 1: lines.append((name, g.simplify(0.7)))
    row = lambda name, g: '    ' + json.dumps({'name': name, 'at': flat(g)}, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(ROOT, 'src/weat/places.json'), 'w') as f:
        f.write('{\n  "streets": [\n' + ',\n'.join(row(*l) for l in lines) + '\n  ],\n  "areas": [\n' + ',\n'.join(row(n, g) for _, n, g in areas) + '\n  ]\n}\n')


def fences(*folders):
    """Where its fences and walls go: all along the lines they are mapped as, but for where a way is mapped through one, a house stands on it, or the station's ways are dug, which have their own (scripts/weat-fences.mjs)."""
    import subprocess
    import weat_under
    from shapely.geometry import MultiLineString, box
    from shapely.ops import linemerge, unary_union
    land = whole_land()
    WIDE.update({k: v for k, v in WIDE_FAR.items() if k not in WIDE}), LANES.update({k: v for k, v in LANES_FAR.items() if k not in LANES})
    ways, _, nodes = read_map(*folders, as_mapped=True)
    _, areas, _ = read_map(*folders)
    _, pit, _ = weat_under.regions()
    taken = unary_union([pit.buffer(3), box(417, 786, 423, 804), *(g.buffer(-0.2) for t, g, _ in areas if t.get('building', 'no') not in ('no', 'roof', 'carport') and g.intersects(land))])
    # (By car one needs the street's room, however it slants; on foot, so much.)
    through = [(g, width_of(t) / 2 + 0.3 if t['highway'] in LANES or t['highway'] == 'service' else None) for t, g, _ in ways if t.get('highway') and t['highway'] not in ('proposed', 'construction', 'corridor', 'elevator') and t.get('footway') != 'access_aisle' and t.get('access') != 'no' and t.get('bridge', 'no') == 'no' and t.get('tunnel', 'no') == 'no' and not t.get('indoor') and g.intersects(land)]
    each = lambda g: [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'LineString' and p.length > 0]
    lines = {}
    for what, kinds in (('fence', ('fence',)), ('wall', ('wall', 'retaining_wall'))):
        lines[what] = []
        for line in each(linemerge(MultiLineString([list(g.coords) for t, g, _ in ways if t.get('barrier') in kinds and g.intersects(land)]))):
            open_ = [part for g, r in through if g.crosses(line) for part in each(line.intersection(g.buffer(r, cap_style='flat') if r else g.intersection(line).buffer(1.5))) if part.distance(g.intersection(line)) < 0.01]
            left = line.difference(taken).difference(unary_union([p.buffer(0.01) for p in open_]))
            left = linemerge(left) if left.geom_type == 'MultiLineString' else left
            lines[what] += [[[round(v, 2) for v in p] for p in g.simplify(0.12).coords] for g in each(left)]
    lines['gates'] = [[round(p[0], 2), round(p[1], 2)] for t, p in nodes if t.get('barrier') in ('gate', 'swing_gate', 'lift_gate', 'entrance')]
    subprocess.run(['node', os.path.join(ROOT, 'scripts/weat-fences.mjs')], input=json.dumps(lines), text=True, check=True)

if __name__ == '__main__':
    DO = {'fetch': fetch, 'calibrate': calibrate, 'checks': checks, 'facts': facts, 'make': lambda folder: (make(folder), block(folder), checks(folder), facts(folder)), 'block': lambda folder: (block(folder), facts(folder)), 'places': places, 'fences': fences}
    if len(sys.argv) < 3 or sys.argv[1] not in DO: sys.exit(__doc__)
    DO[sys.argv[1]](*sys.argv[2:])
