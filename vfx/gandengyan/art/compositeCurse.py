"""合数诅咒: the composite numbers burning in an iron cage that hangs in the dark, and over it a white mask, cracked in two."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.08, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
CURSE_LO, CURSE_HI = (0.0, 0.18, 1.0), (0.12, 0.62, 1.0)
CURSE = (0.35, 0.80, 1.0)
ROWS = (('4', '6', '8'), ('9', '10', 'Q'))


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(7)
    kit.world(0.004, (0.4, 0.5, 0.8))
    fe = L.iron(kit, 0.5, 10.0, 'cage iron', dark=0.6, bare=(0.05, 0.22), shine=(0.35, 0.6))

    # The cage: a bird's cage of black iron, big as a man's chest, its dome to a ring and a chain up into the dark.
    R, H, base = 0.34, 0.48, 1.05
    bars = 30
    for i in range(bars):
        a = 2 * math.pi * i / bars + 0.05
        c, s = math.cos(a), math.sin(a)
        path = [(R * c, R * s, base - 0.02), (R * c, R * s, base + H * 0.5), (R * c, R * s, base + H)]
        path += [(R * math.cos(t) * c, R * math.cos(t) * s, base + H + R * 0.62 * math.sin(t)) for t in np.linspace(0.25, 1.35, 5)]
        kit.horn('bar', path, lambda u: 0.0055, fe, rings=80, sides=10, ridge=0, waves=1)
    for z, r in ((base, R + 0.004), (base + 0.012, R + 0.004), (base + H * 0.5, R + 0.003), (base + H, R + 0.004)):
        ring = [(r * math.cos(t), r * math.sin(t), z) for t in np.linspace(0, 2 * math.pi, 97)]
        kit.horn('hoop', ring, lambda u: 0.009, fe, rings=300, sides=12, ridge=0, waves=1, flat=0.5)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=R + 0.01, depth=0.02, location=(0, 0, base - 0.02))
    bpy.context.object.data.materials.append(fe)
    top = base + H + R * 0.62
    ring = [(0.04 * math.cos(t), 0, top + 0.03 + 0.04 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 40)]
    kit.horn('eye', ring, lambda u: 0.008, fe, rings=120, sides=12, ridge=0, waves=1)
    links = L.link_mesh(kit, 0.05, 0.032, 0.0055, fe)
    L.chain(kit, [(0, 0, top + 0.07), (0, 0, top + 1.4)], fe, 0.05, 0.032, 0.0055, data=links, seed=2)

    # The numbers in it, burning cold.
    fire = L.burning(kit, CURSE_LO, CURSE_HI, glow=4.0, base=0.45)
    fnt = L.font()
    for row, z in zip(ROWS, (base + 0.36, base + 0.16)):
        for ch, x in zip(row, (-0.19, 0.0, 0.19)):
            size = 0.20 if ch != '10' else 0.17
            L.text(ch, (x, 0.02 * abs(x) * 5, z), (math.pi / 2 - 0.04, rng.uniform(-0.06, 0.06), -x * 0.5), size, fire, extrude=0.016, fnt=fnt)
            L.flame(kit, (x, 0.0, z), size * 0.9, (0.0, 0.25, 0.9), (0.25, 0.75, 1.0), strength=4.5, depth=0.14, tall=1.5, smoke=(0.03, 0.04, 0.05))
            kit.lamp((x, -0.08, z), None, 3.0, 0.05, CURSE, 'POINT', name='number ' + ch)

    # The mask: a face's front, white porcelain, cracked down it and come apart; hung over the cage.
    b = kit.Body({'macrodetails/caucasian-female-young': 0.6, 'macrodetails/caucasian-male-young': 0.4, 'macrodetails/universal-female-young-averagemuscle-averageweight': 0.5,
                  'expression/units/caucasian/mouth-depression': 0.4, 'expression/units/caucasian/eyebrows-left-inner-up': 0.7, 'expression/units/caucasian/eyebrows-right-inner-up': 0.7})
    pv = b.posed()
    eyes = [pv[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')]
    mid = (eyes[0] + eyes[1]) / 2
    print('mask mid', mid)

    def front(v):
        d = v - mid
        hole = np.minimum(*[np.linalg.norm((v - e)[:, [0, 2]] * [0.9, 1.5], axis=1) for e in eyes]) < 0.0125
        return (d[:, 1] < 0.035) & (d[:, 2] < 0.085) & (d[:, 2] > -0.125) & (np.abs(d[:, 0]) < 0.074) & ~hole
    pm = kit.Mat('porcelain')
    pp = pm.at()
    craze = pm.crack(pm.at('Object', 1.0), 60)
    pm.stuff(pm.mix(pm.ramp(craze, 0.0, 0.03), (0.30, 0.28, 0.26), (0.86, 0.84, 0.80)), 0.25, bump=pm.ramp(craze, 0.0, 0.02), depth=0.0003, Coat_Weight=1.0, Coat_Roughness=0.05, Subsurface_Weight=0.15, Subsurface_Radius=(0.003, 0.003, 0.003))
    crack = lambda z: 0.004 + 0.010 * np.sin((z - mid[2]) * 60) + 0.006 * np.sign(np.sin((z - mid[2]) * 140))
    halves = []
    for side in (-1, 1):
        keep = lambda v, side=side: front(v) & (side * (v[:, 0] - (mid[0] + crack(v[:, 2]))) > 0)
        o = b.part('mask', ['body'], pm.mat, keep=keep, at=pv)
        co, _ = kit.points(o)
        kit.put(o, co - mid)
        kit.finer(o, 2)
        th = o.modifiers.new('thick', 'SOLIDIFY')
        th.thickness, th.offset = 0.004, 1.0
        halves.append(o)
    hang = (0.0, -0.08, top + 0.26)
    s = 2.0
    for o, side in zip(halves, (-1, 1)):
        o.matrix_world = Matrix.Translation(hang) @ Matrix.Rotation(0.24 * side, 4, 'Y') @ Matrix.Translation((0.040 * side, 0, -0.008 * (side + 1))) @ Matrix.Rotation(-0.12, 4, 'X') @ Matrix.Scale(s, 4)
    # (On a cord, from above.)
    kit.horn('cord', [(0, -0.04, hang[2] + 0.085 * s), (0, -0.04, top + 0.9), (0.0, -0.03, top + 1.5)], lambda u: 0.002, fe, rings=60, sides=8, ridge=0, waves=1)

    # The dark: a vault, cold mist on its floor.
    stone = kit.scanned('stone', 'monastery_stone_floor', 0.8, dark=0.35, depth=0.01, rough=0.8)
    L.grid(kit, 'floor', (-4, 4), (-3, 6), 60, lambda p: 0 * p[:, 0], stone, finer=0)
    L.mist(kit, (0, 1.0, 1.5), (5.0, 6.0, 3.0), (0.72, 0.80, 0.86), low=0.9, thick=0.35, base=0.008, high=0.035, size=1.6, forward=0.5, floor=0.0)
    L.motes(kit, rng, 140, ((-0.8, 0.8), (-0.5, 0.8), (0.6, 2.3)), CURSE, power=40, size=(0.0010, 0.003))

    # A cold light high behind; above, a narrow one on the mask; the numbers' own light inside.
    kit.lamp((0.5, 2.6, 3.0), (0, 0, 1.4), 220, 0.8, (0.5, 0.68, 1.0), name='behind')
    sp = kit.lamp((0.2, -0.9, 3.1), (0, -0.08, top + 0.26), 140, 0.08, (0.9, 0.94, 1.0), 'SPOT', name='on the mask')
    sp.data.spot_size, sp.data.spot_blend = math.radians(9), 0.4
    kit.lamp((-1.2, -1.5, 1.4), (0, 0, 1.3), 12, 1.0, (0.55, 0.7, 1.0), name='fill', in_air=False)
    kit.camera((0.0, -2.2, 1.45), (0.0, 0.0, 1.55), lens=50, fstop=4.0, focus=(0.0, -0.1, 1.45))
    L.unseen_lamps()
