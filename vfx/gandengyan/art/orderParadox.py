"""大小悖论: stairs of stone that climb all the way round and come back to their own foot; the scientist goes up them."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.06, saturation=0.95, vignette=0.6, look='AgX - High Contrast')


def build(bpy, kit):
    from mathutils import Matrix, Vector
    kit.world(0.12, (0.36, 0.42, 0.55))
    st = kit.Mat('stone')
    sp = st.at('Object', 0.7)
    # each block its own stone: a little lighter or darker, warmer or greyer
    rnd = st.new('ShaderNodeObjectInfo').outputs['Random']
    tone = st.mix(rnd, (0.5, 0.5, 0.52), (0.78, 0.74, 0.7))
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

    # The scientist, on the first flight, going up.
    s = L.scientist()
    s.limb('L', (0.12, -0.35, -1), (0.1, -0.6, -0.8))
    s.limb('R', (-0.12, 0.35, -1), (-0.08, 0.2, -1))
    s.limb('L', (0.05, -0.45, -1), (0.03, 0.15, -1), 'leg')
    s.limb('R', (-0.05, 0.15, -1), (-0.03, 0.35, -1), 'leg')
    s.look(down=10)
    at, way = steps[5]
    p, scale = L.flat_point(at, cam, to, D)
    # (Facing the way the flight goes.)
    L.make_scientist(s, at=tuple(p), turn=math.atan2(way[1], way[0]) + math.pi / 2, size=scale * 0.85, sub=1)

    # Below it, nothing: a deep haze, lit from far under.
    L.haze(tuple(centre + np.array([0, 0, -3])), (30, 30, 8), 0.02, (0.6, 0.65, 0.8), 0.5, 0.06, 0.4)
    L.haze(tuple(centre + np.array([0, 0, 4])), (30, 30, 6), 0.003, (0.8, 0.8, 0.85), 0.5)
    # A low warm sun from the side: the walls that face it bright, the others in shade, every riser a line of light or dark.
    kit.lamp(tuple(centre + np.array([16, -6, 11])), tuple(centre), 9000, 1.5, (1.0, 0.8, 0.58), name='key')
    kit.lamp(tuple(centre + np.array([-4, 12, 6])), tuple(centre), 1400, 4.0, (0.5, 0.62, 1.0), name='rim')
    kit.lamp(tuple(centre + np.array([0, 0, -8])), tuple(centre), 900, 6.0, (0.4, 0.5, 0.9), name='under')
    lens = 36 * D / 8.0
    kit.camera(tuple(cam), tuple(to), lens=lens, fstop=0, shift=(-0.12, -0.15))
