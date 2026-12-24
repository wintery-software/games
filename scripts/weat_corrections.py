"""What OpenStreetMap has not, or has otherwise than it is, laid over the map as the land is made.

It is told by weat-calibrated.json, measured by itself (weat_calibrate.py), and by weat-corrections.json, told by hand
after looking at the lidar of 2020 (USGS) and at the aerial photographs of 2020 and 2024 (USDA NAIP), all public domain,
and, where these were not enough, at Google's (`by`). What is told by hand goes before what is measured; and before both
goes what an admin decided on Weat's admin page, looking at each (weat-verdicts.json, written by weat-verdicts.mjs).

weat-corrections.json, in metres east and south of the first part's corner; a building of the map is told by its number:
  gone    those that stand no longer
  moved   how far others really lie from where they are mapped
  told    tags that say better what one is
  joined  what is a part of one, and is not mapped
  new     those not mapped at all, each with its tags; `deck` is a roof one can stand on between higher ones, `machines` a yard of them
  roofs   how high (m) one stands that the lidar saw before it was built, or not as a roof: all of it, or a shape of it, or
          only where the lidar has it lower (`isLow`), one after another
  bare    where nothing stands, though the calibration has it so
"""
import json, os

import numpy as np
from shapely import affinity, STRtree
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely.validation import make_valid

from weat_part import PAD, PART, risen, SIZE

def read(name):
    with open(os.path.join(os.path.dirname(__file__), name)) as f: return json.load(f)
TOLD = read('weat-corrections.json')
# What an admin decided on Weat's admin page, by the names below: true, it is so; false, it is not; a number, how high (m).
VERDICTS = read('weat-verdicts.json')
# The numbers of those that are not in the map: from here on.
FIRST_NEW = 10 ** 12

def named(what, of):
    """What a thing found is called for good, whenever the map is calibrated: by the building's number, or by where the middle of its shape lies."""
    if isinstance(of, (int, str)): return f'{what}/{of}'
    c = Polygon(of).centroid
    return f'{what}/{round(c.x)},{round(c.y)}'

def all_found():
    """All that is told by hand, was measured, or is only doubted: {name: what it is}. `value`: as the lists of
    weat-corrections.json have it, under `list`; `isSure`: it is so unless someone says otherwise (weat-verdicts.json)."""
    out = {}
    def add(what, of, list_, value, **more): out.setdefault(named(what, of), dict(what=what, list=list_, value=value, **more))
    parts = read('weat-calibrated.json').values()
    by_hand = unary_union([Polygon(b['shape']) for b in TOLD['new'] + TOLD['joined']])
    def is_told(shape):
        g = make_valid(Polygon(shape))
        return g.intersection(by_hand).area >= 0.15 * g.area or any(g.contains(Point(q)) for q in TOLD['bare'])
    for is_by_hand, lists in [(True, TOLD), *((False, p) for p in parts)]:
        sure = dict(isSure=True, isByHand=is_by_hand)
        for i in lists.get('gone', ()): add('gone', i, 'gone', i, **sure)
        for i, v in lists['moved'].items(): add('moved', i, 'moved', v, **sure)
        for i, v in lists['roofs'].items(): add('height', i, 'roofs', v, **sure)
        for i, v in lists.get('told', {}).items(): add('kind', i, 'told', v, **sure)
        for b in lists['new']:
            if is_by_hand or not is_told(b['shape']): add('new', b['shape'], 'new', b, by=b.get('by'), **sure)
        for b in lists.get('joined', ()): add('joined', b['shape'], 'joined', b, by=b.get('by'), **sure)
    for d in (d for p in parts for d in p['doubts']):
        doubt = dict(isSure=False, isByHand=False, by=d['by'] if isinstance(d.get('by'), str) else None, high=d.get('high'))
        ids = d.get('ids', [d.get('id')])
        if d['what'] == 'moved' and not any(named('moved', i) in out for i in ids): add('moved', d['id'], 'moved', d['by'], ids=ids, **doubt)
        if d['what'] == 'gone': add('gone', d['id'], 'gone', d['id'], **doubt)
        if d['what'] in ('height', 'rebuilt'): add('height', d['id'], 'roofs', None, **doubt)
        if d['what'] == 'missing' and not is_told(d['shape']): add('new', d['shape'], 'new', dict(tags=dict(building='yes'), by=d['by'], shape=d['shape']), **doubt)
        if d['what'] == 'joined' and not is_told(d['shape']): add('joined', d['shape'], 'joined', dict(shape=d['shape']), **doubt)
    return out

def is_wanted(name, f):
    """Whether the land is to have it: as an admin decided on Weat's admin page (a height is told by itself), or as it is by itself."""
    v = VERDICTS.get(name)
    return f['isSure'] if v is None else f['value'] is not None if v is True else v is not False

def with_measured():
    """What is told by hand, what was measured besides, and what an admin decided of either."""
    found = all_found()
    for k in ('gone', 'new', 'joined'): TOLD[k] = []
    for k in ('moved', 'roofs', 'told'): TOLD[k] = {}
    for name, f in found.items():
        is_in, v = is_wanted(name, f), VERDICTS.get(name)
        value = [dict(high=v)] if is_in and f['what'] == 'height' and isinstance(v, (int, float)) and not isinstance(v, bool) else f['value']
        # (Those not mapped keep their places in the list: how one looks goes by its number.)
        if f['list'] == 'new' and f['isSure']: TOLD['new'].append(value if is_in else dict(value, isOut=True))
        elif not is_in: continue
        elif isinstance(TOLD[f['list']], list): TOLD[f['list']].append(value)
        else: TOLD[f['list']].update({str(i): value for i in f.get('ids', [name.split('/')[1]])})
    return found
FOUND = with_measured()

def here(ring): return Polygon([(x - PART[0] + PAD, z - PART[1] + PAD) for x, z in ring]).buffer(0)

def beside(p, whole, gap=1.5):
    """A shape as far as what it stands close to: no slit is left between them."""
    close = unary_union([p, whole.intersection(p.buffer(20))]).buffer(gap, join_style='mitre').buffer(-gap, join_style='mitre')
    return p.union(close.intersection(p.buffer(gap, join_style='mitre')))

def corrected(areas, nodes):
    """The map's areas and places (weat-map.py, read_map) as they are."""
    is_built = lambda t: t.get('building') not in (None, 'no')
    by = {}
    built = [(g, i) for t, g, i in areas if is_built(t)]
    for j in TOLD['joined']:
        p = here(j['shape'])
        # (Of one only measured it is not told whose part it is: the nearest building's, that it touches the most.)
        whose = j.get('id') or max(built, key=lambda b: (b[0].distance(p) < 2, b[0].buffer(2).intersection(p).area))[1]
        by.setdefault(whose, []).append(p)
    out = []
    # What lies on a building that is moved goes with it: its parts, a pool on its roof, its doors.
    moved = [(g, TOLD['moved'][str(i)]) for t, g, i in areas if is_built(t) and str(i) in TOLD['moved']]
    tree = STRtree([g for g, _ in moved])
    def carried(g):
        for k in tree.query(g):
            if moved[k][0].buffer(0.5).contains(g): return affinity.translate(g, *moved[k][1])
        return g
    nodes = [(t, tuple(carried(Point(p)).coords[0]) if 'entrance' in t or 'door' in t else p) for t, p in nodes]
    for t, g, i in areas:
        if not is_built(t) and (t.get('building:part') or t.get('leisure') or t.get('landuse') == 'grass'): g = carried(g)
        if is_built(t):
            if i in TOLD['gone']: continue
            t = {**t, **TOLD['told'].get(str(i), {})}
            if str(i) in TOLD['moved']: g = affinity.translate(g, *TOLD['moved'][str(i)])
            for p in by.get(i, ()): g = g.union(beside(p, g)).buffer(0.05, join_style='mitre').buffer(-0.05, join_style='mitre')
        out.append((t, g, i))
    built = [g for t, g, _ in out if is_built(t)]
    for k, b in enumerate(TOLD['new']):
        p = here(b['shape'])
        if 'isOut' in b or not p.intersects(Polygon([(0, 0), (SIZE, 0), (SIZE, SIZE), (0, SIZE)])): continue
        near = unary_union([g for g in built if g.distance(p) < 2])
        if b['tags']['building'] == 'deck': p = beside(p, near)
        p = p.difference(near.buffer(0.02))
        p = max(getattr(p, 'geoms', [p]), key=lambda q: q.area)
        if p.is_empty: continue
        built.append(p); out.append((b['tags'], p, FIRST_NEW + k))
    return out, nodes

def raised(roof, areas, level):
    """The roofs the lidar tells (weat-map.py, roofs), with those it could not."""
    from weat_fine import coverage
    fine = roof.shape[0] // SIZE
    for t, g, i in areas:
        parts = TOLD['roofs'].get(str(i)) if i < FIRST_NEW else [dict(high=TOLD['new'][i - FIRST_NEW]['high'])] if 'high' in TOLD['new'][i - FIRST_NEW] else None
        if not parts or t.get('building') in (None, 'no') or not g.intersects(Polygon([(0, 0), (SIZE, 0), (SIZE, SIZE), (0, SIZE)])): continue
        ring = max(getattr(g, 'geoms', [g]), key=lambda q: q.area).buffer(2.5).exterior
        at = [ring.interpolate(d) for d in np.arange(0, ring.length, 2)]
        base = float(np.median([level[int(np.clip(q.x, 0, SIZE - 1)), int(np.clip(q.y, 0, SIZE - 1))] for q in at]))
        for part in parts:
            p = g.intersection(here(part['shape'])) if 'shape' in part else g
            s, c = coverage(affinity.scale(p, fine, fine, origin=(0, 0)), 1, SIZE * fine)
            y = float(risen(base + part['high']))
            q = c > 0.5
            if part.get('isLow'): q &= ~(roof[s] > base + 0.7 * (y - base))
            roof[s] = np.where(q, y, roof[s])
    return roof
