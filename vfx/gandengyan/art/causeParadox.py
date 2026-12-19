"""因果悖论: an impossible triangle hangs in the dark; in it a clock, whose hands run back round and into the triangle. The scientist looks up at it."""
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
    L.flattened(bars, cam, to, D)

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

    # The hands' light, running back (the other way round) and out into the triangle's three corners.
    glow = kit.Mat('time')
    al = glow.attr('along')
    glow.stuff((0, 0, 0), 1, emit=TIME, strength=glow.math('MULTIPLY', glow.math('SUBTRACT', 1.0, glow.math('MULTIPLY', al, 0.6)), 14.0))
    W = watch_at + d * 0.25
    rr = 0.0335 * S
    corners = [rot(o + np.array([Lb - sb, sb, sb])), rot(o + np.array([Lb - sb, Lb - sb, sb])), rot(o + np.array([sb, sb, sb]))]
    for i, c in enumerate(corners):
        cp, _ = L.flat_point(c, cam, to, D)
        target = cp + d * ((W - cp) @ d) * 0.0
        # a curve from the rim, back round the face, then out to the corner
        a0 = math.atan2((cp - W) @ up, (cp - W) @ right)
        pts = []
        for j in range(18):
            a = a0 - math.radians(150) + math.radians(150) * j / 17
            pts.append(W + (right * math.cos(a) + up * math.sin(a)) * rr * (0.75 + 0.35 * j / 17))
        pts += [W + (cp - W) * 0.5 + d * 0.3, cp + d * 0.6]
        L.tube('time', pts, lambda u: 0.012 + 0.010 * u, glow.mat, sides=12, rings=220)
        L.unseen(kit.lamp(tuple(cp + d * 0.8), None, 30, 0.1, TIME, 'POINT', name='corner'))
    L.unseen(kit.lamp(tuple(W + d * 0.5), None, 60, 0.2, TIME, 'POINT', name='clock'))

    # The scientist, low at the right, looking up at it, his back to us.
    s = L.scientist()
    s.limb('L', (0.15, 0.05, -1), (0.1, -0.3, -1))
    s.limb('R', (-0.15, 0.05, -1), (-0.1, -0.3, -1))
    s.look(down=-30, turn=-15)
    floor_z = 0.3
    feet = centre + right * 1.55 - up * 1.55
    feet = feet + d * ((floor_z - feet[2]) / d[2])
    L.make_scientist(s, at=tuple(feet), turn=math.atan2(f[0], -f[1]) - 0.35, size=0.5, sub=1)
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('slate_floor', 'diff', fp), (0.2, 0.2, 0.22), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('slate_floor', 'rough', fp), 0.5), bump=fl.scan('slate_floor', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, feet[2]))
    bpy.context.object.data.materials.append(fl.mat)
    print('feet', feet)

    L.haze(tuple(centre), (40, 40, 20), 0.004, (0.75, 0.78, 0.9), 0.5, 0.02, 0.3)
    L.specks(200, tuple(centre - 4), tuple(centre + 4), TIME, 30, size=(0.004, 0.012), seed=2)
    # Its three faces three values: the tops lit warm from above, the +y faces half, the +x faces in cool shade.
    kit.lamp(tuple(centre + np.array([-3, 4, 10])), tuple(centre), 1900, 2.0, (1.0, 0.86, 0.7), name='key')
    kit.lamp(tuple(centre + np.array([6, -2, -1])), tuple(centre), 500, 3.0, (0.45, 0.6, 1.0), name='rim')
    lens = 36 * D / 5.3
    kit.camera(tuple(cam), tuple(to), lens=lens, fstop=0)
