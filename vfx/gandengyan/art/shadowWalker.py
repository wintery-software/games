"""幽影行者: a man made of shadow stepping up out of a pool of it on a wet floor, the rest of the dark trailing off him behind."""
import math

import numpy as np

LOOK = dict(exposure=0.15, bloom=0.07, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
GLOW = (0.62, 0.36, 1.0)

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-averagemuscle-minweight': 0.8,
    'macrodetails/universal-male-young-maxmuscle-minweight': 0.4,
    'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions': 0.8,
    'head/head-fat-decr': 0.6, 'cheek/l-cheek-bones-incr': 0.6, 'cheek/r-cheek-bones-incr': 0.6, 'chin/chin-prominent-incr': 0.4,
    'eyebrows/eyebrows-trans-down': 0.6, 'expression/units/caucasian/eyebrows-left-down': 0.6, 'expression/units/caucasian/eyebrows-right-down': 0.6,
}


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(5)
    kit.world(0.012, (0.35, 0.38, 0.6))

    b = kit.Body(SHAPES)
    # A step out: the left foot forward onto the floor, the right leg still down in the pool to the knee.
    lm.aim(b, 'spine03', (0, -0.10, 1))
    lm.limb(b, ['upperleg01.L', 'upperleg02.L'], (0.06, -0.92, -0.38))
    lm.limb(b, ['lowerleg01.L', 'lowerleg02.L'], (0.02, -0.10, -1))
    lm.aim(b, 'foot.L', (0.0, -1, -0.15))
    lm.limb(b, ['upperleg01.R', 'upperleg02.R'], (-0.05, 0.12, -1))
    lm.limb(b, ['lowerleg01.R', 'lowerleg02.R'], (-0.02, 0.22, -1))
    lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.22, 0.30, -1))
    lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (0.12, 0.42, -0.9))
    lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.22, -0.28, -1))
    lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.14, -0.62, -0.78))
    for side in ('L', 'R'):
        lm.hand_curl(b, side, 0.45, 0.3, seed=1 if side == 'L' else 2)
    lm.aim(b, 'neck01', (0, -0.12, 1))
    lm.aim(b, 'head', (0, -0.22, 1))
    posed = b.posed()
    # (Let down till the left foot is on the floor.)
    toes = posed[b.weights['foot.L'][0]]
    drop = toes[:, 2].min() - 0.005
    posed[:, 2] -= drop
    el, er = lm.eyes(b, posed)
    mid = (el + er) / 2
    knee = lm.where(b, 'lowerleg01.R') - [0, 0, drop]
    hip = lm.where(b, 'spine05') - [0, 0, drop]
    print('eyes', mid, 'drop', drop, 'knee', knee)

    # Him: shadow, as if poured; going to smoke at his back.
    body = b.part('walker', ['body'], at=posed)
    co, no = kit.points(body)
    rest_n = np.zeros_like(co)
    back = np.clip((-no[:, 0] * 0.8 + no[:, 1] * 0.6 + 0.1) / 0.6, 0, 1)
    a = body.data.attributes.new('back', 'FLOAT', 'POINT')
    a.data.foreach_set('value', back.astype(np.float32))
    kit.finer(body, 2)
    m = kit.Mat('shadow')
    p = m.at()
    flow = m.noise(m.at('Object', (1, 0.4, 1)), 14, 8, 0.62, 0.9)
    gone = m.math('MULTIPLY', m.attr('back'), m.ramp(flow, 0.35, 0.7))
    sb = m.stuff(m.mix(m.ramp(flow, 0.3, 0.7), (0.003, 0.003, 0.004), (0.010, 0.009, 0.014)), m.ramp(flow, 0.2, 0.8, 0.35, 0.6), bump=m.noise(p, 90, 6, 0.6), depth=0.001,
                 Coat_Weight=0.0, Specular_IOR_Level=0.3, Sheen_Weight=0.12, Sheen_Roughness=0.5, Sheen_Tint=(0.5, 0.4, 1.0))
    m.to(m.ramp(gone, 0.55, 0.42), sb.inputs['Alpha'])
    body.data.materials.append(m.mat)
    for k, e in (('helper-l-eye', el), ('helper-r-eye', er)):
        f = kit.Mat('eye')
        fc = f.new('ShaderNodeLayerWeight').outputs['Facing']
        f.stuff((0.01, 0.01, 0.01), 0.2, emit=f.mix(f.ramp(fc, 0.0, 0.4), (0.95, 0.85, 1.0), GLOW), strength=f.ramp(fc, 0.45, 0.05, 0.0, 70.0))
        kit.finer(b.part(k, [k], f.mat, at=posed), 2)
        kit.lamp(tuple(e + [0, -0.03, 0]), None, 0.12, 0.01, GLOW, 'POINT', name='eye')

    # What trails off him: shadow drawn out behind, as smoke is in a wind.
    lines = []
    for bone, end, r0, r1, ln, up, side in (('shoulder01.L', 'tail', 0.05, 0.22, 1.5, 0.35, 0.25), ('shoulder01.R', 'tail', 0.05, 0.22, 1.4, 0.30, -0.3), ('spine02', 'head', 0.09, 0.30, 1.8, 0.15, 0.0),
                                            ('head', 'tail', 0.03, 0.12, 0.9, 0.25, 0.05), ('lowerarm02.L', 'tail', 0.035, 0.16, 1.0, 0.25, 0.3), ('spine04', 'head', 0.08, 0.26, 1.4, -0.05, -0.1),
                                            ('lowerarm01.R', 'head', 0.03, 0.14, 0.8, 0.2, -0.35), ('upperleg02.R', 'tail', 0.06, 0.20, 1.0, 0.1, -0.15)):
        a0 = lm.where(b, bone, end) - [0, 0, drop]
        lines.append((a0 + [0.02, 0.02, 0], a0 + np.array([-0.85 + side * 0.4, 0.45 + side * 0.3, up]) * ln, r0, r1))
    k0 = knee - [0, 0, knee[2]]
    for t in range(3):
        c = k0 + rng.normal(0, 0.08, 3) * [1, 1, 0]
        lines.append((c, c + [-0.45 + rng.uniform(-0.15, 0.15), 0.25, 0.9], 0.08, 0.18))
    for bone, r in (('upperarm01.L', 0.06), ('lowerarm01.L', 0.05), ('upperarm01.R', 0.06), ('lowerarm01.R', 0.05), ('spine03', 0.11), ('neck01', 0.08),
                    ('upperleg01.L', 0.09), ('lowerleg01.L', 0.07), ('upperleg01.R', 0.09), ('lowerleg01.R', 0.07)):
        h0, t0 = lm.where(b, bone) - [0, 0, drop], lm.where(b, bone, 'tail') - [0, 0, drop]
        if bone in ('upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R'):
            t0 = lm.where(b, bone.replace('01', '02'), 'tail') - [0, 0, drop]
        lines.append((h0, t0, r, r))
    lm.streams('trail', (-0.9, 0.6, 1.1), (3.6, 3.0, 2.8), lines, 140.0, (0.010, 0.009, 0.014), 0.2, GLOW, 0.03, warp=0.30, scale=9.0, lo=0.40, hi=0.70, stretch=(0.45, 0.9, 1.3))

    # The pool he comes up out of: shadow lying on the floor like spilt ink, rings going out from his leg.
    n, k = 120, 200
    rr, aa = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 2 * math.pi, k, endpoint=False))
    edge = 0.85 * (1 + 0.22 * (kit.fbm(np.stack([np.cos(aa) * 1.5, np.sin(aa) * 1.5, np.zeros_like(aa)], -1), 3, 4) - 0.5) * 2)
    cx, cy = knee[0] - 0.05, knee[1] + 0.10
    px, py = cx + rr * edge * np.cos(aa), cy + rr * edge * np.sin(aa) * 0.8
    dist = np.hypot(px - knee[0], py - knee[1])
    pz = 0.004 + 0.0009 * np.sin(dist * 60) * np.exp(-dist * 5) * (rr < 0.97) + 0.012 * np.exp(-(dist / 0.09) ** 2)
    pco = np.stack([px, py, pz], -1).reshape(-1, 3)
    i = np.arange(k * n).reshape(k, n)
    j = np.roll(i, -1, 0)
    pf = np.stack([i[:, :-1], i[:, 1:], j[:, 1:], j[:, :-1]], -1).reshape(-1, 4)
    ink = kit.Mat('pool')
    ink.stuff((0.002, 0.002, 0.003), 0.12, Coat_Weight=0.6, Coat_Roughness=0.05, Specular_IOR_Level=0.5)
    kit.mesh('pool', pco, pf, ink.mat)
    # The floor: old concrete, wet; the dark all round.
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 2.0, 0))
    floor = bpy.context.object
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.7)
    puddle = fl.ramp(fl.noise(fl.at(), 1.3, 6, 0.6), 0.40, 0.70)
    fl.stuff(fl.mix(1.0, fl.scan('damaged_concrete_floor', 'diff', fp), (0.09, 0.09, 0.10), 'MULTIPLY'), fl.mix(puddle, fl.math('MULTIPLY', fl.scan('damaged_concrete_floor', 'rough', fp), 0.75), (0.30,) * 3),
             bump=fl.scan('damaged_concrete_floor', 'disp', fp), depth=0.006)
    floor.data.materials.append(fl.mat)
    kit.finer(floor, 5, True)
    floor.modifiers[-1].render_levels = 5
    lm.haze('air', (0, 2.0, 1.6), (7, 7, 3.6), 0.05, (0.55, 0.55, 0.7), scale=1.4, base=0.006)
    kit.lamp((-2.2, 4.4, 1.9), None, 2600, 0.7, (0.55, 0.55, 1.0), 'POINT', name='far')
    kit.lamp((-1.2, 1.6, 2.2), (0, 0, 1.2), 380, 0.4, (0.62, 0.48, 1.0), name='rim left')
    kit.lamp((1.0, 1.8, 1.9), (0, 0, 1.2), 160, 0.3, (0.50, 0.62, 1.0), name='rim right')
    kit.lamp((0.4, -2.0, 2.8), (0, 0, 1.0), 12, 1.5, (0.70, 0.72, 0.85), name='front', in_air=False)
    kit.camera((1.35, -2.45, 0.95), (-0.15, 0.0, 0.80), lens=33, fstop=2.8, focus=mid + [0, -0.05, -0.2])
