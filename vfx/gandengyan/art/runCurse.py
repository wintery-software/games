"""连号诅咒: a run of playing cards, ten to ace, held fanned and bound one to the next in chains, a padlock on them."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.07, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
RUN = ('s10', 's11', 's12', 's13', 's1')
CURSE = (1.0, 0.10, 0.03)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(3)
    kit.world(0.01, (0.4, 0.5, 0.8))
    w, h = L.CARD

    # The fan: five cards, each a little behind the last, turned about a point below them.
    pivot = np.array([0.0, 0.0, 0.0])
    spread = np.radians([-32, -16, 0, 16, 32])
    cards = []
    for i, (face, a) in enumerate(zip(RUN, spread)):
        o = L.card(kit, face, bend=0.0, cup=0.0, shape=lambda u, v, co, i=i: co + np.stack([0 * u, 0 * u, 0.0012 * np.sin(u * math.pi)], 1))
        o.matrix_world = Matrix.Translation((0, -0.003 * i, -0.012)) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, 0, 0.086)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        o.data.materials[0] = L.charred(kit, face, CURSE, 0.06, seed=i * 3.1, glow=5.0)
        o.data.materials[1] = L.charred(kit, "back", CURSE, 0.06, seed=i * 3.1, glow=5.0)
        cards.append(o)
    # The chains: twice round the fan, crossed, and down to the ground on both sides.
    fe = L.iron(kit, 0.55, 30.0, 'chain iron', dark=0.7)
    data = L.link_mesh(kit, 0.016, 0.011, 0.0019, fe)

    def loop(z, tilt, rx, ry, n=80, start=0.0):
        t = np.linspace(start, start + 2 * math.pi, n)
        x, y = rx * np.sin(t), -ry * np.cos(t)
        return np.stack([x * math.cos(tilt), y + 0.004, z + x * math.sin(tilt)], 1)
    L.chain(kit, loop(0.040, 0.10, 0.084, 0.017), fe, 0.016, 0.011, 0.0019, data=data, seed=1)
    L.chain(kit, loop(0.056, 0.08, 0.092, 0.021), fe, 0.016, 0.011, 0.0019, data=data, seed=2)
    # (And out to both sides, taut, to what holds them.)
    for s, z0, z1 in ((-1, 0.032, 0.13), (1, 0.049, -0.02), (-1, 0.049, -0.05), (1, 0.063, 0.16)):
        path = [(s * (0.088 + 0.6 * u), 0.006 + 0.25 * u, z0 + (z1 - z0) * u - 0.012 * math.sin(math.pi * u)) for u in np.linspace(0, 1, 40)]
        L.chain(kit, path, fe, 0.016, 0.011, 0.0019, data=data, seed=int(abs(10 + s + z1 * 100)))
    # The padlock, where the two loops cross in front.
    lk = L.iron(kit, 0.35, 14.0, 'lock iron', dark=0.55)
    L.padlock(kit, (0.006, -0.028, 0.012), 0.036, lk, glow=CURSE, turn=(0.10, 0.0, -0.08))

    # Below: black water, still; smoke over it.
    wm = kit.Mat('water')
    wm.stuff((0.004, 0.004, 0.005), 0.04, bump=wm.noise(wm.at(), 6, 3), depth=0.002)
    L.grid(kit, 'water', (-3, 3), (-2, 5), 60, lambda p: -0.26 + 0 * p[:, 0], wm.mat, finer=0)
    L.mist(kit, (0, 1.0, 0.0), (4.0, 5.0, 1.4), (0.75, 0.72, 0.72), low=0.35, thick=0.6, base=0.02, high=0.14, size=3.0, forward=0.55, floor=-0.26)
    L.motes(kit, rng, 120, ((-0.5, 0.5), (-0.2, 1.0), (-0.2, 0.5)), (1.0, 0.25, 0.05), power=40, size=(0.0006, 0.0018))

    # A hard light from above, a red one behind, a cold one from the left.
    kit.lamp((0.08, -0.25, 0.75), (0, 0, 0.09), 9, 0.08, (1.0, 0.92, 0.85), 'SPOT', name='above').data.spot_size = math.radians(22)
    kit.lamp((0.0, 0.9, 0.35), (0, 0, 0.1), 5, 0.4, CURSE, name='behind')
    kit.lamp((-0.8, -0.4, 0.3), (0, 0, 0.1), 6, 0.5, (0.5, 0.65, 1.0), name='cold', in_air=False)
    kit.camera((0.0, -0.46, 0.13), (0.0, 0.0, 0.066), lens=50, fstop=3.2, focus=(0.0, -0.01, 0.07))
