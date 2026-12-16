"""The storm (混沌漩涡, whatever else is of its kind): dust and grit torn off the table all round, wound up into a dark funnel that
goes up out of the picture, turning faster the nearer its middle; then it is let go, and falls apart.

1 unit is 100 mm on the table, the storm's foot at 0. The air is Mantaflow's: bands of dust wound round the funnel's side give it
their speed, a vortex keeps it turning and draws it up. What is too fine for its cells is put in after (mix): layer within layer of
torn dust, each wound round at its own speed, the faster the nearer the middle, and what rolls along the baize round its foot. All of
it is written out as one grid for each picture, which Cycles lights. The grit, and what it has torn up, go each their own way round.

The game looks steeply down on the table: the funnel leans away from the camera, so that it is seen to stand.

It is filmed twice over, the half of it behind its middle and the half before it, for the cards to go between the two.
"""
import math, os, random

try:
    import numpy as np
except ImportError:
    np = None

from ice import Nodes, mesh_of, moved

VIEWS = {'tall': 69.0, 'low': 48.0}
# How far it leans away from each, for each unit up.
LEAN = {'tall': 0.62, 'low': 0.24}
TILE = (800, 1000)
SPAN = 9.6
AIM = (0, 0, 0)
FAR = 26.0
# How far up the picture, from its foot, the picture's middle is.
MIDDLE = 2.62
FPS = 60
# Up by, letting go from, and all.
UP, GO, FRAMES = 34, 106, 162
LAYERS = (('front', 'front', 1.0), ('front cover', 'front', 'a'), ('back', 'back', 1.0), ('back cover', 'back', 'a'))
ACROSS = 2
RES = 224

HIGH, FOOT, RIM, OPENS = 7.4, 0.42, 2.9, 1.7
# What it churns up round its foot: how far out, and how high.
SKIRT, LOW = 3.5, 0.75
# Turns a second at its middle, and at 3 units out.
FAST, SLOW = 1.9, 0.42
BOX = (8.8, 8.8, 7.6)

radius = lambda u: FOOT + (RIM - FOOT) * max(0, u) ** OPENS
turns = lambda r: SLOW + (FAST - SLOW) * math.exp(-r / 1.15)


def band(bpy, name, seed, start, twist, low, high, wide):
    """A strip wound round the funnel's side."""
    n, rnd = 100, random.Random(seed)
    waves = [(rnd.uniform(0.04, 0.12), rnd.uniform(2, 9), rnd.uniform(0, 6.28)) for _ in range(3)]
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n
        u = low + (high - low) * t
        a = start + twist * t
        r = radius(u) * (1 + sum(k * math.sin(f * t * 3 + p) for k, f, p in waves))
        w = wide * math.sin(math.pi * t) ** 0.5 * (0.5 + 0.5 * u)
        for e in (-0.5, 0.5):
            uu = min(1.0, max(0.008, u + e * w))
            rr = r * radius(uu) / radius(u)
            verts.append((rr * math.cos(a), rr * math.sin(a), uu * HIGH))
    for i in range(n):
        faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def key(o, path, points):
    for f, v in points:
        setattr(o, path, v)
        o.keyframe_insert(path, frame=f)


def build(bpy, work):
    s = bpy.context.scene
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, BOX[2] / 2))
    domain = bpy.context.object
    domain.name = 'storm'
    domain.scale = BOX
    domain.display_type = 'WIRE'
    d = domain.modifiers.new('fluid', 'FLUID')
    d.fluid_type = 'DOMAIN'
    d = d.domain_settings
    d.domain_type, d.resolution_max = 'GAS', RES
    d.cache_directory, d.cache_type = os.path.join(work, 'cache'), 'ALL'
    d.cache_frame_start, d.cache_frame_end = 0, FRAMES
    d.use_adaptive_domain, d.use_adaptive_timesteps, d.cfl_condition, d.timesteps_min, d.timesteps_max = False, True, 3, 1, 5
    d.gravity = (0, 0, 0)
    d.alpha, d.beta, d.vorticity = 0, 0, 0.35
    d.use_dissolve_smoke, d.dissolve_speed, d.use_dissolve_smoke_log = True, 26, True
    d.use_noise = False
    d.use_collision_border_bottom = True
    for side in ('front', 'back', 'left', 'right', 'top'):
        setattr(d, 'use_collision_border_' + side, False)
    s.use_gravity = False

    tex = bpy.data.textures.new('clumps', 'CLOUDS')
    tex.noise_scale, tex.noise_depth, tex.contrast, tex.intensity = 0.42, 4, 2.4, 0.95

    def emits(o, density, on, far, speed, round_, up):
        w = o.modifiers.new('fluid', 'FLUID')
        w.fluid_type = 'FLOW'
        w = w.flow_settings
        w.flow_type, w.flow_behavior, w.flow_source = 'SMOKE', 'INFLOW', 'MESH'
        w.use_plane_init, w.surface_distance, w.volume_density, w.temperature = True, far, 0, 0
        w.use_initial_velocity, w.velocity_factor, w.velocity_coord = True, speed, (0, 0, up)
        w.use_texture, w.noise_texture, w.texture_size = True, tex, 0.6
        key(w, 'density', [(0, 0.0), (on, density), (GO - 6, density), (GO + 14, 0.0)])
        key(w, 'use_inflow', [(0, True), (GO + 14, True), (GO + 15, False)])
        a = 0.0
        for f in range(0, FRAMES + 1, 2):
            o.rotation_euler[2] = a
            o.keyframe_insert('rotation_euler', index=2, frame=f)
            a += 2 * math.pi * round_ / FPS * 2 * min(1, 0.4 + f / 40)
        o.hide_render = True
        o.display_type = 'WIRE'

    rnd = random.Random(7)
    for i in range(14):
        mid = (i + 0.5) / 14
        o = band(bpy, f'band {i}', i, i * 2.4 + rnd.uniform(-0.3, 0.3), rnd.uniform(2.6, 4.6), max(0, mid - rnd.uniform(0.12, 0.24)), min(1, mid + rnd.uniform(0.12, 0.24)), rnd.uniform(0.03, 0.055) + 0.03 * mid)
        # (It winds up out of the table as it comes, the lowest first.)
        for f in range(0, UP + 8, 2):
            k = min(1, max(0, (f - 12 * mid) / (UP - 12)))
            o.scale = [0.35 + 0.65 * k] * 2 + [max(0.04, math.sin(k * math.pi / 2))]
            o.keyframe_insert('scale', frame=f)
        emits(o, rnd.uniform(1.6, 2.8), 8 + round(12 * mid), 1.1, 1.0, turns(radius(mid)), 0.8)
    # Off the table all round: lumps of it that go round with the air there, rolling in.
    for i in range(12):
        r = rnd.uniform(0.9, 3.1)
        a = i * 2.4
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=rnd.uniform(0.16, 0.3), location=(r * math.cos(a), r * math.sin(a), 0.1))
        lump = bpy.context.object
        lump.name = f'lump {i}'
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        emits(lump, rnd.uniform(1.2, 2.2), 4 + 2 * i, 0.6, 1.0, turns(r) * 1.1, rnd.uniform(0.6, 1.4))

    def field(kind, strength, **kw):
        bpy.ops.object.effector_add(type=kind, location=(0, 0, 0))
        o = bpy.context.object
        for k, v in kw.items():
            setattr(o.field, k, v)
        for f, v in ((0, 0), (UP // 2, strength), (GO, strength), (FRAMES, strength * 0.3)):
            o.field.strength = v
            o.field.keyframe_insert('strength', frame=f)
    field('VORTEX', 11.0, falloff_type='TUBE', use_radial_max=True, radial_max=4.0, radial_falloff=0.8)
    field('FORCE', -0.5, falloff_type='TUBE', use_radial_max=True, radial_max=4.2)

    # Grit off the baize, streaming in and up; and what it has torn up, going round in it.
    rng = np.random.default_rng(5)
    verts, faces, given = [], [], []
    for i in range(1900):
        big = i < 170
        n = len(verts)
        size = rng.uniform(0.035, 0.085) if big else rng.uniform(0.007, 0.02)
        pts = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]) * rng.uniform(0.35, 1.2, (6, 3)) * size
        if big:
            pts[:, 2] *= 0.28
        verts += list(pts)
        faces += [[n + a, n + b, n + c] for a, b, c in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        # Where it sets out (how far out, and which way), when, how far up it gets in a second, how far off the funnel's side it goes.
        given.append((rng.uniform(1.0, 3.9), rng.uniform(0, 6.283), rng.uniform(-0.5, (GO + 10) / FPS), rng.uniform(0.9, 2.6) if rng.random() < 0.6 else rng.uniform(0.1, 0.5), rng.uniform(0.8, 1.35), rng.uniform(2, 14)))
    g = np.repeat(np.array(given), 6, 0)
    axis = np.repeat(rng.normal(0, 1, (len(given), 3)), 6, 0)
    grit = mesh_of(bpy, 'grit', np.array(verts), faces, False, out=g[:, 0], way=g[:, 1], born=g[:, 2], climb=g[:, 3], off=g[:, 4], spin=g[:, 5], axis=axis)

    def flies(n, time, pos):
        age = n.maths('MAXIMUM', n.maths('SUBTRACT', time, n.attr('born')), 0.0)
        z = n.maths('MULTIPLY', n.attr('climb'), n.maths('MULTIPLY', n.maths('MULTIPLY', age, age), n.maths('DIVIDE', 1.6, n.maths('ADD', age, 0.5))))
        side = n.maths('MULTIPLY', n.attr('off'), n.maths('ADD', FOOT, n.maths('MULTIPLY', RIM - FOOT, n.maths('POWER', n.maths('MINIMUM', n.maths('DIVIDE', z, HIGH), 1.0), OPENS))))
        # In from where it lay to the funnel's side; out again, once that lets go.
        into = n.ramp(age, 0.0, 0.75)
        r = n.maths('ADD', n.maths('MULTIPLY', n.attr('out'), n.maths('SUBTRACT', 1.0, into)), n.maths('MULTIPLY', side, into))
        r = n.maths('ADD', r, n.maths('MULTIPLY', n.ramp(time, GO / FPS, FRAMES / FPS), 2.4))
        rate = n.maths('ADD', SLOW * 6.283, n.maths('MULTIPLY', (FAST - SLOW) * 6.283, n.maths('EXPONENT', n.maths('DIVIDE', side, -1.15))))
        a = n.maths('ADD', n.attr('way'), n.maths('MULTIPLY', rate, n.maths('MULTIPLY', age, n.maths('SUBTRACT', 1.0, n.maths('MULTIPLY', n.ramp(time, GO / FPS, FRAMES / FPS), 0.2)))))
        at = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('MULTIPLY', r, n.maths('COSINE', a)), at.inputs[0]), n.put(n.maths('MULTIPLY', r, n.maths('SINE', a)), at.inputs[1]), n.put(n.maths('ADD', z, 0.03), at.inputs[2])
        middle = n.new('GeometryNodeInputPosition').outputs[0]
        turn = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
        n.put(middle, turn.inputs['Vector']), n.put(n.attr('axis', 'FLOAT_VECTOR'), turn.inputs['Axis']), n.put(n.maths('MULTIPLY', n.attr('spin'), age), turn.inputs['Angle'])
        small = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(turn.outputs[0], small.inputs[0]), n.put(n.maths('MULTIPLY', n.ramp(age, 0.0, 0.1), n.ramp(time, FRAMES / FPS - 0.1, GO / FPS + 0.2)), small.inputs['Scale'])
        return n.vec('ADD', at.outputs[0], small.outputs[0]), n.maths('MAXIMUM', n.maths('LESS_THAN', time, n.attr('born')), n.maths('GREATER_THAN', z, HIGH))
    moved(bpy, grit, flies)


def sim(bpy, work):
    import shutil
    o = bpy.data.objects['storm']
    leaned(bpy, 0)
    d = o.modifiers['fluid'].domain_settings
    d.cache_directory = os.path.join(work, 'cache')
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
        if d.has_cache_baked_any:
            bpy.ops.fluid.free_all()
        shutil.rmtree(os.path.join(work, 'cache'), ignore_errors=True)
        print('storm', bpy.ops.fluid.bake_all())


CELL = 0.036


def noise(seed, n=256, slope=1.9, low=2):
    """Turbulence that goes on over its own edges, each value as common as any other (0 to 1)."""
    k = [np.fft.fftfreq(n, 1 / n), np.fft.fftfreq(n, 1 / n), np.fft.rfftfreq(n, 1 / n)]
    k = np.sqrt(k[0][:, None, None] ** 2 + k[1][None, :, None] ** 2 + k[2][None, None, :] ** 2)
    f = np.fft.rfftn(np.random.default_rng(seed).normal(size=(n, n, n)).astype(np.float32))
    v = np.fft.irfftn(f * np.where(k < low, 0, np.maximum(k, 1) ** -slope) * np.exp(-(k / (n * 0.36)) ** 2), s=(n, n, n))
    v = v / v.std()
    # (Near enough the share of them that lie under it.)
    return (1 / (1 + np.exp(-1.702 * v))).astype(np.float32)


def mix(bpy, work, wanted):
    """The dust of each picture, written out as one grid."""
    import openvdb, threading
    out = os.path.join(work, 'dust')
    os.makedirs(out, exist_ok=True)
    one, two = noise(1), noise(2, slope=1.6, low=3)
    step = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

    def look(tex, a, b, c):
        i = lambda v: (v * 256).astype(np.int32) & 255
        return tex[i(a), i(b), i(c)]
    nx, nz = int(BOX[0] / CELL), int(BOX[2] / CELL)
    xs = ((np.arange(nx) + 0.5) * CELL - BOX[0] / 2).astype(np.float32)
    zs = ((np.arange(nz) + 0.5) * CELL).astype(np.float32)
    X, Y, Z = xs[:, None, None], xs[None, :, None], zs[None, None, :]
    ease = lambda t: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, t)))

    def picture(f):
        t = f / FPS
        come, go = ease((f - 1) / (UP - 1)), ease((f - GO) / (FRAMES - 6 - GO))
        lin = min(1, max(0, (f - GO) / (FRAMES - 6 - GO)))
        u = zs / HIGH
        # Its middle sways, the more the higher.
        cx = (0.10 + 0.5 * u) * np.sin(1.1 * zs - 3.1 * t) * 0.42
        cy = (0.10 + 0.5 * u) * np.cos(0.9 * zs - 2.6 * t + 1) * 0.42
        x, y = X - cx[None, None, :], Y - cy[None, None, :]
        r = np.sqrt(x * x + y * y)
        way = np.arctan2(y, x) / (2 * np.pi)
        R = (FOOT + (RIM - FOOT) * u ** OPENS) * (0.45 + 0.55 * come) * (1 + 0.75 * go)
        all_ = np.zeros(r.shape, np.float32)
        # (Where it has got to, coming: its edge torn.)
        risen = come * 1.45
        n0 = look(one, way * 2 - t * 1.3, Z * 0.11 - t * 0.5, r * 0.12)
        for j, (far, speed, wide, much, hole) in enumerate(((0.42, 2.1, 0.30, 11.0, 0.42), (0.72, 1.55, 0.20, 13.0, 0.45), (0.98, 1.1, 0.17, 12.0, 0.50), (1.24, 0.78, 0.20, 7.0, 0.60), (1.62, 0.5, 0.30, 3.2, 0.68))):
            off = (r / R[None, None, :] - far * (0.82 + 0.36 * n0)) / wide
            near = np.exp(-off * off)
            a = way - speed * t
            # Wound up it as a rope is: long one way, thin the other.
            n = look(one, a + 0.13 * j, Z * 0.17 + a * 1 - t * 0.25, r * 0.16 + 0.37 * j)
            m = look(two, a * 2 + 0.31 * j, Z * 0.42 + a * 3 - t * 0.6, r * 0.4 + 0.11 * j)
            v = 0.66 * n + 0.34 * m
            cut = hole + 0.42 * go + 0.34 * (1 - near)
            all_ += much * near * step(v, cut - 0.10, cut + 0.16)
        all_ *= step(risen - u - 0.25 * (n0 - 0.5), 0, 0.3)
        all_ *= 1 - 0.55 * step(u, 0.6, 1.0)
        # What rolls along the table: puffs of it, higher and lower, drawn in and round.
        ground = np.zeros(r.shape, np.float32)
        spread = (0.3 + 0.7 * come) * (1 + 0.25 * go)
        low = zs < 1.9
        rl, wl, zl = r[..., low], way[..., low], Z[..., low]
        for j, (at, speed, wide, tall) in enumerate(((0.8, 1.15, 0.5, 1.15), (1.5, 0.82, 0.5, 0.8), (2.2, 0.6, 0.55, 0.55), (2.85, 0.45, 0.5, 0.34))):
            # (In arms that wind in to the foot, long the way they go round.)
            a = wl - speed * t + 0.21 * np.log(rl + 0.25) / 0.69
            n = look(one, a * 2 + 0.2 * j, rl * 0.10 + t * 0.16 + 0.41 * j, zl * 0.08 + 0.3 * j)
            m = look(two, a * (2 + j) + 0.23 * j, rl * 0.30 + t * 0.36, zl * 0.26 - t * 0.2 + 0.2 * j)
            near = np.exp(-((rl / spread - at) / wide) ** 2)
            high = tall * near * (0.12 + 1.25 * step(n, 0.25, 0.95)) * (0.4 + 0.6 * come)
            ground[..., low] += near * step(high + 0.3 * (m - 0.5) - zl, 0.0, 0.32) * step(0.55 * n + 0.45 * m, 0.30 + 0.38 * go + 0.06 * j, 0.62 + 0.3 * go + 0.06 * j)
        all_ += 8.5 * ground * ease(f / 12)
        # The simulated air, torn the same.
        path = os.path.join(work, 'cache', 'data', f'fluid_data_{f:04d}.vdb')
        g = openvdb.read(path, 'density')
        (_, _, _), hi = g.evalActiveVoxelBoundingBox() if g.activeVoxelCount() else ((0, 0, 0), (0, 0, 0))
        n = RES
        raw = np.zeros((n, n, round(n * BOX[2] / BOX[0]) + 2), np.float32)
        g.copyToArray(raw)
        i = np.clip((xs + BOX[0] / 2) / BOX[0] * n - 0.5, 0, n - 1.001)
        k = np.clip(zs / BOX[0] * n - 0.5, 0, raw.shape[2] - 1.001)
        for axis, q in ((0, i), (1, i), (2, k)):
            lo = q.astype(int)
            w = (q - lo).astype(np.float32).reshape([-1 if d == axis else 1 for d in range(3)])
            raw = np.take(raw, lo, axis) * (1 - w) + np.take(raw, lo + 1, axis) * w
        m = look(two, way - 1.0 * t, Z * 0.3 + way * 2 - t * 0.4, r * 0.3)
        all_ += 4.5 * raw * (0.15 + 0.85 * step(m, 0.35 + 0.4 * go, 0.7 + 0.2 * go))
        # None at the edges of it all, and none left at the end.
        all_ *= step(BOX[0] / 2 - np.sqrt(X * X + Y * Y), 0.05, 0.8) * step(HIGH - Z, 0, 0.9)
        all_ *= (1 - lin) ** 1.5
        all_[all_ < 0.02] = 0
        d = openvdb.FloatGrid()
        d.name = 'density'
        d.gridClass = openvdb.GridClass.FOG_VOLUME
        d.copyFromArray(all_, tolerance=0)
        d.transform = openvdb.createLinearTransform([[CELL, 0, 0, 0], [0, CELL, 0, 0], [0, 0, CELL, 0], [(CELL - BOX[0]) / 2, (CELL - BOX[1]) / 2, CELL / 2, 1]])
        openvdb.write(os.path.join(out, f'dust_{f:03d}.vdb'), grids=[d])
    queue = list(wanted)

    def some():
        while queue:
            picture(queue.pop(0))
    hands = [threading.Thread(target=some) for _ in range(5)]
    [h.start() for h in hands], [h.join() for h in hands]
    old = bpy.data.objects.get('dust')
    if old:
        bpy.data.objects.remove(old)
    v = bpy.data.volumes.new('dust')
    v.filepath = os.path.join(out, 'dust_000.vdb')
    v.is_sequence, v.frame_start, v.frame_duration, v.frame_offset = True, 0, FRAMES, -1
    v.render.space, v.render.step_size = 'OBJECT', 0
    o = bpy.data.objects.new('dust', v)
    bpy.context.scene.collection.objects.link(o)


def leaned(bpy, much):
    from mathutils import Matrix
    lean = Matrix(((1, 0, 0, 0), (0, 1, much, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    p = bpy.data.objects.get('lean') or bpy.data.objects.new('lean', None)
    if not p.users_collection:
        bpy.context.scene.collection.objects.link(p)
    for name in ('storm', 'dust', 'grit'):
        o = bpy.data.objects.get(name)
        if not o:
            continue
        o.parent = p if much else None
        o.matrix_parent_inverse = lean
    bpy.context.view_layer.update()


def seen_from(bpy, view):
    """Made ready for one of the cameras: it leans away from that; and which half of it is before its middle."""
    leaned(bpy, LEAN[view])
    cam = bpy.data.objects['camera ' + view]
    cam.data.sensor_fit, cam.data.shift_y = 'HORIZONTAL', MIDDLE / SPAN
    for m in bpy.data.materials:
        for x in m.node_tree.nodes if m.use_nodes else ():
            if x.label == 'lean':
                x.outputs[0].default_value = LEAN[view]


def dress(bpy, film, of):
    """'front', the half before its middle; 'back', the half behind it."""
    from mathutils import Vector
    s = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 4, 2, 16
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 1.0, 512

    def halves(n):
        """1 for what this pass shows: the plane between the halves goes up through its leaning middle, across the picture."""
        at = n.new('ShaderNodeSeparateXYZ')
        n.put(n.new('ShaderNodeNewGeometry').outputs['Position'], at.inputs[0])
        lean = n.new('ShaderNodeValue')
        lean.label = 'lean'
        behind = n.maths('SUBTRACT', at.outputs[1], n.maths('MULTIPLY', at.outputs[2], lean.outputs[0]))
        here = n.ramp(behind, 0.12, -0.12) if of == 'front' else n.ramp(behind, -0.12, 0.12)
        # (Lit and shaded by all of it.)
        return n.maths('MAXIMUM', here, n.maths('SUBTRACT', 1.0, n.new('ShaderNodeLightPath').outputs['Is Camera Ray']))

    def new(name):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.clear()
        n = Nodes(mat.node_tree, 'shader')
        return mat, n, n.new('ShaderNodeOutputMaterial')

    mat, n, out = new('dust')
    local = n.new('ShaderNodeSeparateXYZ')
    n.put(n.new('ShaderNodeTexCoord').outputs['Object'], local.inputs[0])
    x, y, z = local.outputs
    r = n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', x, x), n.maths('MULTIPLY', y, y)))
    u = n.maths('MAXIMUM', n.maths('DIVIDE', z, HIGH), 0.0)
    side = n.maths('ADD', FOOT, n.maths('MULTIPLY', RIM - FOOT, n.maths('POWER', u, OPENS)))
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Anisotropy'].default_value = 0.25
    # Dark, the darker the nearer its middle; browner by the table, off which it comes.
    shade = n.new('ShaderNodeValToRGB')
    e = shade.color_ramp.elements
    e.new(0.4)
    for el, (at, rgb) in zip(e, ((0.0, (0.235, 0.22, 0.205)), (0.14, (0.18, 0.179, 0.181)), (1.0, (0.215, 0.222, 0.24)))):
        el.position, el.color = at, (*rgb, 1)
    n.put(u, shade.inputs[0])
    deep = n.new('ShaderNodeVectorMath', operation='SCALE')
    n.put(shade.outputs[0], deep.inputs[0]), n.put(n.maths('ADD', 0.25, n.maths('MULTIPLY', n.ramp(n.maths('DIVIDE', r, side), 0.35, 1.05), 0.75)), deep.inputs['Scale'])
    n.put(deep.outputs[0], vol.inputs['Color'])
    air = n.new('ShaderNodeAttribute', attribute_name='density').outputs['Fac']
    n.put(n.maths('MULTIPLY', air, halves(n)), vol.inputs['Density'])
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    # (What was simulated is in the grid: mix.)
    bpy.data.objects['storm'].hide_render = True
    o = bpy.data.objects.get('dust')
    if o:
        o.data.materials.clear()
        o.data.materials.append(mat)

    mat, n, out = new('grit')
    body, clear, mix = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    body.inputs['Base Color'].default_value, body.inputs['Roughness'].default_value = (0.10, 0.085, 0.07, 1), 0.8
    n.put(n.maths('GREATER_THAN', halves(n), 0.5), mix.inputs[0])
    n.t.links.new(clear.outputs[0], mix.inputs[1]), n.t.links.new(body.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])
    o = bpy.data.objects['grit']
    o.data.materials.clear()
    o.data.materials.append(mat)

    def lamp(where, to, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = where
        o.rotation_euler = (Vector(to) - Vector(where)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    # The lamp over the table; and from behind it, off to either side, what picks out its edges.
    lamp((-3.5, -3.0, 12.0), (0, 0, 1.0), 2.5, 2600, (1.0, 0.95, 0.88))
    lamp((7.5, 8.0, 6.0), (0, 1.5, 2.5), 2.0, 3400, (0.80, 0.88, 1.0))
    lamp((-9.0, 6.0, 4.0), (0, 1.0, 2.0), 1.6, 1500, (1.0, 0.93, 0.84))
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.052, 0.058, 1)
