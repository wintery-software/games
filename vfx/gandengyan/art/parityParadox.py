"""奇偶悖论: a blackboard in an empty room, a proof that the odd is even worked down it to 3 = 2, the chalk left in the tray,
the light of a window across it."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.05, saturation=0.95, vignette=0.55, look='AgX - Medium High Contrast')
PROOF = ['a = b', 'a² = ab', 'a² - b² = ab - b²', '(a + b)(a - b) = b(a - b)', 'a + b = b', '2b = b', '2 = 1']


def build(bpy, kit):
    from mathutils import Matrix, Vector
    kit.world(0.04, hdri='vintage_measuring_lab', turn=0.6)
    bw, bh, bz = 4.6, 1.8, 1.55

    # The board, on the wall, in a frame of brushed aluminium, a tray of chalk under it.
    wall = kit.Mat('wall')
    wp = wall.at('Object', 0.6)
    wall.stuff(wall.mix(1.0, wall.scan('concrete_floor_worn_001', 'diff', wp), (0.36, 0.36, 0.35), 'MULTIPLY'), 0.85, bump=wall.scan('concrete_floor_worn_001', 'disp', wp), depth=0.002)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.04, 2.0), rotation=(math.pi / 2, 0, 0))
    w = bpy.context.object
    w.scale = (14, 6, 1)
    w.data.materials.append(wall.mat)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.0, bz), rotation=(math.pi / 2, 0, 0))
    board = bpy.context.object
    board.scale = (bw, bh, 1)
    board.data.materials.append(L.blackboard_mat())
    al = kit.Mat('aluminium')
    al.stuff((0.62, 0.63, 0.65), al.ramp(al.noise(al.at('Object', (1, 40, 1)), 40, 3), 0.3, 0.7, 0.25, 0.4), 1.0)
    for lo, hi in (((-bw / 2 - 0.04, -0.03, bz + bh / 2), (bw / 2 + 0.04, 0.02, bz + bh / 2 + 0.04)), ((-bw / 2 - 0.04, -0.03, bz - bh / 2 - 0.04), (bw / 2 + 0.04, 0.02, bz - bh / 2)),
                   ((-bw / 2 - 0.04, -0.03, bz - bh / 2), (-bw / 2, 0.02, bz + bh / 2)), ((bw / 2, -0.03, bz - bh / 2), (bw / 2 + 0.04, 0.02, bz + bh / 2)),
                   ((-bw / 2, -0.09, bz - bh / 2 - 0.06), (bw / 2, 0.0, bz - bh / 2 - 0.04))):
        L.cuboid('frame', lo, hi, al.mat, bevel=0.004)

    # The proof, in chalk.
    chalk = L.chalk_mat()
    hand = L.font()
    import os
    # (Caveat, a hand, SIL Open Font License: kit.ASSETS/fonts.)
    for path in (os.path.join(__import__('kit').ASSETS, 'fonts', 'Caveat.ttf'),):
        if os.path.exists(path):
            hand = bpy.data.fonts.load(path, check_existing=True)
            break
    for i, line in enumerate(PROOF):
        t = L.text(line, 0.16, chalk, at=(-2.05, -0.004, bz + 0.62 - i * 0.205), rot=(math.pi / 2, 0, 0.0), f=hand, align='LEFT')
        t.rotation_euler = (math.pi / 2, 0, 0)
        t.data.offset_y = 0
    big = L.text('3 = 2', 0.56, chalk, at=(0.55, -0.004, bz + 0.08), rot=(math.pi / 2, 0, 0), f=hand)
    sym = bpy.data.fonts.load(os.path.join(__import__('kit').ASSETS, 'fonts', 'DejaVuSans.ttf'), check_existing=True)
    L.text('∴', 0.36, chalk, at=(-0.35, -0.004, bz + 0.06), rot=(math.pi / 2, 0, 0), f=sym)
    # underlined twice, by hand
    rng = np.random.default_rng(3)
    for k, (z, x0, x1) in enumerate(((bz - 0.30, 0.0, 1.15), (bz - 0.36, 0.05, 1.08))):
        pts = [(x0 + (x1 - x0) * u, -0.004, z + 0.012 * math.sin(u * 5 + k) + rng.normal(0, 0.002)) for u in np.linspace(0, 1, 12)]
        o = L.tube('stroke', pts, lambda u: 0.006, chalk, sides=6, rings=80)
        o.scale = (1, 0.15, 1)
    # and '+1' on both sides, written in smaller and later
    L.text('(+1)', 0.12, chalk, at=(-1.55, -0.004, bz - 0.70), rot=(math.pi / 2, 0, 0.0), f=hand, align='LEFT')
    for t in [o for o in bpy.data.objects if o.type == 'FONT']:
        t.data.space_line = 1.0
    # Chalk dust in the tray and on the floor.
    L.specks(220, (-1.0, -0.6, 0.5), (1.8, -0.02, 2.6), (0.9, 0.9, 0.85), 0.0, size=(0.0004, 0.0012), seed=11, name='dust')

    # Nobody at it now: the stick of chalk left in the tray, a stub beside it, the duster.
    tray_z = bz - bh / 2 - 0.04
    for at, l, rz in (((1.12, -0.05, tray_z + 0.008), 0.075, 1.45), ((0.95, -0.06, tray_z + 0.007), 0.022, 0.7)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0065, depth=l, location=at, rotation=(0, math.pi / 2, rz))
        bpy.context.object.data.materials.append(chalk)
        bpy.ops.object.shade_smooth()
    wood = kit.Mat('duster wood')
    wp2 = wood.at('Object', 3.0)
    wood.stuff(wood.scan('dark_wood', 'diff', wp2), wood.scan('dark_wood', 'rough', wp2))
    felt = kit.Mat('duster felt')
    felt.stuff((0.55, 0.55, 0.52), 1.0, bump=felt.noise(felt.at('Object', 1.0), 300, 4), depth=0.001)
    L.cuboid('duster', (1.3, -0.085, tray_z), (1.45, -0.035, tray_z + 0.012), felt.mat, bevel=0.002)
    L.cuboid('duster', (1.305, -0.083, tray_z + 0.012), (1.445, -0.037, tray_z + 0.032), wood.mat, bevel=0.004)
    # The window the light comes through, out of the shot: its bars fall across the board as shadows.
    sun = Vector((5.0, -3.0, 3.0))
    aim_to = Vector((0.4, 0, 1.5))
    d = (aim_to - sun).normalized()
    pane = sun + d * 2.6
    q = (-d).to_track_quat('Z', 'Y')
    frame = []
    for x in np.linspace(-0.9, 0.9, 4):
        frame.append(L.cuboid('bar', (x - 0.025, -0.02, -1.2), (x + 0.025, 0.02, 1.2)))
    for z in np.linspace(-1.2, 1.2, 4):
        frame.append(L.cuboid('bar', (-0.9, -0.02, z - 0.025), (0.9, 0.02, z + 0.025)))
    R = q.to_matrix().to_4x4() @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for o in frame:
        o.matrix_world = Matrix.Translation(pane) @ R @ o.matrix_world
        o.visible_camera = o.visible_glossy = False

    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('concrete_floor_worn_001', 'diff', fp), (0.35, 0.33, 0.32), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('concrete_floor_worn_001', 'rough', fp), 0.7), bump=fl.scan('concrete_floor_worn_001', 'disp', fp), depth=0.005)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, -2, 2), (14, 8, 4.5), 0.006, (0.9, 0.88, 0.85), 0.6, 0.02, 0.8)
    # Light from tall windows at the right, low and warm; the room otherwise dim.
    L.unseen(kit.lamp(tuple(sun), tuple(aim_to), 3200, 0.05, (1.0, 0.8, 0.6), name='window'))
    kit.lamp((-3.5, -3.5, 2.6), (0, 0, 1.6), 50, 2.5, (0.6, 0.7, 0.95), name='fill', in_air=False)
    kit.camera((2.05, -1.45, 1.0), (0.55, 0, 1.2), lens=28, fstop=2.0, focus=(1.0, -0.05, 0.8))
