"""核磁共振: an airport's baggage X-ray at the security check. A bag on its tray rides the belt in through the lead curtains; on
the screen beside it the bag shows through in the X-ray's colours, and the card hidden in it is boxed in red. In the bin in
front, what was taken out of it: cards, the found one face up."""
import math
import os

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.15, bloom=0.06, saturation=1.0, vignette=0.5, look='AgX - High Contrast')
BELT_Z = 0.78
SCREEN = (0.85, 0.95, 1.0)


def xray(W=640, H=400, seed=7):
    """What the screen shows: the bag seen through, as baggage X-rays colour it (orange what is organic, green what is
    mixed, blue what is metal, all of it laid one over another), a deck of cards in it, the hidden one boxed in red."""
    rng = np.random.default_rng(seed)
    img = np.ones((H, W, 3)) * np.array([0.96, 0.97, 0.98])
    yy, xx = np.mgrid[0:H, 0:W]

    def shade(mask, colour, much):
        img[mask] *= 1 - much * (1 - np.array(colour))

    def rrect(x0, y0, x1, y1, r):
        cx = np.clip(xx, x0 + r, x1 - r)
        cy = np.clip(yy, y0 + r, y1 - r)
        return (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r

    # the bag: its body, its frame and zip, its handle
    bag = rrect(70, 60, 570, 350, 40)
    shade(bag, (0.55, 0.85, 0.80), 0.35)
    shade(bag & ~rrect(82, 72, 558, 338, 30), (0.25, 0.45, 0.85), 0.8)
    shade(rrect(270, 30, 370, 70, 14) & ~rrect(282, 40, 358, 70, 8), (0.25, 0.45, 0.85), 0.8)
    for x in range(100, 540, 6):
        shade((np.abs(xx - x) < 2) & (np.abs(yy - 66) < 4), (0.1, 0.2, 0.6), 0.9)
    # clothes folded (organic), a laptop (metal and mixed), a bottle, cables, a pair of shoes
    for k in range(6):
        y0 = 90 + k * 14
        shade(rrect(100, y0, 300, y0 + 60, 18), (1.0, 0.62, 0.25), 0.22)
    shade(rrect(320, 90, 540, 230, 8), (0.35, 0.75, 0.45), 0.45)
    shade(rrect(332, 102, 528, 218, 6), (0.25, 0.4, 0.9), 0.35)
    for x in range(345, 520, 22):
        shade(rrect(x, 118, x + 14, 200, 3), (0.2, 0.35, 0.85), 0.4)
    shade(rrect(120, 250, 160, 330, 14), (0.3, 0.7, 0.9), 0.5)
    t = np.linspace(0, 1, 400)
    for k in range(2):
        cx = 380 + 120 * t + 18 * np.sin(t * 17 + k)
        cy = 260 + 50 * np.sin(t * 6 + k * 2) + 20 * k
        for x, y in zip(cx.astype(int), cy.astype(int)):
            shade((xx - x) ** 2 + (yy - y) ** 2 <= 9, (0.2, 0.55, 0.3), 0.25)
    for x0 in (190, 245):
        shade(rrect(x0, 240, x0 + 48, 335, 22), (1.0, 0.55, 0.15), 0.45)
    # the deck: cards fanned, each a little more orange where they lie over one another
    for k in range(7):
        a = math.radians(-20 + 7 * k)
        cx, cy = 455 + 6 * k, 290
        u = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a)
        v = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a)
        shade((np.abs(u) < 22) & (np.abs(v) < 32), (1.0, 0.68, 0.30), 0.30)
    # the hidden one, flat under the laptop, and the box round it
    hid = rrect(372, 120, 446, 226, 5)
    shade(hid, (1.0, 0.45, 0.10), 0.6)
    box = rrect(356, 104, 462, 242, 3) & ~rrect(362, 110, 456, 236, 2)
    img[box] = (0.95, 0.08, 0.06)
    img = np.clip(img + rng.normal(0, 0.012, img.shape), 0, 1)
    return img


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(61)
    kit.world(0.05, (0.75, 0.82, 0.9))

    shell = kit.Mat('housing')
    shell.stuff((0.68, 0.70, 0.70), 0.35, Coat_Weight=0.3)
    trim = kit.Mat('trim')
    trim.stuff((0.10, 0.20, 0.34), 0.35, Coat_Weight=0.3)
    steel = kit.Mat('steel')
    steel.stuff((0.62, 0.63, 0.65), 0.28, metal=1.0)
    rubber = kit.Mat('belt')
    rubber.stuff((0.02, 0.02, 0.022), 0.65, bump=rubber.noise(rubber.at('Object', 18.0), 1, 2), depth=0.001)

    # The machine: a long housing, a tunnel through it for the belt, a band of blue along it.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.0, 0.78))
    m = bpy.context.object
    m.scale = (1.05, 2.0, 1.56)
    kit.applied(m)
    bv = m.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.06, 6, 'ANGLE'
    kit.applied(m)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.0, BELT_Z + 0.25))
    cut = bpy.context.object
    cut.scale = (0.68, 3.0, 0.50)
    bo = m.modifiers.new('tunnel', 'BOOLEAN')
    bo.operation, bo.object = 'DIFFERENCE', cut
    kit.applied(m)
    bpy.data.objects.remove(cut)
    m.modifiers.new('edge', 'BEVEL').width = 0.008
    m.data.materials.append(shell.mat)
    band = L.box('band', (0, 1.0, BELT_Z + 0.62), (1.07, 2.02, 0.10))
    band.data.materials.append(trim.mat)
    # (a lamp on its roof, and a sign on its face)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.04, depth=0.08, location=(0.35, 0.1, 1.60))
    bpy.context.object.data.materials.append(L.glow('roof lamp', (0.1, 1.0, 0.3), 6.0))
    f = bpy.data.fonts.load(os.path.join(kit.ASSETS, 'fonts', 'DejaVuSans.ttf'), check_existing=True)
    L.text('X-RAY', 0.07, L.glow('sign', (1.0, 1.0, 1.0), 2.0), at=(0, -0.012, BELT_Z + 0.62), f=f)
    # The lead curtains at its mouth: strips hanging, the bag's tray pushing through them.
    lead = kit.Mat('lead curtain')
    lead.stuff((0.03, 0.035, 0.04), 0.55, Sheen_Weight=0.2)
    n = 14
    for k in range(n):
        x = -0.32 + (k + 0.5) * 0.64 / n
        strip = L.box('strip', (0, 0, 0), (1, 1, 1))
        push = max(0.0, 1 - abs(x - 0.02) / 0.30)
        strip.matrix_world = (Matrix.Translation((x, 0.02, BELT_Z + 0.50)) @ Matrix.Rotation(-0.55 * push, 4, 'X')
                              @ Matrix.Translation((0, 0, -0.24)) @ Matrix.Diagonal((0.64 / n - 0.004, 0.003, 0.48, 1)))
        strip.data.materials.append(lead.mat)

    # The belt out front: its frame, the black belt, the roller at its end.
    for s in (-1, 1):
        side = L.box('frame', (s * 0.37, -0.75, BELT_Z - 0.06), (0.05, 1.5, 0.12))
        side.data.materials.append(steel.mat)
        for y in (-1.45, -0.2):
            leg = L.box('leg', (s * 0.37, y, (BELT_Z - 0.12) / 2), (0.04, 0.04, BELT_Z - 0.12))
            leg.data.materials.append(steel.mat)
    belt = L.box('belt', (0, -0.25, BELT_Z - 0.01), (0.68, 2.5, 0.02))
    belt.data.materials.append(rubber.mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.03, depth=0.68, location=(0, -1.5, BELT_Z - 0.03), rotation=(0, math.pi / 2, 0))
    bpy.context.object.data.materials.append(steel.mat)

    # The tray and the bag in it, going in.
    tray = kit.Mat('tray')
    tray.stuff((0.45, 0.47, 0.50), 0.45)
    T = Vector((0.02, -0.12, BELT_Z))
    base = L.box('tray', tuple(T + Vector((0, 0, 0.005))), (0.56, 0.42, 0.01))
    base.data.materials.append(tray.mat)
    for (dx, dy, sx, sy) in ((0, -0.205, 0.56, 0.01), (0, 0.205, 0.56, 0.01), (-0.275, 0, 0.01, 0.42), (0.275, 0, 0.01, 0.42)):
        w = L.box('tray side', tuple(T + Vector((dx, dy, 0.045))), (sx, sy, 0.09))
        w.data.materials.append(tray.mat)
    cloth = kit.Mat('bag')
    cp = cloth.at('Object', 8.0)
    cloth.stuff((0.05, 0.08, 0.14), 0.7, bump=cloth.scan('rough_linen', 'disp', cp), depth=0.002, Sheen_Weight=0.5)
    bag = L.box('bag', tuple(T + Vector((0, 0.02, 0.12))), (0.46, 0.30, 0.22))
    bv2 = bag.modifiers.new('round', 'BEVEL')
    bv2.width, bv2.segments = 0.04, 6
    bag.data.materials.append(cloth.mat)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.07, minor_radius=0.012, location=tuple(T + Vector((0, 0.02, 0.24))), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.scale = (1, 1, 0.8)
    bpy.context.object.data.materials.append(cloth.mat)

    # The screen beside it, turned to us, showing the bag seen through.
    W_, H_ = 640, 400
    pic = xray(W_, H_)
    im = bpy.data.images.new('xray', W_, H_)
    px = np.concatenate([pic[::-1], np.ones((H_, W_, 1))], 2).astype(np.float32)
    im.pixels.foreach_set(px.ravel())
    im.pack()
    sm = kit.Mat('xray screen')
    tx = sm.new('ShaderNodeTexImage')
    tx.image = im
    sm.to(sm.new('ShaderNodeTexCoord').outputs['UV'], tx.inputs[0])
    sm.stuff((0.0, 0.0, 0.0), 0.12, emit=tx.outputs[0], strength=2.2, Coat_Weight=1.0, Coat_Roughness=0.05)
    S = Matrix.Translation((-0.56, -1.0, 1.20)) @ Matrix.Rotation(0.42, 4, 'Z') @ Matrix.Rotation(-0.12, 4, 'X')
    sw, sh = 0.52, 0.325
    bpy.ops.mesh.primitive_plane_add(size=1)
    scr = bpy.context.object
    scr.matrix_world = S @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Diagonal((sw, sh, 1, 1))
    scr.data.materials.append(sm.mat)
    black = kit.Mat('monitor')
    black.stuff((0.015, 0.015, 0.017), 0.35)
    bez = L.box('bezel', (0, 0, 0), (1, 1, 1))
    bez.matrix_world = S @ Matrix.Translation((0, 0.018, 0)) @ Matrix.Diagonal((sw + 0.03, 0.03, sh + 0.03, 1))
    bez.data.materials.append(black.mat)
    arm = L.box('stand', (0, 0, 0), (1, 1, 1))
    arm.matrix_world = S @ Matrix.Translation((0, 0.05, -0.45)) @ Matrix.Diagonal((0.05, 0.05, 0.62, 1))
    arm.data.materials.append(black.mat)
    alert = L.text('THREAT DETECTED', 0.026, L.glow('alert', (1.0, 0.15, 0.1), 6.0), f=f)
    alert.matrix_world = S @ Matrix.Translation((0.0, -0.004, -sh / 2 + 0.03)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    strip = L.box('alert bar', (0, 0, 0), (1, 1, 1))
    strip.matrix_world = S @ Matrix.Translation((0, -0.002, -sh / 2 + 0.03)) @ Matrix.Diagonal((sw, 0.001, 0.045, 1))
    strip.data.materials.append(black.mat)
    L.unseen(kit.lamp(tuple(S @ Vector((0, -0.4, 0))), tuple(S @ Vector((0, 0, 0))), 6, 0.5, SCREEN, name='screen light', in_air=False))

    # The bin in front: what was taken out of the bag; the found card face up on top.
    binm = kit.Mat('bin')
    binm.stuff((0.88, 0.92, 0.95), 0.12, Transmission_Weight=0.85, IOR=1.45)
    B = Vector((0.58, -1.0, BELT_Z - 0.02))
    stand = L.box('bin table', (B.x, B.y, (B.z - 0.01) / 2), (0.5, 0.42, B.z - 0.01))
    stand.data.materials.append(steel.mat)
    for (dx, dy, sx, sy) in ((0, -0.17, 0.44, 0.008), (0, 0.17, 0.44, 0.008), (-0.22, 0, 0.008, 0.34), (0.22, 0, 0.008, 0.34)):
        w = L.box('bin side', tuple(B + Vector((dx, dy, 0.07))), (sx, sy, 0.14))
        w.data.materials.append(binm.mat)
    bb = L.box('bin base', tuple(B + Vector((0, 0, 0.004))), (0.44, 0.34, 0.008))
    bb.data.materials.append(binm.mat)
    for k, (face, up) in enumerate((('s13', False), ('d12', False), ('h1', True))):
        c = L.card(face, 0.0, 0.0, size=0.8)
        if up:
            # (stood against the bin's far side, its face to us)
            c.location = B + Vector((0.02, 0.10, 0.095))
            c.rotation_euler = (1.15, 0, 0.12)
        else:
            c.location = B + Vector((rng.uniform(-0.06, 0.06), rng.uniform(-0.05, 0.05), 0.012 + 0.002 * k))
            c.rotation_euler = (math.pi, 0, rng.uniform(-0.6, 0.6))
    # (a red tag on the bin)
    tag = L.box('tag', tuple(B + Vector((0.225, 0, 0.07))), (0.004, 0.16, 0.05))
    tag.data.materials.append(L.glow('tag', (0.9, 0.05, 0.04), 0.6))

    # The hall: a polished floor; far off, the terminal's windows and lights, out of focus.
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('granite_tile', 'diff', fp), (0.7, 0.72, 0.74), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('granite_tile', 'rough', fp), 0.3), bump=fl.scan('granite_tile', 'disp', fp), depth=0.002)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(fl.mat)
    glass = L.box('terminal windows', (0, 9, 3), (30, 0.1, 6))
    glass.data.materials.append(L.glow('daylight', (0.75, 0.85, 1.0), 1.1))
    for k in range(14):
        p = L.box('mullion', (-12 + k * 1.9, 8.9, 3), (0.12, 0.1, 6))
        p.data.materials.append(black.mat)
    for k in range(24):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, location=(rng.uniform(-8, 8), rng.uniform(4, 8.5), 4.2))
        bpy.context.object.data.materials.append(L.glow('hall light', (1.0, 0.92, 0.8), 6.0))
    L.unseen(kit.lamp((0, 6, 5), (0, 0, 0.8), 450, 6, (0.8, 0.88, 1.0), name='windows', in_air=False))
    L.unseen(kit.lamp((1.6, -2.2, 3.0), (0, 0, 0.9), 180, 1.2, (1.0, 0.95, 0.9), name='key', in_air=False))
    L.unseen(kit.lamp((-1.8, -1.0, 2.6), (0, 0, 0.9), 60, 1.5, (0.8, 0.88, 1.0), name='fill', in_air=False))
    kit.camera((0.08, -2.15, 1.32), (-0.02, -0.3, 1.02), lens=27, fstop=4.0, focus=(-0.3, -0.8, 1.1))
