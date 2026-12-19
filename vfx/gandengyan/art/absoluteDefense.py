"""绝对防御: a dome of light over a hooded man in a ruined street; a bomb thrown at it bursts on the dome and does not get in."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.10, saturation=1.0, vignette=0.55, look='AgX - High Contrast')
SHIELD = (0.25, 0.75, 1.0)
FIRE = (1.0, 0.42, 0.08)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(19)
    kit.world(0.015, (0.4, 0.5, 0.8))

    b, posed, mid, cloak = L.hooded_man(kit, eyes_glow=(0.5, 0.85, 1.0))
    print('mid', mid)

    # The dome: a shell of light in cells, clear between them, brightest at its edge and where the bomb strikes.
    C, R = Vector((0, 0, 0.35)), 1.45
    hit_dir = Vector((-0.50, -0.58, 0.66)).normalized()
    hit = C + hit_dir * R
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=R, location=tuple(C))
    dome = bpy.context.object
    co, _ = kit.points(dome)
    dome.data.polygons.foreach_set('use_smooth', np.ones(len(dome.data.polygons), bool))
    m = kit.Mat('shield')
    p = m.new('ShaderNodeTexCoord').outputs['Object']
    cells = m.crack(p, 4.2, 0.9)
    edge = m.ramp(cells, 0.022, 0.0)
    rim = m.ramp(m.new('ShaderNodeLayerWeight').outputs['Facing'], 0.55, 1.0)
    dv = m.new('ShaderNodeVectorMath', operation='DISTANCE')
    m.to(m.new('ShaderNodeNewGeometry').outputs['Position'], dv.inputs[0])
    dv.inputs[1].default_value = tuple(hit)
    near = m.ramp(dv.outputs['Value'], 1.1, 0.0)
    wave = m.math('ADD', m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', dv.outputs['Value'], 0.62)), 0.05, 0.0), 1.2), m.math('MULTIPLY', m.ramp(m.math('ABSOLUTE', m.math('SUBTRACT', dv.outputs['Value'], 0.95)), 0.04, 0.0), 0.6))
    flick = m.ramp(m.noise(p, 3, 4, 0.5), 0.3, 0.7, 0.4, 1.0)
    glow = m.math('ADD', m.math('MULTIPLY', edge, m.math('ADD', 0.08, m.math('ADD', m.math('MULTIPLY', near, 2.0), m.math('MULTIPLY', rim, 0.6)))), m.math('ADD', m.math('MULTIPLY', m.math('POWER', rim, 2.0), 0.7), m.math('ADD', m.math('MULTIPLY', m.math('POWER', near, 2.0), 0.9), wave)))
    glow = m.math('MULTIPLY', glow, flick)
    m.t.nodes.remove(m.out)
    m.out = m.new('ShaderNodeOutputMaterial')
    em = m.new('ShaderNodeEmission')
    m.to(m.mix(m.math('MULTIPLY', near, 0.6), SHIELD, (0.85, 0.95, 1.0)), em.inputs[0])
    m.to(m.math('MULTIPLY', glow, 9.0), em.inputs[1])
    glass = m.new('ShaderNodeBsdfGlass')
    glass.inputs['Roughness'].default_value, glass.inputs['IOR'].default_value = 0.02, 1.02
    m.to((0.9, 0.97, 1.0, 1), glass.inputs['Color'])
    tr = m.new('ShaderNodeBsdfTransparent')
    mix1 = m.new('ShaderNodeMixShader')
    m.to(0.25, mix1.inputs[0])
    m.t.links.new(tr.outputs[0], mix1.inputs[1]), m.t.links.new(glass.outputs[0], mix1.inputs[2])
    add = m.new('ShaderNodeAddShader')
    m.t.links.new(mix1.outputs[0], add.inputs[0]), m.t.links.new(em.outputs[0], add.inputs[1])
    m.t.links.new(add.outputs[0], m.out.inputs['Surface'])
    dome.data.materials.append(m.mat)
    dome.visible_shadow = False
    for k in range(5):
        a = 2 * math.pi * k / 5
        sl = kit.lamp((math.cos(a) * 1.1, math.sin(a) * 1.1, 0.9), None, 10, 0.3, SHIELD, 'POINT', name='shield', in_air=False)
        sl.visible_camera = sl.visible_glossy = sl.visible_transmission = False

    # The burst: fire flattened on the dome, smoke, and what flies off.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=tuple(hit + hit_dir * 0.24))
    ball = bpy.context.object
    ball.scale = (0.80, 0.80, 0.34)
    ball.rotation_euler = hit_dir.to_track_quat('Z', 'Y').to_euler()
    f = kit.Mat('burst')
    fp = f.new('ShaderNodeTexCoord').outputs['Object']
    r = f.new('ShaderNodeVectorMath', operation='LENGTH')
    f.to(fp, r.inputs[0])
    turb = f.noise(fp, 3.2, 10, 0.62, 1.2)
    body = f.ramp(f.math('ADD', f.math('MULTIPLY', r.outputs['Value'], 1.0), f.math('MULTIPLY', turb, -0.7)), 0.55, 0.25)
    heat = f.ramp(f.math('ADD', f.math('MULTIPLY', r.outputs['Value'], 1.2), f.math('MULTIPLY', turb, -0.9)), 0.45, 0.05)
    f.air(f.math('MULTIPLY', body, 9.0), (0.06, 0.05, 0.045), 0.3, f.mix(heat, (1.0, 0.18, 0.02), (1.0, 0.75, 0.35)), f.math('MULTIPLY', f.math('POWER', heat, 1.5), 28.0))
    ball.data.materials.append(f.mat)
    bl = kit.lamp(tuple(hit + hit_dir * 0.35), None, 2200, 0.35, FIRE, 'POINT', name='burst')
    bl.visible_camera = False
    # (The bomb's iron, broken, and sparks, flung off the dome, none of them inside it.)
    sp = kit.Mat('spark')
    sp.stuff((0, 0, 0), 1.0, emit=(1.0, 0.55, 0.15), strength=sp.math('MULTIPLY', sp.new('ShaderNodeObjectInfo').outputs['Random'], 120.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(sp.mat)
    one.hide_render = True
    iron = L.iron(kit, 0.3, 20.0, 'bomb iron', dark=0.4)
    for i in range(180):
        d = Vector(rng.normal(0, 1, 3)).normalized()
        if d.dot(hit_dir) < 0.15:
            d = (d + hit_dir * (0.15 - d.dot(hit_dir) + 0.3)).normalized()
        dist = 0.15 + 1.4 * rng.random() ** 1.5
        at = hit + d * dist
        if (at - C).length < R + 0.02:
            continue
        o = bpy.data.objects.new('spark', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = at
        k = 0.0025 + 0.004 * rng.random()
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = d.to_track_quat('Z', 'Y')
        o.scale = (k, k, k * rng.uniform(6, 20))
    for i in range(9):
        d = Vector(rng.normal(0, 1, 3)).normalized()
        if d.dot(hit_dir) < 0.3:
            d = (d + hit_dir).normalized()
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=tuple(hit + d * (0.45 + 0.8 * rng.random())))
        sh = bpy.context.object
        sco, _ = kit.points(sh)
        kit.put(sh, sco * (1 + 0.5 * (kit.fbm(sco * 2 + i, i, 3) - 0.5))[:, None])
        sh.scale = tuple(rng.uniform(0.012, 0.035, 3))
        sh.rotation_euler = tuple(rng.normal(0, 1, 3))
        sh.data.materials.append(iron)

    # The street: broken concrete and rubble; smoke drifting.
    con = kit.scanned('street', 'concrete_floor_damaged_01', 0.7, dark=0.35, depth=0.015, rough=0.8)
    L.grid(kit, 'street', (-5, 5), (-3, 7), 300, lambda p: 0.03 * (kit.fbm(p * 1.5, 3, 5) - 0.5), con, finer=1)
    rub = kit.scanned('rubble', 'rock_boulder_cracked', 2.0, dark=0.4, depth=0.01)
    for i in range(40):
        x, y = rng.uniform(-3, 3), rng.uniform(-1.0, 4.0)
        if math.hypot(x, y) < R + 0.15:
            continue
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=(x, y, 0.0))
        o = bpy.context.object
        oc, _ = kit.points(o)
        kit.put(o, oc * (1 + 0.4 * (kit.fbm(oc * 1.5 + i, i, 3) - 0.5))[:, None])
        s = rng.uniform(0.06, 0.22)
        o.scale = (s * rng.uniform(0.7, 1.5), s * rng.uniform(0.7, 1.5), s * 0.6)
        o.rotation_euler = (0, 0, rng.uniform(0, 6))
        o.data.materials.append(rub)
    L.mist(kit, (0, 2.0, 1.5), (9.0, 9.0, 3.2), (0.62, 0.60, 0.58), low=0.8, thick=0.5, base=0.014, high=0.08, size=1.3, forward=0.5)
    L.motes(kit, rng, 160, ((-2.5, 2.5), (-1.0, 3.0), (0.2, 3.0)), (1.0, 0.45, 0.1), power=40, name='ember')

    kit.lamp((1.5, 4.5, 3.0), (0, 0, 1.0), 500, 1.0, (0.55, 0.62, 0.85), name='behind')
    kit.lamp((1.6, -2.4, 1.5), (0, 0, 1.2), 40, 0.8, (0.6, 0.7, 1.0), name='fill', in_air=False)
    kit.camera((0.35, -4.4, 1.05), (0.0, 0.0, 1.10), lens=40, fstop=4.0, focus=(0.0, -0.2, 1.3))
    L.unseen_lamps()
