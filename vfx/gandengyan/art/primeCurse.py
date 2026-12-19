"""质数诅咒: a six-pointed star burns in the ground, the prime numbers alight at its points, and a hooded witch stands in its middle."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
LO, HI = (0.32, 0.02, 1.0), (0.85, 0.55, 1.0)
CURSE = (0.55, 0.20, 1.0)
PRIME = ('2', '3', '5', '7', 'J', 'K')

WITCH = {
    'macrodetails/caucasian-female-young': 0.55, 'macrodetails/caucasian-female-old': 0.45,
    'macrodetails/universal-female-young-averagemuscle-minweight': 1.0,
    'cheek/l-cheek-bones-incr': 0.7, 'cheek/r-cheek-bones-incr': 0.7, 'cheek/l-cheek-volume-decr': 0.6, 'cheek/r-cheek-volume-decr': 0.6,
    'chin/chin-prominent-incr': 0.3, 'nose/nose-hump-incr': 0.5, 'nose/nose-point-down': 0.4,
    'expression/units/caucasian/eyebrows-left-down': 0.6, 'expression/units/caucasian/eyebrows-right-down': 0.6,
    'expression/units/caucasian/mouth-depression': 0.5, 'expression/units/caucasian/eye-left-slit': 0.25, 'expression/units/caucasian/eye-right-slit': 0.25,
}


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(41)
    kit.world(0.015, (0.4, 0.45, 0.8))

    def pose(b):
        for side, s in (('L', 1), ('R', -1)):
            b.turn('upperarm01.' + side, (0, 1, 0), 24 * s)
        b.turn('neck01', (1, 0, 0), 8)
        b.turn('head', (1, 0, 0), 6)
    b, posed, mid, co, f = L.cloaked(kit, 'primeCurse-hood-2', WITCH, pose, radius=1.75, res=170, hole=(0.066, 0.055), front=0.03, down=0.30, widen=1.6)
    cloak = kit.mesh('cloak', co, f)
    kit.finer(cloak, 1)
    cm = kit.Mat('cloak')
    tear = cm.noise(cm.at(), 26, 7, 0.6)
    threads = cm.scan('rough_linen', 'disp', cm.at('Object', 5.0))
    high = cm.new('ShaderNodeSeparateXYZ')
    cm.to(cm.new('ShaderNodeNewGeometry').outputs['Position'], high.inputs[0])
    bc = cm.stuff(cm.mix(cm.ramp(tear, 0.4, 0.65), (0.008, 0.007, 0.010), (0.030, 0.026, 0.034)), cm.ramp(tear, 0.3, 0.7, 0.5, 0.8), bump=cm.mix(0.5, threads, tear), depth=0.006, Sheen_Weight=0.4, Sheen_Roughness=0.4)
    rot = cm.math('ADD', cm.noise(cm.at('Object', (1, 1, 0.22)), 17, 7, 0.62), cm.math('MULTIPLY', cm.ramp(high.outputs[2], 0.45, 0.0), 0.30))
    cm.to(cm.ramp(rot, 0.74, 0.725), bc.inputs['Alpha'])
    cloak.data.materials.append(cm.mat)
    th = cloak.modifiers.new('thick', 'SOLIDIFY')
    th.thickness = 0.004
    # Her face, and what she wears under it; her eyes alight.
    face = b.part('face', ['body'], L.skin(kit, (0.55, 0.42, 0.37), pale=0.45), keep=lambda v: v[:, 2] > mid[2] - 0.16, at=posed)
    kit.finer(face, 2)
    dress = b.part('dress', ['body'], L.cloth_mat(kit, (0.01, 0.008, 0.012), (0.03, 0.02, 0.035)), keep=lambda v: v[:, 2] <= mid[2] - 0.16, at=posed)
    kit.finer(dress, 1)
    for k in ('helper-l-eye', 'helper-r-eye'):
        e = b.part(k, [k], L.glow_eye(kit, (0.75, 0.45, 1.0), 45.0), at=posed)
        kit.finer(e, 2)
    print('mid', mid)

    # The star: two triangles cut in the ground and burning, a ring round them.
    R = 1.6
    pts = [np.array([R * math.cos(math.radians(a)), R * math.sin(math.radians(a)), 0.0]) for a in range(0, 360, 60)]
    groove = kit.Mat('groove')
    groove.stuff((0.01, 0.01, 0.01), 0.8, emit=groove.mix(groove.ramp(groove.noise(groove.at(), 30, 6, 0.6), 0.35, 0.7), LO, HI), strength=groove.math('MULTIPLY', groove.ramp(groove.noise(groove.at(), 12, 6, 0.6), 0.3, 0.7, 4.0, 16.0), 1.0))
    lines = [(pts[0], pts[2]), (pts[2], pts[4]), (pts[4], pts[0]), (pts[1], pts[3]), (pts[3], pts[5]), (pts[5], pts[1])]
    for a, c in lines:
        kit.horn('groove', [a + [0, 0, 0.002], (2 * a + c) / 3 + [0, 0, 0.002], (a + 2 * c) / 3 + [0, 0, 0.002], c + [0, 0, 0.002]], lambda u: 0.02, groove.mat, rings=120, sides=10, ridge=0, waves=1, flat=0.35)
        # (Low fire along it.)
        d = c - a
        n = 8
        for k in range(n):
            p = a + d * (k + 0.5) / n
            fl = L.flame(kit, (p[0], p[1], 0.0), 0.10, (0.25, 0.0, 0.8), (0.75, 0.45, 1.0), strength=6.0, depth=0.06, tall=1.4, smoke=(0.03, 0.02, 0.05))
            fl.scale = (np.linalg.norm(d) / n * 0.62, 0.07, 0.10 * 1.4)
            fl.rotation_euler = (0, 0, math.atan2(d[1], d[0]))
    ring = [np.array([R * 1.08 * math.cos(t), R * 1.08 * math.sin(t), 0.002]) for t in np.linspace(0, 2 * math.pi, 129)]
    kit.horn('ring', ring, lambda u: 0.013, groove.mat, rings=500, sides=10, ridge=0, waves=1, flat=0.35)
    for p in pts:
        kit.lamp(tuple(p + [0, 0, 0.12]), None, 6.0, 0.1, CURSE, 'POINT', name='star')

    # The numbers, alight at its points.
    fire = L.burning(kit, LO, HI, glow=7.0, base=0.5)
    fnt = L.font()
    order = [3, 2, 1, 0, 5, 4]
    for ch, i in zip(PRIME, order):
        p = pts[i]
        size = 0.62
        L.text(ch, (p[0], p[1], 0.42), (math.pi / 2 - 0.38, 0, -p[0] * 0.15 + rng.uniform(-0.05, 0.05)), size, fire, extrude=0.03, fnt=fnt)
        L.flame(kit, (p[0], p[1], 0.42), size, (0.3, 0.0, 0.85), (0.80, 0.50, 1.0), strength=7.0, smoke=(0.03, 0.02, 0.05))
        kit.lamp((p[0], p[1] - 0.2, 0.42), None, 5.0, 0.1, CURSE, 'POINT', name='number ' + ch)

    # The ground: burnt and black; mist; ash.
    burnt = kit.scanned('burnt', 'burned_ground_01', 0.7, dark=0.35, depth=0.02, rough=0.95)
    L.grid(kit, 'ground', (-5, 5), (-4, 7), 360, lambda p: 0.03 * (kit.fbm(p * 1.4, 5, 5) - 0.5) * np.clip(np.hypot(p[:, 0], p[:, 1]) - R * 1.15, 0, 1) - 0.004, burnt, finer=1)
    L.mist(kit, (0, 1.0, 1.4), (7.0, 8.0, 2.8), (0.70, 0.68, 0.82), low=0.5, thick=0.6, base=0.010, high=0.05, size=1.6, forward=0.55)
    L.motes(kit, rng, 200, ((-1.5, 1.5), (-1.2, 1.8), (0.1, 2.6)), (0.75, 0.45, 1.0), power=50)
    # Dead trees round the clearing, black against the mist.
    bark = kit.scanned('bark', 'bark_willow_02', 3.0, dark=0.12, depth=0.01)
    for x, y, r in ((-2.9, 2.8, 0.16), (2.8, 3.0, 0.2), (-1.4, 4.4, 0.14), (1.2, 4.9, 0.18), (3.6, 4.3, 0.15), (-3.6, 4.0, 0.2)):
        kit.horn('trunk', [(x, y, -0.1), (x + 0.1, y, 1.5), (x - 0.1, y + 0.1, 3.0), (x, y, 5.0)], lambda u: r * (1 - 0.5 * u), bark, rings=60, sides=16, ridge=0.1, waves=8, seed=int(abs(x) * 10))

    kit.lamp((0.6, 5.0, 3.4), (0, 0.4, 1.0), 700, 0.8, (0.45, 0.6, 1.0), name='moon')
    kit.lamp((-2.0, -2.2, 2.2), (0, 0, 1.0), 45, 0.8, (0.55, 0.62, 0.9), name='front', in_air=False)
    kit.lamp((0.0, -0.40, 0.25), (0.0, 0.0, mid[2]), 22, 0.2, CURSE, name='under her', in_air=False)
    sp = kit.lamp((0.0, -0.95, mid[2] - 0.30), (0.0, -0.05, mid[2] + 0.01), 160, 0.04, (0.75, 0.55, 1.0), 'SPOT', name='on her face')
    sp.data.spot_size, sp.data.spot_blend = math.radians(7), 0.5
    kit.camera((0.0, -3.7, 2.3), (0.0, 0.25, 0.78), lens=29, fstop=4.0, focus=(0.0, 0.0, 1.0))
    L.unseen_lamps()
