"""死刑宣告: a judge's gavel comes down on its block; the cards laid on the bench leap up from the blow, and beside them the
sentence, sealed in red. The court behind, out of focus; dust in a shaft of light from a high window."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.15, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
RED = (0.55, 0.02, 0.02)
TOP = 0.95


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(43)
    kit.world(0.01, (0.5, 0.4, 0.35))

    wood = kit.Mat('bench')
    wp = wood.at('Object', 0.9)
    wood.stuff(wood.mix(1.0, wood.scan('dark_wood', 'diff', wp), (0.55, 0.42, 0.36), 'MULTIPLY'), wood.math('MULTIPLY', wood.scan('dark_wood', 'rough', wp), 0.55),
               bump=wood.scan('dark_wood', 'disp', wp), depth=0.002, Coat_Weight=0.5, Coat_Roughness=0.12)
    panel = kit.Mat('panelling')
    pp = panel.at('Object', 0.5)
    panel.stuff(panel.mix(1.0, panel.scan('dark_wood', 'diff', pp), (0.35, 0.27, 0.23), 'MULTIPLY'), panel.math('MULTIPLY', panel.scan('dark_wood', 'rough', pp), 0.7), bump=panel.scan('dark_wood', 'disp', pp), depth=0.003)

    # The bench: its top, and its front panelled; the wall of the court behind the judge.
    top = L.box('bench', (0, 0.05, TOP - 0.03), (3.0, 0.8, 0.06))
    top.data.materials.append(wood.mat)
    for i in range(-3, 4):
        b = L.box('panel', (i * 0.42, -0.36, TOP - 0.5), (0.38, 0.03, 0.86))
        b.data.materials.append(panel.mat)
    wall = L.box('wall', (0, 2.6, 2.0), (8, 0.1, 4))
    wall.data.materials.append(panel.mat)
    for i in range(-4, 5):
        b = L.box('pilaster', (i * 0.9, 2.52, 2.0), (0.12, 0.08, 4))
        b.data.materials.append(wood.mat)

    # The block, and the gavel striking it.
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.07, depth=0.03, location=(0, 0.0, TOP + 0.015))
    blk = bpy.context.object
    blk.modifiers.new('bevel', 'BEVEL').width = 0.004
    blk.data.materials.append(wood.mat)
    brass = kit.Mat('brass')
    brass.stuff((0.75, 0.55, 0.30), 0.25, metal=1.0)
    head_at = Vector((0, 0.0, TOP + 0.03 + 0.036))
    pivot = head_at + Vector((0.10, 0.14, 0.40))
    parts = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.036, depth=0.13, location=(0, 0, 0), rotation=(0, math.pi / 2, 0))
    h = bpy.context.object
    h.modifiers.new('bevel', 'BEVEL').width = 0.006
    h.data.materials.append(wood.mat)
    parts.append(h)
    for x in (-0.045, 0.045):
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.0375, depth=0.008, location=(x, 0, 0), rotation=(0, math.pi / 2, 0))
        bpy.context.object.data.materials.append(brass.mat)
        parts.append(bpy.context.object)
    d = pivot - head_at
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.011, depth=d.length + 0.04, location=tuple(d / 2))
    hd = bpy.context.object
    hd.rotation_mode = 'QUATERNION'
    hd.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    hd.data.materials.append(wood.mat)
    parts.append(hd)
    gavel = bpy.data.objects.new('gavel', None)
    bpy.context.scene.collection.objects.link(gavel)
    for o in parts:
        o.parent = gavel
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    # (swung down about the hand: still moving as it lands, at frame 1)
    for fr, a in ((0, 0.45), (1, 0.0), (2, 0.0)):
        gavel.matrix_world = Matrix.Translation(pivot) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Translation(head_at - pivot)
        gavel.keyframe_insert('location', frame=fr)
        gavel.keyframe_insert('rotation_euler', frame=fr)

    # Lamps along the court's far wall, out of focus.
    for i in range(-3, 4):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.07, location=(i * 0.9 + 0.45, 2.45, 2.1))
        bpy.context.object.data.materials.append(L.glow(f'wall lamp {i}', (1.0, 0.62, 0.30), 3.0))

    # The cards on the bench, thrown up by the blow; the sentence beside them, sealed.
    cards = [('s13', (-0.21, -0.06), 0.09, 0.30), ('h12', (-0.12, -0.13), 0.15, 0.25), ('d11', (0.15, -0.12), 0.12, 0.28), ('c10', (0.24, 0.02), 0.05, 0.0),
             ('s7', (0.11, 0.10), 0.19, 0.32), ('h3', (-0.16, 0.12), 0.06, 0.2)]
    for face, (x, y), lift, toss in cards:
        c = L.card(face, rng.uniform(-0.03, 0.03), 0.0, size=0.42)
        c.rotation_mode = 'XYZ'
        spin = rng.uniform(-1.2, 1.2)
        for fr in (0, 2):
            k = (fr - 1) * 0.5
            up = (lift + k * 0.04) if toss else 0.0
            c.location = (x + k * 0.03 * np.sign(x), y, TOP + 0.002 + max(0.0, up) if toss else TOP + 0.002)
            c.rotation_euler = (rng.uniform(-0.6, 0.6) * (toss > 0) + k * toss * 0.8, rng.uniform(-0.5, 0.5) * (toss > 0), spin)
            c.keyframe_insert('location', frame=fr)
            c.keyframe_insert('rotation_euler', frame=fr)
    paper = kit.Mat('paper')
    pm = paper.at('UV')
    ps = paper.new('ShaderNodeSeparateXYZ')
    paper.to(pm, ps.inputs[0])
    # (lines of type, and a red seal over the foot)
    lines = paper.math('MULTIPLY', paper.ramp(paper.math('ABSOLUTE', paper.math('SUBTRACT', paper.math('FRACT', paper.math('MULTIPLY', ps.outputs[1], 26)), 0.5)), 0.22, 0.12),
                       paper.math('MULTIPLY', paper.ramp(ps.outputs[0], 0.08, 0.10), paper.ramp(ps.outputs[0], 0.92, 0.90)))
    lines = paper.math('MULTIPLY', lines, paper.math('MULTIPLY', paper.ramp(ps.outputs[1], 0.30, 0.32), paper.ramp(ps.outputs[1], 0.90, 0.88)))
    lines = paper.math('MULTIPLY', lines, paper.ramp(paper.noise(paper.math('MULTIPLY', ps.outputs[0], 1.0), 18, 2, 0.5), 0.35, 0.45))
    seal_d = paper.new('ShaderNodeVectorMath', operation='DISTANCE')
    paper.to(pm, seal_d.inputs[0])
    seal_d.inputs[1].default_value = (0.70, 0.16, 0)
    ring = paper.math('ADD', paper.ramp(paper.math('ABSOLUTE', paper.math('SUBTRACT', seal_d.outputs['Value'], 0.11)), 0.012, 0.006), paper.ramp(seal_d.outputs['Value'], 0.07, 0.065))
    ring = paper.math('MULTIPLY', ring, paper.ramp(paper.noise(paper.at('UV', 40.0), 1, 4, 0.6), 0.25, 0.45))
    ink = paper.mix(lines, (0.86, 0.83, 0.76), (0.08, 0.08, 0.08))
    paper.stuff(paper.mix(paper.math('MINIMUM', ring, 1.0), ink, RED), 0.7, Subsurface_Weight=0.1)
    bpy.ops.mesh.primitive_plane_add(size=1)
    doc = bpy.context.object
    doc.scale = (0.21, 0.297, 1)
    doc.location = (-0.30, 0.20, TOP + 0.001)
    doc.rotation_euler = (0, 0, 0.35)
    doc.data.materials.append(paper.mat)
    kit.finer(doc, 3, True)

    # Light: a shaft from a high window on the left, through the dust; a low red from the right.
    L.haze((0, 0.6, 1.8), (6, 5, 3.6), 0.012, (0.95, 0.85, 0.75), 0.6, 0.01, 0.7)
    sun = bpy.data.lights.new('window', 'SPOT')
    sun.energy, sun.spot_size, sun.spot_blend, sun.color, sun.shadow_soft_size = 2600, math.radians(16), 0.25, (1.0, 0.84, 0.65), 0.05
    so = bpy.data.objects.new('window', sun)
    so.location = (-3.0, -0.6, 4.2)
    so.rotation_euler = (Vector((0, 0.05, TOP)) - so.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(so)
    L.unseen(kit.lamp((1.6, -0.8, 1.2), (0, 0, TOP + 0.1), 45, 0.6, (1.0, 0.18, 0.12), name='red', in_air=False))
    L.unseen(kit.lamp((-0.8, -1.4, 1.6), (0, 0, TOP), 12, 1.2, (0.6, 0.7, 1.0), name='fill', in_air=False))
    L.specks(120, (-0.8, -0.3, TOP + 0.02), (0.8, 1.0, 1.6), (1.0, 0.9, 0.75), 1.5, size=(0.0004, 0.0008), seed=8, stretch=(1, 1.2))
    sc.frame_set(1)
    kit.camera((0.20, -0.62, TOP + 0.10), (-0.01, 0.03, TOP + 0.10), lens=42, fstop=2.8, focus=(0, 0, TOP + 0.05))
