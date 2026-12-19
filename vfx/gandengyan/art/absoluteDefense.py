"""防爆装甲: a barricade of riot shields standing on their own across a ruined street at night, nobody behind them;
a bomb bursts on the face of one and its fire splashes off it, none of it getting past. Cards blown back out of the blast."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.10, saturation=1.0, vignette=0.55, look='AgX - High Contrast')
FIRE = (1.0, 0.42, 0.08)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as C
    rng = np.random.default_rng(29)
    kit.world(0.012, (0.4, 0.5, 0.8))

    shell = kit.Mat('steel')
    shell.stuff((0.03, 0.032, 0.036), 0.45, Metallic=0.8, bump=shell.noise(shell.at('Object', 40.0), 1, 6, 0.6), depth=0.0006)

    def trooper(dx, dy, turn):
        # A shield of the barricade, left standing on its own: its foot on the ground, a steel prop behind holding it up.
        SH = Vector((0.04 + dx, -0.50 + dy, 0.57))
        # The shield: clear, curved, scuffed, a black band across it.
        w, h, bend = 0.62, 1.10, 0.9
        nu, nv = 40, 60
        verts, faces = [], []
        for j in range(nv + 1):
            z = (j / nv - 0.5) * h
            for i in range(nu + 1):
                a = (i / nu - 0.5) * w / bend
                verts.append((math.sin(a) * bend, -math.cos(a) * bend + bend, z))
        for j in range(nv):
            for i in range(nu):
                k = j * (nu + 1) + i
                faces.append((k, k + 1, k + nu + 2, k + nu + 1))
        shield = kit.mesh('shield', verts, faces, None)
        shield.matrix_world = Matrix.Translation(SH) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(-0.06, 4, 'X')
        shield.modifiers.new('thick', 'SOLIDIFY').thickness = 0.008
        poly = kit.Mat('polycarbonate')
        pp = poly.at('Object', 1.0)
        scuff = poly.ramp(poly.noise(poly.at('Object', 30.0), 1, 6, 0.7), 0.62, 0.72)
        sz = poly.new('ShaderNodeSeparateXYZ')
        poly.to(pp, sz.inputs[0])
        band = poly.ramp(poly.math('ABSOLUTE', poly.math('SUBTRACT', sz.outputs[2], 0.30)), 0.045, 0.035)
        poly.stuff(poly.mix(band, (0.92, 0.96, 1.0), (0.01, 0.01, 0.012)), poly.math('ADD', 0.03, poly.math('MULTIPLY', scuff, 0.25)),
                   Transmission_Weight=poly.math('SUBTRACT', 1.0, band), IOR=1.58, bump=scuff, depth=0.0005)
        shield.data.materials.append(poly.mat)
        # (its prop, behind: a steel leg from its upper back to the ground, and a foot plate)
        back = Matrix.Rotation(turn, 3, 'Z') @ Vector((0, 1, 0))
        top, foot = SH + Vector((0, 0, 0.30)) + back * 0.05, SH + back * 0.62 - Vector((0, 0, 0.56))
        L.tube('prop', [tuple(top), tuple(foot)], lambda u: 0.012, shell.mat, sides=12, rings=8)
        L.tube('prop', [tuple(SH + back * 0.06 - Vector((0, 0, 0.5))), tuple(foot)], lambda u: 0.010, shell.mat, sides=12, rings=8)

        return SH

    # The line: four of them edge to edge.
    line = [trooper(dx, dy, t) for dx, dy, t in ((-1.3, 0.12, 0.2), (-0.65, 0.03, 0.1), (0.0, 0.0, 0.02), (0.65, 0.05, -0.08))]
    SH = line[1]

    # The burst, flattened on the shield's face: fire, smoke, and what flies off it.
    face = Vector((0.12, -1.0, 0.06)).normalized()
    hit = SH + Vector((0.16, -0.04, 0.26))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=tuple(hit + face * 0.20))
    ball = bpy.context.object
    ball.scale = (0.30, 0.30, 0.12)
    ball.rotation_euler = face.to_track_quat('Z', 'Y').to_euler()
    f = kit.Mat('burst')
    fp = f.new('ShaderNodeTexCoord').outputs['Object']
    r = f.new('ShaderNodeVectorMath', operation='LENGTH')
    f.to(fp, r.inputs[0])
    turb = f.noise(fp, 3.2, 10, 0.62, 1.2)
    body = f.ramp(f.math('ADD', r.outputs['Value'], f.math('MULTIPLY', turb, -0.7)), 0.55, 0.25)
    heat = f.ramp(f.math('ADD', f.math('MULTIPLY', r.outputs['Value'], 1.2), f.math('MULTIPLY', turb, -0.9)), 0.45, 0.05)
    f.air(f.math('MULTIPLY', body, 9.0), (0.06, 0.05, 0.045), 0.3, f.mix(heat, (1.0, 0.18, 0.02), (1.0, 0.75, 0.35)), f.math('MULTIPLY', f.math('POWER', heat, 1.5), 12.0))
    ball.data.materials.append(f.mat)
    bl = kit.lamp(tuple(hit + face * 0.30), None, 260, 0.3, FIRE, 'POINT', name='burst')
    L.unseen(bl)
    sp = kit.Mat('spark')
    sp.stuff((0, 0, 0), 1.0, emit=(1.0, 0.55, 0.15), strength=sp.math('MULTIPLY', sp.new('ShaderNodeObjectInfo').outputs['Random'], 120.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(sp.mat)
    one.hide_render = True
    # (sparks only on the near side of the shield: thrown back the way the bomb came, and out past its edges)
    for i in range(70):
        d = Vector(rng.normal(0, 1, 3)).normalized()
        if d.dot(face) < 0.1:
            d = (d + face * (0.1 - d.dot(face) + 0.25)).normalized()
        at = hit + d * (0.10 + 0.8 * rng.random() ** 1.5)
        if (at - SH).dot(face) < 0.02:
            continue
        o = bpy.data.objects.new('spark', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = at
        k = 0.002 + 0.0035 * rng.random()
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = d.to_track_quat('Z', 'Y')
        o.scale = (k * 0.7, k * 0.7, k * rng.uniform(4, 12))
    # The bomb's cards, blown back out of the fire.
    for i, card in enumerate(('s7', 'h7', 'd7', 'c7')):
        d = (face + Vector(rng.normal(0, 0.55, 3))).normalized()
        c = L.card(card, rng.uniform(-0.02, 0.02), 0.0, size=0.42)
        L.aim(c, hit + d * rng.uniform(0.35, 0.6), Vector(rng.normal(0, 1, 3)) + face, spin=rng.uniform(0, 6))

    # The street: broken concrete and rubble, smoke drifting, embers.
    con = kit.scanned('street', 'concrete_floor_damaged_01', 0.7, dark=0.35, depth=0.015, rough=0.8)
    C.grid(kit, 'street', (-5, 5), (-4, 7), 300, lambda q: 0.03 * (kit.fbm(q * 1.5, 3, 5) - 0.5), con, finer=1)
    rub = kit.scanned('rubble', 'rock_boulder_cracked', 2.0, dark=0.4, depth=0.01)
    for i in range(90):
        x, y = rng.uniform(-3, 3), rng.uniform(-2.0, 4.0)
        if math.hypot(x, y + 0.2) < 0.8:
            continue
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=(x, y, 0.0))
        o = bpy.context.object
        oc, _ = kit.points(o)
        kit.put(o, oc * (1 + 0.9 * (kit.fbm(oc * 2.5 + i, i, 4) - 0.5))[:, None])
        s = rng.uniform(0.02, 0.09)
        o.scale = (s * rng.uniform(0.7, 1.5), s * rng.uniform(0.7, 1.5), s * 0.6)
        o.rotation_euler = (0, 0, rng.uniform(0, 6))
        o.data.materials.append(rub)
    C.mist(kit, (0, 2.0, 1.5), (9.0, 9.0, 3.2), (0.62, 0.60, 0.58), low=0.8, thick=0.5, base=0.006, high=0.035, size=1.3, forward=0.5)
    C.motes(kit, rng, 140, ((-2.5, 2.5), (-2.0, 3.0), (0.2, 3.0)), (1.0, 0.45, 0.1), power=40, name='ember')

    kit.lamp((-2.5, 2.5, 2.6), (0, 0, 1.3), 60, 1.0, (0.55, 0.62, 0.85), name='behind')
    kit.camera((0.55, -2.7, 0.55), (-0.3, -0.4, 0.72), lens=32, fstop=2.8, focus=tuple(SH + Vector((0.1, -0.1, 0.1))))
    C.unseen_lamps()
