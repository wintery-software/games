"""单数诅咒: one playing card nailed to the floor by a dagger, its blood running out from under it, and one candle burning by it."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.07, saturation=0.95, vignette=0.65, look='AgX - High Contrast')


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(5)
    kit.world(0.004, (0.4, 0.5, 0.8))

    # The floor: old planks, black with age.
    floor = kit.scanned('planks', 'old_planks_02', 2.2, dark=0.35, tint=(1.0, 0.86, 0.78), depth=0.004, rough=0.9)
    L.grid(kit, 'floor', (-1.2, 1.2), (-0.8, 1.6), 120, lambda p: 0.0 * p[:, 0], floor, finer=0)

    # The card, pinned: the ace of spades.
    w, h = L.CARD
    c = L.card(kit, 's1', bend=0.0, shape=lambda u, v, co: co + np.stack([0 * u, 0 * u, 0.0012 * np.sin(u * math.pi) + 0.004 * np.clip(abs(v - 0.5) * 2 - 0.55, 0, 1) ** 2 + 0.0035 * np.clip(u - 0.75, 0, 1)], 1), grid_=(30, 42))
    c.location, c.rotation_euler = (0, 0, 0.0007), (0, 0, 0.18)

    # Blood, run out from under it.
    m = kit.Mat('blood')
    m.stuff((0.035, 0.0008, 0.0006), 0.08, bump=m.noise(m.at(), 60, 4), depth=0.0002, Coat_Weight=1.0, Coat_Roughness=0.03)
    n = 160
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    r = 0.050 * (0.75 + 0.6 * kit.fbm(np.stack([np.cos(a) * 1.8, np.sin(a) * 1.8, np.zeros(n)], 1), 4, 5))
    r *= 1 + 0.6 * np.exp(-((a - 4.2) / 0.25) ** 2) + 0.9 * np.exp(-((a - 5.4) / 0.14) ** 2)
    rings = 12
    vs, fs = [(0.012, 0.0, 0.0010)], []
    for k in range(1, rings + 1):
        t = k / rings
        for j in range(n):
            vs.append((0.012 + math.cos(a[j]) * r[j] * t * 1.15, 0.0 + math.sin(a[j]) * r[j] * t, 0.0010 * (1 - t ** 6) + 0.0002))
    for j in range(n):
        fs.append((0, 1 + j, 1 + (j + 1) % n))
    for k in range(rings - 1):
        for j in range(n):
            i0, i1 = 1 + k * n, 1 + (k + 1) * n
            fs.append((i0 + j, i0 + (j + 1) % n, i1 + (j + 1) % n, i1 + j))
    kit.mesh('blood', vs, fs, m.mat)
    # (And soaked into the card round the blade.)
    n2 = 90
    a2 = np.linspace(0, 2 * math.pi, n2, endpoint=False)
    r2 = 0.011 * (0.6 + 0.9 * kit.fbm(np.stack([np.cos(a2) * 2.5, np.sin(a2) * 2.5, np.ones(n2)], 1), 8, 5))
    r2 *= 1 + 1.4 * np.exp(-((a2 - 4.4) / 0.2) ** 2)
    stain = [(0.003 + math.cos(t) * q, 0.004 + math.sin(t) * q, 0.0024) for t, q in zip(a2, r2)] + [(0.003, 0.004, 0.0026)]
    kit.mesh('stain', stain, [(j, (j + 1) % n2, n2) for j in range(n2)], m.mat)

    # The dagger, driven through it into the wood.
    dag = L.model(kit, 'ornate_medieval_dagger')
    for o in [o for o in dag if 'scabbard' in o.name]:
        bpy.data.objects.remove(o)
    dag = [o for o in bpy.data.objects if o.name.startswith('ornate_medieval_dagger')]
    hold = L.holder(dag, 'dagger')
    hold.location, hold.rotation_euler = (0.004, 0.006, 0.095), (math.pi + math.radians(9), math.radians(-6), 0.5)
    hold.scale = (1.0, 1.0, 1.0)

    # The candle: a stub of tallow, run down its sides, alight.
    wax = kit.Mat('wax')
    wp = wax.at()
    wax.stuff((0.74, 0.66, 0.52), 0.42, bump=wax.noise(wp, 40, 6, 0.6), depth=0.0003, Subsurface_Weight=1.0, Subsurface_Radius=(0.008, 0.005, 0.003), Subsurface_Scale=0.2)
    cx, cy = 0.12, 0.27
    ring_n, layers = 64, 40
    ch = 0.085
    vs, fs = [], []
    ang = np.linspace(0, 2 * math.pi, ring_n, endpoint=False)
    drip = np.zeros(ring_n)
    for k in range(5):
        drip += rng.uniform(0.3, 1.0) * np.exp(-((np.angle(np.exp(1j * (ang - rng.uniform(0, 2 * math.pi))))) / rng.uniform(0.08, 0.2)) ** 2)
    for k in range(layers + 1):
        t = k / layers
        z = t * ch
        rr = 0.028 * (1 + 0.04 * (kit.fbm(np.stack([np.cos(ang) * 3, np.sin(ang) * 3, np.full(ring_n, z * 40)], 1), 7, 4) - 0.5) + 0.12 * drip * np.clip((0.75 - t) * 2, 0, 1) * (0.5 + 0.5 * np.sin(t * 30)))
        rr *= 1 + 0.35 * max(0, 0.1 - t) * 10
        for j in range(ring_n):
            vs.append((cx + rr[j] * math.cos(ang[j]), cy + rr[j] * math.sin(ang[j]), z - 0.000))
    # (Its top: hollowed where it burns.)
    for k, (rf, dz) in enumerate(((0.96, 0.002), (0.8, -0.004), (0.5, -0.008), (0.2, -0.009))):
        for j in range(ring_n):
            vs.append((cx + 0.028 * rf * math.cos(ang[j]), cy + 0.028 * rf * math.sin(ang[j]), ch + dz))
    rows = layers + 1 + 4
    for k in range(rows - 1):
        for j in range(ring_n):
            fs.append((k * ring_n + j, k * ring_n + (j + 1) % ring_n, (k + 1) * ring_n + (j + 1) % ring_n, (k + 1) * ring_n + j))
    centre = len(vs)
    vs.append((cx, cy, ch - 0.009))
    for j in range(ring_n):
        fs.append(((rows - 1) * ring_n + j, (rows - 1) * ring_n + (j + 1) % ring_n, centre))
    cand = kit.mesh('candle', vs, fs, wax.mat)
    kit.finer(cand, 1)
    # (A pool of it on the floor.)
    pool = np.stack([cx + 0.045 * np.cos(ang) * (1 + 0.3 * drip), cy + 0.045 * np.sin(ang) * (1 + 0.3 * drip), np.full(ring_n, 0.0015)], 1)
    kit.mesh('pool', np.vstack([pool, [(cx, cy, 0.003)]]), [(j, (j + 1) % ring_n, ring_n) for j in range(ring_n)], wax.mat)
    # The wick and its flame.
    wick = kit.Mat('wick')
    ws = wick.new('ShaderNodeSeparateXYZ')
    wick.to(wick.new('ShaderNodeNewGeometry').outputs['Position'], ws.inputs[0])
    wick.stuff((0.01, 0.008, 0.006), 0.8, emit=(1, 0.3, 0.05), strength=wick.ramp(ws.outputs[2], ch + 0.004, ch + 0.010, 0.0, 6.0))
    kit.horn('wick', [(cx, cy, ch - 0.01), (cx, cy, ch + 0.004), (cx + 0.002, cy, ch + 0.010)], lambda u: 0.0012, wick.mat, rings=20, sides=8, ridge=0, waves=1)
    fl = kit.Mat('flame')
    fp = fl.new('ShaderNodeTexCoord').outputs['Object']
    sep = fl.new('ShaderNodeSeparateXYZ')
    fl.to(fp, sep.inputs[0])
    core = fl.ramp(sep.outputs[2], -0.6, 0.9)
    fl.t.nodes.remove(fl.out)
    fl.out = fl.new('ShaderNodeOutputMaterial')
    em = fl.new('ShaderNodeEmission')
    fl.to(fl.mix(core, (0.25, 0.35, 1.0), (1.0, 0.55, 0.16)), em.inputs[0])
    fl.to(fl.math('MULTIPLY', fl.ramp(sep.outputs[2], -0.9, -0.5, 0.15, 1.0), 26.0), em.inputs[1])
    mixs = fl.new('ShaderNodeMixShader')
    tr = fl.new('ShaderNodeBsdfTransparent')
    fl.to(fl.ramp(fl.new('ShaderNodeLayerWeight').outputs['Facing'], 0.2, 0.85), mixs.inputs[0])
    fl.t.links.new(em.outputs[0], mixs.inputs[1]), fl.t.links.new(tr.outputs[0], mixs.inputs[2])
    fl.t.links.new(mixs.outputs[0], fl.out.inputs['Surface'])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=24, radius=1, location=(cx + 0.002, cy, ch + 0.024))
    f = bpy.context.object
    co, _ = kit.points(f)
    zz = co[:, 2]
    co[:, 0] *= (1 - 0.75 * np.clip(zz, 0, 1) ** 1.3)
    co[:, 1] *= (1 - 0.75 * np.clip(zz, 0, 1) ** 1.3)
    co[:, 2] = np.where(zz > 0, zz * 2.6, zz)
    kit.put(f, co)
    f.scale = (0.0062, 0.0062, 0.0075)
    f.data.materials.append(fl.mat)
    f.data.polygons.foreach_set('use_smooth', np.ones(len(f.data.polygons), bool))
    f.visible_shadow = False
    kit.lamp((cx + 0.002, cy, ch + 0.03), None, 3.2, 0.006, (1.0, 0.52, 0.18), 'POINT', name='candle')
    kit.lamp((cx - 0.004, cy - 0.01, ch + 0.03), None, 2.0, 0.006, (1.0, 0.52, 0.18), 'POINT', name='candle2', in_air=False)

    # The room: dark, a little smoke hanging, the cold of a window far off behind.
    L.mist(kit, (0, 0.5, 0.35), (2.6, 3.0, 0.9), (0.7, 0.66, 0.62), low=0.12, thick=0.4, base=0.04, high=0.25, size=7.0, forward=0.55)
    kit.lamp((-0.7, 2.0, 0.9), (0, 0, 0.08), 38, 0.6, (0.45, 0.62, 1.0), name='window')
    kit.lamp((-0.5, -0.6, 0.6), (0, 0.05, 0.05), 0.5, 0.4, (0.55, 0.68, 1.0), name='fill', in_air=False)
    kit.camera((-0.02, -0.38, 0.30), (0.01, 0.03, 0.042), lens=45, fstop=2.4, focus=(0.0, 0.0, 0.04))
