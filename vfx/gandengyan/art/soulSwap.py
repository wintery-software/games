"""移形换位: a man and a woman face each other; their souls, alight, leave them and cross over, each into the other."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.05, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
GOLD = (1.0, 0.62, 0.22)
CYAN = (0.25, 0.75, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(51)
    kit.world(0.01, (0.35, 0.4, 0.6))
    gap = 0.78

    def slack(p):
        """Stood still, emptied: arms hanging, head tipped back, as the soul goes."""
        p.limb('L', (0.25, 0.05, -1), (0.18, -0.1, -1))
        p.limb('R', (-0.25, 0.05, -1), (-0.18, -0.1, -1))
        p.look(down=-18)
        p.bend(forward=-6)

    def leaving(p):
        """The soul: leaning out of the body and on, reaching for the other."""
        p.bend(forward=14)
        p.look(down=-10)
        p.limb('L', (0.25, -1, 0.35), (0.15, -1, 0.3))
        p.limb('R', (-0.25, -1, 0.15), (-0.12, -1, 0.15))
        p.spread('L', 1.0), p.spread('R', 1.0)
        p.limb('L', (0.06, 0.25, -1), (0.04, 0.55, -1), 'leg')
        p.limb('R', (-0.06, 0.45, -1), (-0.04, 0.8, -1), 'leg')

    # The man at the left, looking right (+x); the woman at the right, looking left.
    man = dict(shape={**L.MAN, 'macrodetails/caucasian-male-old': 0.3}, skin='middleage_caucasian_male', clothes=('male_casualsuit05', 'shoes02'), hair='short02')
    woman = dict(shape=L.WOMAN, skin='young_caucasian_female', clothes=('female_elegantsuit01', 'shoes05'), hair='bob01')
    turn_r = math.pi / 2   # body's -y front turned to +x
    turn_l = -math.pi / 2
    a = L.Person(man['shape'], skin=man['skin'], clothes=man['clothes'], hair=man['hair'])
    slack(a)
    a.make('man', at=(-gap, 0, 0), turn=turn_r)
    b = L.Person(woman['shape'], skin=woman['skin'], clothes=woman['clothes'], hair=woman['hair'])
    slack(b)
    b.make('woman', at=(gap, 0, 0), turn=turn_l)

    # Their souls: each one's own shape in light, on its way out of one and into the other, crossing between.
    gold = L.ghost_mat('soul gold', GOLD, 9.0)
    cyan = L.ghost_mat('soul cyan', CYAN, 9.0)
    for who, at, turn, mat, lift, lean in ((man, (-0.1, -0.06, 0.40), turn_r, gold, 0, 0.42), (woman, (0.12, 0.06, 0.20), turn_l, cyan, 0, 0.36)):
        s = L.Person(who['shape'], skin=who['skin'], clothes=who['clothes'], hair=who['hair'])
        leaving(s)
        mats = {k: mat for k in list(who['clothes']) + ['hair', 'eyebrows', 'eyelashes', 'eyes', 'skin']}
        objs = s.make('soul', at=at, turn=turn, mats=mats, sub=1, lean=Matrix.Rotation(lean, 4, 'X'), skip=('eyelashes', 'eyebrows'))
        for o in objs.values():
            o.visible_shadow = False
    # Threads of each soul still drawn out of its body, and wisps of it in the air.
    for (x0, x1, z0, z1, mat, seed) in ((-gap, 0.55, 1.45, 1.75, gold, 1), (gap, -0.55, 1.38, 1.5, cyan, 2)):
        path = [(x0, 0, z0), ((x0 + x1) / 2, rng.normal(0, 0.05), max(z0, z1) + 0.35), (x1, 0, z1)]
        o = L.tube('thread', path, lambda u: 0.05 * math.sin(math.pi * u) ** 0.6 + 0.01, mat, sides=16, rings=120)
        o.visible_shadow = False
    L.unseen(kit.lamp((-0.3, -0.3, 1.6), None, 120, 0.3, GOLD, 'POINT', name='gold'))
    L.unseen(kit.lamp((0.3, -0.3, 1.45), None, 120, 0.3, CYAN, 'POINT', name='cyan'))
    L.specks(200, (-1.6, -0.8, 0.6), (1.6, 0.8, 2.4), GOLD, 30, seed=3)
    L.specks(200, (-1.6, -0.8, 0.6), (1.6, 0.8, 2.4), CYAN, 30, seed=4, name='speck cyan')

    # The room: dark, a floor that gives the light back a little, haze.
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('concrete_floor_worn_001', 'diff', fp), (0.3, 0.3, 0.32), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('concrete_floor_worn_001', 'rough', fp), 0.6),
             bump=fl.scan('concrete_floor_worn_001', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, 1, 2.2), (12, 10, 4.5), 0.008, (0.7, 0.7, 0.8), 0.5, 0.03, 0.8)
    L.unseen(kit.lamp((-2.6, 2.2, 2.6), (-0.8, 0, 1.4), 260, 0.6, (1.0, 0.7, 0.45), name='rim man', in_air=False))
    L.unseen(kit.lamp((2.6, 2.2, 2.6), (0.8, 0, 1.4), 260, 0.6, (0.5, 0.7, 1.0), name='rim woman', in_air=False))
    L.unseen(kit.lamp((0, 3.5, 2.4), (0, 0, 1.4), 300, 2.0, (0.55, 0.55, 0.8), name='behind', in_air=False))
    kit.lamp((0.5, -3.5, 2.6), (0, 0, 1.3), 30, 2.0, (0.7, 0.72, 0.9), name='front', in_air=False)
    kit.camera((0.1, -3.9, 1.25), (0.0, 0, 1.42), lens=35, fstop=2.8, focus=(0, 0, 1.45))
