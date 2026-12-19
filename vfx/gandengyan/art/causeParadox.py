"""因果悖论: an impossible triangle of marble hangs on wires in a dark gallery under one spotlight; in it a watch hangs on its
chain, its hands running back."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.09, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
TIME = (0.35, 0.78, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(81)
    kit.world(0.01, (0.35, 0.42, 0.6))
    Lb, sb = 3.2, 0.46
    o = np.array([0.0, 0.0, 1.6])
    mb = kit.Mat('marble')
    mp = mb.at('Object', 0.6)
    mb.stuff(mb.mix(0.55, mb.scan('marble_01', 'diff', mp), (0.8, 0.8, 0.82)), mb.math('MULTIPLY', mb.scan('marble_01', 'rough', mp), 0.6), bump=mb.scan('marble_01', 'disp', mp), depth=0.002,
             Subsurface_Weight=0.15, Subsurface_Scale=0.02, Coat_Weight=0.4, Coat_Roughness=0.08)
    bars, d = L.penrose_triangle(mb.mat, origin=o, L=Lb, s=sb)
    # Where it is seen to be: the middle of its three seen corners.
    mid = o + np.array([2 * Lb / 3, Lb / 3, sb / 2])
    # Turned about the line of sight, a corner up (a turn about d is no change to how it closes).
    Rt = Matrix.Translation(Vector(mid)) @ Matrix.Rotation(-math.pi / 2, 4, Vector(d)) @ Matrix.Translation(-Vector(mid))
    for b in bars:
        b.matrix_world = Rt @ b.matrix_world
    rot = lambda p: np.array(Rt @ Vector(p))
    f = -d
    right = np.cross(f, [0, 0, 1])
    right /= np.linalg.norm(right)
    up = np.cross(right, f)
    centre = mid - up * 0.3
    D = 60.0
    cam = centre + d * D
    to = centre
    # It hangs in a gallery, from wires up into the dark: two from its top corner, a little apart.
    steel = kit.Mat('wire')
    steel.stuff((0.6, 0.6, 0.62), 0.25, Metallic=1.0)
    pts = np.array([b.matrix_world @ Vector(c) for b in bars for c in b.bound_box])
    top = pts[np.argmax(pts @ up)]
    wires = []
    for dx in (-0.25, 0.25):
        w0 = np.array(top) + right * dx
        wires.append(L.tube('wire', [tuple(w0), tuple(w0 + np.array([0, 0, 6.0]))], lambda u: 0.006, steel.mat, sides=8, rings=4))
    L.flattened(bars + wires, cam, to, D)

    # The clock, in the middle, facing out at us.
    watch_at = mid + d * 3.0
    sc = bpy.context.scene
    got = L.model('vintage_pocket_watch')
    face = bpy.data.objects.new('face', None)
    sc.collection.objects.link(face)
    R = Vector(-f).to_track_quat('-Y', 'Z').to_matrix().to_4x4()
    S = 9.5
    face.matrix_world = Matrix.Translation(watch_at) @ R @ Matrix.Scale(S, 4)
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.6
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
    sc.frame_set(1)

    # A second, small spot on the watch, from before it; the watch's chain, up into the dark.
    W = watch_at + d * 0.25
    L.unseen(kit.lamp(tuple(W + d * 0.6 + up * 0.3), tuple(W), 25, 0.05, (1.0, 0.88, 0.72), 'SPOT', name='on the watch')).data.spot_size = 0.6
    L.tube('chain', [tuple(watch_at + up * 0.0335 * S * 1.15), tuple(watch_at + np.array([0, 0, 8.0]))], lambda u: 0.004, steel.mat, sides=8, rings=4)
    feet = centre + right * 1.55 - up * 1.55
    feet = feet + d * ((0.3 - feet[2]) / d[2])
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('slate_floor', 'diff', fp), (0.2, 0.2, 0.22), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('slate_floor', 'rough', fp), 0.5), bump=fl.scan('slate_floor', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, feet[2]))
    bpy.context.object.data.materials.append(fl.mat)

    L.haze(tuple(centre), (40, 40, 20), 0.004, (0.85, 0.82, 0.78), 0.6, 0.05, 1.0)
    # Its three faces three values: the tops lit warm from above, the +y faces half, the +x faces in cool shade.
    spot = kit.lamp(tuple(centre + np.array([-1.5, -1.0, 9])), tuple(centre), 9000, 0.1, (1.0, 0.84, 0.66), 'SPOT', name='key')
    spot.data.spot_size, spot.data.spot_blend = 0.55, 0.4
    kit.lamp(tuple(centre + np.array([6, -2, -1])), tuple(centre), 500, 3.0, (0.45, 0.6, 1.0), name='rim')
    lens = 36 * D / 5.3
    kit.camera(tuple(cam), tuple(to), lens=lens, fstop=0)
