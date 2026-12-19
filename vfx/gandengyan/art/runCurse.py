"""连号钞票: five new banknotes spread out over a dark desk, their serial numbers running one after the next, the last digits lit red
under a desk lamp; more of the same bundle, banded, behind."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.07, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
W, H = 0.156, 0.076
SERIAL = 'WY 0031{:03d}'
FIRST = 415
RED = (0.75, 0.05, 0.04)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(3)
    kit.world(0.01, (0.4, 0.45, 0.55))

    # A note's paper: pale teal, waves of fine line across it, a darker frame, a round seal with its worth.
    paper = kit.Mat('note')
    op = paper.new('ShaderNodeTexCoord').outputs['Object']
    sep = paper.new('ShaderNodeSeparateXYZ')
    paper.to(op, sep.inputs[0])
    x, _, z = sep.outputs
    wave = paper.math('SINE', paper.math('MULTIPLY', paper.math('ADD', z, paper.math('MULTIPLY', paper.math('SINE', paper.math('MULTIPLY', x, 60.0)), 0.004)), 2600.0))
    lines = paper.ramp(wave, 0.85, 0.98)
    frame = paper.math('MAXIMUM', paper.ramp(paper.math('ABSOLUTE', x), W / 2 - 0.010, W / 2 - 0.008), paper.ramp(paper.math('ABSOLUTE', z), H / 2 - 0.009, H / 2 - 0.007))
    seal_r = paper.math('SQRT', paper.math('ADD', paper.math('POWER', paper.math('SUBTRACT', x, -0.040), 2), paper.math('POWER', z, 2)))
    seal = paper.math('MULTIPLY', paper.ramp(seal_r, 0.019, 0.017), paper.ramp(seal_r, 0.012, 0.014))
    ink = paper.math('MINIMUM', 1.0, paper.math('ADD', paper.math('ADD', paper.math('MULTIPLY', lines, 0.35), frame), seal))
    colour = paper.mix(ink, (0.72, 0.80, 0.74), (0.10, 0.30, 0.28))
    paper.stuff(colour, 0.62, bump=paper.noise(paper.at('Object', 400.0), 1, 4), depth=0.00005, Sheen_Weight=0.2)
    dark = kit.Mat('note ink')
    dark.stuff((0.05, 0.16, 0.15), 0.5)
    red = kit.Mat('serial')
    red.stuff(RED, 0.4)
    lit = kit.Mat('serial lit')
    lit.stuff(RED, 0.3, emit=(1.0, 0.12, 0.05), strength=6.0)
    fnt = L.font(True, True)

    def note(i, M, glow=False):
        """One note, flat in its own x and z, its face toward -y; moved by M."""
        root = bpy.data.objects.new('note', None)
        bpy.context.scene.collection.objects.link(root)
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
        o = bpy.context.object
        o.scale = (W, H, 1)
        bpy.ops.object.transform_apply(scale=True)
        # (a little bowed, as new paper is)
        o.data.materials.append(paper.mat)
        o.parent = root
        for body, size, at, mat in (('100', 0.016, (0.045, -0.0004, 0.012), dark.mat), ('100', 0.010, (-0.040, -0.0004, -0.0035), dark.mat)):
            t = L.text(body, size, mat, at=at, f=fnt)
            t.parent = root
        serial = SERIAL.format(FIRST + i)
        t = L.text(serial[:-3], 0.0085, red.mat, at=(-0.022, -0.0004, 0.026), f=fnt, align='RIGHT')
        t.parent = root
        t = L.text(serial[-3:], 0.0085, lit.mat if glow else red.mat, at=(-0.0215, -0.0004, 0.026), f=fnt, align='LEFT')
        t.parent = root
        root.matrix_world = M
        return root

    # The spread: five notes, each a step down and to the right of the last and over it, so the number on each shows.
    for i in range(5):
        M = Matrix.Translation((-0.050 + 0.024 * i, -0.014 * i, 0.100 - 0.0145 * i)) @ Matrix.Rotation(math.radians(-6), 4, 'Y') @ Matrix.Rotation(math.radians(-14), 4, 'X')
        note(i, M, glow=True)
    # (the rest of the bundle, banded, lying behind)
    band = kit.Mat('band')
    band.stuff((0.75, 0.62, 0.40), 0.55)
    for k in range(2):
        base = Vector((0.10 - 0.20 * k, 0.16 + 0.03 * k, 0.0))
        for j in range(14):
            M = Matrix.Translation(base + Vector((rng.normal(0, 0.0008), rng.normal(0, 0.0008), 0.0006 * j))) @ Matrix.Rotation(math.radians(8 - 20 * k), 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
            note(30 + 14 * k + j, M)
        L.cuboid('band', tuple(base + Vector((-0.012, -H / 2 - 0.001, -0.0005))), tuple(base + Vector((0.012, H / 2 + 0.001, 0.0006 * 14 + 0.0008))), band.mat)

    # The desk: dark wood, a lamp's pool of light on it.
    wood = kit.Mat('desk')
    wp = wood.at('Object', 2.0)
    wood.stuff(wood.mix(1.0, wood.scan('wood_planks_grey', 'diff', wp), (0.12, 0.07, 0.04), 'MULTIPLY'), 0.35, bump=wood.scan('wood_planks_grey', 'disp', wp), depth=0.001, Coat_Weight=0.6, Coat_Roughness=0.1)
    bpy.ops.mesh.primitive_plane_add(size=3, location=(0, 0.3, -0.001))
    bpy.context.object.data.materials.append(wood.mat)

    lamp = kit.lamp((0.18, -0.10, 0.45), (0, 0.02, 0.05), 14, 0.06, (1.0, 0.82, 0.60), 'SPOT', name='desk lamp')
    lamp.data.spot_size, lamp.data.spot_blend = math.radians(55), 0.6
    L.unseen(kit.lamp((-0.6, 0.5, 0.4), (0, 0, 0.05), 6, 0.6, (0.5, 0.62, 1.0), name='cold', in_air=False))
    L.unseen(kit.lamp((0.0, 0.0, 0.03), None, 0.06, 0.02, (1.0, 0.15, 0.05), 'POINT', name='red'))
    kit.camera((0.0, -0.36, 0.13), (0.0, 0.0, 0.072), lens=50, fstop=4.0, focus=(-0.01, -0.01, 0.085))
