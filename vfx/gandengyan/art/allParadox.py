"""天地大同: every paradox together over one desk at night, under one lamp: hanging in the air over it the stairs that climb
back to their foot and the triangle that cannot be; on it a watch whose hands go back, the card that is two, and 3 = 2 on a slate."""
import math
import os

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.06, saturation=0.95, vignette=0.65, look='AgX - High Contrast')
WARM = (1.0, 0.74, 0.46)
TOP = 0.75


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(101)
    kit.world(0.004, (0.3, 0.38, 0.6))
    cam = np.array([0.05, -1.25, 1.12])
    to = np.array([0.0, 0.08, 0.9])
    f = (to - cam) / np.linalg.norm(to - cam)

    def put(objs, d, local_centre, at, roll=0.0, scale=1.0):
        """An impossible thing, turned so the way it closes up is the way we look; then drawn as from infinitely far."""
        R = Vector(-f).rotation_difference(Vector(d)).inverted().to_matrix().to_4x4()
        # Turned about the line of sight so that its own up is drawn up, then by `roll` more.
        n = Vector(-f).normalized()
        own = (R @ Vector((0, 0, 1, 0))).to_3d()
        own, want = own - n * own.dot(n), Vector((0, 0, 1)) - n * n.z
        spin = math.atan2(own.cross(want).dot(n), own.dot(want))
        R = Matrix.Rotation(spin + roll, 4, n) @ R
        M = Matrix.Translation(at) @ R @ Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector(local_centre))
        for o in objs:
            kit.applied(o)
            o.matrix_world = M @ o.matrix_world
        w0 = float((np.array(at) - cam) @ f)
        L.flattened(objs, cam, to, w0)

    # The desk: old dark wood.
    wood = kit.Mat('desk')
    wp = wood.at('Object', 2.5)
    wood.stuff(wood.mix(1.0, wood.scan('dark_wood', 'diff', wp), (0.55, 0.5, 0.48), 'MULTIPLY'), wood.math('MULTIPLY', wood.scan('dark_wood', 'rough', wp), 0.7), bump=wood.scan('dark_wood', 'disp', wp), depth=0.002,
               Coat_Weight=0.4, Coat_Roughness=0.2)
    L.cuboid('desk', (-1.6, -0.6, TOP - 0.05), (1.6, 1.2, TOP), wood.mat, bevel=0.004)

    # The stairs, a small model in stone, at the back at the left.
    st = kit.Mat('stone')
    sp = st.at('Object', 8.0)
    st.stuff(st.mix(1.0, st.scan('large_sandstone_blocks', 'diff', sp), (0.75, 0.73, 0.7), 'MULTIPLY'), 0.85, bump=st.scan('large_sandstone_blocks', 'disp', sp), depth=0.001)
    objs, d, steps = L.penrose_stairs(st.mat, n1=8, n2=4, t=0.5, h=0.1, k=1.5, w=0.9, depth=1.0)
    c = (np.min([x[0] for x in steps], 0) + np.max([x[0] for x in steps], 0)) / 2
    put(objs, d, c, np.array([-0.3, 0.3, TOP + 0.24]), roll=0.1, scale=0.07)
    # The triangle, in marble, at the right.
    mb = kit.Mat('marble')
    mp = mb.at('Object', 6.0)
    mb.stuff(mb.mix(1.0, mb.scan('marble_01', 'diff', mp), (0.88, 0.88, 0.9), 'MULTIPLY'), 0.2, bump=mb.scan('marble_01', 'disp', mp), depth=0.0005, Coat_Weight=0.5, Coat_Roughness=0.05)
    bars, d3 = L.penrose_triangle(mb.mat, L=3.0, s=0.45)
    put(bars, d3, (1.75, 1.75, 1.25), np.array([0.29, 0.14, TOP + 0.26]), roll=-0.1, scale=0.075)

    # The slate at the back, leant on the wall of books, 3 = 2 on it in chalk.
    chalk = L.chalk_mat()
    slate = bpy.data.objects.new('slate', None)
    bpy.context.scene.collection.objects.link(slate)
    sw, sh = 0.34, 0.24
    board = L.cuboid('slate', (-sw / 2, -0.004, 0), (sw / 2, 0.004, sh), None)
    board.data.materials.append(L.blackboard_mat())
    rim = [L.cuboid('slate frame', lo, hi, wood.mat, bevel=0.002) for lo, hi in (
        ((-sw / 2 - 0.018, -0.008, -0.018), (sw / 2 + 0.018, 0.008, 0)), ((-sw / 2 - 0.018, -0.008, sh), (sw / 2 + 0.018, 0.008, sh + 0.018)),
        ((-sw / 2 - 0.018, -0.008, 0), (-sw / 2, 0.008, sh)), ((sw / 2, -0.008, 0), (sw / 2 + 0.018, 0.008, sh)))]
    hand = bpy.data.fonts.load(os.path.join(__import__('kit').ASSETS, 'fonts', 'Caveat.ttf'), check_existing=True)
    eq = L.text('3 = 2', 0.1, chalk, at=(0, -0.0045, sh / 2), rot=(math.pi / 2, 0, 0), f=hand)
    for o in [board, eq] + rim:
        o.parent = slate
    slate.matrix_world = Matrix.Translation((0.02, 0.52, TOP + 0.018)) @ Matrix.Rotation(0.12, 4, 'Z') @ Matrix.Rotation(-0.25, 4, 'X')

    # The watch, open, face up in front, its hands going back.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.6
    got = L.model('vintage_pocket_watch')
    face = bpy.data.objects.new('face', None)
    sc.collection.objects.link(face)
    R = Vector((0.1, -0.35, 1)).to_track_quat('-Y', 'Z').to_matrix().to_4x4()
    face.matrix_world = Matrix.Translation((-0.16, -0.12, TOP + 0.012)) @ R @ Matrix.Rotation(0.4, 4, 'Y') @ Matrix.Scale(2.2, 4)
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

    # The card that is two: the one ace, lying twice, the one over the other.
    for k, (dx, dy, rz) in enumerate(((0.12, -0.14, 0.3), (0.165, -0.12, 0.05))):
        o = L.card('s1', 0.0, 0.0, size=0.48)
        o.location = (dx, dy, TOP + 0.0006 + k * 0.0009)
        o.rotation_euler = (0, 0, rz)

    # The room: books on a shelf behind, out of focus; one warm lamp from the left above the desk, the moon cold behind.
    paper = kit.Mat('books')
    pp = paper.at('Object', 1.0)
    paper.stuff(paper.ramp(paper.noise(pp, 3, 2), 0.3, 0.7, 0.04, 0.16), 0.7)
    spines = [((0.35, 0.12, 0.08), (0.12, 0.2, 0.1), (0.25, 0.18, 0.1), (0.1, 0.12, 0.18), (0.3, 0.25, 0.12))[i % 5] for i in range(5)]
    for row, z0 in enumerate((TOP, TOP + 0.42, TOP + 0.84)):
        x = -1.5
        L.cuboid('shelf', (-1.6, 0.85, z0 - 0.02), (1.6, 1.15, z0), wood.mat)
        while x < 1.5:
            w = rng.uniform(0.025, 0.06)
            hgt = rng.uniform(0.24, 0.36)
            m = kit.Mat('spine')
            m.stuff(tuple(np.array(spines[int(rng.integers(5))]) * rng.uniform(0.5, 1.0)), rng.uniform(0.4, 0.8))
            L.cuboid('book', (x, 0.88 + rng.uniform(0, 0.03), z0), (x + w, 1.12, z0 + hgt), m.mat, bevel=0.003)
            x += w + rng.uniform(0.0, 0.006)
    lamp = kit.lamp((-0.7, -0.15, TOP + 0.75), (0.0, 0.1, TOP), 160, 0.08, WARM, 'SPOT', name='lamp')
    lamp.data.spot_size, lamp.data.spot_blend = 1.3, 0.8
    L.unseen(lamp)
    L.unseen(kit.lamp((1.6, 1.8, 2.2), (0.1, 0.2, TOP + 0.1), 120, 0.6, (0.45, 0.6, 1.0), name='moon', in_air=False))
    L.haze((0, 0.3, 1.2), (4, 4, 1.6), 0.02, (0.85, 0.82, 0.78), 0.55, 0.3, 0.6)
    kit.camera(tuple(cam), tuple(to), lens=42, fstop=2.0, focus=(0.0, 0.0, TOP + 0.08))
