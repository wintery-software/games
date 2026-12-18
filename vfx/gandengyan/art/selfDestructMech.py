"""自爆卡车: a squat, heavy walking machine, its chest one big bomb, the clock in it running down: 00:03."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
RED = (1.0, 0.06, 0.02)
SEGS = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abcdg', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'}


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector, Euler
    rng = np.random.default_rng(41)
    kit.world(0.01, (0.4, 0.45, 0.55))

    # Its paint: dull green-grey over steel, chipped at its edges, sooted, rained on.
    paint = kit.Mat('paint')
    pp = paint.at('Object', 1.6)
    chip = paint.ramp(paint.noise(paint.at('Object', 7.0), 1.0, 8, 0.75), 0.56, 0.60)
    grime = paint.ramp(paint.noise(paint.at(), 4, 8, 0.65), 0.40, 0.8)
    streak = paint.ramp(paint.noise(paint.at('Object', (8, 8, 0.35)), 4, 6, 0.6), 0.45, 0.8)
    scratch = paint.ramp(paint.noise(paint.at('Object', (1, 30, 1)), 30, 4, 0.7), 0.62, 0.70)
    wpos = paint.new('ShaderNodeSeparateXYZ')
    paint.to(paint.new('ShaderNodeNewGeometry').outputs['Position'], wpos.inputs[0])
    mud = paint.math('MULTIPLY', paint.ramp(wpos.outputs[2], 0.75, 0.15), paint.ramp(paint.noise(paint.at(), 6, 8, 0.7), 0.35, 0.65))
    base = paint.mix(paint.ramp(paint.noise(paint.at(), 2.5, 6, 0.6), 0.3, 0.7), (0.075, 0.085, 0.055), (0.12, 0.13, 0.085))
    base = paint.mix(paint.math('MULTIPLY', paint.math('ADD', grime, streak), 0.5), base, (0.03, 0.028, 0.025))
    base = paint.mix(paint.math('MULTIPLY', mud, 0.8), base, (0.07, 0.055, 0.04))
    bare = paint.math('MAXIMUM', chip, scratch)
    col = paint.mix(bare, base, (0.30, 0.29, 0.28))
    paint.stuff(col, paint.mix(bare, paint.mix(grime, (0.48,) * 3, (0.75,) * 3), (0.30,) * 3), paint.mix(bare, (0.0,) * 3, (1.0,) * 3),
                paint.math('ADD', paint.math('MULTIPLY', paint.noise(paint.at(), 60, 6, 0.6), 0.25), paint.math('MULTIPLY', bare, -0.6)), 0.002)
    steel = kit.Mat('steel')
    steel.stuff((0.35, 0.34, 0.33), steel.ramp(steel.noise(steel.at('Object', (1, 1, 12)), 40, 5), 0.3, 0.7, 0.12, 0.35), 1.0)
    darkm = kit.Mat('dark')
    darkm.stuff((0.03, 0.03, 0.032), 0.45, 0.6, darkm.noise(darkm.at(), 50, 5), 0.002)
    hazard = kit.Mat('hazard')
    hp = hazard.new('ShaderNodeTexCoord').outputs['Object']
    sep = hazard.new('ShaderNodeSeparateXYZ')
    hazard.to(hp, sep.inputs[0])
    stripe = hazard.ramp(hazard.math('FRACT', hazard.math('MULTIPLY', hazard.math('ADD', sep.outputs[0], sep.outputs[2]), 9.0)), 0.48, 0.52)
    hwear = hazard.ramp(hazard.noise(hazard.at('Object', 6.0), 1.0, 8, 0.7), 0.62, 0.68)
    hazard.stuff(hazard.mix(hwear, hazard.mix(stripe, (0.62, 0.40, 0.02), (0.015, 0.015, 0.015)), (0.3, 0.29, 0.28)), hazard.mix(hwear, (0.45,) * 3, (0.3,) * 3), hazard.mix(hwear, (0,) * 3, (1,) * 3))

    def box(name, size, at, rot=(0, 0, 0), bevel=0.04, mat=None, parent=None):
        bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
        o = bpy.context.object
        o.name = name
        o.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bv = o.modifiers.new('round', 'BEVEL')
        bv.width, bv.segments = bevel, 5
        bpy.ops.object.shade_smooth()
        o.data.materials.append(mat or paint.mat)
        if parent:
            bpy.context.view_layer.update()
            o.parent, o.matrix_parent_inverse = parent, parent.matrix_world.inverted()
        return o

    def rod(name, a, z, r, mat=None, parent=None, verts=32):
        a, z = np.array(a, float), np.array(z, float)
        d = z - a
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=np.linalg.norm(d))
        o = bpy.context.object
        o.name = name
        o.matrix_world = Matrix.Translation((a + z) / 2) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
        bv = o.modifiers.new('round', 'BEVEL')
        bv.width, bv.segments = min(0.01, r * 0.2), 3
        bpy.ops.object.shade_smooth()
        o.data.materials.append(mat or steel.mat)
        if parent:
            bpy.context.view_layer.update()
            o.parent, o.matrix_parent_inverse = parent, parent.matrix_world.inverted()
        return o

    def ball(name, at, r, mat=None, parent=None):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=48, ring_count=24)
        o = bpy.context.object
        o.name = name
        bpy.ops.object.shade_smooth()
        o.data.materials.append(mat or darkm.mat)
        if parent:
            bpy.context.view_layer.update()
            o.parent, o.matrix_parent_inverse = parent, parent.matrix_world.inverted()
        return o

    # Its body: hips, a squat barrel of a chest, a little armoured head sunk between great shoulders.
    hips = box('hips', (0.72, 0.52, 0.30), (0, 0.05, 0.86), bevel=0.06)
    torso = box('torso', (1.28, 0.92, 0.88), (0, 0.02, 1.46), (math.radians(8), 0, 0), bevel=0.11, parent=hips)
    box('belly plates', (0.86, 0.70, 0.22), (0, -0.04, 1.03), (math.radians(4), 0, 0), bevel=0.05, parent=torso)
    head = box('head', (0.48, 0.44, 0.30), (0, -0.06, 2.00), (math.radians(4), 0, 0), bevel=0.07, parent=torso)
    box('brow', (0.52, 0.12, 0.07), (0, -0.27, 2.10), (math.radians(-8), 0, 0), bevel=0.025, parent=head)
    visor = kit.Mat('visor')
    visor.stuff((0.02, 0.01, 0.0), 0.1, emit=(1.0, 0.35, 0.05), strength=30.0, Coat_Weight=1.0)
    box('visor', (0.32, 0.06, 0.05), (0, -0.28, 2.02), bevel=0.012, mat=visor.mat, parent=head)
    kit.lamp((0, -0.42, 2.0), None, 3, 0.05, (1.0, 0.35, 0.05), 'POINT', name='visor')
    for s in (-1, 1):
        sh = box('shoulder', (0.48, 0.62, 0.44), (s * 0.84, 0.02, 1.78), (0, s * math.radians(-12), 0), bevel=0.12, parent=torso)
        box('shoulder plate', (0.52, 0.66, 0.12), (s * 0.88, 0.02, 2.02), (0, s * math.radians(-18), 0), bevel=0.05, mat=hazard.mat, parent=sh)
        ball('shoulder joint', (s * 0.72, 0.02, 1.62), 0.17, parent=sh)
        up = rod('upper arm', (s * 0.80, -0.02, 1.55), (s * 0.92, -0.22, 1.10), 0.13, paint.mat, parent=sh)
        rod('piston', (s * 0.62, 0.10, 1.70), (s * 0.80, -0.18, 1.18), 0.028, parent=up, verts=20)
        ball('elbow', (s * 0.92, -0.22, 1.08), 0.15, parent=up)
        fa = box('forearm', (0.36, 0.38, 0.62), (s * 0.96, -0.36, 0.80), (math.radians(-22), 0, s * math.radians(4)), bevel=0.08, parent=up)
        box('forearm plate', (0.40, 0.10, 0.50), (s * 0.97, -0.56, 0.84), (math.radians(-22), 0, s * math.radians(4)), bevel=0.03, parent=fa)
        hand = box('fist', (0.34, 0.34, 0.28), (s * 0.97, -0.48, 0.46), (math.radians(-15), 0, 0), bevel=0.06, mat=darkm.mat, parent=fa)
        for k in (-1, 0, 1):
            box('finger', (0.10, 0.14, 0.27), (s * 0.97 + k * 0.11, -0.56, 0.27), (math.radians(-12), 0, 0), bevel=0.025, mat=steel.mat, parent=hand)
        rod('hose', (s * 0.62, 0.30, 1.45), (s * 0.98, -0.18, 0.98), 0.03, darkm.mat, parent=fa, verts=16)
        # (Legs: short, braced wide.)
        th = rod('thigh', (s * 0.32, 0.08, 0.82), (s * 0.52, -0.02, 0.48), 0.15, paint.mat, parent=hips)
        ball('hip joint', (s * 0.32, 0.08, 0.84), 0.17, parent=hips)
        ball('knee', (s * 0.53, -0.04, 0.46), 0.16, parent=th)
        shin = box('shin', (0.36, 0.42, 0.48), (s * 0.55, 0.0, 0.26), (math.radians(6), 0, 0), bevel=0.07, parent=th)
        box('foot', (0.42, 0.62, 0.15), (s * 0.56, -0.08, 0.075), bevel=0.04, mat=darkm.mat, parent=shin)
        rod('exhaust', (s * 0.40, 0.50, 1.6), (s * 0.40, 0.58, 2.25), 0.06, darkm.mat, parent=torso)

    # (Armour round the drum, plates on its flanks, a hatch on top.)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.45, minor_radius=0.05, major_segments=96, minor_segments=16, location=(0, -0.47, 1.48), rotation=(math.pi / 2, 0, 0))
    ring = bpy.context.object
    ring.name = 'drum armour'
    bpy.ops.object.shade_smooth()
    ring.data.materials.append(paint.mat)
    for s in (-1, 1):
        box('flank', (0.10, 0.70, 0.62), (s * 0.66, 0.0, 1.42), (math.radians(8), 0, 0), bevel=0.03, parent=torso)
        for z in (1.2, 1.42, 1.64):
            ball('flank bolt', (s * 0.715, -0.28, z), 0.02, steel.mat, parent=torso)
    box('hatch', (0.60, 0.45, 0.08), (0, 0.18, 1.92), (math.radians(8), 0, 0), bevel=0.03, mat=darkm.mat, parent=torso)

    # The bomb: a drum in its chest under hazard stripes, the clock behind glass, cables in.
    face_y = -0.50
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.40, depth=0.18, location=(0, face_y + 0.02, 1.48), rotation=(math.pi / 2, 0, 0))
    drum = bpy.context.object
    drum.name = 'bomb'
    bv = drum.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments = 0.02, 4
    bpy.ops.object.shade_smooth()
    dh = kit.Mat('drum stripes')
    dsep = dh.new('ShaderNodeSeparateXYZ')
    dh.to(dh.new('ShaderNodeTexCoord').outputs['Object'], dsep.inputs[0])
    dstripe = dh.ramp(dh.math('FRACT', dh.math('MULTIPLY', dh.math('ADD', dsep.outputs[0], dsep.outputs[1]), 7.0)), 0.48, 0.52)
    dwear = dh.ramp(dh.noise(dh.at('Object', 6.0), 1.0, 8, 0.7), 0.62, 0.68)
    dh.stuff(dh.mix(dwear, dh.mix(dstripe, (0.62, 0.40, 0.02), (0.015, 0.015, 0.015)), (0.3, 0.29, 0.28)), dh.mix(dwear, (0.45,) * 3, (0.3,) * 3), dh.mix(dwear, (0,) * 3, (1,) * 3))
    drum.data.materials.append(dh.mat)
    for k in range(20):
        a = 2 * math.pi * k / 20
        ball('bolt', (0.37 * math.cos(a), face_y - 0.075, 1.48 + 0.37 * math.sin(a)), 0.018, steel.mat, parent=drum)
    bpy.context.view_layer.update()
    drum.parent, drum.matrix_parent_inverse = torso, torso.matrix_world.inverted()
    box('clock', (0.56, 0.06, 0.24), (0, face_y - 0.08, 1.50), bevel=0.02, mat=darkm.mat, parent=drum)
    box('bezel', (0.62, 0.05, 0.30), (0, face_y - 0.065, 1.50), bevel=0.02, mat=steel.mat, parent=drum)
    lit = kit.Mat('digit')
    lit.stuff((0.05, 0.0, 0.0), 0.3, emit=RED, strength=60.0)
    dim = kit.Mat('digit off')
    dim.stuff((0.03, 0.005, 0.004), 0.25, emit=RED, strength=0.25)
    w, h, t = 0.072, 0.15, 0.016
    seg_at = {'a': (0, h / 2, 0), 'b': (w / 2, h / 4, 1), 'c': (w / 2, -h / 4, 1), 'd': (0, -h / 2, 0), 'e': (-w / 2, -h / 4, 1), 'f': (-w / 2, h / 4, 1), 'g': (0, 0, 0)}
    text = '00:03'
    xs = [-0.20, -0.105, 0.0, 0.105, 0.20]
    dy = face_y - 0.115
    for ch, x in zip(text, xs):
        if ch == ':':
            for z in (0.035, -0.035):
                box('colon', (0.016, 0.01, 0.016), (x, dy, 1.50 + z), bevel=0.004, mat=lit.mat, parent=drum)
            continue
        for k, (sx, sz, vert) in seg_at.items():
            on = k in SEGS[ch]
            size = (t, 0.008, h / 2 - t * 0.6) if vert else (w - t * 0.6, 0.008, t)
            box('seg', size, (x + sx + sz * 0.10, dy, 1.50 + sz), (0, math.radians(-6) if vert else 0, 0), bevel=0.003, mat=lit.mat if on else dim.mat, parent=drum)
    kit.lamp((0, face_y - 0.35, 1.50), None, 30, 0.12, RED, 'POINT', name='clock')
    glass = kit.Mat('glass')
    glass.stuff((0.9, 0.9, 0.9), 0.03, Transmission_Weight=1.0, IOR=1.5)
    box('glass', (0.54, 0.008, 0.22), (0, dy - 0.012, 1.50), bevel=0.003, mat=glass.mat, parent=drum)
    warn = kit.Mat('warning')
    warn.stuff((0.1, 0.0, 0.0), 0.2, emit=RED, strength=80.0)
    for s in (-1, 1):
        ball('warning', (s * 0.32, face_y - 0.05, 1.78), 0.03, warn.mat, parent=drum)
    cable = kit.Mat('cable')
    cable.stuff((0.02, 0.02, 0.02), 0.4)
    for k, (a, z, c) in enumerate((((-0.36, face_y + 0.02, 1.28), (-0.55, -0.40, 1.10), (0.6, 0.05, 0.02)), ((0.36, face_y + 0.02, 1.30), (0.55, -0.40, 1.12), (0.02, 0.08, 0.5)),
                                   ((-0.30, face_y, 1.72), (-0.52, -0.42, 1.88), (0.02, 0.02, 0.02)), ((0.25, face_y, 1.76), (0.50, -0.42, 1.90), (0.55, 0.42, 0.02)))):
        cm = kit.Mat('cable')
        cm.stuff(c, 0.35, Coat_Weight=0.5)
        path = lm.sag(np.array(a), np.array(z), -0.05 if k > 1 else 0.06, 20) + [0, -0.03, 0]
        kit.horn('cable', path, lambda u: 0.014, cm.mat, rings=60, sides=12, ridge=0, waves=1, flat=1.0)

    # Steam from its vents; the street round it, wet, in fog; a sodium lamp far off.
    lines = []
    for s in (-1, 1):
        a = np.array([s * 0.40, 0.58, 2.27])
        lines.append((a, a + [s * 0.25, 0.4, 0.9], 0.04, 0.35))
    lm.streams('steam', (0, 0.9, 2.6), (2.0, 2.0, 1.6), lines, 2.5, (0.8, 0.8, 0.8), 0.4, warp=0.2, scale=5.0, lo=0.35, hi=0.7)
    bpy.ops.mesh.primitive_plane_add(size=16, location=(0, 3, 0))
    g = bpy.context.object
    fl = kit.Mat('street')
    fp = fl.at('Object', 0.5)
    pud = fl.ramp(fl.noise(fl.at(), 1.1, 6, 0.6), 0.42, 0.62)
    fl.stuff(fl.mix(1.0, fl.scan('asphalt_02', 'diff', fp), (0.35, 0.35, 0.37), 'MULTIPLY'), fl.mix(pud, fl.scan('asphalt_02', 'rough', fp), (0.03,) * 3), bump=fl.scan('asphalt_02', 'disp', fp), depth=0.004)
    g.data.materials.append(fl.mat)
    kit.finer(g, 4, True)
    lm.haze('fog', (0, 3, 2), (10, 9, 4.2), 0.05, (0.6, 0.62, 0.68), scale=1.1, base=0.007)
    lm.motes('rain', 600, (-2.2, -1.5, 0.0), (2.2, 3.0, 3.2), (0.0004, 0.0009), colour=(0.7, 0.72, 0.78), seed=6, stretch=40)
    kit.lamp((-2.6, 5.5, 4.0), None, 1800, 0.3, (1.0, 0.55, 0.22), 'POINT', name='sodium')
    kit.lamp((2.4, 2.0, 3.4), (0, 0, 1.4), 420, 0.8, (0.55, 0.68, 1.0), name='rim', in_air=False)
    kit.lamp((-2.2, -1.6, 3.6), (0, 0, 1.4), 520, 0.6, (1.0, 0.62, 0.30), name='street lamp')
    kit.lamp((-1.8, -2.4, 3.0), (0, 0, 1.3), 140, 1.4, (0.6, 0.7, 0.9), name='fill', in_air=False)
    kit.camera((1.05, -3.05, 0.55), (0.0, 0.0, 1.30), lens=28, fstop=2.8, focus=(0, face_y - 0.12, 1.5))
