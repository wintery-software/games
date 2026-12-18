"""人脸识别: a man's face, in a suit in a dark street, a camera's corners locked round it, the points it finds on his face joined in cyan and
a laser's line across it; beside him the court cards, each found and framed the same."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.10, saturation=1.0, vignette=0.55, look='AgX - High Contrast')
CYAN = (0.30, 0.90, 1.0)
COURT = ('h11', 's12', 'd13')


def build(bpy, kit):
    from mathutils import Vector
    rng = np.random.default_rng(31)
    kit.world(0.01, (0.3, 0.4, 0.6))

    # The man: in a jacket, looking straight at us.
    m = L.Person(L.MAN, skin='young_asian_male', clothes=('male_elegantsuit01', 'shoes01'), hair='short04')
    m.limb('L', (0.2, 0.05, -1), (0.1, -0.2, -1))
    m.limb('R', (-0.2, 0.05, -1), (-0.1, -0.2, -1))
    m.make('man', at=(0, 0, 0))
    e = Vector(m.mid_eyes())
    front = e.y - 0.13
    hud = L.glow('hud', CYAN, 22.0)
    faint = L.glow('hud faint', CYAN, 6.0)

    def bar(a, b, r, mat):
        a, b = Vector(a), Vector(b)
        d = b - a
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=r, depth=d.length, location=tuple((a + b) / 2))
        o = bpy.context.object
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
        o.data.materials.append(mat)
        return o

    def corners(cx, cz, w, h, y, r, mat, k=0.28):
        for sx in (-1, 1):
            for sz in (-1, 1):
                x, z = cx + sx * w / 2, cz + sz * h / 2
                bar((x, y, z), (x - sx * w * k, y, z), r, mat)
                bar((x, y, z), (x, y, z - sz * h * k), r, mat)

    # The camera's corners round his face, and the points it has found on it, joined.
    corners(e.x, e.z - 0.03, 0.19, 0.27, front, 0.0018, hud)
    pts = {
        'brow l': (0.050, 0.035), 'brow r': (-0.050, 0.035), 'brow ml': (0.018, 0.030), 'brow mr': (-0.018, 0.030),
        'eye lo': (0.048, 0.0), 'eye li': (0.016, 0.0), 'eye ri': (-0.016, 0.0), 'eye ro': (-0.048, 0.0),
        'nose': (0.0, -0.045), 'nose l': (0.016, -0.055), 'nose r': (-0.016, -0.055),
        'mouth l': (0.026, -0.085), 'mouth r': (-0.026, -0.085), 'lip': (0.0, -0.078), 'chin': (0.0, -0.125),
        'jaw l': (0.062, -0.075), 'jaw r': (-0.062, -0.075), 'cheek l': (0.058, -0.035), 'cheek r': (-0.058, -0.035),
    }
    at = {k: Vector((e.x + x, front + 0.01, e.z + z)) for k, (x, z) in pts.items()}
    for p in at.values():
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0028, location=tuple(p), segments=12, ring_count=8)
        bpy.context.object.data.materials.append(hud)
    for a, b in (('brow l', 'brow ml'), ('brow r', 'brow mr'), ('eye lo', 'eye li'), ('eye ro', 'eye ri'), ('eye li', 'nose'), ('eye ri', 'nose'),
                 ('nose', 'nose l'), ('nose', 'nose r'), ('nose l', 'mouth l'), ('nose r', 'mouth r'), ('mouth l', 'lip'), ('mouth r', 'lip'),
                 ('mouth l', 'chin'), ('mouth r', 'chin'), ('jaw l', 'chin'), ('jaw r', 'chin'), ('cheek l', 'jaw l'), ('cheek r', 'jaw r'),
                 ('eye lo', 'cheek l'), ('eye ro', 'cheek r'), ('cheek l', 'nose l'), ('cheek r', 'nose r'), ('brow ml', 'eye li'), ('brow mr', 'eye ri')):
        bar(at[a], at[b], 0.0007, faint)
    # (The laser's line across his face: a light, cast thin.)
    l = bpy.data.lights.new('laser', 'AREA')
    l.shape, l.size, l.size_y, l.spread, l.energy, l.color = 'RECTANGLE', 0.6, 0.002, math.radians(1.0), 5, CYAN
    lo = bpy.data.objects.new('laser', l)
    lo.location = (e.x, e.y - 0.9, e.z - 0.06)
    lo.rotation_euler = (Vector((e.x, e.y, e.z - 0.06)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(lo)
    L.unseen(lo)

    # The court cards beside him, upright in the air, each found and framed.
    for i, face in enumerate(COURT):
        p = Vector((e.x - 0.30 - 0.02 * i, e.y - 0.30 + 0.12 * i, e.z + 0.10 - 0.17 * i))
        c = L.card(face, 0.02, 0.0, size=0.55)
        L.aim(c, p, Vector((0.35, -1, 0.05)), spin=rng.uniform(-0.12, 0.12))
        corners(p.x, p.z, 0.13, 0.17, p.y - 0.02, 0.0018, hud)

    # The street behind: far lights out of focus, wet ground.
    for i in range(40):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rng.uniform(0.05, 0.12), location=(rng.uniform(-6, 6), rng.uniform(6, 14), rng.uniform(0.5, 4.5)))
        col = (1.0, 0.6, 0.3) if rng.random() < 0.5 else ((0.3, 0.7, 1.0) if rng.random() < 0.6 else (1.0, 0.3, 0.6))
        bpy.context.object.data.materials.append(L.glow(f'street light {i}', col, rng.uniform(8, 25)))
    g = kit.Mat('street')
    gp = g.at('Object', 0.5)
    g.stuff(g.mix(1.0, g.scan('asphalt_02', 'diff', gp), (0.3, 0.3, 0.32), 'MULTIPLY'), 0.12, bump=g.scan('asphalt_02', 'disp', gp), depth=0.004)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 8, 0))
    bpy.context.object.data.materials.append(g.mat)

    # A soft key from the left, cold rim from behind right, the cyan of the screen on him from in front.
    # (a man in a dark suit)
    kit.lamp((0.9, -0.9, e.z + 0.5), tuple(e), 60, 0.8, (1.0, 0.85, 0.75), name='key', in_air=False)
    L.unseen(kit.lamp((-0.7, 0.8, e.z + 0.4), tuple(e), 90, 0.4, (0.5, 0.7, 1.0), name='rim', in_air=False))
    L.unseen(kit.lamp((e.x, e.y - 0.8, e.z - 0.1), tuple(e), 8, 0.6, CYAN, name='screen', in_air=False))
    L.haze((0, 8, 2), (20, 10, 5), 0.0015, (0.6, 0.7, 0.9), 0.5, 0.02, 0.7)
    cam = Vector((e.x - 0.10, e.y - 1.05, e.z - 0.02))
    kit.camera(tuple(cam), (e.x - 0.13, e.y, e.z - 0.04), lens=45, fstop=2.0, focus=(e.x, front, e.z))
