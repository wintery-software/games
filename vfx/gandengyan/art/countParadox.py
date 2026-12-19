"""单双悖论: on a laboratory's bench, in a glass dish, one playing card comes apart into two the same, as a cell does."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.07, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
SPLIT = (0.45, 0.85, 1.0)


def ghost_print(face, alpha, name):
    import bpy
    m = L.print_mat(face).copy()
    m.name = name
    t = m.node_tree
    b = [n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    link = b.inputs['Alpha'].links[0]
    mul = t.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = alpha
    t.links.new(link.from_socket, mul.inputs[0])
    t.links.new(mul.outputs[0], b.inputs['Alpha'])
    b.inputs['Emission Color'].default_value = (*SPLIT, 1)
    b.inputs['Emission Strength'].default_value = 1.0
    return m


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(91)
    kit.world(0.02, hdri='vintage_measuring_lab', turn=2.2)
    top = 0.95

    # The bench: black resin, worn.
    bench = kit.Mat('bench')
    bp = bench.at('Object', 2.0)
    bench.stuff((0.012, 0.013, 0.014), bench.ramp(bench.noise(bp, 8, 6), 0.3, 0.7, 0.25, 0.5), bump=bench.noise(bp, 60, 4), depth=0.0003,
                Coat_Weight=0.25, Coat_Roughness=0.3)
    L.cuboid('bench', (-2.5, -0.8, 0.0), (2.5, 1.2, top), bench.mat, bevel=0.004)

    # The card, coming apart into two the same, as a cell does.
    face = 'h1'
    size = 0.48
    lie = top + 0.0025
    one = L.card(face, 0.0, 0.0, size=size)
    one.location, one.rotation_euler = (-0.035, -0.005, lie), (0, 0, 0.12)
    two = L.card(face, 0.0, 0.0, size=size)
    two.location, two.rotation_euler = (0.04, 0.012, lie + 0.0012), (0, 0, -0.1)
    for k, u in enumerate((0.33, 0.66)):
        g = L.card(face, 0.0, 0.0, size=size, front=ghost_print(face, 0.3, f'ghost {k}'), back=ghost_print('back', 0.12, f'ghost back {k}'))
        g.location = (-0.035 + 0.075 * u, -0.005 + 0.017 * u, lie + 0.0004 + 0.0003 * k)
        g.rotation_euler = (0, 0, 0.12 - 0.22 * u)
    L.unseen(kit.lamp((0.0, 0.0, top + 0.05), None, 1.5, 0.03, SPLIT, 'POINT', name='split'))

    # The rest of the laboratory on the bench behind, out of focus.
    for pid, where, rot in (('chemistry_set', (-0.42, 0.55, top), 0.3), ('vintage_microscope', (0.36, 0.38, top), -2.4)):
        got = L.model(pid)
        L.place(got, Matrix.Translation(where) @ Matrix.Rotation(rot, 4, 'Z'))
    wall = kit.Mat('wall')
    wall.stuff((0.16, 0.17, 0.17), 0.8)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.2, 2), rotation=(math.pi / 2, 0, 0))
    wo = bpy.context.object
    wo.scale = (10, 5, 1)
    wo.data.materials.append(wall.mat)
    bpy.ops.mesh.primitive_plane_add(size=30)
    fl = kit.Mat('floor')
    fl.stuff((0.05, 0.05, 0.05), 0.4)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, 0.3, 1.5), (4, 3, 2), 0.004, (0.8, 0.8, 0.85), 0.5)

    # A lamp on an arm close over the dish, out of the shot; the window's day, cold, from the left.
    lamp = kit.lamp((0.25, -0.2, top + 0.55), (0, 0, top), 30, 0.05, (1.0, 0.88, 0.72), 'SPOT', name='bench lamp')
    lamp.data.spot_size, lamp.data.spot_blend = 1.0, 0.7
    L.unseen(lamp)
    L.unseen(kit.lamp((-2.0, 1.0, 1.8), (0, 0.5, top + 0.2), 160, 1.5, (0.6, 0.72, 1.0), name='window', in_air=False))
    kit.camera((0.08, -0.42, top + 0.16), (0.0, 0.3, top + 0.0), lens=55, fstop=2.0, focus=(0.0, 0.0, top + 0.01))
