"""零日漏洞: the stone tablet of the rules cracks in two, and a man leaps through the gap, the light behind it pouring through."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.09, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
GOLD = (1.0, 0.62, 0.25)
LINES = ['LEX  I', 'ORDO  II', 'LEX  III', 'NUMERUS  IV', 'ORDO  V', 'LEX  VI', 'VII', 'VIII', 'IX', 'X']


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(21)
    kit.world(0.01, (0.35, 0.45, 0.7))
    W, H, D = 1.9, 3.0, 0.34
    base = 0.0

    # The crack: from the top down, jagged.
    n = 26
    zs = np.linspace(H, 0, n)
    xs = np.cumsum(rng.normal(0, 0.06, n))
    xs -= np.linspace(xs[0], xs[-1], n) - np.linspace(0.06, -0.08, n)
    crack = np.stack([xs, zs], 1)

    hA = 0.55
    arc_z = lambda x: H - hA + hA * math.sqrt(max(0.0, 1 - (x / (W / 2)) ** 2))
    crack[0, 1] = arc_z(crack[0, 0])

    def outline(side):
        """The half's face, round its edge (x, z): its outer side, its rounded top, the crack."""
        t = np.linspace(math.pi, 0, 60)
        arc = [(W / 2 * math.cos(a), arc_z(W / 2 * math.cos(a))) for a in t]
        x0 = crack[0, 0]
        if side < 0:
            pts = [(-W / 2, 0.0)] + [p for p in arc if p[0] < x0 - 0.01] + [tuple(c) for c in crack]
        else:
            pts = [tuple(c) for c in crack[::-1]] + [p for p in arc if p[0] > x0 + 0.01] + [(W / 2, 0.0)]
        return np.array(pts)

    stone = kit.Mat('stone')
    sp = stone.at('Object', 0.8)
    chips = stone.noise(stone.at('Object', 3.0), 6, 8, 0.65)
    stone.stuff(stone.mix(1.0, stone.scan('rock_boulder_cracked', 'diff', sp), (0.25, 0.25, 0.28), 'MULTIPLY'), stone.math('MULTIPLY', stone.scan('rock_boulder_cracked', 'rough', sp), 0.95),
                bump=stone.math('ADD', stone.scan('rock_boulder_cracked', 'disp', sp), stone.math('MULTIPLY', chips, 0.5)), depth=0.025)
    inner = kit.Mat('broken stone')
    ip = inner.at('Object', 1.4)
    inner.stuff(inner.mix(1.0, inner.scan('rock_boulder_cracked', 'diff', ip), (0.62, 0.6, 0.6), 'MULTIPLY'), 0.9, bump=inner.scan('rock_boulder_cracked', 'disp', ip), depth=0.02)
    ink = L.glow('inscription', GOLD, 1.6)
    f = L.font()

    def half(side):
        pts = outline(side)
        k = len(pts)
        front = [(x, -D / 2, z) for x, z in pts]
        back = [(x, D / 2, z) for x, z in pts]
        faces = [list(range(k))[::-1], list(range(k, 2 * k))]
        faces += [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)]
        o = kit.mesh('tablet', front + back, faces, stone.mat, smooth=False)
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
        o.data.materials.append(inner.mat)
        # (The crack's own faces: broken stone.)
        idx = np.zeros(len(faces), np.int32)
        for j in range(2, len(faces)):
            i = j - 2
            a, b = pts[i], pts[(i + 1) % k]
            on = any(np.allclose(a, c) for c in crack) and any(np.allclose(b, c) for c in crack)
            idx[j] = 1 if on else 0
        o.data.polygons.foreach_set('material_index', idx)
        bev = o.modifiers.new('bevel', 'BEVEL')
        bev.width, bev.segments, bev.limit_method = 0.012, 3, 'ANGLE'
        tri = o.modifiers.new('tri', 'TRIANGULATE')
        # Its inscription: lines of the rules, cut in and lit from within.
        for r, line in enumerate(LINES):
            z = H - 0.62 - r * 0.205
            cx = crack[np.argmin(np.abs(crack[:, 1] - z)), 0]
            if side < 0:
                x0, x1 = -W / 2 + 0.16, cx - 0.04
            else:
                x0, x1 = cx + 0.04, W / 2 - 0.16
            if x1 - x0 < 0.1:
                continue
            # each line broken where the stone broke: its words on the left, its number on the right
            word = ' '.join(line.split()[:-1]) if side < 0 else line.split()[-1]
            if word:
                t = L.text(word, 0.13, ink, at=(x0 if side < 0 else x1, -D / 2 - 0.002, z), rot=(math.pi / 2, 0, 0), extrude=0.001, f=f, align='LEFT' if side < 0 else 'RIGHT')
                t.parent = o
            # a rule under each
            bpy.ops.mesh.primitive_cube_add(size=1)
            u = bpy.context.object
            u.scale = (x1 - x0, 0.004, 0.006)
            u.location = ((x0 + x1) / 2, -D / 2 - 0.001, z - 0.09)
            u.data.materials.append(ink)
            u.parent = o
        return o
    left, right = half(-1), half(1)
    # Pushed apart and tipping, as it breaks.
    left.matrix_world = Matrix.Translation((-0.40, 0.0, 0.0)) @ Matrix.Rotation(-0.17, 4, 'Y') @ Matrix.Rotation(-0.26, 4, 'Z')
    right.matrix_world = Matrix.Translation((0.42, 0.05, 0.0)) @ Matrix.Rotation(0.19, 4, 'Y') @ Matrix.Rotation(0.28, 4, 'Z')
    for o in (left, right):
        for c in o.children:
            c.matrix_parent_inverse = Matrix()

    # Through the gap: a man leaping out at us.
    p = L.Person(L.MAN, skin='young_caucasian_male', clothes=('male_casualsuit05', 'shoes02'), hair='short02')
    p.bend(forward=24)
    p.look(down=-22)
    p.limb('L', (0.45, -0.75, 0.45), (0.25, -0.8, 0.75))
    p.limb('R', (-0.5, 0.55, -0.35), (-0.25, 0.75, 0.0))
    p.spread('L', 1.2), p.spread('R', 1.0)
    p.limb('R', (-0.05, -1.0, 0.05), (0.0, -0.35, -1), 'leg')
    p.limb('L', (0.06, 0.55, -0.85), (0.04, 0.95, -0.25), 'leg')
    p.make('man', at=(0.0, -0.75, 0.85), turn=-0.55)

    # Shards of the break thrown about.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    for i in range(46):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
        o = bpy.context.object
        co, _ = kit.points(o)
        chip = np.zeros(len(co))
        for _ in range(8):
            d = rng.normal(size=3)
            d /= np.linalg.norm(d)
            chip = np.maximum(chip, co @ d - rng.uniform(0.4, 0.8))
        kit.put(o, co * (1 - chip[:, None]) * rng.uniform(0.02, 0.09) * rng.uniform(0.5, 1.2, 3))
        o.data.materials.append(stone.mat)
        z = rng.uniform(0.3, H)
        x = rng.normal(0, 0.25)
        way = Vector((np.sign(x) * rng.uniform(0.2, 1.0), -rng.uniform(0.4, 1.2), rng.uniform(-0.2, 0.5))).normalized()
        start = Vector((x, -0.1, z)) + way * rng.uniform(0.1, 1.6)
        o.rotation_euler = rng.uniform(0, 6, 3)
        for fr in (0, 2):
            o.location = start + way * (fr - 1) * 0.08
            o.keyframe_insert('location', frame=fr)
    sc.frame_set(1)

    # The floor, and the light beyond the tablet, through the crack into the haze.
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('slate_floor', 'diff', fp), (0.4, 0.4, 0.42), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('slate_floor', 'rough', fp), 0.7), bump=fl.scan('slate_floor', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=40)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, 0, 2.5), (14, 14, 5), 0.0025, (0.9, 0.85, 0.8), 0.6, 0.01, 0.6)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 3.5, 1.8), rotation=(math.pi / 2, 0, 0))
    sky = bpy.context.object
    sky.scale = (9, 6, 1)
    sm = kit.Mat('beyond')
    sy = sm.new('ShaderNodeSeparateXYZ')
    sm.to(sm.at('Object'), sy.inputs[0])
    rr = sm.math('SQRT', sm.math('ADD', sm.math('MULTIPLY', sy.outputs[0], sy.outputs[0]), sm.math('MULTIPLY', sy.outputs[1], sy.outputs[1])))
    sm.stuff((0, 0, 0), 1, emit=GOLD, strength=sm.math('MULTIPLY', sm.ramp(rr, 0.35, 0.0), 6.0))
    sky.data.materials.append(sm.mat)
    L.unseen(kit.lamp((0.0, 1.6, 1.6), (0, -1, 1.5), 420, 0.5, (1.0, 0.78, 0.48), name='beyond', spread=math.radians(70)))
    kit.lamp((2.2, 1.2, 3.2), (0.3, 0, 1.6), 300, 0.4, (1.0, 0.75, 0.45), name='edge')
    kit.lamp((-2.2, 1.0, 3.0), (-0.3, 0, 1.6), 260, 0.4, (1.0, 0.75, 0.45), name='edge 2')
    L.unseen(kit.lamp((0.0, 3.0, 3.0), (0, 0, 1.2), 260, 3.0, (1.0, 0.72, 0.42), name='glow beyond'))
    kit.lamp((-3.8, -0.9, 2.2), (0, 0, 1.4), 420, 0.6, (0.55, 0.68, 1.0), name='cold', in_air=False)
    kit.lamp((2.4, -1.5, 0.6), (0, 0, 1.2), 60, 1.0, (0.55, 0.68, 1.0), name='low', in_air=False)
    L.specks(160, (-1.8, -1.6, 0.1), (1.8, 1.5, 3.2), GOLD, 25, seed=5)
    kit.camera((0.2, -4.3, 0.55), (0.0, 0, 1.62), lens=27, fstop=2.8, focus=(0, -0.75, 1.6))
