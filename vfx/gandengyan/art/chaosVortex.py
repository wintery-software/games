"""混沌漩涡: a whirlpool of storm in the air over the table, every hand of cards drawn down into it."""
import glob, math, os

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.55, look='AgX - High Contrast')


def depth(r):
    """How far down the whirl's surface is, so far out."""
    return -0.95 / (1 + (r / 0.36) ** 1.8) + 0.07 * r


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(22)
    kit.world(0.015, (0.4, 0.5, 0.8))

    # The storm: smoke wound up by how near it is to the middle, so drawn out into arms, sunk into a throat.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -0.35))
    air = bpy.context.object
    air.name, air.scale = 'storm', (5.6, 5.6, 1.9)
    m = kit.Mat('storm')
    p = m.new('ShaderNodeNewGeometry').outputs['Position']
    s = m.new('ShaderNodeSeparateXYZ')
    m.to(p, s.inputs[0])
    x, y, z = s.outputs
    r = m.math('SQRT', m.math('ADD', m.math('MULTIPLY', x, x), m.math('MULTIPLY', y, y)))
    wind = m.math('MULTIPLY', m.math('LOGARITHM', m.math('ADD', r, 0.06), math.e), 3.1)
    turn = m.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS')
    m.to(p, turn.inputs['Vector']), m.to(wind, turn.inputs['Angle'])
    q = turn.outputs[0]
    arms = m.noise(q, 1.25, 3, 0.5)
    curl = m.noise(q, 4.6, 12, 0.66, 0.4)
    # (And what is not wound up: billows of its own.)
    puff = m.noise(p, 8.0, 12, 0.66, 0.6)
    sunk = m.math('ADD', m.math('DIVIDE', -0.95, m.math('ADD', 1.0, m.math('POWER', m.math('DIVIDE', r, 0.36), 1.8))), m.math('MULTIPLY', r, 0.07))
    off = m.math('SUBTRACT', m.math('SUBTRACT', z, sunk), m.math('MULTIPLY', m.math('SUBTRACT', arms, 0.5), 0.55))
    thick = m.math('ADD', 0.07, m.math('MULTIPLY', r, 0.13))
    sheet = m.math('SUBTRACT', 1.0, m.math('POWER', m.math('DIVIDE', off, thick), 2))
    body = m.math('ADD', m.math('MULTIPLY', curl, 0.58), m.math('MULTIPLY', puff, 0.42))
    dens = m.ramp(m.math('ADD', m.math('MULTIPLY', m.math('MAXIMUM', sheet, -1.0), 0.17), body), 0.585, 0.70)
    dens = m.math('MULTIPLY', dens, m.ramp(r, 2.7, 1.5))
    m.air(m.math('MULTIPLY', dens, 70.0), (0.34, 0.33, 0.39), 0.25)
    air.data.materials.append(m.mat)

    # What is at the bottom of it.
    kit.lamp((0, 0, -0.92), None, 420, 0.10, (0.42, 0.20, 1.0), 'POINT', name='heart')
    kit.lamp((0, 0, -0.42), None, 34, 0.06, (0.62, 0.50, 1.0), 'POINT', name='throat')
    bolt = kit.Mat('bolt')
    bolt.stuff((0, 0, 0), 1, emit=(0.60, 0.42, 1.0), strength=420.0)

    def lightning(a, b, wide, jag, seed, deep=0):
        g = np.random.default_rng(seed)
        pts = [np.array(a, float), np.array(b, float)]
        size = np.linalg.norm(pts[1] - pts[0]) * jag
        for _ in range(6):
            new = [pts[0]]
            for u, v in zip(pts, pts[1:]):
                new += [(u + v) / 2 + g.normal(0, size, 3), v]
            pts, size = new, size * 0.52
        cu = bpy.data.curves.new('bolt', 'CURVE')
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', wide, 2
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for i, v in enumerate(pts):
            sp.points[i].co = (*v, 1)
            sp.points[i].radius = 1 - 0.75 * i / len(pts)
        o = bpy.data.objects.new('bolt', cu)
        bpy.context.scene.collection.objects.link(o)
        cu.materials.append(bolt.mat)
        if deep < 2:
            for k in g.integers(8, len(pts) - 8, 3 - deep):
                d = (pts[k + 4] - pts[k - 4])
                way = d / np.linalg.norm(d) + g.normal(0, 0.6, 3)
                lightning(pts[k], pts[k] + way * np.linalg.norm(np.array(b) - a) * 0.30, wide * 0.45, jag, seed * 7 + int(k), deep + 1)
    for i, (a0, a1, r1) in enumerate(((0.5, 1.25, 1.35), (2.6, 3.0, 1.2), (5.9, 6.5, 1.0))):
        lightning((0.10 * math.cos(a0), 0.10 * math.sin(a0), -0.75), (r1 * math.cos(a1), r1 * math.sin(a1), depth(r1) + 0.10), (0.0026, 0.0016, 0.0013)[i], 0.085, 31 + i)

    # The cards: every hand at the table, let go of.
    grid = (14, 20)
    w, h = 0.180, 0.251
    folder = os.path.join(kit.ASSETS, 'prints')
    faces = sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(folder, '*.png')) if 'back' not in f)

    def print_(name):
        c = kit.Mat('print ' + name)
        n = c.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(os.path.join(folder, name + '.png'), check_existing=True)
        n.extension = 'EXTEND'
        c.to(c.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
        b = c.stuff(n.outputs[0], 0.34, bump=c.noise(c.at('UV', (40, 56, 1)), 9, 4), depth=0.0003, Coat_Weight=0.3, Coat_Roughness=0.2)
        c.to(n.outputs[1], b.inputs['Alpha'])
        return c.mat
    back = print_('back')
    inks = {f: print_(f) for f in faces}

    def card(face, bend, cup):
        u, v = np.meshgrid(np.linspace(0, 1, grid[0]), np.linspace(0, 1, grid[1]))
        cx, cy = (u - 0.5) * w, (v - 0.5) * h
        cz = bend * ((cy / h) ** 2) * h + cup * (cx / w) * (cy / h) * h
        i = np.arange(grid[0] * grid[1]).reshape(grid[1], grid[0])
        f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        uv = np.stack([u, v], -1).reshape(-1, 2)
        co = np.stack([cx, cy, cz], -1).reshape(-1, 3)
        # (Its back, a hair behind: the other way round, its print too.)
        n = len(co)
        both = np.concatenate([co, co - [0, 0, 0.0007]])
        ff = np.concatenate([f, f[:, ::-1] + n])
        uvb = np.concatenate([uv, np.stack([1 - uv[:, 0], uv[:, 1]], 1)])
        o = kit.mesh('card', both, ff, inks[face], uv=uvb[ff].reshape(-1, 2))
        o.data.materials.append(back)
        at = np.zeros(len(ff), np.int32)
        at[len(f):] = 1
        o.data.polygons.foreach_set('material_index', at)
        return o
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    order = list(rng.permutation(len(faces))) * 4
    # Four streams, one from each hand, winding in.
    for i in range(92):
        arm, k = i % 4, i // 4
        u = (k + rng.uniform(-0.3, 0.3)) / 23.0
        rr = 0.16 + 2.15 * max(0, u) ** 0.85
        a = arm * math.pi / 2 + 0.5 - 1.95 * math.log(rr + 0.06) + rng.normal(0, 0.10)
        o = card(faces[order[i]], rng.uniform(-0.28, 0.28), rng.uniform(-0.2, 0.2))
        o.rotation_mode = 'QUATERNION'
        near = math.exp(-rr / 0.5)
        tumble = Matrix.Rotation(rng.normal(0, 0.55), 3, 'X') @ Matrix.Rotation(rng.normal(0, 0.55), 3, 'Y')
        spin = rng.uniform(-0.5, 0.5)
        flip = rng.random() < 0.34
        lift = 0.13 + 0.10 * rr + rng.uniform(-0.03, 0.12)
        for fr in (0, 2):
            d = (fr - 1) * (0.016 + 0.05 * near)
            ang, rad = a + d, rr * (1 - 0.012 * (fr - 1))
            out = Vector((math.cos(ang), math.sin(ang), 0))
            slope = (depth(rad + 0.02) - depth(rad - 0.02)) / 0.04
            up = Vector((-slope * out.x, -slope * out.y, 1)).normalized()
            along = Vector((-out.y, out.x, 0))
            side = along.cross(up).normalized()
            base = Matrix((side, along, up)).transposed()
            rot = base @ Matrix.Rotation(spin + d * 3, 3, 'Z') @ tumble
            if flip:
                rot = rot @ Matrix.Rotation(math.pi, 3, 'Y')
            o.location = out * rad + Vector((0, 0, depth(rad) + lift))
            q = rot.to_quaternion()
            # (The short way round, or a card spins once over in one picture.)
            o.rotation_quaternion = q if fr == 0 or q.dot(o.rotation_quaternion) > 0 else -q
            o.scale = (1 - 0.35 * near,) * 3
            o.keyframe_insert('location', frame=fr), o.keyframe_insert('rotation_quaternion', frame=fr)
        for c in (o.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if hasattr(o.animation_data.action, 'layers') else o.animation_data.action.fcurves):
            for key in c.keyframe_points:
                key.interpolation = 'LINEAR'
    sc.frame_set(1)

    # The room's lamp, cold, behind it and to the left; a warm one far to the right, as of a room still there; a little from the front.
    kit.lamp((-2.2, 3.0, 2.3), (0, 0, -0.1), 330, 0.7, (0.66, 0.78, 1.0), name='behind')
    kit.lamp((3.0, 1.0, 1.3), (0, 0, -0.1), 120, 0.5, (1.0, 0.62, 0.34), name='warm')
    kit.lamp((-0.6, -3.0, 2.6), (0, 0, 0), 60, 1.2, (0.78, 0.84, 1.0), name='front')
    kit.camera((0.0, -2.45, 1.62), (0.0, -0.06, -0.24), lens=38, fstop=2.0, focus=(0.0, -0.75, 0.05), roll=0.13)
