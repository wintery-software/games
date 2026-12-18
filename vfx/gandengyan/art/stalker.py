"""传销组织: a hunter in a hood and a long cloak, crouched low on wet stone in the dark, his blade out and turned to catch the light."""
import math

import numpy as np

LOOK = dict(exposure=0.2, bloom=0.08, saturation=0.92, vignette=0.45, look='AgX - High Contrast')
MOON = (0.55, 0.68, 1.0)

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-averagemuscle-minweight': 0.6,
    'macrodetails/universal-male-young-maxmuscle-minweight': 0.5,
    'macrodetails/proportions/male-young-maxmuscle-minweight-idealproportions': 0.7,
    'head/head-fat-decr': 0.7, 'cheek/l-cheek-bones-incr': 0.7, 'cheek/r-cheek-bones-incr': 0.7, 'cheek/l-cheek-volume-decr': 0.6, 'cheek/r-cheek-volume-decr': 0.6,
    'eyebrows/eyebrows-trans-down': 0.8, 'eyebrows/eyebrows-angle-down': 0.7, 'expression/units/caucasian/eyebrows-left-down': 0.7, 'expression/units/caucasian/eyebrows-right-down': 0.7,
    'chin/chin-prominent-incr': 0.4, 'expression/units/caucasian/eye-left-slit': 0.35, 'expression/units/caucasian/eye-right-slit': 0.35,
}


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(12)
    kit.world(0.04, (0.35, 0.42, 0.6))

    b = kit.Body(SHAPES)
    # Down on one knee, leaning in, the knife low and forward in his right hand, the left hand on the stone.
    lm.aim(b, 'spine04', (0, -0.30, 1))
    lm.aim(b, 'spine02', (0, -0.55, 0.85))
    lm.limb(b, ['upperleg01.L', 'upperleg02.L'], (0.18, -0.85, 0.10))
    lm.limb(b, ['lowerleg01.L', 'lowerleg02.L'], (0.04, 0.12, -1))
    lm.aim(b, 'foot.L', (0.05, -1, -0.12))
    lm.limb(b, ['upperleg01.R', 'upperleg02.R'], (-0.12, -0.20, -1))
    lm.limb(b, ['lowerleg01.R', 'lowerleg02.R'], (-0.02, 1, -0.08))
    lm.aim(b, 'foot.R', (0, 0.25, -1))
    lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.22, -0.45, -0.86))
    lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.02, -0.97, -0.20))
    lm.aim(b, 'wrist.R', (0.05, -0.95, -0.10))
    lm.hand_curl(b, 'R', 1.0, 0.8, seed=2)
    lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.42, -0.45, -0.80))
    lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (0.10, -0.35, -0.94))
    lm.aim(b, 'wrist.L', (0.05, -0.85, -0.5))
    lm.hand_curl(b, 'L', 0.25, 0.2, seed=6)
    lm.aim(b, 'neck01', (0, -0.45, 1))
    lm.aim(b, 'head', (0.05, -0.22, 1))
    posed = b.posed()
    used = np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']]))
    drop = posed[used, 2].min()
    posed[:, 2] -= drop
    el, er = lm.eyes(b, posed)
    mid = (el + er) / 2
    print('eyes', mid, 'drop', drop, 'top', posed[used, 2].max())
    fr = lm.frames(b)
    hm = np.array(fr['head'].to_3x3())
    head_c = lm.where(b, 'head') - [0, 0, drop] + hm @ np.array([0, 0.005, 0.09])
    neck0 = lm.where(b, 'neck01') - [0, 0, drop]

    # Under the cloak: close dark leather; gloves; a wrap over his mouth and nose.
    lea = kit.Mat('leather')
    lp = lea.at('Object', 2.5)
    lea.stuff(lea.mix(1.0, lea.scan('fabric_leather_02', 'diff', lp), (0.05, 0.042, 0.036), 'MULTIPLY'), lea.math('MULTIPLY', lea.scan('fabric_leather_02', 'rough', lp), 0.9),
              bump=lea.math('ADD', lea.scan('fabric_leather_02', 'disp', lp), lea.math('MULTIPLY', lea.noise(lea.at(), 30, 6, 0.6), 0.8)), depth=0.003, Coat_Weight=0.15, Coat_Roughness=0.35)
    suit = b.part('suit', ['body'], lea.mat, keep=lambda v: v[:, 2] < 1.52, at=posed - [0, 0, 0])
    sco, sno = kit.points(suit)
    kit.put(suit, sco + sno * 0.004)
    kit.finer(suit, 2)
    skin = kit.Mat('skin')
    sp = skin.at()
    skin.stuff(skin.mix(skin.ramp(skin.noise(sp, 40, 6), 0.3, 0.7), (0.36, 0.22, 0.17), (0.46, 0.30, 0.23)), skin.ramp(skin.noise(sp, 120, 5), 0.3, 0.7, 0.38, 0.55),
               bump=skin.noise(sp, 260, 5, 0.6), depth=0.0006, Subsurface_Weight=0.4, Subsurface_Radius=(0.8, 0.35, 0.2), Subsurface_Scale=0.006)
    face = b.part('face', ['body'], skin.mat, keep=lambda v: v[:, 2] >= 1.52, at=posed)
    kit.finer(face, 2)
    wrap = kit.Mat('wrap')
    wp = wrap.at('Object', 5)
    wrap.stuff(wrap.mix(1.0, wrap.scan('rough_linen', 'diff', wp), (0.07, 0.065, 0.06), 'MULTIPLY'), 0.9, bump=wrap.math('ADD', wrap.scan('rough_linen', 'disp', wp), wrap.noise(wrap.at('Object', (1, 1, 4)), 18, 4)), depth=0.003, Sheen_Weight=0.4)
    nose_z = b.v[b.weights['head'][0]][:, 2]
    rest_eye = (b.v[np.unique(np.concatenate([np.ravel(f) for f in b.faces['helper-l-eye']]))].mean(0) + b.v[np.unique(np.concatenate([np.ravel(f) for f in b.faces['helper-r-eye']]))].mean(0)) / 2
    mask = b.part('mask', ['body'], wrap.mat, keep=lambda v: (v[:, 2] < rest_eye[2] - 0.028) & (v[:, 2] > rest_eye[2] - 0.20) & (v[:, 1] < rest_eye[1] + 0.07), at=posed)
    mco, mno = kit.points(mask)
    kit.put(mask, mco + mno * 0.007)
    lm.smooth(mask, 6, 0.6)
    th = mask.modifiers.new('thick', 'SOLIDIFY')
    th.thickness = 0.003
    kit.finer(mask, 2)
    for k in ('helper-l-eye', 'helper-r-eye'):
        e = kit.Mat('eye')
        e.stuff((0.05, 0.04, 0.035), 0.05, Coat_Weight=1.0, Coat_Roughness=0.0)
        kit.finer(b.part(k, [k], e.mat, at=posed), 2)

    # His hood and his cloak: wool, let fall over him.
    under = lambda: lm.shell(lm.closed(b.part('under', ['body'], at=posed), 0.012), 0.008)

    def ground(o):
        co, _ = kit.points(o)
        f = [list(p.vertices) for p in o.data.polygons]
        n = len(co)
        g = np.array([[-3, -3, -0.002], [3, -3, -0.002], [3, 3, -0.002], [-3, 3, -0.002]])
        bpy.data.objects.remove(o)
        return kit.mesh('collider', np.concatenate([co, g]), f + [[n, n + 1, n + 2, n + 3]], smooth=False)
    top = posed[(np.abs(np.abs(posed[:, 0]) - 0.15) < 0.025) & (posed[:, 2] > 0.6)][:, 2].max()
    def back_half():
        co, f, out = lm.grid_disc(0.085, 1.30, 62, 260, (neck0[0], neck0[1] + 0.02, top + 0.05))
        ang = np.arctan2(co[:, 0] - neck0[0], -(co[:, 1] - neck0[1] - 0.03))
        keep = np.abs(ang) > math.radians(24)
        f = f[keep[f].all(1)]
        used_ = np.unique(f)
        new = np.full(len(co), -1)
        new[used_] = np.arange(len(used_))
        return co[used_], new[f], out[used_]
    _, _, outr = back_half()
    cco, cf = lm.drape('stalker-cloak-7', lambda: ground(under()), lambda: back_half()[:2], frames=110,
                       pin=np.clip(1 - outr / 0.03, 0, 1), mass=0.35, stiff=12, bend=0.05)

    def hood_cloth():
        rows, cols = 30, 72
        out = []
        front = np.array(hm @ np.array([0, -1, 0]))
        for i in range(rows):
            el_ = math.radians(88 - 128 * i / (rows - 1))
            r = 0.172 + 0.07 * max(0, -el_ / math.radians(40)) ** 1.5
            for j in range(cols):
                az = 2 * math.pi * j / cols
                local = np.array([math.cos(el_) * math.sin(az), -math.cos(el_) * math.cos(az), math.sin(el_)]) * r
                out.append(head_c + hm @ local + [0, 0, 0.02])
        out = np.array(out)
        f = []
        for i in range(rows - 1):
            for j in range(cols):
                az = 2 * math.pi * (j + 0.5) / cols
                el_ = math.radians(88 - 128 * (i + 0.5) / (rows - 1))
                azd = abs((az + math.pi) % (2 * math.pi) - math.pi)
                if (azd / math.radians(40)) ** 2 + ((el_ + math.radians(40)) / math.radians(48)) ** 2 < 1:
                    continue
                f.append([i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j])
        f = np.array(f)
        used_ = np.unique(f)
        new = np.full(len(out), -1)
        new[used_] = np.arange(len(used_))
        return out[used_], new[f]
    h0, _ = hood_cloth()
    hpin = np.clip(((h0 - head_c) @ (hm @ np.array([0, 0, 1.0])) - 0.10) / 0.04, 0, 1)
    hco, hf = lm.drape('stalker-hood-7', lambda: ground(under()), hood_cloth, frames=45, pin=hpin, mass=0.15, stiff=20, bend=0.4)
    print('hood', hco.min(0), hco.max(0), 'head', head_c)
    wool = kit.Mat('wool')
    wp_ = wool.at('Object', 3.0)
    wear = wool.ramp(wool.noise(wool.at(), 6, 6, 0.6), 0.5, 0.75)
    # (the weave's own pattern, without its brown: a slate-grey cloth)
    bw = wool.new('ShaderNodeRGBToBW')
    wool.to(wool.scan('caban', 'diff', wp_), bw.inputs[0])
    grey = wool.math('MULTIPLY', bw.outputs[0], 2.2)
    wool.stuff(wool.mix(wear, wool.mix(1.0, grey, (0.085, 0.092, 0.10), 'MULTIPLY'), (0.035, 0.037, 0.04)), 0.95,
               bump=wool.math('ADD', wool.scan('caban', 'disp', wp_), wool.math('MULTIPLY', wear, 0.4)), depth=0.004, Sheen_Weight=0.5, Sheen_Roughness=0.4, Sheen_Tint=(0.75, 0.82, 1.0))
    for name, co, f in (('cloak', cco, cf), ('hood', hco, hf)):
        o = kit.mesh(name, co, f, wool.mat)
        kit.finer(o, 1)
        t = o.modifiers.new('thick', 'SOLIDIFY')
        t.thickness = 0.004

    # His knife (Poly Haven's), in his fist, the edge down and out.
    knife = lm.ph_model('ornate_medieval_dagger')
    for o in [o for o in knife if 'scabbard' in o.name]:
        bpy.data.objects.remove(o)
    knife = [o for o in bpy.data.objects if o.name.startswith('ornate_medieval_dagger') and 'scabbard' not in o.name]
    for o in knife:
        print('knife part', o.name, o.type, tuple(o.dimensions), tuple(o.location))
    grip = (lm.where(b, 'finger3-1.R') + lm.where(b, 'finger3-2.R') + lm.where(b, 'wrist.R', 'tail')) / 3 - [0, 0, drop]
    fwd = lm.where(b, 'finger3-1.R') - lm.where(b, 'wrist.R')
    fwd /= np.linalg.norm(fwd)
    blade_dir = np.array([-0.70, -0.42, 0.30])
    blade_dir /= np.linalg.norm(blade_dir)
    for o in knife:
        if o.type != 'MESH':
            continue
        bpy.context.view_layer.update()
        co, _ = kit.points(o)
        lo, hi = co.min(0), co.max(0)
        ax = int(np.argmax(hi - lo))
        print('knife axis', ax, lo, hi)
        # (Its hilt: the end of it that is thicker across.)
        u = (co[:, ax] - lo[ax]) / (hi[ax] - lo[ax])
        w0 = np.ptp(co[u < 0.2], 0).sum() if (u < 0.2).any() else 0
        w1 = np.ptp(co[u > 0.8], 0).sum() if (u > 0.8).any() else 0
        along = np.zeros(3)
        along[ax] = 1 if w0 > w1 else -1
        hilt_end = lo[ax] if w0 > w1 else hi[ax]
        pivot = np.zeros(3)
        pivot[ax] = hilt_end + along[ax] * (hi[ax] - lo[ax]) * 0.14
        rot = Vector(along).rotation_difference(Vector(blade_dir)).to_matrix().to_4x4()
        o.matrix_world = Matrix.Translation(grip) @ rot @ Matrix.Rotation(math.radians(90), 4, Vector(along)) @ Matrix.Translation(-pivot) @ o.matrix_world
    # (A cold edge on it, to catch the eye.)
    edge = kit.lamp(tuple(grip + [-0.15, 0.65, 0.85]), tuple(grip), 80, 0.35, (0.85, 0.9, 1.0), name='edge', in_air=False)
    edge.visible_camera = False

    # The stone: wet, old paving; the dark behind, and fog.
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 2.0, 0))
    floor = bpy.context.object
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.8)
    puddle = fl.ramp(fl.noise(fl.at(), 1.6, 6, 0.6), 0.42, 0.70)
    fl.stuff(fl.mix(1.0, fl.scan('damaged_concrete_floor', 'diff', fp), (0.06, 0.06, 0.065), 'MULTIPLY'), fl.mix(puddle, fl.math('MULTIPLY', fl.scan('damaged_concrete_floor', 'rough', fp), 0.8), (0.08,) * 3),
             bump=fl.scan('damaged_concrete_floor', 'disp', fp), depth=0.006)
    floor.data.materials.append(fl.mat)
    kit.finer(floor, 5, True)
    lm.haze('fog', (0, 2.0, 1.4), (8, 7, 3.2), 0.05, (0.62, 0.68, 0.80), scale=1.3, base=0.005)
    lm.motes('rain', 500, (-1.6, -1.0, 0.0), (1.6, 2.5, 2.6), (0.0004, 0.0008), colour=(0.7, 0.75, 0.8), seed=3, stretch=30)
    def unseen(o):
        o.visible_camera = o.visible_glossy = False
        return o
    # (the moon low behind him, in the fog: the bright ground he stands out against)
    unseen(kit.lamp((-1.9, 3.4, 1.9), (0.1, -0.4, 0.8), 1800, 1.5, MOON, name='moon'))
    kit.lamp((0.6, 2.2, 4.2), (0, -0.2, 0.5), 200, 0.8, MOON, name='sky')
    # (cold edges along his hood, his shoulders and his cloak, from behind on both sides)
    unseen(kit.lamp((-1.5, 1.3, 2.1), (0, -0.1, 0.9), 520, 0.5, MOON, name='rim left'))
    unseen(kit.lamp((1.3, 1.6, 1.9), (0, -0.1, 0.8), 420, 0.5, MOON, name='rim right'))
    unseen(kit.lamp((1.6, -1.9, 1.6), (0, -0.2, 0.7), 16, 1.6, (0.62, 0.70, 1.0), name='fill', in_air=False))
    kit.lamp(tuple(mid + [0.25, -0.5, 0.05]), tuple(mid), 1.2, 0.05, MOON, name='glint', in_air=False)
    kit.camera((1.24, -2.06, 0.90), (-0.05, -0.15, 0.68), lens=33, fstop=2.4, focus=mid + [0, -0.05, -0.05])
