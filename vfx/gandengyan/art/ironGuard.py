"""铁壁守卫: a knight in plate, crouched behind a tower shield as tall as he is, holding it up against what is coming: arrows stuck in it, sparks off it."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.07, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
FIRE = (1.0, 0.42, 0.12)

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-maxmuscle-maxweight': 0.6,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.4,
    'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.8,
}


def steel(kit, name='steel', tone=0.30, dirt=0.6):
    m = kit.Mat(name)
    p = m.at()
    scratch = m.noise(m.at('Object', (1, 14, 1)), 70, 6, 0.7)
    dent = m.math('MULTIPLY', m.ramp(m.crack(m.at('Object', 1.0), 9, 1.0), 0.0, 0.25, -1.0, 0.0), 0.5)
    soot = m.ramp(m.noise(p, 7, 8, 0.65), 0.45, 0.75)
    col = m.mix(m.math('MULTIPLY', soot, dirt), (tone, tone * 0.97, tone * 0.94), (0.05, 0.04, 0.035))
    rough = m.ramp(m.math('ADD', m.math('MULTIPLY', scratch, 0.6), m.math('MULTIPLY', soot, 0.5)), 0.3, 0.9, 0.26, 0.6)
    m.stuff(col, rough, 1.0, m.math('ADD', m.math('MULTIPLY', scratch, 0.25), m.math('ADD', dent, m.math('MULTIPLY', m.noise(p, 40, 6), 0.2))), 0.003)
    return m.mat


def cap(name, at, up, r, lat_min, mat, squash=1.0, kit=None, lm=None):
    """A shell of a sphere (a pauldron's plate), open below lat_min, its crown along `up`."""
    from mathutils import Vector
    rows, cols = 24, 64
    co = []
    for i in range(rows):
        la = math.radians(90 - (90 - lat_min) * i / (rows - 1))
        for j in range(cols):
            a = 2 * math.pi * j / cols
            co.append([math.cos(la) * math.cos(a) * r, math.cos(la) * math.sin(a) * r, math.sin(la) * r * squash])
    co = np.array(co)
    f = [[i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j] for i in range(rows - 1) for j in range(cols)]
    rot = np.array(Vector((0, 0, 1)).rotation_difference(Vector(up)).to_matrix())
    o = kit.mesh(name, co @ rot.T + at, f, mat)
    t = o.modifiers.new('thick', 'SOLIDIFY')
    t.thickness, t.offset = 0.006, -1
    bv = o.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.002, 3, 'ANGLE'
    kit.finer(o, 1)
    return o


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(21)
    kit.world(0.015, (0.5, 0.45, 0.45))

    b = kit.Body(SHAPES)
    # Crouched in behind it, leaning his weight into it, his head down to just over its rim.
    lm.aim(b, 'spine04', (0, -0.22, 1))
    lm.aim(b, 'spine02', (0, -0.30, 1))
    for side, s in (('L', 1), ('R', -1)):
        lm.limb(b, ['upperleg01.' + side, 'upperleg02.' + side], (s * 0.25, -0.70 if s > 0 else -0.35, -0.65))
        lm.limb(b, ['lowerleg01.' + side, 'lowerleg02.' + side], (s * 0.05, 0.30 if s > 0 else 0.45, -1))
        lm.aim(b, 'foot.' + side, (s * 0.1, -1, -0.2))
    lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.35, -0.55, -0.55))
    lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (-0.35, -0.55, 0.65))
    lm.hand_curl(b, 'L', 1.0, 0.8, seed=1)
    lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.30, -0.15, -0.94))
    lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.05, -0.60, -0.80))
    lm.hand_curl(b, 'R', 1.0, 0.8, seed=2)
    lm.aim(b, 'neck01', (0, -0.30, 1))
    lm.aim(b, 'head', (0, -0.05, 1))
    posed = b.posed()
    used = np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']]))
    drop = posed[used, 2].min()
    posed[:, 2] -= drop
    el, er = lm.eyes(b, posed)
    mid = (el + er) / 2
    fr = lm.frames(b)
    hm = np.array(fr['head'].to_3x3())
    print('eyes', mid, 'drop', drop, 'top', posed[used, 2].max())
    W = lambda bone, end='head': lm.where(b, bone, end) - [0, 0, drop]

    st = steel(kit)
    dark = steel(kit, 'blackened', 0.10, 0.4)
    # His plate: the body's shape, a finger thick, hammered steel, in bands.
    armour = b.part('armour', ['body'], at=posed)
    lm.closed(armour, 0.008)
    lm.shell(armour, 0.016)
    lm.smooth(armour, 8, 0.5)
    m = kit.Mat('plate')
    p = m.at()
    sep = m.new('ShaderNodeSeparateXYZ')
    m.to(m.at(), sep.inputs[0])
    lames = m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.math('MULTIPLY', sep.outputs[2], 11.0)), 0.5)), 0.46, 0.5)
    soot = m.ramp(m.noise(p, 7, 8, 0.65), 0.45, 0.75)
    scratch = m.noise(m.at('Object', (1, 14, 1)), 70, 6, 0.7)
    m.stuff(m.mix(m.math('MULTIPLY', soot, 0.7), (0.095, 0.092, 0.09), (0.025, 0.023, 0.021)), m.ramp(m.math('ADD', scratch, soot), 0.4, 1.4, 0.32, 0.65), 1.0,
            m.math('ADD', m.math('MULTIPLY', lames, -1.0), m.math('MULTIPLY', scratch, 0.2)), 0.004)
    # (Cut into lames: real gaps, the padded coat under them showing dark.)
    aco, _ = kit.points(armour)
    af = [list(p_.vertices) for p_ in armour.data.polygons]
    cz = np.array([aco[f_].mean(0) for f_ in af])
    z_lo, z_hi = W('spine02')[2], W('neck01')[2] + 0.05
    torso_x = W('spine02')[0]
    breast = (cz[:, 2] > z_lo) & (cz[:, 2] < z_hi) & (np.abs(cz[:, 0] - torso_x) < 0.20)
    gap = (np.mod(cz[:, 2] * 8.5, 1.0) < 0.11) & ~breast
    keep_f = [f_ for f_, g_ in zip(af, gap) if not g_]
    bpy.data.objects.remove(armour)
    armour = kit.mesh('armour', aco, keep_f, m.mat)
    th = armour.modifiers.new('thick', 'SOLIDIFY')
    th.thickness, th.offset = 0.006, -1
    bv_ = armour.modifiers.new('round', 'BEVEL')
    bv_.width, bv_.segments, bv_.limit_method = 0.0025, 2, 'ANGLE'
    gam = kit.Mat('padding')
    gam.stuff((0.035, 0.03, 0.026), 0.9, bump=gam.noise(gam.at('Object', (1, 1, 6)), 30, 4), depth=0.002, Sheen_Weight=0.3)
    pad = b.part('padding', ['body'], gam.mat, at=posed)
    pco, pno = kit.points(pad)
    kit.put(pad, pco + pno * 0.008)
    lm.smooth(pad, 4, 0.5)

    # His helm: a great helm, flat-crowned, a slit between its two plates to see out of, holes to breathe through.
    hmat = kit.Mat('helm')
    hp = hmat.at()
    soot2 = hmat.ramp(hmat.noise(hp, 7, 8, 0.65), 0.45, 0.75)
    hmat.stuff(hmat.mix(hmat.math('MULTIPLY', soot2, 0.6), (0.10, 0.097, 0.094), (0.03, 0.027, 0.025)), hmat.ramp(soot2, 0.0, 1.0, 0.36, 0.62), 1.0,
               hmat.math('ADD', hmat.math('MULTIPLY', hmat.noise(hmat.at('Object', (1, 10, 1)), 60, 6, 0.7), 0.3), hmat.math('MULTIPLY', hmat.ramp(hmat.crack(hmat.at(), 6), 0.0, 0.3, -1, 0), 0.4)), 0.002)
    hc = mid + hm @ np.array([0, 0.035, -0.01])
    H = Matrix(np.c_[np.r_[hm, [[0, 0, 0]]], [0, 0, 0, 1]].tolist())

    def helm_part(name, z0, z1, r, mat, dome=False, taper=0.0):
        if dome:
            bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=64, ring_count=32)
        else:
            bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1, depth=1)
        o = bpy.context.object
        o.name = name
        co, _ = kit.points(o)
        if dome:
            co = co[:, :] * [r, r * 1.08, 0.05]
            co[:, 2] = np.maximum(co[:, 2], 0)
        else:
            tz = co[:, 2] + 0.5
            co = co * [r, r * 1.08, z1 - z0]
            co[:, :2] *= (1 - taper * tz)[:, None]
            front_ = co[:, 1] < 0
            co[front_, 1] -= 0.30 * r * np.clip(1 - np.abs(co[front_, 0]) / r, 0, 1) ** 2
        kit.put(o, co)
        o.matrix_world = Matrix.Translation(hc) @ H @ Matrix.Translation((0, 0, (z0 + z1) / 2 if not dome else z0))
        bv = o.modifiers.new('round', 'BEVEL')
        bv.width, bv.segments = 0.004, 3
        bpy.ops.object.shade_smooth()
        o.data.materials.append(mat)
        return o
    helm_part('helm face', -0.17, 0.003, 0.125, hmat.mat)
    helm_part('helm crown', 0.020, 0.15, 0.125, hmat.mat, taper=0.24)
    helm_part('helm top', 0.15, 0.15, 0.125 * 0.76, hmat.mat, dome=True)
    helm_part('helm inside', -0.16, 0.12, 0.115, dark)
    fwd_h = hm @ np.array([0, -1, 0])
    for z, w in ((0.035, 0.012), (-0.08, 0.008)):
        a0 = hc + hm @ np.array([0, -0.136, z])
        kit.horn('helm band', [hc + hm @ np.array([0.1275 * math.sin(t), -0.137 * math.cos(t) - 0.0375 * max(0, 1 - abs(math.sin(t)) * 1.02) ** 2, z]) for t in np.linspace(-2.2, 2.2, 40)], lambda u: w, st, rings=160, sides=12, ridge=0, waves=1, flat=0.6)
    kit.horn('ridge', [hc + hm @ np.array([0, -0.174, z]) for z in np.linspace(-0.16, 0.12, 8)], lambda u: 0.008, st, rings=80, sides=12, ridge=0, waves=1, flat=0.7)
    for k in range(10):
        x, z = (k % 5 - 2) * 0.018, -0.045 - (k // 5) * 0.02
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0042, depth=0.01)
        o = bpy.context.object
        o.data.materials.append(dark)
        side = 1 if x >= 0 else -1
        hx = 0.03 * side + x * 0.5 + 0.035 * side
        o.matrix_world = Matrix.Translation(hc + hm @ np.array([hx, -0.135 * math.sqrt(1 - (hx / 0.125) ** 2) - 0.0375 * (1 - abs(hx) / 0.125) ** 2 + 0.006, z])) @ H @ Matrix.Rotation(math.pi / 2, 4, 'X')

    # Pauldrons: lames of steel over each shoulder, and a gorget.
    for side, s in (('L', 1), ('R', -1)):
        sh = W('upperarm01.' + side)
        out = W('upperarm01.' + side, 'tail') - sh
        out /= np.linalg.norm(out)
        up = np.array([s * 0.55, -0.1, 0.85])
        up /= np.linalg.norm(up)
        for k in range(4):
            cap('pauldron', sh + up * 0.01 - [0, 0, 0.0] + out * 0.045 * k + [0, 0, -0.022 * k], up * (1 - 0.15 * k) + out * 0.18 * k, 0.135 - 0.01 * k, 25 + 8 * k, st, 0.75, kit, lm)
    n0, n1 = W('neck01'), W('neck02')
    cap('gorget', n0 + [0, 0, -0.02], n1 - n0, 0.115, 10, st, 0.6, kit, lm)

    # The shield: a wall of steel on wood, curved round him, bound and riveted, holding.
    R, half, tall = 0.62, 0.40, 1.34
    sx, sy = 0.04, mid[1] - 0.32
    cols, rows = 80, 120
    u, v = np.meshgrid(np.linspace(-half / R, half / R, cols), np.linspace(0, tall, rows))
    top_of = lambda x: tall - 0.16 * (x / half) ** 2
    v = v * top_of(u * R) / tall
    co = np.stack([sx + R * np.sin(u), sy + R * (1 - np.cos(u)), v], -1).reshape(-1, 3)
    i = np.arange(rows * cols).reshape(rows, cols)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)[:, ::-1]
    face = kit.Mat('shield')
    fp = face.at('Object', (1.6, 1.6, 0.8))
    paintwear = face.ramp(face.math('ADD', face.noise(face.at('Object', 9.0), 1.0, 8, 0.75), face.math('MULTIPLY', face.scan('wood_planks_grey', 'disp', fp), 0.25)), 0.66, 0.70)
    wood = face.mix(1.0, face.scan('wood_planks_grey', 'diff', fp), (0.55, 0.40, 0.28), 'MULTIPLY')
    paint = face.mix(face.ramp(face.noise(face.at(), 6, 6), 0.3, 0.8), (0.085, 0.022, 0.02), (0.05, 0.016, 0.015))
    soot = face.ramp(face.noise(face.at(), 3.5, 8, 0.65), 0.45, 0.8)
    face.stuff(face.mix(face.math('MULTIPLY', soot, 0.7), face.mix(paintwear, paint, wood), (0.02, 0.018, 0.016)), face.mix(paintwear, (0.55,) * 3, (0.85,) * 3),
               bump=face.math('ADD', face.scan('wood_planks_grey', 'disp', fp), face.math('MULTIPLY', paintwear, -0.3)), depth=0.006)
    face = face.mat
    sh_o = kit.mesh('shield', co, f, face, uv=np.stack([u.ravel(), v.ravel()], 1)[f.ravel()])
    t = sh_o.modifiers.new('thick', 'SOLIDIFY')
    t.thickness, t.offset = 0.04, 0.0
    kit.finer(sh_o, 2)
    sh_o.rotation_euler = (math.radians(-6), 0, math.radians(4))
    T = lambda q: np.array(Matrix.Rotation(math.radians(4), 3, 'Z') @ Matrix.Rotation(math.radians(-6), 3, 'X') @ Vector(q))

    def on(uu, vv, off=0.0):
        a = uu / R
        return T([sx + (R - off) * math.sin(a), sy + R - (R - off) * math.cos(a), vv])
    # (Its rim, its bands, its rivets.)
    for path, r in (([on(-half, 0.02, 0.0)] + [on(-half, z, 0) for z in np.linspace(0.05, top_of(half) - 0.03, 6)] + [on(-half, top_of(-half) - 0.01)], 0.022),
                    ([on(half, 0.02)] + [on(half, z) for z in np.linspace(0.05, top_of(half) - 0.03, 6)] + [on(half, top_of(half) - 0.01)], 0.022),
                    ([on(x, top_of(x) - 0.012) for x in np.linspace(-half, half, 24)], 0.022),
                    ([on(0.0, z) for z in np.linspace(0.04, tall - 0.04, 12)], 0.03)):
        kit.horn('band', [q + T([0, -0.028, 0]) for q in path], lambda uu, r=r: r, dark, rings=200, sides=14, ridge=0, waves=1, flat=0.55)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=64, ring_count=32)
    boss = bpy.context.object
    boss.name = 'boss'
    boss.location, boss.scale = tuple(on(0.0, 0.70) + T([0, -0.03, 0])), (0.10, 0.045, 0.10)
    boss.rotation_euler = (math.radians(-6), 0, math.radians(4))
    bpy.ops.object.shade_smooth()
    boss.data.materials.append(st)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=24, ring_count=12)
    rivet = bpy.context.object
    rivet.hide_render = True
    rivet.data.materials.append(st)
    for x in np.linspace(-half + 0.04, half - 0.04, 7):
        for z in (0.03, top_of(x) - 0.012):
            o = bpy.data.objects.new('rivet', rivet.data)
            bpy.context.scene.collection.objects.link(o)
            o.location, o.scale = tuple(on(x, z) + T([0, -0.045, 0])), (0.011, 0.008, 0.011)
    # (Arrows in it, two broken; sparks off the one just hit.)
    shaft = kit.Mat('shaft')
    shaft.stuff(shaft.mix(shaft.ramp(shaft.noise(shaft.at('Object', (0.1, 0.1, 3)), 20, 6), 0.3, 0.7), (0.20, 0.13, 0.07), (0.36, 0.25, 0.14)), 0.7)
    fl = kit.Mat('fletch')
    fl.stuff((0.06, 0.05, 0.045), 0.8, Sheen_Weight=0.6)
    hits = [(-0.22, 0.95, (0.35, -0.9, 0.25), 0.55), (0.24, 0.70, (-0.45, -0.85, 0.15), 0.62), (0.08, 1.08, (0.2, -0.95, 0.35), 0.22), (-0.12, 0.55, (0.25, -0.95, -0.05), 0.15)]
    for x, z, d, ln in hits:
        d = np.array(d) / np.linalg.norm(d)
        a = on(x, z) + T([0, -0.02, 0])
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0045, depth=ln)
        o = bpy.context.object
        o.name = 'arrow'
        o.data.materials.append(shaft.mat)
        o.matrix_world = Matrix.Translation(a + d * ln / 2) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
        if ln > 0.4:
            for k in range(3):
                bpy.ops.mesh.primitive_plane_add(size=1)
                fe = bpy.context.object
                fe.name, fe.scale = 'fletch', (0.012, 0.06, 1)
                fe.data.materials.append(fl.mat)
                fe.matrix_world = Matrix.Translation(a + d * (ln - 0.05)) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4() @ Matrix.Rotation(k * 2.094, 4, 'Z') @ Matrix.Translation((0.012, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Diagonal((0.06, 0.012, 1, 1))
    spark = kit.Mat('spark')
    spark.stuff((0, 0, 0), 1, emit=(1.0, 0.55, 0.18), strength=spark.math('ADD', 60.0, spark.math('MULTIPLY', spark.new('ShaderNodeObjectInfo').outputs['Random'], 140.0)))
    at = on(0.17, 1.05) + T([0, -0.04, 0])
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=1, depth=1)
    one = bpy.context.object
    one.hide_render = True
    one.data.materials.append(spark.mat)
    for k in range(70):
        d = rng.normal(0, 1, 3) + [0, -1.6, 0.4]
        d /= np.linalg.norm(d)
        far = rng.uniform(0.02, 0.45) ** 1.2
        ln = rng.uniform(0.02, 0.09)
        o = bpy.data.objects.new('spark', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.matrix_world = Matrix.Translation(at + d * far + [0, 0, -0.4 * far * far]) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4() @ Matrix.Diagonal((0.0009, 0.0009, ln, 1))
    kit.lamp(tuple(at + [0, -0.06, 0]), None, 14, 0.02, (1.0, 0.55, 0.2), 'POINT', name='hit')

    # The field: churned mud, smoke, fire far behind, embers.
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 2, 0))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('mud', 'brown_mud_03', 1.2, dark=0.04, depth=0.03, rough=1.0))
    kit.finer(g, 4, True)
    lm.haze('smoke', (0, 2.2, 1.6), (8, 6, 4), 0.018, (0.5, 0.45, 0.42), scale=1.2, base=0.006)
    lm.motes('ember', 160, (-1.6, -0.6, 0.2), (1.6, 3.0, 2.6), (0.0008, 0.0026), emit=(1, 0.32, 0.05), strength=50, seed=5, stretch=4)
    kit.lamp((0.0, 5.5, 1.0), (0, 0, 1.0), 500, 3.0, FIRE, name='fire')
    kit.lamp((-1.6, 1.6, 2.4), (0, 0, 1.2), 320, 0.5, FIRE, name='rim left')
    kit.lamp((1.7, 1.2, 2.0), (0, 0, 1.2), 200, 0.5, (1.0, 0.5, 0.2), name='rim right')
    kit.lamp((-1.6, -2.0, 2.4), (0, -0.4, 1.3), 220, 1.4, (0.62, 0.72, 1.0), name='sky', in_air=False)
    kit.lamp((1.2, -1.2, 1.9), (0, -0.4, 1.2), 60, 0.6, (1.0, 0.6, 0.3), name='fire near', in_air=False)
    kit.camera((-1.50, -2.30, 0.95), (0.05, -0.25, 1.02), lens=48, fstop=2.8, focus=on(0.0, 1.1))
