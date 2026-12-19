"""偶数诅咒: in a graveyard under a blood moon, a dead man has come half up out of his grave; the even numbers burn in the air round him,
and the dead put their hands up out of the ground."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
LO, HI = (0.55, 0.0, 0.0), (1.0, 0.16, 0.04)
CURSE = (1.0, 0.08, 0.03)
EVEN = ('2', '4', '6', '8', '10', 'Q')

CORPSE = {
    'macrodetails/caucasian-male-old': 1.0, 'macrodetails/universal-male-old-minmuscle-minweight': 1.0,
    'macrodetails/proportions/male-old-minmuscle-minweight-uncommonproportions': 0.8,
    'cheek/l-cheek-volume-decr': 1.0, 'cheek/r-cheek-volume-decr': 1.0, 'cheek/l-cheek-inner-decr': 1.0, 'cheek/r-cheek-inner-decr': 1.0,
    'head/head-fat-decr': 1.0, 'eyes/l-eye-push1-in': 1.0, 'eyes/r-eye-push1-in': 1.0, 'neck/neck-scale-horiz-decr': 0.8,
    'expression/units/caucasian/mouth-open': 1.0, 'expression/units/caucasian/mouth-depression-retraction': 0.6,
    'stomach/stomach-pregnant-decr': 1.0,
}


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(24)
    kit.world(0.006, (0.6, 0.25, 0.2))
    dead = L.dead_skin(kit, 'dead')

    # The dead man, up to his waist out of the grave, his arms up and out, his head hung.
    b = kit.Body(CORPSE)
    for side, s in (('L', 1), ('R', -1)):
        b.turn('upperarm01.' + side, (0, 1, 0), -58 * s)
        b.turn('upperarm01.' + side, (1, 0, 0), -18)
        b.turn('lowerarm01.' + side, (0, 1, 0), -22 * s)
        b.turn('wrist.' + side, (1, 0, 0), 30)
    b.turn('neck01', (1, 0, 0), 14)
    b.turn('head', (1, 0, 0), 10)
    b.turn('head', (0, 1, 0), 12)
    posed = b.posed()
    eyes = {k: posed[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')}
    waist = 0.98
    o = b.part('corpse', ['body'], dead, keep=lambda v: v[:, 2] > 0.70, at=posed)
    kit.finer(o, 3)
    at = np.array([0.0, 0.70, -waist + 0.24])
    o.location = at
    for k, e in eyes.items():
        q = b.part(k, [k], L.glow_eye(kit, CURSE, 160.0), at=posed)
        kit.finer(q, 2)
        q.location = at
    for k in ('helper-upper-teeth', 'helper-lower-teeth'):
        t = kit.Mat('teeth')
        t.stuff((0.30, 0.24, 0.15), 0.5)
        q = b.part(k, [k], t.mat, at=posed)
        q.location = at
    print('head', posed[:, 2].max() + at[2])

    # Hands of the dead, up out of the ground round him.
    stands = [((-0.46, -0.42, 0.06), 0.4, 0.08, 0.20, 1.9, 1.1, 31, 'L'), ((0.44, -0.40, 0.06), -0.6, 0.06, -0.20, 1.9, 0.9, 33, 'R'), ((-0.10, -0.12, 0.05), 0.2, -0.15, 0.10, 1.5, 1.3, 35, 'R'),
              ((-0.82, 0.25, 0), 0.9, 0.15, 0.12, 1.25, 1.0, 37, 'R'), ((0.80, 0.30, 0), -0.9, 0.12, -0.14, 1.25, 1.2, 39, 'L'), ((0.30, 0.20, 0), -0.3, 0.18, -0.06, 1.05, 0.8, 41, 'L')]
    for st in stands:
        L.dead_hand(kit, dead, *st)

    # The ground: black mud, heaved up where they come out, and his grave broken open.
    holes = [(s[0][0], s[0][1], 0.095, 0.085) for s in stands] + [(at[0], at[1], 0.30, 0.16)]

    def height(p):
        z = 0.10 * (kit.fbm(p * 1.3, 7, 5) - 0.5) + 0.05 * (kit.fbm(p * 7, 11, 5) - 0.5)
        for x, y, r, h in holes:
            d = np.hypot(p[:, 0] - x, (p[:, 1] - y) * (1.0 if r < 0.2 else 1.4))
            lump = kit.fbm(p * 16 + x, 4, 4)
            z += h * np.exp(-(((d - r) / (r * 0.8)) ** 2)) * (0.35 + 1.3 * lump) - 0.5 * h * np.exp(-((d / (r * 0.6)) ** 2))
        return z
    L.grid(kit, 'ground', (-2.8, 2.8), (-1.5, 6.0), 700, height, L.mud(kit), finer=1)

    # Gravestones behind him in the fog, leaning.
    stone = kit.scanned('gravestone', 'rock_face_03', 1.6, dark=0.45, tint=(0.9, 0.9, 0.95), depth=0.01, rough=0.9)
    for x, y, w, h, lean, turn in ((-1.05, 1.9, 0.42, 0.75, 0.10, 0.25), (1.15, 2.2, 0.38, 0.85, -0.14, -0.2), (-0.35, 3.0, 0.36, 0.6, 0.18, 0.1), (0.55, 3.4, 0.40, 0.7, -0.06, -0.1), (-1.8, 3.6, 0.45, 0.9, 0.05, 0.3), (1.9, 3.9, 0.4, 0.8, -0.2, -0.3)):
        prof = [(-w / 2, -0.2), (w / 2, -0.2)] + [(w / 2 * math.cos(t), h - w / 2 + w / 2 * math.sin(t)) for t in np.linspace(0, math.pi, 16)]
        n = len(prof)
        vs = [(px, -0.05, pz) for px, pz in prof] + [(px, 0.05, pz) for px, pz in prof]
        fs = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        g = kit.mesh('gravestone', vs, fs, stone, smooth=False)
        bv = g.modifiers.new('edge', 'BEVEL')
        bv.width, bv.segments = 0.012, 3
        g.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(lean, 4, 'Y')

    # The numbers: iron burning red, round him.
    fire = L.burning(kit, LO, HI, glow=8.0)
    fnt = L.font()
    spots = [(-0.80, 0.55, 0.72, 0.36), (-0.74, 0.70, 1.22, 0.36), (-0.33, 0.85, 1.62, 0.34), (0.33, 0.85, 1.62, 0.34), (0.74, 0.70, 1.22, 0.36), (0.80, 0.55, 0.72, 0.38)]
    for ch, (nx, ny, nz, size) in zip(EVEN, spots):
        L.text(ch, (nx, ny, nz), (math.pi / 2 - 0.05, rng.uniform(-0.1, 0.1), -nx * 0.35 + rng.uniform(-0.08, 0.08)), size * (0.82 if ch == '10' else 1.0), fire, fnt=fnt)
        kit.lamp((nx, ny - 0.16, nz), None, 4.0, 0.10, CURSE, 'POINT', name='number ' + ch)
        L.flame(kit, (nx, ny, nz), size, (0.5, 0.02, 0.0), (1.0, 0.22, 0.04), strength=7.0)

    # The blood moon, low behind, through the fog.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=0.75, location=(0.9, 14.0, 5.0))
    moon = bpy.context.object
    mm = kit.Mat('moon')
    mm.stuff((0, 0, 0), 1.0, emit=mm.mix(mm.ramp(mm.noise(mm.at(), 3, 8, 0.6), 0.4, 0.65), (0.9, 0.10, 0.04), (0.55, 0.05, 0.02)), strength=2.2)
    moon.data.materials.append(mm.mat)
    L.mist(kit, (0, 3.0, 1.6), (6.0, 9.0, 3.4), (0.70, 0.64, 0.66), low=0.6, thick=0.6, base=0.005, high=0.03, size=1.7, forward=0.55)
    L.motes(kit, rng, 220, ((-1.2, 1.2), (-0.6, 1.8), (0.2, 2.6)), (1.0, 0.22, 0.05), power=60)

    kit.lamp((0.4, 6.0, 3.0), (0, 0.8, 1.0), 260, 1.2, (1.0, 0.14, 0.07), name='moon light')
    kit.lamp((-2.0, -1.6, 1.7), (0, 0.4, 0.9), 90, 0.7, (0.45, 0.58, 0.95), name='front', in_air=False)
    kit.lamp((0.0, -0.2, 0.5), (0, 0.85, 1.4), 18, 0.3, CURSE, name='under', in_air=False)
    kit.camera((0.05, -1.75, 0.72), (0.0, 0.6, 1.02), lens=35, fstop=2.4, focus=(0.0, 0.7, 1.3))
    L.unseen_lamps()
