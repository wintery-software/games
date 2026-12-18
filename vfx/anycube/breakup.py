"""A level won: its board broken up and swallowed by the black hole, worked out by Blender's rigid bodies, a .glb a level;
a brittle column smashed (smash.glb) and a cracked one crumbling away (crumble.glb), one of each for them all.

    node --experimental-strip-types vfx/anycube/breakup.mjs boards.json
    blender -b --factory-startup --python vfx/anycube/breakup.py -- <out folder> <log> <boards.json> [levels, as 1,5,9, or crumble] [out.blend]
    npx gltfpack@1.3 -i <n>.glb -o public/models/anycube/<n>.glb -cc -kn -km -ke -vpf

1 unit is a cell (100 mm), up is z. Each column's top, two cells deep, is broken into a few pieces (Voronoi cells), that fit
together to the column's own shape. The columns come loose nearest the hole first, as the game tears them; each piece is then a
rigid body: pulled in and swirled round by the hole, knocking against the others and tumbling. One that has come to the hole is gone.

The .glb, in mm, up is y: a node a column (c<cell>, its `at`: when it comes loose, s after the win), in it a node a piece; one
skinned mesh, each piece bound to its node, a primitive a kind of stone; one animation.
"""
import json
import math
import random
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT, LOG, BOARDS, *more = sys.argv[sys.argv.index('--') + 1:]
sys.stdout = sys.stderr = open(LOG, 'w', buffering=1)
ONLY = None if not more or more[0] == 'all' else [] if more[0] == 'crumble' else [int(n) for n in more[0].split(',')]
BLEND = more[1] if len(more) > 1 else None

WIDE, ROUND, DEEP = 0.96, 0.06, 2.0
"""How much lower a conveyor's column ends (tops.ts CONVEYOR_SUNK)."""
SUNK = 0.12
FPS = 60
"""The game's own times (tuning.ts, stage.ts win): the first column loose, the last after it, and all in (s)."""
FIRST, TEARING, ALL_IN = 0.15, 0.7, 2.25
"""How long at the most a piece takes."""
LONGEST = 1.4
"""Frames of the bake for one of the .glb's."""
KEEP = 2
"""How long a brittle column's pieces are seen (stage.ts smashColumn)."""
SMASH = 1.0
"""A cracked column's: how long its pieces are seen, how deep it is broken up (cells), and how long the last of it hangs on (s) (breakup.ts, stage.ts breakColumn)."""
CRUMBLE, CRUMBLE_DEEP, HANGS = 1.2, 4.0, 0.22
DEBUG = False
"""How hard the hole pulls, swirls and lifts (cells/s²)."""
PULL, SWIRL, LIFT = 55, 52, 5
"""How much the air holds a piece back, of its speed, a second."""
AIR = 0.85
"""How long after it comes loose a piece can be knocked (s)."""
KNOCK = 0.35
STONES = {'cracked': 1, 'gate': 2, 'quake': 3, 'brittle': 4}

scene = bpy.context.scene
scene.render.fps = FPS
scene.use_gravity = False


def clear():
    if scene.rigidbody_world:
        bpy.ops.rigidbody.world_remove()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)


def field(kind, at, **props):
    bpy.ops.object.effector_add(type=kind, location=at)
    o = bpy.context.object
    for k, v in props.items():
        setattr(o.field, k, v)
    return o


def cut(bm, co, no):
    """What is on the side of the plane `no` points to cut off, the hole closed, its face marked."""
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True)
    edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_valid]
    if len(edges) > 2:
        layer = bm.faces.layers.int['cut']
        for f in bmesh.ops.edgeloop_fill(bm, edges=edges)['faces']:
            f[layer] = 1


def column_top(deep):
    """A column's top, `deep`, about its own top's middle."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, -(deep + 0.5) / 2)) @ Matrix.Diagonal((WIDE, WIDE, deep + 0.5, 1)))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=ROUND, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
    bm.faces.layers.int.new('cut')
    cut(bm, (0, 0, -deep), (0, 0, -1))
    return bm


def rounded_normal(p):
    half = WIDE / 2 - ROUND
    inner = Vector((max(-half, min(half, p.x)), max(-half, min(half, p.y)), min(-ROUND, p.z)))
    return (p - inner).normalized()


def pieces(rnd, n, deep=DEEP, apart=0.45):
    """A column's top in `n` pieces: for each its faces' corners (place, normal), and its middle."""
    seeds = []
    while len(seeds) < n:
        s = Vector((rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), -deep * (len(seeds) + rnd.random()) / n))
        if all((s - t).length > apart for t in seeds):
            seeds.append(s)
    for i, s in enumerate(seeds):
        bm = column_top(deep)
        for j, t in enumerate(seeds):
            if i != j:
                cut(bm, (s + t) / 2, t - s)
        layer = bm.faces.layers.int['cut']
        bm.normal_update()
        yield bm, [[(l.vert.co.copy(), f.normal.copy() if f[layer] else rounded_normal(l.vert.co)) for l in f.loops] for f in bm.faces]


def body(name, bm, top, middle):
    """A piece as a rigid body, held where it is until it is let go."""
    mesh = bpy.data.meshes.new('piece')
    bmesh.ops.translate(bm, verts=bm.verts, vec=-middle)
    weight = max(0.45, min(1.8, (bm.calc_volume() / 0.6) ** 0.8))
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = top + middle
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.rigidbody.object_add()
    b = o.rigid_body
    b.collision_shape = 'CONVEX_HULL'
    b.use_margin = True
    b.collision_margin = 0.0
    # (The small ones lighter, so quicker off and round.)
    b.mass = weight
    b.friction = 0.4
    b.restitution = 0.15
    b.linear_damping = AIR
    b.angular_damping = 0.05
    b.kinematic = True
    return o


def push(o, start, speed, spin):
    """Set going at frame `start`, for 3 frames: `speed` (cells/s), `spin` (rad/s). Let go then, it goes on so."""
    o.keyframe_insert('location', frame=start)
    o.keyframe_insert('rotation_euler', frame=start)
    o.location = o.location + speed * (3 / FPS)
    o.rotation_euler = [v * 3 / FPS for v in spin]
    o.keyframe_insert('location', frame=start + 3)
    o.keyframe_insert('rotation_euler', frame=start + 3)
    for layer in o.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    # (Still till then, and straight on after.)
                    curve.extrapolation = 'LINEAR'
                    for k in curve.keyframe_points:
                        k.interpolation = 'LINEAR'
                    curve.keyframe_points.insert(0, curve.keyframe_points[0].co[1]).interpolation = 'CONSTANT'


def smash():
    """A cell of a brittle column smashed by the cube coming along +x (the game's x): off its stump, and down."""
    clear()
    rnd = random.Random(77)
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.substeps_per_frame = 12
    world.solver_iterations = 20
    end = int(SMASH * FPS) + 2
    scene.frame_start, scene.frame_end = 1, end
    world.point_cache.frame_end = end
    scene.use_gravity = True
    scene.gravity = (0, 0, -22)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -1.5))
    stump = bpy.context.object
    stump.scale = (WIDE, WIDE, 3)
    bpy.ops.rigidbody.object_add()
    stump.rigid_body.type = 'PASSIVE'
    stump.rigid_body.friction = 0.8
    bits = []
    top = Vector((0, 0, 1))
    c = {'cell': 0, 'loose': 0, 'kind': 'brittle'}
    for bm, faces in pieces(rnd, 18, 1.0, 0.2):
        middle = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        o = body('smash', bm, top, middle)
        o.rigid_body.linear_damping = 0.05
        # (The harder the nearer to where it is hit: its side's middle.)
        from_hit = middle - Vector((-0.48, 0, -0.55))
        near = 1 / (0.5 + from_hit.length)
        speed = Vector((2.6 * near + rnd.uniform(0, 1.2), from_hit.y * 4.5 * near + rnd.uniform(-0.5, 0.5), from_hit.z * 3.5 * near + rnd.uniform(1.2, 3.2)))
        push(o, 1, speed, [rnd.uniform(-9, 9) for _ in range(3)])
        bits.append({'o': o, 'c': c, 'middle': top + middle, 'faces': faces, 'top': top, 'free': 4, 'way': [], 'in': None})
    for f in range(1, end + 1):
        scene.frame_set(f)
        graph = bpy.context.evaluated_depsgraph_get()
        for b in bits:
            m = b['o'].evaluated_get(graph).matrix_world
            b['way'].append((m.translation.copy(), m.to_quaternion()))
            if f == b['free']:
                b['o'].rigid_body.kinematic = False
    scene.use_gravity = False
    size = write('%s\\smash.glb' % OUT, bits, None)
    print('smash pieces', len(bits), 'KB', round(size / 1024))


def crumble():
    """A cracked column giving way: from below up, its pieces letting go of one another, down between the columns round it."""
    clear()
    rnd = random.Random(41)
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.substeps_per_frame = 12
    world.solver_iterations = 20
    end = int(CRUMBLE * FPS) + 2
    scene.frame_start, scene.frame_end = 1, end
    world.point_cache.frame_end = end
    scene.use_gravity = True
    scene.gravity = (0, 0, -22)
    # The columns that may stand round it.
    for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x * 1.1, y * 1.1, -14))
        wall = bpy.context.object
        wall.scale = (1 if x else 3, 1 if y else 3, 40)
        bpy.ops.rigidbody.object_add()
        wall.rigid_body.type = 'PASSIVE'
        wall.rigid_body.friction, wall.rigid_body.restitution = 0.05, 0.3
    bits = []
    c = {'cell': 0, 'loose': 0, 'kind': 'cracked'}
    for bm, faces in pieces(rnd, 30, CRUMBLE_DEEP, 0.34):
        middle = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        o = body('crumble', bm, Vector(), middle)
        o.rigid_body.linear_damping = 0.02
        start = 1 + FPS * HANGS * max(0, min(1, (CRUMBLE_DEEP + middle.z) / CRUMBLE_DEEP * 0.8 + rnd.uniform(0, 0.2)))
        speed = Vector((middle.x * 1.1 + rnd.uniform(-0.3, 0.3), middle.y * 1.1 + rnd.uniform(-0.3, 0.3), rnd.uniform(-1.6, -0.4)))
        push(o, start, speed, [rnd.uniform(-4, 4) for _ in range(3)])
        bits.append({'o': o, 'c': c, 'middle': middle, 'faces': faces, 'top': Vector(), 'free': int(start) + 3, 'way': [], 'in': None})
    for f in range(1, end + 1):
        scene.frame_set(f)
        graph = bpy.context.evaluated_depsgraph_get()
        for b in bits:
            m = b['o'].evaluated_get(graph).matrix_world
            b['way'].append((m.translation.copy(), m.to_quaternion()))
            if f == b['free']:
                b['o'].rigid_body.kinematic = False
    scene.use_gravity = False
    size = write('%s\\crumble.glb' % OUT, bits, None, CRUMBLE)
    print('crumble pieces', len(bits), 'out at most', round(max(abs(v) for b in bits for p, _ in b['way'] for v in (p.x, p.y)), 2), 'KB', round(size / 1024))


def to_game(v):
    return (v[0] * 100, v[2] * 100, -v[1] * 100)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bake(number, board, keep_blend=None):
    clear()
    rnd = random.Random(number * 101)
    hx, hz = board['hole']
    hole = Vector((hx, -hz, board['top'] + 0.48))
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.substeps_per_frame = 12
    world.solver_iterations = 20
    end = int((ALL_IN + 0.1) * FPS)
    scene.frame_start, scene.frame_end = 1, end
    world.point_cache.frame_end = end
    columns = board['columns']
    far = max([1] + [math.hypot(c['at'][0] - hx, c['at'][1] - hz) for c in columns])
    # Fewer pieces a column where there are many columns.
    most = 5 if len(columns) < 12 else 4
    bits = []
    for c in columns:
        c['loose'] = FIRST + math.hypot(c['at'][0] - hx, c['at'][1] - hz) / far * TEARING
        top = Vector((c['at'][0], -c['at'][1], c['h'] - (SUNK if c['kind'] == 'arrow' else 0)))
        for bm, faces in pieces(rnd, rnd.randint(3 if len(columns) < 12 else 2, most)):
            middle = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
            o = body('c%d' % c['cell'], bm, top, middle)
            # It comes loose on the move: up, and out from its column's middle, the cracks between them opening.
            start = c['loose'] * FPS + 1
            kick = Vector((middle.x * 1.2 + rnd.uniform(-0.3, 0.3), middle.y * 1.2 + rnd.uniform(-0.3, 0.3), rnd.uniform(0.8, 1.6) + (middle.z + DEEP) * 0.9))
            push(o, start, kick, [rnd.uniform(-2.2, 2.2) for _ in range(3)])
            bits.append({'o': o, 'c': c, 'middle': top + middle, 'faces': faces, 'top': top, 'free': int(start) + 3, 'way': [], 'in': None})
    # The hole's pull and its swirl round it (a point's vortex: along the way round only), growing as it takes all in; what is below it is lifted.
    pull = field('FORCE', hole, strength=0, falloff_power=0.0)
    swirl = field('VORTEX', hole, shape='POINT', strength=0, falloff_power=1.0)
    lift = field('WIND', hole, strength=0, falloff_power=0.0)
    if keep_blend:
        bpy.ops.wm.save_as_mainfile(filepath=keep_blend, compress=True)
    for f in range(1, end + 1):
        t = (f - 1) / FPS
        hard = 0.5 + 1.1 * smooth(0.1, 1.7, t)
        pull.field.strength = -60 * PULL * hard
        swirl.field.strength = 60 * SWIRL * hard * (1 - 0.6 * smooth(1.2, 2.0, t))
        lift.field.strength = 60 * LIFT * (1 - smooth(0.6, 1.4, t))
        scene.frame_set(f)
        graph = bpy.context.evaluated_depsgraph_get()
        for b in bits:
            if b['in'] is not None:
                continue
            m = b['o'].evaluated_get(graph).matrix_world
            b['way'].append((m.translation.copy(), m.to_quaternion()))
            if f >= b['free'] and b['o'].rigid_body.kinematic:
                b['o'].rigid_body.kinematic = False
            # (It knocks against the rest as the board comes apart; once in the stream, the pieces pass one another by.)
            if f == b['free'] + int(KNOCK * FPS):
                b['o'].rigid_body.collision_collections = [False] * 20
            if f > b['free'] and (m.translation - hole).length < 0.45:
                b['in'] = f
                b['o'].rigid_body.collision_collections = [False] * 20
    if DEBUG:
        for b in bits[:: max(1, len(bits) // 6)]:
            print(b['o'].name, 'free', b['free'], 'in', b['in'], [tuple(round(x, 2) for x in (p - hole)) for p, _ in b['way'][b['free'] - 4 :: 8]])
    late = sum(b['in'] is None for b in bits)
    took = [b['in'] / FPS - b['c']['loose'] for b in bits if b['in'] is not None]
    size = write('%s\\%d.glb' % (OUT, number), bits, hole)
    print('level', number, 'columns', len(columns), 'pieces', len(bits), 'helped in', late, 'took', np.percentile(took, [5, 50, 95]).round(2) if took else '', 'KB', round(size / 1024))


def write(path, bits, hole, long=SMASH):
    """The .glb."""
    data = bytearray()
    views, accessors, nodes = [], [], []

    def put(a, kind, count, gl, normalized=False, stride=None, bounds=False):
        while len(data) % 4:
            data.append(0)
        raw = a.tobytes()
        view = {'buffer': 0, 'byteOffset': len(data), 'byteLength': len(raw)}
        if stride:
            view['byteStride'] = stride
        views.append(view)
        data.extend(raw)
        one = {'bufferView': len(views) - 1, 'componentType': gl, 'count': count, 'type': kind}
        if normalized:
            one['normalized'] = True
        if bounds:
            one['min'], one['max'] = [float(v) for v in np.atleast_1d(a.min(0))[:3]], [float(v) for v in np.atleast_1d(a.max(0))[:3]]
        accessors.append(one)
        return len(accessors) - 1

    samplers, channels, joints, binds = [], [], [], []
    stones = {}
    cells = {}
    nodes.append({'name': 'breakup', 'children': []})
    for b in bits:
        c = b['c']
        if c['cell'] not in cells:
            cells[c['cell']] = len(nodes)
            nodes[0]['children'].append(len(nodes))
            nodes.append({'name': 'c%d' % c['cell'], 'extras': {'cell': c['cell'], 'at': round(c['loose'], 4)}, 'children': []})
        node = len(nodes)
        middle = to_game(b['middle'])
        nodes.append({'name': 'p%d' % len(joints), 'translation': [round(v, 3) for v in middle]})
        nodes[cells[c['cell']]]['children'].append(node)
        joint = len(joints)
        joints.append(node)
        # (The places in tenths of a mm, whole numbers.)
        binds.append([0.1, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 0.1, 0, -middle[0], -middle[1], -middle[2], 1])
        # Its shape, in the board's own place.
        s = stones.setdefault(STONES.get(c['kind'], 0), {'p': [], 'n': [], 'j': [], 'i': []})
        seen = {}
        for face in b['faces']:
            ids = []
            for co, n in face:
                p = tuple(round(v * 10) for v in to_game(b['top'] + co))
                q = tuple(round(v * 1.27) for v in to_game(n))
                if (p, q) not in seen:
                    seen[p, q] = len(s['p'])
                    s['p'].append(p + (0,))
                    s['n'].append(q + (0,))
                    s['j'].append(joint)
                ids.append(seen[p, q])
            for k in range(1, len(ids) - 1):
                if len({ids[0], ids[k], ids[k + 1]}) == 3:
                    s['i'] += [ids[0], ids[k], ids[k + 1]]
        # Its way: from when it comes loose till it is in, drawn in at the last if it would be late.
        first = int(c['loose'] * FPS)
        way = b['way'][first:]
        due = min(ALL_IN, c['loose'] + LONGEST) if hole else long
        last = min(len(way) - 1, int((due - c['loose']) * FPS)) if b['in'] is None else len(way) - 1
        keep = list(range(0, last, KEEP)) + [last]
        times, places, turns, sizes = [], [], [], []
        was = None
        for k in keep:
            at, turn = way[k]
            t = (first + k) / FPS
            if hole and b['in'] is None:
                at = hole + (at - hole) * (1 - smooth(0.35, 1.0, k / max(1, last)))
            if was and was.dot(turn) < 0:
                turn = -turn
            was = turn
            times.append(t)
            places.append(to_game(at))
            turns.append((turn.x, turn.z, -turn.y, turn.w))
            # (Smaller as it goes in.)
            sizes.append(1 if hole is None else max(0.001, smooth(0.1, 2.4, (at - hole).length)) if k < last else 0.001)
        time = put(np.array(times, np.float32), 'SCALAR', len(times), 5126, bounds=True)
        for path_, a in (('translation', put(np.array(places, np.float32), 'VEC3', len(times), 5126)), ('rotation', put(np.round(np.array(turns) * 32767).astype(np.int16), 'VEC4', len(times), 5122, True))):
            samplers.append({'input': time, 'output': a})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': node, 'path': path_}})
        # (Its size only from where it starts to change.)
        small = next((k for k, v in enumerate(sizes) if v < 0.999), len(sizes) - 1)
        small = max(0, small - 1)
        if hole is None:
            continue
        samplers.append({'input': put(np.array(times[small:], np.float32), 'SCALAR', len(times) - small, 5126, bounds=True), 'output': put(np.array([[v] * 3 for v in sizes[small:]], np.float32), 'VEC3', len(times) - small, 5126)})
        channels.append({'sampler': len(samplers) - 1, 'target': {'node': node, 'path': 'scale'}})
    prims = []
    for kind, s in sorted(stones.items()):
        n = len(s['p'])
        j = np.zeros((n, 4), np.uint16)
        j[:, 0] = s['j']
        w = np.zeros((n, 4), np.uint8)
        w[:, 0] = 255
        prims.append({
            'attributes': {
                'POSITION': put(np.array(s['p'], np.int16), 'VEC3', n, 5122, stride=8, bounds=True),
                'NORMAL': put(np.array(s['n'], np.int8), 'VEC3', n, 5120, True, stride=4),
                'JOINTS_0': put(j, 'VEC4', n, 5123, stride=8),
                'WEIGHTS_0': put(w, 'VEC4', n, 5121, True, stride=4),
            },
            'indices': put(np.array(s['i'], np.uint16 if n < 65536 else np.uint32), 'SCALAR', len(s['i']), 5123 if n < 65536 else 5125),
            'material': kind,
        })
    skinned = len(nodes)
    nodes.append({'name': 'pieces', 'mesh': 0, 'skin': 0})
    doc = {
        'asset': {'version': '2.0', 'generator': 'vfx/anycube/breakup.py'},
        'extensionsUsed': ['KHR_mesh_quantization'],
        'extensionsRequired': ['KHR_mesh_quantization'],
        'scene': 0,
        'scenes': [{'nodes': [0, skinned]}],
        'nodes': nodes,
        'materials': [{'name': n} for n in ('column', 'cracked', 'gate', 'quake', 'brittle')],
        'meshes': [{'primitives': prims}],
        'skins': [{'joints': joints, 'inverseBindMatrices': put(np.array(binds, np.float32), 'MAT4', len(binds), 5126)}],
        'animations': [{'name': 'breakup', 'samplers': samplers, 'channels': channels}],
        'bufferViews': views,
        'accessors': accessors,
    }
    while len(data) % 4:
        data.append(0)
    doc['buffers'] = [{'byteLength': len(data)}]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(data)))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(data), b'BIN\0') + data)
    return 28 + len(text) + len(data)


if ONLY is None:
    smash()
if not ONLY:
    crumble()
for number, board in enumerate(json.load(open(BOARDS)), 1):
    if ONLY is None or number in ONLY:
        bake(number, board, BLEND if BLEND and number == (ONLY or [30])[-1] else None)
print('DONE')
bpy.ops.wm.quit_blender()
