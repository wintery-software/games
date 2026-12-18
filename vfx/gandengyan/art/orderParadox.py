"""大小悖论: stairs of stone that climb all the way round and come back to their own foot; a card stands on every other step,
in their order from the 3 up to the 2, and the 3 again at the 2's heels."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.06, saturation=0.95, vignette=0.6, look='AgX - High Contrast')


def build(bpy, kit):
    from mathutils import Matrix, Vector
    kit.world(0.18, (0.55, 0.5, 0.52))
    st = kit.Mat('stone')
    sp = st.at('Object', 0.7)
    # each block its own stone: a little lighter or darker, warmer or greyer
    rnd = st.new('ShaderNodeObjectInfo').outputs['Random']
    tone = st.mix(rnd, (0.8, 0.78, 0.76), (1.0, 0.95, 0.88))
    st.stuff(st.mix(1.0, st.scan('large_sandstone_blocks', 'diff', sp), tone, 'MULTIPLY'), st.math('MULTIPLY', st.scan('large_sandstone_blocks', 'rough', sp), 0.95),
             bump=st.scan('large_sandstone_blocks', 'disp', sp), depth=0.01)
    objs, d, steps = L.penrose_stairs(st.mat, origin=(0, 0, 0), n1=10, n2=3, t=0.42, h=0.16, k=1.5, w=0.95, depth=0.8, gap=0.03)
    lo = np.min([s[0] for s in steps], 0)
    hi = np.max([s[0] for s in steps], 0)
    centre = (lo + hi) / 2
    D = 60.0
    cam = centre + d * D
    to = centre
    L.flattened(objs, cam, to, D)

    # On the steps, the cards in their order, each a step higher than the last, from the 3 up to the 2, and on round: the 3
    # again at the foot of the 2, where the climb began.
    order = ['3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '1', '2']
    suits = 'shdc'
    n = len(steps)
    up = np.array([0, 0, 1.0])
    for k in range(n):
        if k % 2:
            continue
        at, way = steps[k]
        rank = order[(k // 2) % 13]
        size = 2.0
        hgt = 0.251 * size
        p, scale = L.flat_point(np.array(at) + up * hgt * 0.5 + np.append(way, 0.0) * 0.05, cam, to, D)
        c = L.card(suits[(k // 2) % 4] + rank, 0.02, 0.0, size=size * scale)
        face = np.array([d[0], d[1], 0.35])
        L.aim(c, Vector(p), Vector(face).normalized(), spin=0.0)

    # Below it, nothing: a deep haze, lit from far under.
    L.haze(tuple(centre + np.array([0, 0, -4])), (40, 40, 6), 0.05, (0.9, 0.82, 0.78), 0.5, 0.6, 3.0)
    L.haze(tuple(centre + np.array([0, 0, 4])), (30, 30, 6), 0.003, (0.8, 0.8, 0.85), 0.5)
    # A low warm sun from the side: the walls that face it bright, the others in shade, every riser a line of light or dark.
    kit.lamp(tuple(centre + np.array([16, -6, 11])), tuple(centre), 9000, 1.5, (1.0, 0.8, 0.58), name='key')
    kit.lamp(tuple(centre + np.array([-4, 12, 6])), tuple(centre), 1400, 4.0, (0.5, 0.62, 1.0), name='rim')
    kit.lamp(tuple(centre + np.array([0, 0, -8])), tuple(centre), 500, 6.0, (0.8, 0.6, 0.5), name='under')
    lens = 36 * D / 8.0
    kit.camera(tuple(cam), tuple(to), lens=lens, fstop=0, shift=(-0.12, -0.15))
