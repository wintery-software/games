"""深渊领主: the horned lord of the pit, come up out of its fire, looking down at whoever looks at it."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.06, saturation=1.0, vignette=0.6, look='AgX - High Contrast')

SHAPES = {
    'macrodetails/caucasian-male-old': 0.45, 'macrodetails/caucasian-male-young': 0.55,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.7, 'macrodetails/universal-male-old-maxmuscle-minweight': 0.45,
    'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.6,
    'head/head-rectangular': 0.5, 'head/head-fat-decr': 0.8, 'chin/chin-width-incr': 0.6, 'chin/chin-prominent-incr': 0.7, 'chin/chin-bones-incr': 0.8,
    'cheek/l-cheek-bones-incr': 1.0, 'cheek/r-cheek-bones-incr': 1.0, 'cheek/l-cheek-inner-decr': 1.0, 'cheek/r-cheek-inner-decr': 1.0,
    'cheek/l-cheek-volume-decr': 0.9, 'cheek/r-cheek-volume-decr': 0.9,
    'eyebrows/eyebrows-trans-down': 0.8, 'eyebrows/eyebrows-trans-forward': 1.0, 'eyebrows/eyebrows-angle-down': 1.0,
    'expression/units/caucasian/eyebrows-left-down': 0.9, 'expression/units/caucasian/eyebrows-right-down': 0.9,
    'expression/units/caucasian/nose-left-elevation': 0.5, 'expression/units/caucasian/nose-right-elevation': 0.5,
    'expression/units/caucasian/mouth-depression': 0.6,
}


def build(bpy, kit):
    from mathutils import Vector
    rng = np.random.default_rng(6)
    kit.world(0.02, (0.35, 0.45, 0.8))
    top = 1.64

    b = kit.Body(SHAPES)
    for side, s in (('L', 1), ('R', -1)):
        b.turn('upperarm01.' + side, (0, 1, 0), 26 * s)
        b.turn('shoulder01.' + side, (0, 1, 0), -7 * s)
    b.turn('neck01', (1, 0, 0), 8)
    b.turn('head', (1, 0, 0), 13)
    posed = b.posed()
    head = np.array(b.full['head']) @ np.append(b.bones['head'][1], 1)
    eyes = {k: posed[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')}
    print('head', head, 'eyes', eyes, 'top', posed[:, 2].max())
    mid = (eyes['helper-l-eye'] + eyes['helper-r-eye']) / 2

    # Its hide: burnt black, split, and what it is made of seen in the splits.
    m = kit.Mat('hide')
    p = m.at()
    warp = m.new('ShaderNodeVectorMath', operation='ADD')
    n3 = m.new('ShaderNodeTexNoise')
    m.to(p, n3.inputs['Vector'])
    n3.inputs['Scale'].default_value, n3.inputs['Detail'].default_value = 14, 5
    off = m.new('ShaderNodeVectorMath', operation='SCALE')
    m.to(n3.outputs['Color'], off.inputs[0])
    off.inputs['Scale'].default_value = 0.05
    m.to(p, warp.inputs[0]), m.to(off.outputs[0], warp.inputs[1])
    q = warp.outputs[0]
    where = m.attr('hot')
    big, small = m.crack(q, 13), m.crack(q, 42)
    split = m.math('SUBTRACT', 1.0, m.ramp(big, 0.0, m.math('MULTIPLY', where, m.ramp(m.noise(p, 7, 3), 0.35, 0.65, 0.02, 0.055))))
    ps = m.at('Object', 2.6)
    scan, dust = m.scan('rock_boulder_cracked', 'disp', ps), m.scan('burned_ground_01', 'diff', m.at('Object', 3.4))
    fine = m.math('MULTIPLY', m.math('SUBTRACT', 1.0, m.ramp(small, 0.0, 0.07)), m.ramp(m.noise(p, 11, 3), 0.42, 0.62))
    grain = m.noise(p, 90, 8, 0.65)
    folds = m.noise(p, 22, 8, 0.6, 0.6)
    plate = m.ramp(big, 0.0, 0.22)
    height = m.math('ADD', m.math('MULTIPLY', plate, m.math('MULTIPLY', where, 0.9)), m.math('ADD', m.math('MULTIPLY', folds, 0.75), m.math('ADD', m.math('MULTIPLY', grain, 0.22), m.math('ADD', m.math('MULTIPLY', fine, -0.25), m.math('MULTIPLY', scan, 1.1)))))
    colour = m.mix(m.ramp(folds, 0.35, 0.7), (0.030, 0.011, 0.009), (0.115, 0.040, 0.030))
    colour = m.mix(0.55, colour, m.mix(1.0, dust, (0.55, 0.34, 0.28), 'MULTIPLY'))
    colour = m.mix(m.math('MULTIPLY', fine, 0.7), colour, (0.008, 0.004, 0.004))
    glow = m.math('MULTIPLY', m.math('POWER', split, 1.6), m.ramp(m.noise(p, 9, 3), 0.36, 0.62))
    m.stuff(colour, m.ramp(grain, 0.3, 0.7, 0.34, 0.62), emit=m.mix(m.ramp(glow, 0.15, 1.0), (1, 0.07, 0.0), (1, 0.33, 0.02)), strength=m.math('MULTIPLY', glow, 11.0), Specular_IOR_Level=0.6)
    m.raised(m.math('MULTIPLY', height, m.ramp(where, 0.2, 0.8, 0.34, 1.0)), 0.011, 0.3)

    body = b.part('body', ['body'], m.mat, keep=lambda v: v[:, 2] > 0.95, at=posed)
    kit.finer(body, 4)
    kit.applied(body)
    co, _ = kit.points(body)
    # (Hot deep in the chest and up the neck; the face but a little.)
    face = np.clip(1.35 * np.exp(-(((co - mid - [0, 0.0, -0.02]) / [0.10, 0.13, 0.125]) ** 2).sum(1)), 0, 1)
    at = body.data.attributes.new('hot', 'FLOAT', 'POINT')
    at.data.foreach_set('value', np.clip(1.0 - 0.95 * face, 0.02, 1).astype(np.float32))

    # Its eyes: coals.
    for k in eyes:
        e = kit.Mat('eye')
        facing = e.new('ShaderNodeLayerWeight').outputs['Facing']
        e.stuff((0.02, 0.004, 0.002), 0.15, emit=(1, 0.42, 0.06), strength=e.ramp(facing, 0.75, 0.0, 6.0, 130.0))
        o = b.part(k, [k], e.mat, at=posed)
        kit.finer(o, 2)

    # Its horns: out, back, and up again to their points.
    h = kit.Mat('horn')
    hp = h.at()
    u = h.attr('along')
    streak = h.noise(h.at('Object', (1, 1, 1)), 60, 8, 0.7)
    hc = h.mix(h.ramp(u, 0.0, 0.9), (0.020, 0.014, 0.012), (0.34, 0.25, 0.17))
    hc = h.mix(h.ramp(streak, 0.35, 0.65), h.mix(0.65, hc, (0.004, 0.003, 0.003)), hc)
    hot = h.math('MULTIPLY', h.ramp(u, 0.16, 0.0), h.ramp(h.crack(hp, 34), 0.05, 0.0))
    h.stuff(hc, h.ramp(streak, 0.3, 0.7, 0.28, 0.55), bump=streak, depth=0.006, emit=(1, 0.12, 0.01), strength=h.math('MULTIPLY', hot, 14.0))
    for s in (-1, 1):
        path = [mid + np.array(v) * [s, 1, 1] for v in ((0.040, 0.06, 0.060), (0.098, 0.075, 0.118), (0.180, 0.10, 0.135), (0.248, 0.09, 0.185), (0.268, 0.03, 0.262), (0.236, -0.04, 0.325), (0.180, -0.085, 0.352))]
        kit.horn('horn', path, lambda u: 0.050 * (1 - u) ** 0.78 + 0.0012, h.mat, rings=420, sides=72, ridge=0.16, waves=46, seed=s + 3)

    # Its crown: black iron grown out of the skull, worn bright along its edges.
    c = kit.Mat('crown')
    cp = c.at()
    wear = c.noise(cp, 38, 8, 0.65)
    c.stuff(c.mix(c.ramp(wear, 0.42, 0.62), (0.020, 0.017, 0.017), (0.72, 0.42, 0.16)), c.ramp(wear, 0.3, 0.7, 0.42, 0.20), 1.0, c.noise(cp, 70, 8, 0.6), 0.004)
    skull = mid + np.array([0, 0.083, 0.070])
    for i in range(15):
        a = math.radians(-112 + 224 * i / 14) - math.pi / 2
        out = np.array([math.cos(a), math.sin(a), 0])
        foot = skull + out * [0.080, 0.111, 0] + [0, 0, 0.012 * math.sin(a)]
        tall = (0.135 if i % 2 == 0 else 0.075) * (1.25 if i == 7 - 0 else 1.0) * rng.uniform(0.9, 1.1)
        lean = rng.normal(0, 0.006, 3)
        kit.horn('point', [foot + out * 0.004 + [0, 0, -0.030], foot + out * 0.002, foot + out * 0.004 + [0, 0, tall * 0.5] + lean, foot - out * 0.012 + [0, 0, tall] + lean], lambda u: 0.021 * (1 - u) ** 0.85 + 0.0006, c.mat, rings=90, sides=8, ridge=0.02, waves=6, seed=i, flat=0.45)
    ring = [skull + np.array([math.cos(a) * 0.081, math.sin(a) * 0.112, -0.016 + 0.012 * math.sin(a)]) for a in np.linspace(math.radians(-210), math.radians(30), 26)]
    kit.horn('band', ring, lambda u: 0.021, c.mat, rings=300, sides=16, ridge=0.05, waves=90, seed=40, flat=0.42)

    # On its shoulders: slabs of the pit's own rock, and spines.
    near = posed[(np.abs(posed[:, 0] - 0.16) < 0.02) & (posed[:, 2] > 1.2)]
    shoulder = near[:, 2].max()
    print('shoulder', shoulder)
    r = kit.scanned('slag', 'volcanic_rock_tiles', 2.2, dark=0.42, tint=(1.0, 0.82, 0.75), depth=0.02, rough=0.8)
    for s in (-1, 1):
        for i in range(7):
            u = i / 6
            at_ = np.array([s * (0.115 + 0.165 * u), 0.0 + rng.uniform(-0.015, 0.015), shoulder + 0.035 - 0.075 * u ** 1.6])
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=1, location=(0, 0, 0))
            o = bpy.context.object
            co, no = kit.points(o)
            chip = np.zeros(len(co))
            for _ in range(22):
                d = rng.normal(size=3)
                d /= np.linalg.norm(d)
                chip = np.maximum(chip, co @ d - rng.uniform(0.62, 0.9))
            co = co * (1 - chip[:, None]) * (1 + 0.16 * (kit.fbm(co * 2.4 + i * 9, 5 + i, 6) - 0.5))[:, None]
            kit.put(o, co * np.array([0.070, 0.105, 0.046]) * rng.uniform(0.85, 1.15))
            o.location, o.rotation_euler = at_, (rng.uniform(-0.2, 0.2), s * (0.22 + 0.5 * u), rng.uniform(-0.4, 0.4))
            o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
            o.data.materials.append(r)
            if i in (2, 3, 4, 5):
                f = at_ + [0, 0.01, 0.018]
                kit.horn('spine', [f, f + [s * 0.03, 0.0, 0.055], f + [s * 0.075, 0.01, 0.10 + 0.07 * math.sin(math.pi * u)]], lambda u: 0.019 * (1 - u) ** 0.8 + 0.0006, h.mat, rings=160, sides=36, ridge=0.12, waves=20, seed=i + 60)

    # The fire behind it, and the smoke it is in.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.25, 1.75))
    air = bpy.context.object
    air.name, air.scale = 'fire', (4.2, 1.1, 2.6)
    f = kit.Mat('fire')
    p = f.new('ShaderNodeNewGeometry').outputs['Position']
    sep = f.new('ShaderNodeSeparateXYZ')
    f.to(p, sep.inputs[0])
    st = f.new('ShaderNodeMapping')
    f.to(p, st.inputs[0])
    st.inputs['Scale'].default_value = (1.0, 1.0, 0.42)
    tongue = f.noise(st.outputs[0], 4.2, 10, 0.58, 1.6)
    lick = f.noise(st.outputs[0], 1.3, 2, 0.5)
    reach = f.math('ADD', f.ramp(sep.outputs[2], 0.6, 2.5, 0.20, -0.16, 'LINEAR'), f.math('MULTIPLY', f.math('SUBTRACT', lick, 0.5), 0.75))
    heat = f.ramp(f.math('ADD', tongue, reach), 0.58, 0.80)
    ink = f.mix(f.ramp(heat, 0.15, 0.95), (1, 0.035, 0.002), (1, 0.34, 0.06))
    f.air(f.math('ADD', f.math('MULTIPLY', f.ramp(f.noise(p, 2.2, 8, 0.6, 0.8), 0.42, 0.7), 2.6), 0.15), (0.05, 0.035, 0.03), 0.4, ink, f.math('MULTIPLY', f.math('POWER', heat, 2.1), 8.0))
    air.data.materials.append(f.mat)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.4, 1.6))
    haze = bpy.context.object
    haze.name, haze.scale = 'haze', (4.2, 2.1, 2.6)
    g = kit.Mat('haze')
    gp = g.new('ShaderNodeNewGeometry').outputs['Position']
    g.air(g.math('ADD', 0.002, g.math('MULTIPLY', g.ramp(g.noise(gp, 2.6, 8, 0.6, 0.6), 0.5, 0.8), 0.045)), (0.75, 0.66, 0.6), 0.45)
    haze.data.materials.append(g.mat)

    # Embers going up, near and far.
    e = kit.Mat('ember')
    e.stuff((0, 0, 0), 1.0, emit=(1, 0.20, 0.02), strength=e.math('MULTIPLY', e.new('ShaderNodeObjectInfo').outputs['Random'], 45.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    one = bpy.context.object
    one.data.materials.append(e.mat)
    one.hide_render = True
    for i in range(230):
        o = bpy.data.objects.new('ember', one.data)
        bpy.context.scene.collection.objects.link(o)
        y = rng.uniform(-0.8, 0.75)
        o.location = (rng.uniform(-0.95, 0.95), y, rng.uniform(1.0, 2.5))
        k = 0.0009 + 0.0026 * rng.random() ** 4
        o.scale = (k, k, k * rng.uniform(1, 5))
        o.rotation_euler = rng.normal(0, 0.5, 3)

    aim = (0.0, 0.0, mid[2] + 0.055)
    # The pit under it, the fire at both its shoulders, and the least of a cold light on its face, so it is seen.
    kit.lamp((0.0, -0.75, 0.75), (0, 0, 1.5), 16, 0.6, (1, 0.27, 0.06), name='pit')
    kit.lamp((-1.0, 0.75, 1.75), (0, 0, 1.6), 95, 0.5, (1, 0.33, 0.09), name='left')
    kit.lamp((1.0, 0.7, 2.05), (0, 0, 1.65), 120, 0.5, (1, 0.28, 0.06), name='right')
    kit.lamp((-0.75, -1.25, 2.15), (0, -0.05, 1.6), 62, 0.3, (0.60, 0.75, 1), name='cold')
    kit.lamp((0.55, -0.62, 1.42), (0, -0.1, 1.58), 5, 0.15, (1, 0.36, 0.10), name='cheek')
    kit.camera((0.12, -1.9, mid[2] - 0.20), aim, lens=58, fstop=2.0, focus=mid + [0, -0.03, 0], roll=0.0)
