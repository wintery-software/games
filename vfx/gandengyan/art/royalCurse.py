"""人脸识别: a security booth at night; on the monitor before us a ceiling camera's feed of a card table, the court cards on it
each with a face found and framed in cyan, its points joined; the wall of other feeds behind, out of focus."""
import math
import os

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.08, saturation=0.95, vignette=0.65, look='AgX - High Contrast')
CYAN = (0.30, 0.90, 1.0)
RED = (1.0, 0.15, 0.1)
COURT = ('h11', 's12', 'd13')
TOP = 0.74


def feed(bpy, W=800, H=450, seed=31):
    """What the camera over the table sees: grey felt, the three court cards on it, each face boxed and its points joined."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    img = np.ones((H, W, 3)) * np.array([0.16, 0.2, 0.17])
    img *= (0.85 + 0.15 * rng.random((H, W, 1)) ** 0.5)
    folder = os.path.join(__import__('kit').ASSETS, 'prints')
    marks = []
    for k, (face, cx, cy, ang) in enumerate(zip(COURT, (175, 400, 625), (240, 215, 245), (-0.22, 0.05, 0.28))):
        im = bpy.data.images.load(os.path.join(folder, face + '.png'), check_existing=True)
        w, h = im.size
        px = np.array(im.pixels[:], np.float32).reshape(h, w, 4)[::-1]
        cw, ch = 200.0, 200.0 * h / w
        c, s = math.cos(ang), math.sin(ang)
        u = ((xx - cx) * c + (yy - cy) * s) / cw + 0.5
        v = (-(xx - cx) * s + (yy - cy) * c) / ch + 0.5
        inside = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
        sx = np.clip((u * (w - 1)).astype(int), 0, w - 1)
        sy = np.clip((v * (h - 1)).astype(int), 0, h - 1)
        a = px[sy, sx, 3:4] * inside[..., None]
        img = img * (1 - a) + px[sy, sx, :3] * a

        # where its face is (the upper figure's), as points on the card, and where they are in the picture
        def at(fu, fv):
            du, dv = (fu - 0.5) * cw, (fv - 0.5) * ch
            return cx + du * c - dv * s, cy + du * s + dv * c
        marks.append([at(*p) for p in ((0.3, 0.13), (0.56, 0.13), (0.56, 0.33), (0.3, 0.33))] +
                     [at(*p) for p in ((0.37, 0.215), (0.47, 0.215), (0.42, 0.255), (0.38, 0.29), (0.46, 0.29), (0.42, 0.18))])
    # The camera's own look: its colour washed out, soft, grainy, a line of every other row darker.
    grey = img.mean(2, keepdims=True)
    img = grey * 0.55 + img * 0.45
    img = img * np.array([0.92, 1.0, 0.96])
    img += rng.normal(0, 0.035, img.shape)
    img *= np.where((yy.astype(int) % 3 == 0)[..., None], 0.9, 1.0)
    r = np.hypot((xx - W / 2) / W, (yy - H / 2) / H)
    img *= (1 - 0.7 * r ** 2)[..., None]
    # The boxes and points, laid over it.
    cyan = np.array([0.35, 0.95, 1.0]) * 1.6

    def dot(x, y, rad, colour):
        img[(xx - x) ** 2 + (yy - y) ** 2 <= rad * rad] = colour

    def line(p, q, colour, wd=1.2):
        n = int(np.hypot(q[0] - p[0], q[1] - p[1])) + 1
        for t in np.linspace(0, 1, n):
            dot(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, wd, colour)

    for m in marks:
        corners, pts = m[:4], m[4:]
        for i in range(4):
            p, q, o = corners[i], corners[(i + 1) % 4], corners[(i - 1) % 4]
            line(p, (p[0] + (q[0] - p[0]) * 0.3, p[1] + (q[1] - p[1]) * 0.3), cyan, 2.2)
            line(p, (p[0] + (o[0] - p[0]) * 0.3, p[1] + (o[1] - p[1]) * 0.3), cyan, 2.2)
        for i, j in ((0, 1), (0, 2), (1, 2), (2, 3), (2, 4), (3, 4), (0, 5), (1, 5)):
            line(pts[i], pts[j], cyan * 0.8, 1.0)
        for p in pts:
            dot(p[0], p[1], 3.0, cyan)
    return np.clip(img, 0, 4) ** 2.2, marks


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(31)
    kit.world(0.003, (0.3, 0.4, 0.6))
    mono = bpy.data.fonts.load(os.path.join(kit.ASSETS, 'fonts', 'DejaVuSansMono.ttf'), check_existing=True)
    black = kit.Mat('plastic')
    black.stuff((0.012, 0.012, 0.014), 0.35)

    # The desk, and the wall behind it.
    wood = kit.Mat('desk')
    wp = wood.at('Object', 1.5)
    wood.stuff(wood.mix(1.0, wood.scan('dark_wood', 'diff', wp), (0.4, 0.38, 0.36), 'MULTIPLY'), wood.scan('dark_wood', 'rough', wp), bump=wood.scan('dark_wood', 'disp', wp), depth=0.001)
    L.cuboid('desk', (-1.6, -0.5, TOP - 0.04), (1.6, 0.6, TOP), wood.mat, bevel=0.004)
    wall = kit.Mat('wall')
    wall.stuff((0.05, 0.055, 0.06), 0.8)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.75, 1.5), rotation=(math.pi / 2, 0, 0))
    w = bpy.context.object
    w.scale = (8, 4, 1)
    w.data.materials.append(wall.mat)

    def monitor(c, sw, sh, turn, mat):
        T = Matrix.Translation(c) @ Matrix.Rotation(turn, 4, 'Z')
        bpy.ops.mesh.primitive_plane_add(size=1)
        s = bpy.context.object
        s.matrix_world = T @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((sw, sh, 1, 1))
        s.data.materials.append(mat)
        bez = L.box('bezel', (0, 0, 0), (1, 1, 1))
        bez.matrix_world = T @ Matrix.Translation((0, 0.02, 0)) @ Matrix.Diagonal((sw + 0.03, 0.035, sh + 0.03, 1))
        bez.data.materials.append(black.mat)
        return T

    # The wall of other feeds, high behind: grey noise and dim shapes, one of them out.
    for i in range(4):
        for j in range(2):
            m = kit.Mat('feed')
            n = m.noise(m.at('UV', (rng.uniform(3, 8), rng.uniform(2, 5), 1)), 40, 2, 0.5)
            m.stuff((0, 0, 0), 0.2, emit=m.mix(m.ramp(n, 0.3, 0.7), (0.02, 0.03, 0.025), (0.12, 0.15, 0.13)), strength=0.0 if (i, j) == (2, 0) else 1.0)
            monitor((-0.9 + i * 0.6, 0.6, 1.42 + j * 0.36), 0.54, 0.31, 0.0, m.mat)

    # The monitor before us, with the table's feed on it.
    W_, H_ = 800, 450
    pic, marks = feed(bpy, W_, H_)
    im = bpy.data.images.new('feed', W_, H_, float_buffer=True)
    px = np.concatenate([pic[::-1], np.ones((H_, W_, 1))], 2).astype(np.float32)
    im.pixels.foreach_set(px.ravel())
    im.pack()
    sm = kit.Mat('feed screen')
    tx = sm.new('ShaderNodeTexImage')
    tx.image = im
    sm.to(sm.new('ShaderNodeTexCoord').outputs['UV'], tx.inputs[0])
    sm.stuff((0.0, 0.0, 0.0), 0.1, emit=tx.outputs[0], strength=1.6, Coat_Weight=1.0, Coat_Roughness=0.08)
    sw, sh = 0.6, 0.3375
    C = Vector((0.05, 0.18, TOP + 0.33))
    T = monitor(C, sw, sh, -0.32, sm.mat)
    foot = L.box('stand', (0, 0, 0), (1, 1, 1))
    foot.matrix_world = T @ Matrix.Translation((0, 0.06, -(C.z - TOP) / 2)) @ Matrix.Diagonal((0.05, 0.03, C.z - TOP, 1))
    foot.data.materials.append(black.mat)
    base = L.box('base', (0, 0, 0), (1, 1, 1))
    base.matrix_world = T @ Matrix.Translation((0, 0.05, -(C.z - TOP) + 0.006)) @ Matrix.Diagonal((0.24, 0.18, 0.012, 1))
    base.data.materials.append(black.mat)

    def put(body, size, mat, x, z, align='LEFT'):
        t = L.text(body, size, mat, f=mono, align=align)
        t.matrix_world = T @ Matrix.Translation((x, -0.0015, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        return t

    white = L.glow('osd', (0.95, 0.97, 1.0), 3.0)
    cyan = L.glow('osd cyan', CYAN, 4.0)
    put('CAM 07  TABLE 3', 0.014, white, -sw / 2 + 0.015, sh / 2 - 0.02)
    put('2026-12-18  23:41:07', 0.014, white, sw / 2 - 0.015, sh / 2 - 0.02, 'RIGHT')
    put('REC', 0.014, L.glow('rec', RED, 6.0), -sw / 2 + 0.04, -sh / 2 + 0.02)
    bpy.ops.mesh.primitive_circle_add(vertices=24, radius=0.005, fill_type='NGON')
    recdot = bpy.context.object
    recdot.matrix_world = T @ Matrix.Translation((-sw / 2 + 0.022, -0.0015, -sh / 2 + 0.024)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    recdot.data.materials.append(L.glow('rec dot', RED, 6.0))
    for (name, k) in (('J', 0), ('Q', 1), ('K', 2)):
        x, y = marks[k][0]
        u, v = x / W_ - 0.5, 0.5 - y / H_
        put(f'{name}  98.{rng.integers(1, 9)}%', 0.011, cyan, u * sw, v * sh + 0.012)
    put('3 MATCHES', 0.016, cyan, sw / 2 - 0.015, -sh / 2 + 0.02, 'RIGHT')

    # A keyboard and a cold mug before it.
    kb = L.cuboid('keyboard', (-0.22, -0.18, TOP), (0.22, -0.04, TOP + 0.02), black.mat, bevel=0.004)
    kb.matrix_world = Matrix.Rotation(0.25, 4, 'Z') @ kb.matrix_world
    mug = kit.Mat('mug')
    mug.stuff((0.62, 0.6, 0.56), 0.3, Coat_Weight=0.6, Coat_Roughness=0.1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.04, depth=0.095, location=(0.42, -0.08, TOP + 0.0475))
    mg = bpy.context.object
    mg.data.materials.append(mug.mat)
    bpy.ops.object.shade_smooth()
    mg.modifiers.new('wall', 'SOLIDIFY').thickness = 0.004

    # Light: the screens, and a little from a corridor behind at the left.
    L.unseen(kit.lamp(tuple(T @ Vector((0, -0.4, 0))), tuple(T @ Vector((0, 0, 0))), 5, 0.5, (0.55, 0.8, 0.75), name='screen light', in_air=False))
    L.unseen(kit.lamp((-2.0, -1.2, 2.0), (0, 0.2, TOP), 25, 1.0, (0.5, 0.6, 0.95), name='corridor', in_air=False))
    L.unseen(kit.lamp((0.0, 0.3, 2.2), (0, 0.6, 1.4), 20, 1.0, (0.55, 0.7, 0.65), name='feeds', in_air=False))
    L.haze((0, 0.2, 1.3), (4, 3, 2), 0.005, (0.7, 0.8, 0.85), 0.5, 0.02, 0.8)
    face = T @ Vector((0, 0, 0))
    kit.camera((-0.42, -0.62, TOP + 0.42), tuple(face + Vector((0.0, 0.0, -0.02))), lens=40, fstop=2.0, focus=tuple(face))
