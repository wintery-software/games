"""核磁共振: an MRI scanner in a dim, clean room; on its table, sliding into the bore, a row of cards laid face down. Where the
scan's line of light crosses them the hidden one is turned up and found, and goes to light; past the line nothing is left."""
import math
import os

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.15, bloom=0.08, saturation=1.0, vignette=0.55, look='AgX - High Contrast')
CYAN = (0.35, 0.90, 1.0)
BORE_R, BORE_Z = 0.36, 1.02
TABLE_Z = 0.80


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(61)
    kit.world(0.02, (0.55, 0.65, 0.8))

    white = kit.Mat('housing')
    white.stuff((0.80, 0.82, 0.84), 0.22, Coat_Weight=0.6, Coat_Roughness=0.08)
    grey = kit.Mat('trim')
    grey.stuff((0.40, 0.43, 0.47), 0.3, Coat_Weight=0.4)

    # The scanner: a great rounded housing, the bore through it.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.75, 1.05))
    g = bpy.context.object
    g.name = 'gantry'
    g.scale = (2.1, 1.3, 2.1)
    kit.applied(g)
    bv = g.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.42, 12, 'ANGLE'
    kit.applied(g)
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=BORE_R, depth=3.0, location=(0, 0.75, BORE_Z), rotation=(math.pi / 2, 0, 0))
    cut = bpy.context.object
    bo = g.modifiers.new('bore', 'BOOLEAN')
    bo.operation, bo.object = 'DIFFERENCE', cut
    kit.applied(g)
    bpy.data.objects.remove(cut)
    e = g.modifiers.new('edge', 'BEVEL')
    e.width, e.segments, e.limit_method = 0.02, 4, 'ANGLE'
    g.data.polygons.foreach_set('use_smooth', np.ones(len(g.data.polygons), bool))
    g.data.materials.append(white.mat)
    front = 0.75 - 0.65
    # (the bezel round the bore's mouth, and a band of trim across the housing's face)
    bpy.ops.mesh.primitive_torus_add(major_radius=BORE_R + 0.06, minor_radius=0.05, major_segments=128, minor_segments=24, location=(0, front - 0.005, BORE_Z), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.data.materials.append(grey.mat)
    # The bore within: white, lit cyan from a ring of light just inside its mouth, brighter deeper in.
    bore = kit.Mat('bore')
    bp = bore.new('ShaderNodeTexCoord').outputs['Object']
    bs = bore.new('ShaderNodeSeparateXYZ')
    bore.to(bp, bs.inputs[0])
    bore.stuff((0.55, 0.62, 0.66), 0.3, emit=CYAN, strength=bore.math('MULTIPLY', bore.ramp(bs.outputs[2], -0.6, 0.6), 0.7))
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=BORE_R - 0.002, depth=1.3, location=(0, 0.75, BORE_Z), rotation=(math.pi / 2, 0, 0), end_fill_type='NOTHING')
    bc = bpy.context.object
    bc.data.materials.append(bore.mat)
    bpy.ops.mesh.primitive_torus_add(major_radius=BORE_R - 0.012, minor_radius=0.008, major_segments=128, minor_segments=12, location=(0, front + 0.10, BORE_Z), rotation=(math.pi / 2, 0, 0))
    bpy.context.object.data.materials.append(L.glow('ring light', CYAN, 14.0))
    L.unseen(kit.lamp((0, front + 0.5, BORE_Z), None, 14, 0.25, CYAN, 'POINT', name='bore light', in_air=False))
    # A small screen on its face, over the bore: a line of cyan.
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, front - 0.03, BORE_Z + 0.62), rotation=(math.pi / 2, 0, 0))
    sc_ = bpy.context.object
    sc_.scale = (0.34, 0.10, 1)
    sc_.data.materials.append(L.glow('panel', (0.02, 0.06, 0.08), 1.0))
    f = bpy.data.fonts.load(os.path.join(kit.ASSETS, 'fonts', 'DejaVuSans.ttf'), check_existing=True)
    t = L.text('SCANNING', 0.035, L.glow('panel text', CYAN, 8.0), at=(0, front - 0.032, BORE_Z + 0.61), f=f)

    # The table: its pedestal, its top and cushion running into the bore.
    ped = L.box('pedestal', (0, -0.95, 0.36), (0.42, 1.5, 0.72))
    ped.modifiers.new('round', 'BEVEL').width = 0.05
    ped.data.materials.append(white.mat)
    top = L.box('table', (0, -0.55, TABLE_Z - 0.04), (0.56, 2.9, 0.06))
    top.data.materials.append(grey.mat)
    cush = kit.Mat('cushion')
    cp = cush.at('Object', 6.0)
    cush.stuff((0.20, 0.36, 0.48), 0.7, bump=cush.scan('rough_linen', 'disp', cp), depth=0.002, Sheen_Weight=0.4)
    c = L.box('cushion', (0, -0.55, TABLE_Z + 0.02), (0.48, 2.8, 0.06))
    c.modifiers.new('round', 'BEVEL').width = 0.025
    c.modifiers['round'].segments = 4
    c.data.materials.append(cush.mat)

    # The cards on it, face down in a row, sliding in. The one under the scan's line is turned up, found, and goes to light from
    # its far end; past the line, where the last one was, nothing is left but a few motes.
    LINE_Y = -0.80
    SIZE = 0.85

    def dissolving(face):
        """A card's print that is gone beyond a ragged line across it, burning cyan along that line."""
        m = kit.Mat('found ' + face)
        n = m.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(os.path.join(kit.ASSETS, 'prints', face + '.png'), check_existing=True)
        n.extension = 'EXTEND'
        uv = m.new('ShaderNodeTexCoord').outputs['UV']
        m.to(uv, n.inputs[0])
        sv = m.new('ShaderNodeSeparateXYZ')
        m.to(uv, sv.inputs[0])
        edge = m.math('ADD', sv.outputs[1], m.math('MULTIPLY', m.math('SUBTRACT', m.noise(m.at('UV', (6, 8, 1)), 1, 6, 0.6), 0.5), 0.35))
        keep = m.ramp(edge, 0.60, 0.585)
        burn = m.math('MULTIPLY', m.ramp(edge, 0.50, 0.585), keep)
        b = m.stuff(n.outputs[0], 0.34, Coat_Weight=0.3, Coat_Roughness=0.2, emit=CYAN, strength=m.math('MULTIPLY', m.math('POWER', burn, 3.0), 40.0))
        m.to(m.math('MULTIPLY', n.outputs[1], keep), b.inputs['Alpha'])
        return m.mat
    for i, y in enumerate([-1.44, -1.12, LINE_Y]):
        hot = abs(y - LINE_Y) < 1e-6
        if hot:
            card = L.card('h1', 0.0, 0.0, size=SIZE, front=dissolving('h1'), back=dissolving('back'))
        else:
            card = L.card('s13', 0.0, 0.0, size=SIZE)
        card.location = (rng.uniform(-0.02, 0.02), y, TABLE_Z + 0.052)
        card.rotation_euler = (0.0 if hot else math.pi, 0, rng.uniform(-0.06, 0.06))
        if hot:
            # (lifted off the cushion and turned up to us, as the scan finds it)
            card.location.z += 0.10
            card.rotation_euler.x = 0.65
            found = card
        else:
            card.location.z += 0.0007
    bpy.context.view_layer.update()
    # (what it goes to: chips of it, lit, drifting up off its far end toward the bore)
    chip = kit.Mat('chip')
    chip.stuff((0.9, 0.95, 1.0), 0.4, emit=CYAN, strength=chip.math('MULTIPLY', chip.math('POWER', chip.new('ShaderNodeObjectInfo').outputs['Random'], 2.0), 30.0))
    bpy.ops.mesh.primitive_plane_add(size=1)
    one = bpy.context.object
    one.data.materials.append(chip.mat)
    one.hide_render = True
    W, H = 0.180 * SIZE, 0.251 * SIZE
    M = found.matrix_world
    for k in range(200):
        u = rng.uniform(-0.5, 0.5) * W
        t = rng.random()
        v = (0.08 + 0.42 * t ** 0.7) * H + rng.normal(0, 0.008)
        o = bpy.data.objects.new('chip', one.data)
        bpy.context.scene.collection.objects.link(o)
        rise = Vector((rng.normal(0, 0.012), 0.10 * t + rng.uniform(0, 0.03), 0.14 * t ** 1.3 + rng.uniform(0, 0.02)))
        o.location = M @ Vector((u, v, 0.002)) + rise
        sz = rng.uniform(0.005, 0.014) * (1 - 0.5 * t)
        o.scale = (sz, sz * rng.uniform(0.6, 1.4), 1)
        o.rotation_euler = tuple(rng.uniform(0, 6, 3))
    # (where the one before it went: motes over the cushion)
    for k in range(60):
        o = bpy.data.objects.new('mote', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = (rng.normal(0, 0.06), -0.42 + rng.normal(0, 0.12), TABLE_Z + 0.06 + rng.uniform(0, 0.25))
        sz = rng.uniform(0.002, 0.005)
        o.scale = (sz, sz, 1)
        o.rotation_euler = tuple(rng.uniform(0, 6, 3))
    # (the scan's line: a thin sheet of light across the table, and the glow of the face it finds)
    l = bpy.data.lights.new('scan line', 'AREA')
    l.shape, l.size, l.size_y, l.spread, l.energy, l.color = 'RECTANGLE', 0.9, 0.003, math.radians(1.2), 110, CYAN
    lo = bpy.data.objects.new('scan line', l)
    lo.location = (0, LINE_Y, TABLE_Z + 0.9)
    sc = bpy.context.scene
    sc.collection.objects.link(lo)
    L.unseen(lo)
    L.unseen(kit.lamp((0, LINE_Y - 0.35, TABLE_Z + 0.35), (0, LINE_Y, TABLE_Z + 0.1), 1.2, 0.2, CYAN, name='face glow', in_air=False))

    # The room: a polished floor, pale walls, panels of light in the ceiling, the control room's window dark behind.
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('granite_tile', 'diff', fp), (0.55, 0.57, 0.6), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('granite_tile', 'rough', fp), 0.35), bump=fl.scan('granite_tile', 'disp', fp), depth=0.002)
    bpy.ops.mesh.primitive_plane_add(size=14)
    bpy.context.object.data.materials.append(fl.mat)
    wall = kit.Mat('wall')
    wall.stuff(wall.mix(wall.ramp(wall.noise(wall.at('Object', 2.0), 4, 4, 0.5), 0.3, 0.7), (0.52, 0.56, 0.6), (0.58, 0.62, 0.66)), 0.8)
    for at, sc_xyz in (((0, 2.4, 1.6), (8, 0.1, 3.2)), ((-3.0, 0, 1.6), (0.1, 8, 3.2)), ((0, 0, 3.2), (8, 8, 0.05))):
        w = L.box('room', at, sc_xyz)
        w.data.materials.append(wall.mat)
    win = kit.Mat('window')
    win.stuff((0.01, 0.015, 0.02), 0.05, Coat_Weight=1.0, emit=(0.05, 0.25, 0.3), strength=0.6)
    wnd = L.box('control window', (-2.94, 0.2, 1.55), (0.02, 1.8, 0.9))
    wnd.data.materials.append(win.mat)
    for x, y in ((-0.9, -1.2), (0.9, -1.2), (-0.9, 1.2), (0.9, 1.2)):
        p = L.box('ceiling panel', (x, y, 3.17), (0.6, 0.6, 0.01))
        p.data.materials.append(L.glow('ceiling light', (0.85, 0.92, 1.0), 1.2))
        L.unseen(kit.lamp((x, y, 3.1), (x, y, 0), 35, 0.6, (0.85, 0.92, 1.0), name='ceiling', in_air=False))
    L.haze((0, 0, 1.6), (6, 5, 3.2), 0.004, (0.8, 0.9, 1.0), 0.6, 0.01, 0.8)
    kit.camera((0.62, -2.05, 1.32), (-0.06, -0.15, 0.98), lens=30, fstop=4.0, focus=(0, LINE_Y, TABLE_Z))
