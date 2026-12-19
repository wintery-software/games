"""偶数诅咒: in a graveyard under a blood moon, a grave dug open and empty; out of its dark a chain comes up over the edge,
wound round a card it is dragging down, and the even numbers burn over it."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
LO, HI = (0.55, 0.0, 0.0), (1.0, 0.16, 0.04)
CURSE = (1.0, 0.08, 0.03)
EVEN = ('2', '4', '6', '8', '10', 'Q')
PIT = (0.0, 0.95, 0.30, 0.62)

def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(24)
    kit.world(0.006, (0.6, 0.25, 0.2))

    # The grave, broken open and empty; out of it a chain of old iron comes up and holds a card in the air over it.
    at = np.array([0.0, 0.70, 0.0])
    fe = L.iron(kit, rust=0.7)
    card_at = np.array([0.04, PIT[1] - PIT[3] - 0.10, 0.03])
    path = [(0.02, 0.85, -0.75), (0.06, 0.55, -0.35), (0.05, card_at[1] + 0.13, -0.01), card_at + [0.02, 0.01, 0.012], card_at + [0.0, -0.05, 0.012], card_at + [-0.04, -0.02, -0.004]]
    pts = []
    for k in range(len(path) - 1):
        for u in np.linspace(0, 1, 12, endpoint=False):
            pts.append(np.array(path[k]) * (1 - u) + np.array(path[k + 1]) * u)
    pts.append(np.array(path[-1]))
    L.chain(kit, pts, fe, 0.065, 0.042, 0.0075, seed=3)
    c = L.card(kit, 'h8', size=(0.063 * 3.2, 0.088 * 3.2))
    c.matrix_world = Matrix.Translation(Vector(card_at)) @ Matrix.Rotation(0.4, 4, 'Z') @ Matrix.Rotation(-0.08, 4, 'X')
    kit.lamp(tuple(card_at + [0.0, -0.35, 0.4]), tuple(card_at), 2.0, 0.2, (1.0, 0.45, 0.35), 'SPOT', name='on the card')

    # The ground: black mud, the grave broken open.
    holes = []

    def height(p):
        z = 0.10 * (kit.fbm(p * 1.3, 7, 5) - 0.5) + 0.05 * (kit.fbm(p * 7, 11, 5) - 0.5)
        for x, y, r, h in holes:
            d = np.hypot(p[:, 0] - x, (p[:, 1] - y) * (1.0 if r < 0.2 else 1.4))
            lump = kit.fbm(p * 16 + x, 4, 4)
            z += h * np.exp(-(((d - r) / (r * 0.8)) ** 2)) * (0.35 + 1.3 * lump) - 0.5 * h * np.exp(-((d / (r * 0.6)) ** 2))
        # (the pit: dug square, deep, its sides crumbling)
        box = np.maximum(np.abs(p[:, 0] - PIT[0]) / PIT[2], np.abs(p[:, 1] - PIT[1]) / PIT[3]) * (1 + 0.08 * (kit.fbm(p * 9, 5, 4) - 0.5))
        z -= 0.85 * np.exp(-box ** 10)
        return z
    L.grid(kit, 'ground', (-2.8, 2.8), (-1.5, 6.0), 700, height, L.mud(kit), finer=1)

    # Gravestones behind it in the fog, leaning.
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

    # The numbers: iron burning red, round the card.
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
    kit.camera((0.3, -1.05, 0.62), (0.0, 0.8, 0.62), lens=26, fstop=2.4, focus=tuple(card_at))
    L.unseen_lamps()
