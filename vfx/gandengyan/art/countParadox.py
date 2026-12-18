"""单双悖论: the scientist holds up one playing card, and it comes apart into two the same."""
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
    b.inputs['Emission Strength'].default_value = 1.5
    return m


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(91)
    kit.world(0.02, hdri='vintage_measuring_lab', turn=2.2)

    # The scientist: his right hand up by his head, the card in it; he looks at it.
    s = L.scientist()
    at, turn = (0, 0, 0), -0.25
    s.reach('R', (-0.30, -0.30, 1.78), at=at, turn=turn, pole=(-0.6, 0.3, -1))
    s.limb('L', (0.18, -0.25, -1), (0.1, -0.9, -0.2))
    s.look(down=-10, turn=-28, tilt=-6)
    s.bend(turn=-6)
    b = s.b
    w, i_, l_ = (b.bones[k + '.R'][1] for k in ('wrist', 'finger2-1', 'finger5-1'))
    across = (l_ - i_) / np.linalg.norm(l_ - i_)
    for f in range(3, 6):
        for k, dd in ((1, 50), (2, 70), (3, 45)):
            b.turn(f'finger{f}-{k}.R', tuple(across), dd)
    b.turn('finger2-2.R', tuple(across), 15)
    b.turn('wrist.R', tuple(across), -10)
    objs = L.make_scientist(s, at=at, turn=turn, size=1.0, sub=2)
    tipI = Vector(s.where('finger2-3.R', 'tail'))
    tipT = Vector(s.where('finger1-3.R', 'tail'))
    grip = (tipI + tipT) / 2
    eyes = Vector(s.mid_eyes())
    print('grip', grip, 'eyes', eyes)

    # The card, and the card coming out of it: the same card, twice.
    cam = Vector((0.12, -1.25, 1.62))
    face = 'h1'
    size = 0.46
    toward = (cam - grip).normalized()
    sideways = toward.cross(Vector((0, 0, 1))).normalized()
    one = L.card(face, 0.04, 0.0, size=size)
    L.aim(one, grip + Vector((0, 0, 0.055)), toward, spin=-0.16)
    two = L.card(face, 0.04, 0.0, size=size)
    off = sideways * -0.15 + Vector((0, 0, 0.03)) - toward * 0.015
    L.aim(two, grip + Vector((0, 0, 0.055)) + off, toward, spin=0.16)
    # what is between them as it parts: the card's own print, thin, again and again
    for k, u in enumerate((0.36, 0.66)):
        g = L.card(face, 0.04, 0.0, size=size, front=ghost_print(face, 0.14, f'ghost {k}'), back=ghost_print('back', 0.12, f'ghost back {k}'))
        L.aim(g, grip + Vector((0, 0, 0.055)) + off * u + toward * 0.002 * k, toward, spin=-0.16 + 0.32 * u)
    L.unseen(kit.lamp(tuple(grip + Vector((0, 0, 0.06)) + off * 0.5 + toward * 0.08), None, 4, 0.04, SPLIT, 'POINT', name='split'))
    L.specks(60, tuple(grip + Vector((-0.15, -0.1, -0.05))), tuple(grip + Vector((0.1, 0.05, 0.2))), SPLIT, 50, size=(0.0004, 0.0012), seed=4)

    # The laboratory behind him, far and dim, its glass catching the light.
    for pid, where, sc, rot in (('chemistry_set', (-0.9, 2.2, 0.95), 1.0, 0.3), ('vintage_microscope', (0.9, 2.0, 0.95), 1.0, -0.6)):
        got = L.model(pid)
        L.place(got, Matrix.Translation(where) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(sc, 4))
    bench = kit.Mat('bench')
    bench.stuff((0.06, 0.06, 0.065), 0.35)
    L.cuboid('bench', (-2.5, 1.7, 0.0), (2.5, 2.6, 0.95), bench.mat, bevel=0.01)
    wall = kit.Mat('wall')
    wall.stuff((0.07, 0.08, 0.09), 0.8)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 3.0, 2), rotation=(math.pi / 2, 0, 0))
    wo = bpy.context.object
    wo.scale = (10, 5, 1)
    wo.data.materials.append(wall.mat)
    for i in range(14):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rng.uniform(0.01, 0.03), location=(rng.uniform(-2.5, 2.5), rng.uniform(2.2, 2.9), rng.uniform(1.2, 2.8)))
        bpy.context.object.data.materials.append(L.glow('bokeh', (1.0, 0.75, 0.45) if i % 3 else (0.5, 0.75, 1.0), 14.0))
    bpy.ops.mesh.primitive_plane_add(size=30)
    fl = kit.Mat('floor')
    fl.stuff((0.05, 0.05, 0.05), 0.4)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, 1.5, 1.8), (8, 4, 3.6), 0.003, (0.8, 0.8, 0.85), 0.5)

    kit.lamp((-1.8, -1.6, 2.4), tuple(eyes), 220, 1.2, (1.0, 0.86, 0.70), name='key')
    kit.lamp((1.6, 1.4, 2.2), tuple(eyes), 260, 0.6, (0.55, 0.7, 1.0), name='rim')
    kit.lamp((0.5, -2.0, 1.0), tuple(eyes), 25, 1.5, (0.7, 0.75, 0.9), name='fill', in_air=False)
    kit.camera(tuple(cam), tuple(grip + Vector((0.06, 0.05, -0.05))), lens=42, fstop=2.0, focus=tuple(grip + Vector((0, 0, 0.055))))
