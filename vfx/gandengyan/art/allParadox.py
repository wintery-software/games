"""天地大同: the scientist hangs in the air, and every paradox turns round him: the stairs, the triangle, the clock, the card that is two."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.09, saturation=1.0, vignette=0.62, look='AgX - High Contrast')
TIME = (0.40, 0.75, 1.0)
WARM = (1.0, 0.72, 0.40)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(101)
    kit.world(0.025, (0.3, 0.38, 0.6))
    cam = np.array([0.0, -6.2, 1.9])
    to = np.array([0.0, 0.0, 1.75])
    f = (to - cam) / np.linalg.norm(to - cam)
    right = np.cross(f, [0, 0, 1])
    right /= np.linalg.norm(right)
    up = np.cross(right, f)

    # The scientist, floating: arms out, his coat hanging, one knee up, looking up and about him.
    s = L.scientist()
    s.limb('L', (0.5, -0.2, -0.85), (0.6, -0.55, -0.35))
    s.limb('R', (-0.45, -0.15, -0.88), (-0.55, -0.5, -0.45))
    s.spread('L', 0.7), s.spread('R', 0.6)
    s.limb('L', (0.1, -0.3, -0.95), (0.05, 0.65, -0.75), 'leg')
    s.limb('R', (-0.05, 0.12, -1), (-0.03, 0.5, -0.85), 'leg')
    s.look(down=-22, turn=12)
    s.bend(forward=-6)
    L.make_scientist(s, at=(0, 0, 0.75), turn=0.15, size=1.0, sub=2)
    heart = np.array(s.where('spine01'))

    def put(objs, d, local_centre, at, roll=0.0, scale=1.0):
        """An impossible thing, turned so the way it closes up is the way we look; then drawn as from infinitely far."""
        R = Vector(-f).rotation_difference(Vector(d)).inverted().to_matrix().to_4x4()
        R = Matrix.Rotation(roll, 4, Vector(-f)) @ R
        M = Matrix.Translation(at) @ R @ Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector(local_centre))
        for o in objs:
            kit.applied(o)
            o.matrix_world = M @ o.matrix_world
        w0 = float((np.array(at) - cam) @ f)
        L.flattened(objs, cam, to, w0)

    # The stairs, small, at the left.
    st = kit.Mat('stone')
    sp = st.at('Object', 2.0)
    st.stuff(st.mix(1.0, st.scan('large_sandstone_blocks', 'diff', sp), (0.7, 0.7, 0.72), 'MULTIPLY'), 0.85, bump=st.scan('large_sandstone_blocks', 'disp', sp), depth=0.004)
    objs, d, steps = L.penrose_stairs(st.mat, n1=8, n2=4, t=0.5, h=0.1, k=1.5, w=0.9, depth=1.0)
    c = (np.min([x[0] for x in steps], 0) + np.max([x[0] for x in steps], 0)) / 2
    put(objs, d, c, heart + right * -1.85 + up * -0.55 + f * 0.6, roll=0.15, scale=0.24)
    # The triangle, at the right, higher.
    mb = kit.Mat('marble')
    mp = mb.at('Object', 2.0)
    mb.stuff(mb.mix(1.0, mb.scan('marble_01', 'diff', mp), (0.88, 0.88, 0.9), 'MULTIPLY'), 0.25, bump=mb.scan('marble_01', 'disp', mp), depth=0.001, Coat_Weight=0.5, Coat_Roughness=0.05)
    bars, d3 = L.penrose_triangle(mb.mat, L=3.0, s=0.45)
    put(bars, d3, (1.75, 1.75, 1.25), heart + right * 1.7 + up * 0.7 + f * 0.4, roll=-0.25, scale=0.34)

    # The clock, high, a little behind him, its hands going back.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.6
    got = L.model('vintage_pocket_watch')
    face = bpy.data.objects.new('face', None)
    sc.collection.objects.link(face)
    wat = heart + right * 0.15 + up * 1.35 + f * 1.2
    R = Vector(-f + up * 0.25 + right * 0.15).to_track_quat('-Y', 'Z').to_matrix().to_4x4()
    face.matrix_world = Matrix.Translation(wat) @ R @ Matrix.Scale(13.0, 4)
    for g in got:
        g.parent = face
        g.matrix_parent_inverse = Matrix()
        g.matrix_basis = Matrix()
        for k, v in {'second': 0.6, 'minute': 0.12, 'hour': 0.02}.items():
            if k + '_hand' in g.name:
                start = {'second': 3.6, 'minute': 0.05, 'hour': -1.54}[k]
                for fr in (0, 2):
                    g.rotation_euler = (0, start - (fr - 1) * v, 0)
                    g.keyframe_insert('rotation_euler', frame=fr)

    # The card that is two, low at the right.
    ca = heart + right * 1.25 + up * -0.75 + f * -0.3
    toward = Vector(cam - ca).normalized()
    side = toward.cross(Vector((0, 0, 1))).normalized()
    for k, (u, a) in enumerate(((0.0, 1.0), (1.0, 1.0))):
        o = L.card('s1', 0.05, 0, size=1.35)
        L.aim(o, Vector(ca) + side * -0.27 * u + Vector((0, 0, 0.08 * u)), toward, spin=-0.25 + 0.3 * u)
    # 3 = 2, in chalk light, low at the left.
    import os
    hand = bpy.data.fonts.load(os.path.join(__import__('kit').ASSETS, 'fonts', 'Caveat.ttf'), check_existing=True)
    ink = L.glow('chalk light', (0.9, 0.92, 1.0), 6.0)
    eq = heart + right * -1.45 + up * 0.85 + f * 0.8
    t = L.text('3 = 2', 0.32, ink, at=tuple(eq), f=hand)
    t.rotation_mode = 'QUATERNION'
    t.rotation_quaternion = Vector(-f).to_track_quat('Z', 'Y') @ Matrix.Rotation(0.18, 3, 'Z').to_quaternion()

    # The way they go round him: rings of light, faint, tipped every way.
    ringm = kit.Mat('orbit')
    al = ringm.attr('along')
    ringm.stuff((0, 0, 0), 1, emit=TIME, strength=ringm.math('MULTIPLY', ringm.math('POWER', ringm.math('SINE', ringm.math('MULTIPLY', al, math.pi)), 2.0), 9.0))
    for k, (rx, ry, tilt, spin) in enumerate(((2.1, 1.6, 1.25, 0.2), (2.3, 1.7, 1.45, 1.1))):
        pts = []
        a0 = rng.uniform(0, 6.3)
        for j in range(60):
            a = a0 + j / 59 * math.pi * 1.6
            pts.append(Vector((rx * math.cos(a), ry * math.sin(a), 0)))
        M = Matrix.Translation(heart) @ Matrix.Rotation(spin, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
        L.tube('orbit', [tuple(M @ p) for p in pts], lambda u: 0.0045, ringm.mat, sides=8, rings=300)

    # The dark it all hangs in.
    L.haze(tuple(heart + np.array([0, 2, 0])), (16, 12, 10), 0.006, (0.7, 0.75, 0.95), 0.5, 0.03, 0.5)
    L.specks(400, tuple(heart - np.array([4, 2, 3])), tuple(heart + np.array([4, 6, 3])), TIME, 25, size=(0.002, 0.006), seed=7)
    L.unseen(kit.lamp(tuple(heart + np.array([-3.5, -3.0, 4.0])), tuple(heart), 1600, 1.5, (1.0, 0.85, 0.66), name='key'))
    L.unseen(kit.lamp(tuple(heart + np.array([3.5, 3.0, 2.0])), tuple(heart), 900, 1.0, (0.45, 0.62, 1.0), name='rim', in_air=False))
    kit.lamp(tuple(heart + np.array([0, -1.5, -3.0])), tuple(heart), 160, 2.0, (0.45, 0.55, 0.9), name='under', in_air=False)
    kit.camera(tuple(cam), tuple(to), lens=38, fstop=4.0, focus=tuple(heart))
