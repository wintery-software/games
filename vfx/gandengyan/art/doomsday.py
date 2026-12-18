"""死刑宣告: out of a red sky a pillar of fire comes down, and the people under it are thrown away."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
FIRE = (1.0, 0.30, 0.04)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(41)
    kit.world(0.02, (0.6, 0.15, 0.08))
    X, Y = 0.0, 13.0

    # The sky: a low roof of storm, red from the fire under it.
    air = L.box('sky', (0, 30, 17), (120, 70, 12))
    m = kit.Mat('sky')
    pp = m.new('ShaderNodeNewGeometry').outputs['Position']
    sep = m.new('ShaderNodeSeparateXYZ')
    m.to(pp, sep.inputs[0])
    billow = m.noise(m.at('Object', (1, 1, 1.6)), 4.0, 12, 0.62, 0.5)
    low = m.ramp(sep.outputs[2], 11.5, 14.0)
    d = m.math('MULTIPLY', m.ramp(m.math('ADD', billow, m.math('MULTIPLY', low, 0.15)), 0.50, 0.68), 0.6)
    m.air(d, (0.40, 0.12, 0.08), 0.35)
    air.data.materials.append(m.mat)
    L.haze((0, 20, 5), (90, 50, 10), 0.0008, (0.9, 0.55, 0.4), 0.6, 0.002, 0.3)

    # The pillar: fire falling from the cloud to the ground, a column of it, and where it strikes, a burst.
    col = L.box('pillar', (X, Y, 7.0), (10.0, 10.0, 14.0))
    f = kit.Mat('pillar')
    op = f.new('ShaderNodeTexCoord').outputs['Object']
    ps = f.new('ShaderNodeSeparateXYZ')
    f.to(op, ps.inputs[0])
    sh = f.new('ShaderNodeMapping')
    f.to(op, sh.inputs[0])
    sh.inputs['Scale'].default_value = (1, 1, 0.16)
    r = f.math('SQRT', f.math('ADD', f.math('MULTIPLY', ps.outputs[0], ps.outputs[0]), f.math('MULTIPLY', ps.outputs[1], ps.outputs[1])))
    # (wider at its foot, where it spreads)
    width = f.ramp(ps.outputs[2], -0.5, -0.3, 0.45, 0.30)
    churn = f.noise(sh.outputs[0], 7.0, 12, 0.6, 1.6)
    body = f.ramp(f.math('ADD', f.math('SUBTRACT', 1.0, f.math('DIVIDE', r, width)), f.math('MULTIPLY', f.math('SUBTRACT', churn, 0.5), 1.1)), 0.45, 0.95)
    core = f.ramp(r, 0.26, 0.04)
    heat = f.math('ADD', f.math('MULTIPLY', body, 0.75), f.math('MULTIPLY', core, 0.6))
    ink = f.mix(f.ramp(heat, 0.2, 1.1), (1.0, 0.10, 0.01), (1.0, 0.78, 0.40))
    f.air(f.math('MULTIPLY', body, 1.6), (0.08, 0.04, 0.03), 0.25, ink, f.math('MULTIPLY', f.math('POWER', heat, 1.4), 2.5))
    col.data.materials.append(f.mat)
    burst = L.flame((X, Y, 0), (9.0, 9.0, 3.2), (1, 0.12, 0.01), (1, 0.6, 0.2), strength=16.0, density=1.2, seed=3, name='burst')
    for z in (1.0, 5.0):
        L.unseen(kit.lamp((X, Y - 2.0, z), None, 15000 if z < 2 else 10000, 1.5, FIRE, 'POINT', name='pillar', in_air=False))
    L.unseen(kit.lamp((X, Y, 10.5), None, 40000, 2.0, FIRE, 'POINT', name='in the cloud'))
    # Smoke rolled out along the ground from it.
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=14, depth=2.0, location=(X, Y, 1.0))
    smoke = bpy.context.object
    sm = kit.Mat('smoke')
    sp = sm.new('ShaderNodeSeparateXYZ')
    sm.to(sm.new('ShaderNodeTexCoord').outputs['Object'], sp.inputs[0])
    sr = sm.math('SQRT', sm.math('ADD', sm.math('MULTIPLY', sp.outputs[0], sp.outputs[0]), sm.math('MULTIPLY', sp.outputs[1], sp.outputs[1])))
    ring = sm.math('MULTIPLY', sm.ramp(sr, 3.5, 6.5), sm.ramp(sr, 13.0, 8.0))
    sm.air(sm.math('MULTIPLY', sm.math('MULTIPLY', ring, sm.ramp(sm.noise(sm.at('Object', 1.0), 0.5, 8, 0.6, 0.5), 0.45, 0.72)), sm.ramp(sp.outputs[2], 0.6, -0.5)), (0.25, 0.18, 0.15), 0.3)
    smoke.data.materials.append(sm.mat)

    # The ground: burnt, split, the fire showing in its splits near the pillar.
    g = kit.Mat('ground')
    gp = g.at('Object', 0.22)
    gr = g.new('ShaderNodeVectorMath', operation='DISTANCE')
    g.to(g.new('ShaderNodeNewGeometry').outputs['Position'], gr.inputs[0])
    gr.inputs[1].default_value = (X, Y, 0)
    near = g.ramp(gr.outputs['Value'], 10, 2.5)
    gw = g.new('ShaderNodeVectorMath', operation='ADD')
    g.to(g.at('Object', 0.35), gw.inputs[0])
    gn = g.new('ShaderNodeTexNoise')
    g.to(g.at('Object', 0.35), gn.inputs['Vector'])
    gn.inputs['Scale'].default_value = 2.0
    g.to(gn.outputs['Color'], gw.inputs[1])
    split = g.math('MULTIPLY', g.ramp(g.crack(gw.outputs[0], 1.0), 0.025, 0.0), near)
    g.stuff(g.mix(1.0, g.scan('burned_ground_01', 'diff', gp), (0.4, 0.33, 0.3), 'MULTIPLY'), g.scan('burned_ground_01', 'rough', gp), bump=g.scan('burned_ground_01', 'disp', gp), depth=0.04,
            emit=FIRE, strength=g.math('MULTIPLY', split, 25.0))
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(g.mat)

    # The people: thrown out from under it, black against it.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    people = [(-2.3, 3.0, 1.0, -0.9, 0.9), (2.5, 3.6, 1.6, 0.9, -1.0), (-1.6, 7.2, 2.6, -0.5, 0.6), (1.9, 7.6, 3.1, 0.4, -0.5), (-4.6, 6.6, 0.6, -1.3, 1.1)]
    clothes = [('male_casualsuit05', 'young_caucasian_male', 'short02'), ('male_worksuit01', 'middleage_african_male', 'short03'), ('female_elegantsuit01', 'young_asian_female', 'long01'),
               ('male_casualsuit01', 'middleage_caucasian_male', 'short01'), ('male_casualsuit03', 'young_asian_male', 'short04')]
    for i, ((x, y, z, way, turn), (suit, skin, hair)) in enumerate(zip(people, clothes)):
        p = L.Person(L.WOMAN if 'female' in suit else L.MAN, skin=skin, clothes=(suit, 'shoes02'), hair=hair)
        p.limb('L', (0.7, rng.uniform(-0.6, 0.3), rng.uniform(0.2, 0.8)), (0.4, -0.3, 0.8))
        p.limb('R', (-0.7, rng.uniform(-0.6, 0.3), rng.uniform(0.0, 0.7)), (-0.4, -0.4, 0.7))
        p.spread('L', 1.3), p.spread('R', 1.3)
        p.limb('L', (0.2, rng.uniform(-0.6, 0.2), -1), (0.1, 0.4, -1), 'leg')
        p.limb('R', (-0.2, rng.uniform(-0.2, 0.5), -1), (-0.1, 0.6, -1), 'leg')
        p.bend(forward=-20, side=rng.uniform(-15, 15))
        p.look(down=-25)
        objs = p.make('thrown', at=(x, y, z), turn=turn, sub=1, lean=Matrix.Rotation(way * 1.0, 4, 'Y') @ Matrix.Rotation(-0.4, 4, 'X'))
        away = Vector((x - X, y - Y, 0.5)).normalized()
        for o in objs.values():
            for fr in (0, 2):
                o.location = away * (fr - 1) * 0.12
                o.keyframe_insert('location', frame=fr)
    sc.frame_set(1)
    L.specks(400, (-12, 4, 0.2), (12, 22, 12), (1, 0.4, 0.08), 80, size=(0.01, 0.03), seed=6)

    kit.lamp((0, -6, 8), (0, 10, 2), 35, 8, (1.0, 0.45, 0.3), name='sky light', in_air=False)
    kit.camera((0.3, -2.5, 0.9), (0.0, 12, 5.4), lens=22, fstop=5.6, focus=(0, 4.5, 2.0))
