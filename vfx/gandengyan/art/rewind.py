"""时光倒流: a great clock in the dark, its hands and an arrow of light running backwards round it."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
LIGHT = (0.35, 0.75, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(3)
    kit.world(0.01, (0.3, 0.45, 0.8))
    S = 34.0
    tilt = Matrix.Rotation(0.32, 4, 'Z') @ Matrix.Rotation(-0.12, 4, 'X')
    centre = Vector((0, 0, 0.12))
    got = L.model('vintage_pocket_watch')
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.6
    base = Matrix.Translation(centre) @ tilt @ Matrix.Scale(S, 4)
    face = bpy.data.objects.new('face', None)
    sc.collection.objects.link(face)
    face.matrix_world = base
    for o in got:
        o.parent = face
        o.matrix_parent_inverse = Matrix()
        o.matrix_basis = Matrix()
        for k, v in {'second': 0.6, 'minute': 0.12, 'hour': 0.02}.items():
            if k + '_hand' in o.name:
                start = {'second': 3.6, 'minute': 0.05, 'hour': -1.54}[k]
                for fr in (0, 2):
                    # (Backwards: +angle about y is the way a clock goes, as it faces -y.)
                    o.rotation_euler = (0, start - (fr - 1) * v, 0)
                    o.keyframe_insert('rotation_euler', frame=fr)
    sc.frame_set(1)

    # The arrow of light: round the rim, the other way to the clock's hands, its head bright, its tail spent.
    R = 0.0335 * S + 0.10
    glowm = kit.Mat('arrow')
    along = glowm.attr('along')
    hot = glowm.math('POWER', along, 2.2)
    glowm.stuff((0, 0, 0), 1, emit=glowm.mix(glowm.ramp(along, 0.6, 1.0), LIGHT, (0.85, 0.95, 1.0)), strength=glowm.math('MULTIPLY', hot, 60.0))
    g = kit.Mat('arrow glass')
    g.stuff((0, 0, 0), 1, emit=LIGHT, strength=g.math('MULTIPLY', g.math('POWER', g.attr('along'), 3.0), 14.0), Alpha=g.math('MULTIPLY', g.math('POWER', g.attr('along'), 1.5), 0.6))

    def ring(name, r, a0, a1, wide, mat, wobble=0.0, z=0.0, seed=0, sides=16, n=400):
        """A tube round the clock's face from a0 to a1 (radians, the way the clock's hands do not go)."""
        u = np.linspace(0, 1, n)
        a = a0 + (a1 - a0) * u
        rr = r + wobble * np.sin(u * 23 + seed) * u
        pts = np.stack([rr * np.cos(a), np.full(n, z), rr * np.sin(a)], 1)
        tan = np.gradient(pts, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        verts, al = [], []
        for i in range(n):
            out = pts[i] / max(np.linalg.norm(pts[i]), 1e-6)
            side = np.cross(tan[i], out)
            th = np.arange(sides) / sides * 2 * math.pi
            w = wide * (0.15 + 0.85 * u[i] ** 0.7)
            verts += list(pts[i] + np.cos(th)[:, None] * out * w + np.sin(th)[:, None] * side * w)
            al += [u[i]] * sides
        faces = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(n - 1) for j in range(sides)]
        o = kit.mesh(name, verts, faces, mat, along=al)
        o.matrix_world = Matrix.Translation(centre) @ tilt @ Matrix.Translation((0, -0.12, 0))
        return o, pts[-1], tan[-1]
    # (The clock's hands go from 12 to 3: -z to +x as it faces -y, so a turning of -angle about y. Backwards: +angle.)
    a0, a1 = math.radians(-60), math.radians(225)
    o, head, way = ring('arrow', R, a0, a1, 0.028, glowm.mat)
    # The head: a point of light.
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.085, radius2=0, depth=0.24, location=(0, 0, 0))
    cone = bpy.context.object
    cone.data.materials.append(L.glow('arrow head', (0.85, 0.95, 1.0), 70.0))
    q = Vector(way).to_track_quat('Z', 'Y')
    cone.matrix_world = Matrix.Translation(centre) @ tilt @ Matrix.Translation((0, -0.12, 0)) @ Matrix.Translation(Vector(head) + Vector(way) * 0.10) @ q.to_matrix().to_4x4()
    hp = Matrix.Translation(centre) @ tilt @ Matrix.Translation((0, -0.12, 0)) @ Vector(head)
    kit.lamp(tuple(hp), None, 60, 0.1, LIGHT, 'POINT', name='head')
    # Fainter streams going the same way, wider out and further in.
    for i, (r, b0, b1, w) in enumerate(((R + 0.16, 0.2, 2.9, 0.007), (R + 0.30, -0.9, 1.7, 0.005), (R - 0.05, 1.2, 3.7, 0.004), (R + 0.45, 2.0, 4.4, 0.004))):
        ring('stream', r, b0, b1, w, glowm.mat, 0.02, -0.05 * i, i)
    kit.lamp(tuple(Matrix.Translation(centre) @ tilt @ Vector((-R * 0.7, -0.6, R * 0.7))), None, 40, 0.3, LIGHT, 'POINT', name='arrow light')

    # Gears behind it, of brass, in the dark.
    brass = kit.Mat('brass')
    bp = brass.at()
    wear = brass.noise(bp, 30, 8, 0.6)
    brass.stuff(brass.mix(brass.ramp(wear, 0.4, 0.7), (0.10, 0.07, 0.035), (0.42, 0.30, 0.14)), brass.ramp(wear, 0.3, 0.7, 0.45, 0.22), 1.0, brass.noise(bp, 120, 6), 0.002)

    def gear(name, r, teeth, at, rot, thick=0.06):
        n = teeth * 8
        a = np.arange(n) / n * 2 * math.pi
        k = (np.arange(n) % 8)
        rr = np.where((k >= 2) & (k <= 5), r, r * 0.88)
        inner = r * 0.62
        outer = np.stack([rr * np.cos(a), rr * np.sin(a)], 1)
        hub = np.stack([inner * np.cos(a), inner * np.sin(a)], 1)
        verts = [(*p, z) for z in (0, thick) for p in outer] + [(*p, z) for z in (0, thick) for p in hub]
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces += [(i, j, n + j, n + i), (2 * n + j, 2 * n + i, 3 * n + i, 3 * n + j), (i, 2 * n + i, 2 * n + j, j), (n + j, 3 * n + j, 3 * n + i, n + i)]
        o = kit.mesh(name, verts, faces, brass.mat, smooth=False)
        bev = o.modifiers.new('bevel', 'BEVEL')
        bev.width, bev.segments = 0.006, 2
        # spokes
        for s in range(5):
            ang = s / 5 * 2 * math.pi
            bpy.ops.mesh.primitive_cube_add(size=1)
            sp = bpy.context.object
            sp.scale = (inner * 2, 0.05 * r + 0.02, thick * 0.8)
            sp.rotation_euler = (0, 0, ang)
            sp.location = (0, 0, thick * 0.5)
            sp.parent = o
            sp.data.materials.append(brass.mat)
        o.matrix_world = Matrix.Translation(at) @ rot
        return o
    for i, (r, t, at) in enumerate(((0.9, 36, (-1.7, 2.4, 1.0)), (0.6, 24, (1.9, 2.1, 1.35)), (1.3, 48, (1.6, 3.4, -0.6)), (0.45, 18, (-2.1, 1.9, -0.3)), (0.7, 28, (0.2, 3.0, 2.0)))):
        gear('gear', r, t, Vector(at), Matrix.Rotation(math.pi / 2 + rng.normal(0, 0.15), 4, 'X') @ Matrix.Rotation(rng.uniform(0, 1), 4, 'Z'))

    # The dark it hangs in, and dust in the light.
    L.haze((0, 1.5, 0.5), (9, 7, 6), 0.012, (0.6, 0.7, 0.85), 0.5, 0.05, 0.9)
    L.specks(260, (-2.6, -1.4, -1.6), (2.6, 2.0, 2.4), LIGHT, 40, seed=4)

    kit.lamp((-2.6, -2.4, 2.8), (0, 0, 0.2), 520, 1.2, (1.0, 0.80, 0.58), name='key')
    kit.lamp((2.4, 1.5, 1.8), (0, 0, 0.2), 260, 1.0, (0.45, 0.65, 1.0), name='rim')
    kit.lamp((0.5, -3.0, -1.6), (0, 0, 0.2), 60, 1.5, (0.4, 0.55, 0.9), name='under')
    kit.camera((0.9, -5.6, 0.75), (0.05, 0, -0.18), lens=40, fstop=2.8, focus=(0, -0.15, 0.1))
