"""人头诅咒: a dead king, dried to the skull under his crown, and the court cards before him torn in two."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.07, saturation=0.92, vignette=0.6, look='AgX - High Contrast')
GOLD = (1.0, 0.62, 0.16)

SHAPES = {
    'macrodetails/caucasian-male-old': 1.0, 'macrodetails/universal-male-old-minmuscle-minweight': 1.0,
    'macrodetails/proportions/male-old-minmuscle-minweight-uncommonproportions': 0.6,
    'cheek/l-cheek-volume-decr': 1.0, 'cheek/r-cheek-volume-decr': 1.0, 'cheek/l-cheek-inner-decr': 1.0, 'cheek/r-cheek-inner-decr': 1.0,
    'cheek/l-cheek-bones-incr': 1.0, 'cheek/r-cheek-bones-incr': 1.0, 'head/head-fat-decr': 1.0, 'chin/chin-bones-incr': 0.8,
    'eyes/l-eye-push1-in': 1.0, 'eyes/r-eye-push1-in': 1.0, 'eyes/l-eye-push2-in': 1.0, 'eyes/r-eye-push2-in': 1.0,
    'expression/units/caucasian/mouth-open': 0.75, 'expression/units/caucasian/mouth-upward-retraction': 0.5,
    'expression/units/caucasian/mouth-depression-retraction': 0.5, 'neck/neck-scale-horiz-decr': 0.6,
}
COURT = ('h11', 's12', 'd13')


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(31)
    kit.world(0.01, (0.4, 0.5, 0.8))

    def pose(b):
        for side, s in (('L', 1), ('R', -1)):
            b.turn('upperarm01.' + side, (0, 1, 0), 34 * s)
        b.turn('neck01', (1, 0, 0), 4)
        b.turn('head', (0, 1, 0), -6)
        b.turn('head', (1, 0, 0), 6)
    b = kit.Body(SHAPES)
    pose(b)
    posed = b.posed()
    eyes = {k: posed[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')}
    mid = (eyes['helper-l-eye'] + eyes['helper-r-eye']) / 2
    top = posed[:, 2].max()
    print('mid', mid, 'top', top)

    # Dried on the skull: the eyes and the nose gone to holes into the dark of it, the cheeks fallen in round them.
    co = posed.copy()
    uv_eyes = [b.v[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')]
    for e in eyes.values():
        d = np.linalg.norm((co - e)[:, [0, 2]] * [1.0, 1.1], axis=1)
        front = co[:, 1] < e[1] + 0.015
        co[:, 1] += 0.014 * np.clip(1 - d / 0.034, 0, 1) ** 1.2 * front
    uface = (b.v[:, 2] < uv_eyes[0][2] - 0.01) & (b.v[:, 2] > uv_eyes[0][2] - 0.08) & (np.abs(b.v[:, 0]) < 0.03)
    utip = b.v[uface][b.v[uface][:, 1].argmin()]
    print('nose', utip)

    def kept_(v):
        out = np.zeros(len(v), bool)
        for e in uv_eyes:
            out |= (np.linalg.norm((v - e)[:, [0, 2]] * [0.95, 1.25], axis=1) < 0.0215) & (v[:, 1] < e[1] + 0.02)
        # (The nose: a hole the shape of a heart turned over, as on a skull.)
        dn = v - utip
        nose = (dn[:, 2] > -0.016) & (dn[:, 2] < 0.028) & (np.abs(dn[:, 0]) < 0.015 * (1 - np.clip(dn[:, 2] / 0.04, 0, 1) * 0.7)) & (dn[:, 1] < 0.035)
        return (v[:, 2] > 1.42) & ~out & ~nose
    d = np.linalg.norm(co - (posed[np.argmin(np.linalg.norm(b.v - utip, axis=1))]), axis=1)
    co[:, 1] += 0.010 * np.clip(1 - d / 0.03, 0, 1)
    skin = L.dead_skin(kit, 'dead king', tint=(0.20, 0.155, 0.11))
    head = b.part('king', ['body'], skin, keep=kept_, at=co)
    kit.finer(head, 3)
    sh = head.modifiers.new('bone', 'SOLIDIFY')
    sh.thickness, sh.offset = 0.006, 1.0
    for g in ('helper-upper-teeth', 'helper-lower-teeth'):
        t = kit.Mat('teeth')
        t.stuff((0.42, 0.34, 0.22), 0.5, bump=t.noise(t.at(), 300, 4), depth=0.0003)
        o = b.part(g, [g], t.mat, at=co)
        kit.finer(o, 2)
    # (Far in, where its eyes were: a point of light each.)
    for e in eyes.values():
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.0026, location=tuple(e + [0, 0.018, 0.0]))
        p = bpy.context.object
        p.data.materials.append(L.glow_eye(kit, (1.0, 0.72, 0.25), 25.0))

    # His crown: old gold, gone dark, a little askew.
    gm = kit.Mat('gold')
    gp = gm.at()
    tarn = gm.noise(gp, 40, 8, 0.65)
    gm.stuff(gm.mix(gm.ramp(tarn, 0.45, 0.7), (1.0, 0.70, 0.30), (0.18, 0.11, 0.05)), gm.ramp(tarn, 0.3, 0.7, 0.18, 0.5), 1.0, bump=gm.noise(gp, 120, 6, 0.6), depth=0.0006)
    gem = kit.Mat('gem')
    gem.stuff((0.5, 0.01, 0.02), 0.02, Transmission_Weight=0.9, IOR=1.76, Coat_Weight=1.0)
    skull = mid + np.array([0, 0.066, 0.064])
    parts = []
    n = 10
    for i in range(n):
        a = 2 * math.pi * i / n - math.pi / 2
        out = np.array([math.cos(a), math.sin(a), 0])
        foot = skull + out * [0.082, 0.100, 0]
        tall = 0.072 if i % 2 == 0 else 0.046
        parts.append(kit.horn('point', [foot + [0, 0, -0.02], foot + [0, 0, 0.01], foot + out * 0.006 + [0, 0, tall * 0.6], foot + out * 0.010 + [0, 0, tall]], lambda u: 0.012 * (1 - u) ** 0.9 + 0.0015, gm.mat, rings=60, sides=10, ridge=0.0, waves=1, flat=0.35))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.0065 if i % 2 == 0 else 0.0045, location=tuple(foot + out * 0.011 + [0, 0, tall + 0.004]))
        parts.append(bpy.context.object)
        bpy.context.object.data.materials.append(gm.mat)
        if i % 2 == 0:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.0062, location=tuple(foot + out * 0.009 + [0, 0, -0.006]))
            g_ = bpy.context.object
            g_.scale = (1, 1, 1.3)
            g_.data.materials.append(gem.mat)
            parts.append(g_)
    for z in (-0.010, -0.025):
        ring = [skull + np.array([math.cos(a) * 0.083, math.sin(a) * 0.101, z]) for a in np.linspace(0, 2 * math.pi, 61)]
        parts.append(kit.horn('band', ring, lambda u: 0.0075, gm.mat, rings=240, sides=12, ridge=0.0, waves=1, flat=0.45))
    # (Its cap of velvet, inside it.)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=tuple(skull + [0, 0, -0.005]))
    cap = bpy.context.object
    cap.scale = (0.083, 0.102, 0.088)
    cap.data.polygons.foreach_set('use_smooth', np.ones(len(cap.data.polygons), bool))
    parts.append(cap)
    capm = kit.Mat('cap')
    cap_p = capm.at('Object', 0.08)
    capm.stuff(capm.mix(1.0, capm.scan('velour_velvet', 'diff', cap_p), (0.015, 0.001, 0.002), 'MULTIPLY'), 0.85, bump=capm.scan('velour_velvet', 'disp', cap_p), depth=0.001, Specular_IOR_Level=0.05, Sheen_Weight=0.25, Sheen_Tint=(0.3, 0.02, 0.03))
    cap.data.materials.append(capm.mat)
    crown = L.holder(parts, 'crown')
    bpy.context.view_layer.update()
    for o in parts:
        o.matrix_parent_inverse = Matrix()
    piv = Vector(skull)
    crown.matrix_world = Matrix.Translation(piv) @ Matrix.Rotation(0.13, 4, 'Y') @ Matrix.Rotation(-0.06, 4, 'X') @ Matrix.Translation(-piv + Vector((0.004, 0, -0.004)))

    # A robe of velvet over his shoulders, gone to rags: the body's own shape, stood off from it and hung in folds.
    robe = b.part('robe', ['body'], keep=lambda v: (v[:, 2] > 1.22) & (v[:, 2] < 1.47), at=posed)
    kit.finer(robe, 2)
    kit.applied(robe)
    rc, rn = kit.points(robe)
    fold = kit.fbm(np.stack([np.arctan2(rc[:, 0], rc[:, 1] + 0.02) * 2.2, rc[:, 2] * 1.5, np.zeros(len(rc))], 1) * [3, 1, 1], 5, 4)
    drop = np.clip((1.47 - rc[:, 2]) / 0.2, 0, 1)
    kit.put(robe, rc + rn * (0.007 + 0.016 * drop * (fold - 0.35))[:, None])
    v = kit.Mat('velvet')
    vp = v.at('Object', 3.0)
    rot = v.noise(v.at(), 9, 7, 0.62)
    v.stuff(v.mix(1.0, v.scan('velour_velvet', 'diff', vp), (0.025, 0.0012, 0.0025), 'MULTIPLY'), 0.85, bump=v.scan('velour_velvet', 'disp', vp), depth=0.002, Specular_IOR_Level=0.05, Sheen_Weight=0.35, Sheen_Roughness=0.4, Sheen_Tint=(0.35, 0.02, 0.03))
    robe.data.materials.append(v.mat)
    robe.data.polygons.foreach_set('use_smooth', np.ones(len(robe.data.polygons), bool))
    th = robe.modifiers.new('thick', 'SOLIDIFY')
    th.thickness = 0.006
    # (His neck and chest under it, the same dead skin.)
    neck = b.part('neck', ['body'], skin, keep=lambda v: (v[:, 2] > 1.30) & (v[:, 2] <= 1.43), at=co)
    kit.finer(neck, 2)

    # The court cards, torn in two, falling before him.
    def torn(face, at, turn, gap, seed, spin):
        r = np.random.default_rng(seed)
        ph = r.uniform(0, 10)
        tear = lambda u: 0.50 + 0.06 * np.sin(u * 5 + ph) + 0.025 * (kit.fbm(np.stack([u * 12 + ph, np.zeros_like(u), np.zeros_like(u)], 1), seed, 4) - 0.5) * 2
        size = (0.063 * 1.6, 0.088 * 1.6)
        top = L.card(kit, face, size=size, grid_=(60, 84), keep=lambda u, v: v > tear(u), shape=lambda u, v, c: c + np.stack([0 * u, 0 * u, 0.006 * np.sin(u * math.pi)], 1))
        bot = L.card(kit, face, size=size, grid_=(60, 84), keep=lambda u, v: v < tear(u), shape=lambda u, v, c: c + np.stack([0 * u, 0 * u, -0.004 * np.sin(u * math.pi)], 1))
        base = Matrix.Translation(at) @ Matrix.Rotation(turn[2], 4, 'Z') @ Matrix.Rotation(turn[0], 4, 'X') @ Matrix.Rotation(turn[1], 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        top.matrix_world = base @ Matrix.Translation((-gap * 0.3, gap * 0.5, 0)) @ Matrix.Rotation(spin, 4, 'Z')
        bot.matrix_world = base @ Matrix.Translation((gap * 0.3, -gap * 0.5, 0.01)) @ Matrix.Rotation(-spin * 1.6, 4, 'Z') @ Matrix.Rotation(0.3, 4, 'X')
    z0 = mid[2]
    torn(COURT[0], (-0.20, -0.36, z0 - 0.10), (0.15, -0.25, 0.30), 0.028, 1, 0.10)
    torn(COURT[1], (0.01, -0.46, z0 - 0.175), (0.25, 0.05, -0.05), 0.026, 2, -0.08)
    torn(COURT[2], (0.21, -0.34, z0 - 0.08), (0.12, 0.28, -0.32), 0.030, 3, -0.12)

    # His throne's back behind him, black oak, high and pointed.
    oak = kit.scanned('oak', 'old_planks_02', 1.2, dark=0.25, tint=(0.9, 0.75, 0.6), depth=0.006, rough=0.7)
    prof = [(-0.42, 0.0), (0.42, 0.0), (0.42, 1.05), (0.30, 1.22), (0.0, 1.42), (-0.30, 1.22), (-0.42, 1.05)]
    vs = [(x, 0.20, 1.05 + z) for x, z in prof] + [(x, 0.30, 1.05 + z) for x, z in prof]
    n = len(prof)
    fs = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    back = kit.mesh('throne', vs, fs, oak, smooth=False)
    bv = back.modifiers.new('edge', 'BEVEL')
    bv.width, bv.segments = 0.02, 3
    for x in (-0.45, 0.45):
        kit.horn('post', [(x, 0.22, 1.0), (x, 0.22, 2.2), (x, 0.22, 2.36)], lambda u: 0.045 * (1 - 0.8 * max(0, u - 0.85) / 0.15), oak, rings=60, sides=20, ridge=0, waves=1)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.05, location=(x, 0.22, 2.24))
        bpy.context.object.data.materials.append(gm.mat)

    # Dust in the dark of the hall, the light coming down through it.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.3, 1.6))
    air = bpy.context.object
    air.name, air.scale = 'dust', (3.0, 3.0, 2.0)
    a = kit.Mat('dust')
    a.air(a.math('ADD', 0.010, a.math('MULTIPLY', a.ramp(a.noise(a.new('ShaderNodeNewGeometry').outputs['Position'], 3.0, 6, 0.6), 0.45, 0.75), 0.05)), (0.8, 0.78, 0.74), 0.6)
    air.data.materials.append(a.mat)
    L.motes(kit, rng, 160, ((-0.5, 0.5), (-0.6, 0.4), (1.2, 2.0)), (1.0, 0.8, 0.5), power=3.0, size=(0.0006, 0.0014), name='dust mote')

    # From high above him, a little to the front, as through a broken roof; cold behind; a glint of gold low in front.
    sp = kit.lamp((0.10, -0.95, 2.65), (0, -0.05, z0 - 0.02), 900, 0.10, (1.0, 0.86, 0.66), 'SPOT', name='above')
    sp.data.spot_size, sp.data.spot_blend = math.radians(15), 0.5
    kit.lamp((-0.4, 1.0, 2.0), (0, 0, z0), 90, 0.4, (0.5, 0.65, 1.0), name='behind', in_air=False)
    kit.lamp((0.0, -1.2, z0 - 0.4), (0, 0, z0 - 0.1), 6, 0.6, GOLD, name='low', in_air=False)
    kit.camera((0.0, -1.30, z0 - 0.02), (0.0, 0.0, z0 - 0.07), lens=58, fstop=4.0, focus=(0.0, -0.10, z0))
    L.unseen_lamps()
