"""防爆装甲: a line of riot shields locked across a ruined street at night, the men behind them only dark helmets over the rims;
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

    def trooper(dx, dy, turn):
        # A man of the line: braced, his shield before him on his left arm, his right hand at its edge.
        SH = Vector((0.04 + dx, -0.50 + dy, 1.08))
        p = L.Person(L.MAN, skin='young_asian_male', clothes=('male_worksuit01', 'shoes05'), hair='short02')
        p.leg('L', forward=18, knee=22)
        p.leg('R', forward=-14, knee=8)
        p.bend(forward=10)
        p.look(down=4)
        p.reach('L', (SH.x + 0.06, SH.y + 0.10, SH.z + 0.05))
        p.reach('R', (SH.x - 0.24, SH.y + 0.08, SH.z - 0.10))
        gear = kit.Mat('gear')
        gp = gear.at('Object', 4.0)
        gear.stuff(gear.mix(gear.ramp(gear.noise(gp, 3, 6, 0.6), 0.3, 0.7), (0.020, 0.022, 0.026), (0.035, 0.038, 0.044)), 0.62,
                   bump=gear.scan('rough_linen', 'disp', gear.at('Object', 7.0)), depth=0.003, Sheen_Weight=0.3)
        p.make('man', at=(dx, dy, -0.03), mats={k: gear.mat for k in ('male_worksuit01', 'shoes05', 'skin', 'eyes', 'eyebrows', 'eyelashes', 'hair')})
        vest, skirt = L.robe(p, gear.mat, hood=False, loose=0.035)[:2]
        bpy.data.objects.remove(skirt)

        # His helmet, and its visor down over his face.
        eyes = Vector(p.mid_eyes())
        shell = kit.Mat('helmet')
        shell.stuff((0.018, 0.02, 0.024), 0.3, Coat_Weight=0.6, Coat_Roughness=0.15)
        hc = eyes + Vector((0, 0.035, 0.03))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.148, location=tuple(hc))
        helm = bpy.context.object
        helm.scale = (1.0, 1.12, 1.02)
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(helm.data)
        # (open at the face, below the brow, and short of the neck behind)
        gone = [v for v in bm.verts if (v.co.y < -0.05 and v.co.z < 0.035) or v.co.z < -0.10]
        bmesh.ops.delete(bm, geom=gone, context='VERTS')
        bm.to_mesh(helm.data)
        bm.free()
        helm.data.polygons.foreach_set('use_smooth', np.ones(len(helm.data.polygons), bool))
        helm.modifiers.new('thick', 'SOLIDIFY').thickness = 0.012
        helm.data.materials.append(shell.mat)
        visor = kit.Mat('visor')
        visor.stuff((0.9, 0.95, 1.0), 0.04, Transmission_Weight=1.0, IOR=1.5, Coat_Weight=1.0)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.168, location=tuple(hc + Vector((0, 0.005, 0))))
        vo = bpy.context.object
        vo.scale = (1.0, 1.1, 1.0)
        bm = bmesh.new()
        bm.from_mesh(vo.data)
        keep = lambda v: v.co.y < -0.06 and -0.14 < v.co.z < 0.06
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(v)], context='VERTS')
        bm.to_mesh(vo.data)
        bm.free()
        vo.data.polygons.foreach_set('use_smooth', np.ones(len(vo.data.polygons), bool))
        vo.modifiers.new('thick', 'SOLIDIFY').thickness = 0.004
        vo.data.materials.append(visor.mat)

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
        # (its grip, behind)
        grip = L.box('grip', tuple(SH + Vector((0.06, 0.06, 0.05))), (0.03, 0.03, 0.16))
        grip.data.materials.append(shell.mat)

        return SH

    # The line: four of them shoulder to shoulder, shields locked.
    line = [trooper(dx, dy, t) for dx, dy, t in ((-1.3, 0.12, 0.2), (-0.65, 0.03, 0.1), (0.0, 0.0, 0.02), (0.65, 0.05, -0.08))]
    SH = line[1]

    # The burst, flattened on the shield's face: fire, smoke, and what flies off it.
    face = Vector((0.12, -1.0, 0.06)).normalized()
    hit = SH + Vector((0.16, -0.04, 0.26))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=tuple(hit + face * 0.20))
    ball = bpy.context.object
    ball.scale = (0.36, 0.36, 0.14)
    ball.rotation_euler = face.to_track_quat('Z', 'Y').to_euler()
    f = kit.Mat('burst')
    fp = f.new('ShaderNodeTexCoord').outputs['Object']
    r = f.new('ShaderNodeVectorMath', operation='LENGTH')
    f.to(fp, r.inputs[0])
    turb = f.noise(fp, 3.2, 10, 0.62, 1.2)
    body = f.ramp(f.math('ADD', r.outputs['Value'], f.math('MULTIPLY', turb, -0.7)), 0.55, 0.25)
    heat = f.ramp(f.math('ADD', f.math('MULTIPLY', r.outputs['Value'], 1.2), f.math('MULTIPLY', turb, -0.9)), 0.45, 0.05)
    f.air(f.math('MULTIPLY', body, 9.0), (0.06, 0.05, 0.045), 0.3, f.mix(heat, (1.0, 0.18, 0.02), (1.0, 0.75, 0.35)), f.math('MULTIPLY', f.math('POWER', heat, 1.5), 28.0))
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
    kit.camera((0.55, -3.2, 0.95), (-0.3, -0.4, 1.25), lens=34, fstop=2.8, focus=tuple(SH + Vector((0.1, -0.1, 0.1))))
    C.unseen_lamps()
