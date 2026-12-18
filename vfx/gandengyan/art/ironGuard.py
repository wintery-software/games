"""铁壁守卫: a man-at-arms in bright plate standing guard at a castle's gate: an armet closed over his face, a great kite shield on his
arm before him, his spear grounded beside him, a torch on the wall behind."""
import math

import numpy as np

LOOK = dict(exposure=0.0, bloom=0.06, saturation=0.95, vignette=0.55, look='AgX - High Contrast')
FIRE = (1.0, 0.45, 0.14)

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-maxmuscle-maxweight': 0.6,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.4,
    'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.8,
}


def steel(kit, name='steel', tone=0.58, dirt=0.5, polish=0.24):
    """Plate as it is kept: bright, hammered, scratched by use, a little rust and grime where it is not rubbed."""
    m = kit.Mat(name)
    p = m.at()
    scratch = m.noise(m.at('Object', (1, 18, 1)), 90, 6, 0.7)
    hammer = m.ramp(m.crack(m.at('Object', 1.0), 38, 1.0), 0.0, 0.18, -1.0, 0.0)
    grime = m.ramp(m.noise(p, 6, 8, 0.65), 0.52, 0.78)
    rust = m.ramp(m.noise(p, 18, 8, 0.7), 0.70, 0.80)
    col = m.mix(m.math('MULTIPLY', grime, dirt), (tone, tone * 0.985, tone * 0.97), (0.10, 0.09, 0.08))
    col = m.mix(m.math('MULTIPLY', rust, dirt), col, (0.22, 0.09, 0.035))
    rough = m.ramp(m.math('ADD', m.math('ADD', m.math('MULTIPLY', scratch, 0.45), m.math('MULTIPLY', grime, 0.6)), m.math('MULTIPLY', rust, 0.8)), 0.2, 1.4, polish, 0.75)
    m.stuff(col, rough, m.math('SUBTRACT', 1.0, m.math('MULTIPLY', rust, 0.8)),
            m.math('ADD', m.math('MULTIPLY', scratch, 0.10), m.math('MULTIPLY', hammer, 0.12)), 0.0008)
    return m.mat


def cap(name, at, up, r, lat_min, mat, squash=1.0, kit=None, lm=None, thick=0.005):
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
    t.thickness, t.offset = thick, -1
    bv = o.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.0015, 3, 'ANGLE'
    kit.finer(o, 1)
    return o


# The armet, in the head's own frame (x his left, -y forward, z up), metres from the skull's middle.
A_X, A_Y, A_UP, A_DOWN = 0.118, 0.136, 0.150, 0.170
SLIT = (2.0, 7.5)
HEAD_TURN = 6


def helm_surface(d):
    """Where the helm's outside is, out along unit directions d."""
    d = np.asarray(d, float)
    cz = np.where(d[..., 2] > 0, A_UP, A_DOWN)
    r = 1 / np.sqrt((d[..., 0] / A_X) ** 2 + (d[..., 1] / A_Y) ** 2 + (d[..., 2] / cz) ** 2)
    P = d * r[..., None]
    el = np.degrees(np.arcsin(np.clip(d[..., 2], -1, 1)))
    th = np.degrees(np.arctan2(d[..., 0], -d[..., 1]))
    # The visor: in front, below the sight, standing proud of the skull and drawn out to a beak.
    vis = (el < SLIT[0]) & (np.abs(th) < 98)
    prow = 0.052 * np.exp(-((el + 14) / 26) ** 2) * np.clip(1 - np.abs(P[..., 0]) / 0.105, 0, 1) ** 1.25
    P = P + vis[..., None] * (d * 0.0055 + np.stack([np.zeros_like(prow), -prow, np.zeros_like(prow)], -1))
    # The comb, front to back over the crown.
    comb = 0.017 * np.exp(-(P[..., 0] / 0.0055) ** 2) * np.clip((P[..., 2] - 0.035) / 0.05, 0, 1)
    P = P + d * comb[..., None]
    # The bevor's foot flares out over the gorget.
    flare = np.clip((-el - 34) / 20, 0, 1) ** 2 * 0.012
    P = P + np.stack([d[..., 0], d[..., 1], np.zeros_like(flare)], -1) * flare[..., None]
    return P, el, th


def lower_edge(th):
    return -50 - 9 * np.cos(np.radians(th))


def helm_dir(th, el):
    th, el = np.radians(th), np.radians(el)
    return np.stack([np.cos(el) * np.sin(th), -np.cos(el) * np.cos(th), np.sin(el)], -1)


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(21)
    kit.world(0.12, hdri='approaching_storm', turn=2.2)

    b = kit.Body(SHAPES)
    # Standing guard: square on his feet, the shield's arm across him, the spear's fist at his side (turned so the spear stands up).
    def pose(tw):
        b.moves = {}
        lm.aim(b, 'spine03', (0, -0.04, 1))
        for side, s in (('L', 1), ('R', -1)):
            lm.limb(b, ['upperleg01.' + side, 'upperleg02.' + side], (s * 0.10, -0.02, -1))
            lm.limb(b, ['lowerleg01.' + side, 'lowerleg02.' + side], (s * 0.04, 0.03, -1))
            lm.aim(b, 'foot.' + side, (s * 0.25, -1, -0.25))
        lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.18, -0.22, -0.96))
        lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (-0.82, -0.50, 0.08))
        lm.hand_curl(b, 'L', 1.0, 0.8, seed=1)
        lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.22, -0.10, -0.97))
        lm.twist(b, 'lowerarm01.R', tw / 2)
        lm.twist(b, 'lowerarm02.R', tw / 2)
        lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.10, -0.90, 0.22))
        lm.hand_curl(b, 'R', 1.0, 0.8, seed=2)
        lm.aim(b, 'neck01', (0, -0.10, 1))
        lm.aim(b, 'head', (0.0, -0.10, 1))
        lm.twist(b, 'head', HEAD_TURN)

    def lean(tw):
        pose(tw)
        k = lm.where(b, 'finger5-1.R') - lm.where(b, 'finger2-1.R')
        return k / np.linalg.norm(k) @ [0, 0, -1]
    tw = max(range(-180, 180, 6), key=lean)
    tw = max(np.arange(tw - 6, tw + 6, 1.0), key=lean)
    print('fist twist', tw, lean(tw))
    pose(tw)
    posed = b.posed()
    used = np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']]))
    drop = posed[used, 2].min()
    posed[:, 2] -= drop
    fr = lm.frames(b)
    hm = np.array(fr['head'].to_3x3())
    W = lambda bone, end='head': lm.where(b, bone, end) - [0, 0, drop]
    hi, hw = b.weights['head']
    hv = posed[hi[hw > 0.6]]
    hv = hv[np.isin(hi[hw > 0.6], used)]
    loc = (hv - hv.mean(0)) @ hm
    print('head extents', loc.min(0), loc.max(0), 'top', posed[used, 2].max())
    hc = hv.mean(0) + hm @ np.array([0, 0.026, 0.006])
    H = Matrix(np.c_[np.r_[hm, [[0, 0, 0]]], [0, 0, 0, 1]].tolist())
    to_world = lambda q: hc + np.asarray(q) @ hm.T

    st = steel(kit)
    dark = steel(kit, 'blackened', 0.08, 0.6, 0.4)
    # His harness: the body's shape a finger out, in plates: a whole breastplate ridged down its middle, lames at waist, elbows, knees.
    armour = b.part('armour', ['body'], at=posed)
    lm.closed(armour, 0.008)
    lm.shell(armour, 0.017)
    lm.smooth(armour, 24, 0.5)
    aco, ano = kit.points(armour)
    chest_mid = (W('spine02') + W('spine01')) / 2
    tor = (aco[:, 2] > W('spine03')[2] - 0.02) & (aco[:, 2] < W('neck01')[2]) & (aco[:, 1] < chest_mid[1])
    ridge = tor * np.clip(1 - np.abs(aco[:, 0] - chest_mid[0]) / 0.07, 0, 1) ** 1.5 * 0.014
    aco = aco + np.array([0, -1.0, 0]) * ridge[:, None]
    kit.put(armour, aco)
    af = [list(p_.vertices) for p_ in armour.data.polygons]
    cz = np.array([aco[f_].mean(0) for f_ in af])
    gap = np.zeros(len(af), bool)
    for joint, tail, offs, reach in (
            [('lowerarm01.' + s, 'lowerarm01.' + s, (-0.07, -0.035, 0.03, 0.10), 0.10) for s in 'LR']
            + [('lowerleg01.' + s, 'lowerleg01.' + s, (-0.08, -0.04, 0.035, 0.09), 0.13) for s in 'LR']
            + [('wrist.' + s, 'wrist.' + s, (-0.025,), 0.07) for s in 'LR']
            + [('upperarm01.' + s, 'upperarm01.' + s, (0.12, 0.17, 0.22), 0.11) for s in 'LR']):
        j0, j1 = W(joint), W(tail, 'tail')
        ax = (j1 - j0) / np.linalg.norm(j1 - j0)
        t = (cz - j0) @ ax
        rad = np.linalg.norm((cz - j0) - t[:, None] * ax, axis=1)
        near = rad < reach
        for o_ in offs:
            gap |= near & (np.abs(t - o_) < 0.0045)
    waist0, hip = W('spine03')[2] - 0.03, W('upperleg01.L')[2] - 0.10
    trunk = np.abs(cz[:, 0] - chest_mid[0]) < 0.24
    for z in np.linspace(hip, waist0, 5)[:-1]:
        gap |= trunk & (np.abs(cz[:, 2] - z) < 0.0045)
    inside = (((cz - hc) @ hm) / [A_X, A_Y, A_UP]) ** 2
    # (His hands are in leather gloves, not in the shell.)
    from mathutils.kdtree import KDTree
    kd = KDTree(len(used))
    for i, v in enumerate(posed[used]):
        kd.insert(v, i)
    kd.balance()
    handw = np.zeros(len(posed))
    for k, (i, w) in b.weights.items():
        if k.startswith(('finger', 'metacarpal')):
            handw[i] += w
    gap |= handw[used[[kd.find(v)[1] for v in cz]]] > 0.3
    gap |= inside.sum(1) < 0.95
    keep_f = [f_ for f_, g_ in zip(af, gap) if not g_]
    bpy.data.objects.remove(armour)
    armour = kit.mesh('armour', aco, keep_f, st)
    th_ = armour.modifiers.new('thick', 'SOLIDIFY')
    th_.thickness, th_.offset = 0.005, -1
    bv_ = armour.modifiers.new('round', 'BEVEL')
    bv_.width, bv_.segments, bv_.limit_method = 0.002, 2, 'ANGLE'
    gam = kit.Mat('padding')
    gam.stuff((0.03, 0.026, 0.022), 0.9, bump=gam.noise(gam.at('Object', (1, 1, 6)), 30, 4), depth=0.002, Sheen_Weight=0.3)
    pad = b.part('padding', ['body'], kit.scanned('leather', 'brown_leather', 6.0, dark=0.45, depth=0.001, rough=1.0), at=posed)
    pco, pno = kit.points(pad)
    kit.put(pad, pco + pno * 0.008)
    lm.smooth(pad, 4, 0.5)
    # (Couters and poleyns: round plates over elbows and knees.)
    for s, sg in (('L', 1), ('R', -1)):
        e0 = W('lowerarm01.' + s)
        back = W('upperarm02.' + s) - e0
        back /= np.linalg.norm(back)
        fore = W('lowerarm01.' + s, 'tail') - e0
        fore /= np.linalg.norm(fore)
        out_ = -(back + fore)
        out_ /= np.linalg.norm(out_)
        cap('couter', e0 + out_ * 0.02, out_, 0.065, 20, st, 0.8, kit, lm)
        k0 = W('lowerleg01.' + s)
        cap('poleyn', k0 + [0, -0.05, 0], (0, -1, 0.1), 0.07, 15, st, 0.75, kit, lm)
        # (The gauntlet's flared cuff.)
        w0 = W('wrist.' + s)
        back = W('lowerarm02.' + s) - w0
        back /= np.linalg.norm(back)
        bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.074, radius2=0.056, depth=0.10, end_fill_type='NOTHING')
        cf = bpy.context.object
        cf.name = 'cuff'
        cf.matrix_world = Matrix.Translation(Vector(w0 + back * 0.045)) @ Vector((0, 0, -1)).rotation_difference(Vector(back)).to_matrix().to_4x4()
        cf.data.materials.append(st)
        t_ = cf.modifiers.new('thick', 'SOLIDIFY')
        t_.thickness = 0.004
        bpy.ops.object.shade_smooth()

    # The armet: a rounded skull with a comb; a beaked visor; a slit to see out of; slots to breathe; rivets; rolled edges.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=160, radius=1)
    helm = bpy.context.object
    helm.name = 'armet'
    d, _ = kit.points(helm)
    d /= np.linalg.norm(d, axis=1)[:, None]
    P, el, th = helm_surface(d)
    kit.put(helm, P)
    fc = np.array([d[list(p_.vertices)].mean(0) for p_ in helm.data.polygons])
    fc /= np.linalg.norm(fc, axis=1)[:, None]
    fel = np.degrees(np.arcsin(fc[:, 2]))
    fth = np.degrees(np.arctan2(fc[:, 0], -fc[:, 1]))
    cut = fel < lower_edge(fth)
    cut |= (fel > SLIT[0]) & (fel < SLIT[1]) & (np.abs(fth) < 64)
    # (Breaths: two banks of slots in the visor, its right side the thicker.)
    for lo_, hi_ in ((-62, -30), (30, 50)):
        bank = (fth > lo_) & (fth < hi_) & (fel > -30) & (fel < -6)
        cut |= bank & (np.mod(fel + 30, 4.6) < 1.5) & (np.mod(fth - lo_, 999) > 2) & (np.mod(hi_ - fth, 999) > 2)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(helm.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.flatnonzero(cut)], context='FACES')
    bm.to_mesh(helm.data)
    bm.free()
    helm.data.materials.append(st)
    helm.matrix_world = Matrix.Translation(hc) @ H
    t = helm.modifiers.new('thick', 'SOLIDIFY')
    t.thickness, t.offset = 0.004, -1
    bv = helm.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.0012, 2, 'ANGLE'
    kit.finer(helm, 1)
    bpy.ops.object.shade_smooth()
    # (Inside it, the dark of the padded coif.)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1)
    coif = bpy.context.object
    coif.scale = (A_X * 0.84, A_Y * 0.80, A_UP * 0.84)
    coif.location = tuple(hc)
    coif.rotation_euler = H.to_euler()
    coif.data.materials.append(gam.mat)
    # (Its edges rolled, its sight edged, the visor's pivot riveted.)
    roll = lambda pts, r: kit.horn('edge', [to_world(q) for q in pts], lambda u: r, st, rings=max(60, len(pts) * 3), sides=12, ridge=0, waves=1, flat=1.0)
    ths = np.linspace(-178, 178, 90)
    roll(helm_surface(helm_dir(ths, lower_edge(ths) + 0.6))[0], 0.0042)
    ths = np.linspace(-62, 62, 40)
    roll(helm_surface(helm_dir(ths, np.full_like(ths, SLIT[0] - 0.7)))[0], 0.0028)
    roll(helm_surface(helm_dir(ths, np.full_like(ths, SLIT[1] + 0.7)))[0] * 1.01, 0.0032)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=24, ring_count=12)
    rivet = bpy.context.object
    rivet.hide_render = True
    rivet.data.materials.append(st)

    def stud(at, r):
        o = bpy.data.objects.new('rivet', rivet.data)
        bpy.context.scene.collection.objects.link(o)
        o.location, o.scale = tuple(at), (r, r, r)
    for s in (-1, 1):
        q = helm_surface(helm_dir(s * 97, SLIT[0] - 6))[0]
        stud(to_world(q * 1.02), 0.011)
    for a_ in np.arange(-170, 171, 17):
        stud(to_world(helm_surface(helm_dir(a_, lower_edge(a_) + 3.5))[0] * 1.004), 0.0042)
    for a_ in (-110, -125, -140, 110, 125, 140):
        stud(to_world(helm_surface(helm_dir(a_, 30))[0] * 1.003), 0.0042)

    # Pauldrons: lames over each shoulder; a gorget of lames round his neck.
    for side, s in (('L', 1), ('R', -1)):
        sh = W('upperarm01.' + side)
        out = W('upperarm01.' + side, 'tail') - sh
        out /= np.linalg.norm(out)
        up = np.array([s * 0.55, -0.1, 0.85])
        up /= np.linalg.norm(up)
        for k in range(4):
            cap('pauldron', sh + up * 0.015 + out * 0.04 * k + [0, 0, -0.02 * k], up * (1 - 0.15 * k) + out * 0.2 * k, 0.14 - 0.008 * k, 22 + 8 * k, st, 0.72, kit, lm)
        cap('besagew', sh + out * 0.06 + np.array([0, -0.11, -0.02]), (s * 0.3, -1, 0.1), 0.05, 40, st, 0.35, kit, lm)
    n0, n1 = W('neck01'), W('neck02')
    for k in range(3):
        cap('gorget', n0 + [0, 0, -0.035 - 0.022 * k], n1 - n0, 0.12 + 0.016 * k, 8, st, 0.55, kit, lm)

    # The shield: Poly Haven's kite shield, strapped to his left forearm, its face to the front.
    parts = [o for o in lm.ph_model('kite_shield') if o.type == 'MESH']
    for o in parts:
        print('shield part', o.name, tuple(o.dimensions), [m_.name for m_ in o.data.materials])
        for m_ in o.data.materials:
            for n_ in m_.node_tree.nodes:
                if n_.type == 'TEX_IMAGE' and n_.image and '_ao' in n_.image.name.lower():
                    for l_ in list(n_.outputs[0].links):
                        m_.node_tree.links.remove(l_)
            # (Its paint older and duller than Poly Haven's: darker, the gloss gone.)
            bsdf = next(n_ for n_ in m_.node_tree.nodes if n_.type == 'BSDF_PRINCIPLED')
            for sock, k in (('Base Color', 0.5), ('Roughness', 1.15)):
                src = bsdf.inputs[sock].links[0].from_socket if bsdf.inputs[sock].links else None
                if src is None:
                    continue
                mul = m_.node_tree.nodes.new('ShaderNodeMath' if sock == 'Roughness' else 'ShaderNodeMix')
                if sock == 'Roughness':
                    mul.operation = 'MULTIPLY'
                    m_.node_tree.links.new(src, mul.inputs[0])
                    mul.inputs[1].default_value = k
                    m_.node_tree.links.new(mul.outputs[0], bsdf.inputs[sock])
                else:
                    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
                    mul.inputs[0].default_value = 1.0
                    m_.node_tree.links.new(src, mul.inputs[6])
                    mul.inputs[7].default_value = (k, k * 0.97, k * 0.93, 1)
                    m_.node_tree.links.new(mul.outputs[2], bsdf.inputs[sock])
    bpy.context.view_layer.update()
    allv = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in parts])
    lo3, hi3 = allv.min(0), allv.max(0)
    print('shield bounds', lo3, hi3)
    sh_rig = bpy.data.objects.new('shield', None)
    bpy.context.scene.collection.objects.link(sh_rig)
    for o in parts:
        o.parent = sh_rig
        o.matrix_parent_inverse = Matrix.Translation(-Vector(((lo3[0] + hi3[0]) / 2, hi3[1], lo3[2] + (hi3[2] - lo3[2]) * 0.76)))
    fa = W('wrist.L') + (W('wrist.L') - W('lowerarm01.L')) * 0.12
    sh_rig.matrix_world = Matrix.Translation(Vector(fa + [0.04, -0.075, 0])) @ Matrix.Rotation(math.radians(-24), 4, 'Z') @ Matrix.Rotation(math.radians(-7), 4, 'X')

    # The spear, grounded, through his right fist.
    hand_v = np.zeros(len(posed))
    for k, (i, w) in b.weights.items():
        if k.startswith('finger') and k.endswith('.R') and not k.startswith('finger1'):
            hand_v[i] += w
    grip = posed[used][hand_v[used] > 0.5].mean(0)
    # (Through the hole of the fist: between the knuckles and the curled finger tips.)
    hole = (np.mean([W('finger%d-1.R' % k) for k in range(2, 6)], 0) + np.mean([W('finger%d-3.R' % k, 'tail') for k in range(2, 6)], 0)) / 2
    grip[:2] = hole[:2]
    up_ = W('finger2-1.R') - W('finger5-1.R')
    up_ /= np.linalg.norm(up_)
    foot = grip - up_ * grip[2] / up_[2]
    print('spear lean', up_)
    shaft = kit.Mat('ash')
    sp = shaft.at('Object', (0.2, 0.2, 4.0))
    shaft.stuff(shaft.mix(shaft.ramp(shaft.noise(sp, 9, 8, 0.6, 0.4), 0.3, 0.7), (0.05, 0.03, 0.015), (0.11, 0.065, 0.032)), 0.75,
                bump=shaft.noise(sp, 40, 6), depth=0.0006, Specular_IOR_Level=0.3)
    L_ = 1.72
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.016, depth=L_)
    o = bpy.context.object
    o.name = 'spear shaft'
    o.data.materials.append(shaft.mat)
    rot = Vector((0, 0, 1)).rotation_difference(Vector(up_)).to_matrix().to_4x4()
    o.matrix_world = Matrix.Translation(Vector(foot + up_ * L_ / 2)) @ rot
    bpy.ops.object.shade_smooth()
    tip0 = foot + up_ * L_
    # (A leaf of steel: lens-shaped across, a ridge down each face; a socket.)
    n_, m_ = 48, 24
    v_, f_ = [], []
    for i in range(n_):
        u = i / (n_ - 1)
        half = 0.034 * math.sin(math.pi * min(1, u * 1.4) ** 0.8) * (1 - u) ** 0.35 + 0.0005
        for j in range(m_):
            a = 2 * math.pi * j / m_
            x = math.cos(a) * half
            y = math.sin(a) * (0.007 * (1 - abs(math.cos(a)) ** 0.6) + 0.0015) * (1 - u * 0.6)
            v_.append((x, y, 0.07 + u * 0.30))
    for i in range(n_ - 1):
        for j in range(m_):
            f_.append((i * m_ + j, i * m_ + (j + 1) % m_, (i + 1) * m_ + (j + 1) % m_, (i + 1) * m_ + j))
    head_ = kit.mesh('spear head', v_, f_, st)
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.019, radius2=0.012, depth=0.09, location=(0, 0, 0.045))
    sock = bpy.context.object
    sock.data.materials.append(st)
    bpy.ops.object.shade_smooth()
    for q in (head_, sock):
        q.matrix_world = Matrix.Translation(Vector(tip0)) @ rot @ Matrix.Rotation(math.radians(30), 4, 'Z') @ q.matrix_world

    # The gate: a castle's wall behind him, a torch burning on it, a stone floor; rain-cold sky light over all.
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 3.0, 2.0))
    wall = bpy.context.object
    wall.scale, wall.rotation_euler = (9, 5, 1), (math.radians(90), 0, 0)
    wall.data.materials.append(kit.scanned('wall', 'rock_wall_08', 0.45, dark=0.24, depth=0.03, rough=1.0))
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 1, 0))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('floor', 'monastery_stone_floor', 0.8, dark=0.5, depth=0.02, rough=0.9))
    torch = np.array([-1.45, 2.85, 1.95])
    lm.flame('torch', torch, (0.16, 0.16, 0.42), (1.0, 0.25, 0.03), (1.0, 0.7, 0.3), strength=14, density=0.9)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.025, depth=0.32, location=tuple(torch - [0, 0, 0.15]))
    bpy.context.object.data.materials.append(dark)
    kit.lamp(tuple(torch + [0, -0.1, 0.18]), None, 220, 0.12, FIRE, 'POINT', name='torch light')
    lm.haze('air', (0, 0.6, 1.6), (7, 3.0, 3.6), 0.012, (0.6, 0.62, 0.66), scale=1.4, base=0.004)
    lm.motes('ember', 40, torch + [-0.4, -0.5, 0.2], torch + [0.6, 0.2, 1.4], (0.0008, 0.002), emit=(1, 0.35, 0.06), strength=40, seed=5, stretch=3)
    kit.lamp((-2.6, -2.4, 3.4), (0, 0, 1.4), 700, 3.0, (0.82, 0.88, 1.0), name='key', in_air=False)
    kit.lamp((2.4, -1.6, 2.2), (0, 0, 1.3), 110, 1.6, (0.75, 0.82, 1.0), name='fill', in_air=False)
    kit.lamp((1.4, 1.2, 2.9), (0, 0, 1.6), 420, 0.6, (0.85, 0.9, 1.0), name='rim', in_air=False)
    kit.lamp((-1.3, 1.0, 2.4), (0, 0, 1.6), 140, 0.4, FIRE, name='rim fire', in_air=False)
    kit.camera((-0.62, -2.0, 1.58), (0.0, 0.0, 1.52), lens=50, fstop=3.2, focus=hc)
