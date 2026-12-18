"""奥术爆破: a mage throws out a ring of arcane fire, violet and blue; the people round them are thrown away by it."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.05, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
ARC = (0.55, 0.35, 1.0)
BLUE = (0.30, 0.50, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(31)
    kit.world(0.01, (0.35, 0.35, 0.7))

    # The mage: feet set apart under the robe, arms flung out, palms out.
    m = L.Person(L.MAN, skin='middleage_caucasian_male', clothes=(), hair=None)
    m.limb('L', (1, -0.25, 0.12), (1, -0.15, 0.25))
    m.limb('R', (-1, -0.25, 0.12), (-1, -0.15, 0.25))
    m.spread('L', 1.7), m.spread('R', 1.7)
    m.limb('L', (0.1, 0, -1), None, 'leg')
    m.limb('R', (-0.1, 0, -1), None, 'leg')
    m.look(down=12)
    mage = m.make('mage', at=(0, 0, 0), skip=('eyes', 'eyebrows', 'eyelashes'))
    L.robe(m, L.robe_mat('robe', (0.02, 0.012, 0.035), 0.35), deep=0.2, flare=0.55, hem=-0.02)
    # (nothing of the body under the skirt: it would only show through at its edges)
    import bmesh
    body = mage['body']
    knee = (m.where('lowerleg01.L')[2] + m.where('lowerleg01.R')[2]) / 2
    bm = bmesh.new()
    bm.from_mesh(body.data)
    Mw = body.matrix_world
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (Mw @ v.co).z < knee + 0.1], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
    eyes = Vector(m.mid_eyes())
    for dx in (-0.032, 0.032):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.006, location=tuple(eyes + Vector((dx, -0.075, 0.0))))
        bpy.context.object.data.materials.append(L.glow('eye', (0.7, 0.55, 1.0), 80.0))
    for side in 'LR':
        hand = Vector(m.where('finger3-1.' + side))
        L.unseen(kit.lamp(tuple(hand + Vector((0, -0.05, 0))), None, 60, 0.05, ARC, 'POINT', name='hand'))

    # The ring of fire, going out from them at the height of the hands.
    R, z0 = 1.9, 1.15
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=0.42, major_segments=96, minor_segments=24, location=(0, 0, z0))
    ring = bpy.context.object
    ring.scale = (1, 1, 0.55)
    f = kit.Mat('arcane fire')
    op = f.new('ShaderNodeTexCoord').outputs['Object']
    sep = f.new('ShaderNodeSeparateXYZ')
    f.to(op, sep.inputs[0])
    x, y, z = sep.outputs
    r = f.math('SQRT', f.math('ADD', f.math('MULTIPLY', x, x), f.math('MULTIPLY', y, y)))
    tube = f.math('SQRT', f.math('ADD', f.math('POWER', f.math('SUBTRACT', r, R), 2), f.math('POWER', f.math('DIVIDE', z, 0.55), 2)))
    lick = f.noise(f.at('Object', (1, 1, 2.2)), 3.5, 10, 0.62, 1.2)
    body = f.ramp(f.math('ADD', f.math('SUBTRACT', 1.0, f.math('DIVIDE', tube, 0.42)), f.math('MULTIPLY', f.math('SUBTRACT', lick, 0.5), 1.4)), 0.45, 0.9)
    lead = f.ramp(r, R - 0.4, R + 0.25)
    heat = f.math('MULTIPLY', body, lead)
    ink = f.mix(f.ramp(heat, 0.15, 0.9), (0.22, 0.20, 1.0), (0.70, 0.30, 1.0))
    f.air(f.math('MULTIPLY', body, 0.5), (0.05, 0.03, 0.08), 0.2, ink, f.math('MULTIPLY', f.math('POWER', heat, 1.5), 16.0))
    ring.data.materials.append(f.mat)
    for i in range(10):
        a = i / 10 * 2 * math.pi
        L.unseen(kit.lamp((R * math.cos(a), R * math.sin(a), z0), None, 160, 0.2, ARC if i % 2 else BLUE, 'POINT', name='ring', in_air=False))

    # The ground: a stone court, the blast's wave in its dust.
    g = kit.Mat('court')
    gp = g.at('Object', 0.6)
    g.stuff(g.mix(1.0, g.scan('slate_floor', 'diff', gp), (0.45, 0.44, 0.48), 'MULTIPLY'), g.math('MULTIPLY', g.scan('slate_floor', 'rough', gp), 0.7), bump=g.scan('slate_floor', 'disp', gp), depth=0.02)
    bpy.ops.mesh.primitive_plane_add(size=40)
    bpy.context.object.data.materials.append(g.mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R + 0.5, depth=0.5, location=(0, 0, 0.25))
    dust = bpy.context.object
    d = kit.Mat('dust')
    dsep = d.new('ShaderNodeSeparateXYZ')
    d.to(d.new('ShaderNodeTexCoord').outputs['Object'], dsep.inputs[0])
    dr = d.math('SQRT', d.math('ADD', d.math('MULTIPLY', dsep.outputs[0], dsep.outputs[0]), d.math('MULTIPLY', dsep.outputs[1], dsep.outputs[1])))
    wave = d.math('MULTIPLY', d.ramp(dr, R - 0.9, R + 0.1), d.ramp(dr, R + 0.5, R + 0.1))
    d.air(d.math('MULTIPLY', d.math('MULTIPLY', wave, d.ramp(d.noise(d.at('Object', 1.0), 4, 8, 0.6, 0.6), 0.4, 0.75)), d.ramp(dsep.outputs[2], 0.25, -0.2)), (0.6, 0.55, 0.65), 0.3)
    dust.data.materials.append(d.mat)

    # The people round them, thrown away.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    thrown = [(-2.35, 0.2, 0.55, -math.pi / 2 + 0.1, 'male_casualsuit05', 'young_caucasian_male', 'short02'), (2.4, 0.4, 0.65, math.pi / 2 - 0.15, 'male_worksuit01', 'young_african_male', 'short03'),
              (-1.1, 2.6, 0.45, 0.4, 'female_elegantsuit01', 'young_caucasian_female', 'ponytail01'), (1.3, 2.7, 0.35, -0.45, 'male_casualsuit01', 'middleage_asian_male', 'short01')]
    for i, (x, y, z, turn, suit, skin, hair) in enumerate(thrown):
        p = L.Person(L.WOMAN if 'female' in suit else L.MAN, skin=skin, clothes=(suit, 'shoes02'), hair=hair)
        p.limb('L', (0.35, -0.9, 0.3), (0.2, -0.8, 0.6))
        p.limb('R', (-0.4, -0.85, 0.4), (-0.3, -0.7, 0.7))
        p.spread('L', 1.4), p.spread('R', 1.4)
        p.limb('L', (0.12, -0.65, -0.75), (0.05, 0.1, -1), 'leg')
        p.limb('R', (-0.12, -0.35, -1), (-0.05, -0.2, -1), 'leg')
        p.bend(forward=-15)
        p.look(down=-25)
        # (Facing the mage, thrown back from them: their back to the way they go.)
        objs = p.make('thrown', at=(x, y, z), turn=turn, sub=1, lean=Matrix.Rotation(-1.15, 4, 'X'))
        away = Vector((x, y, 0)).normalized()
        for o in objs.values():
            for fr in (0, 2):
                o.location = away * (fr - 1) * 0.035
                o.keyframe_insert('location', frame=fr)
    sc.frame_set(1)

    L.haze((0, 0, 2), (16, 16, 4), 0.004, (0.7, 0.65, 0.9), 0.5, 0.02, 0.7)
    L.specks(240, (-3, -2.5, 0.2), (3, 3, 2.6), ARC, 50, seed=3)
    L.unseen(kit.lamp((0.0, 4.5, 4.0), (0, 0, 1.0), 700, 1.5, (0.5, 0.55, 1.0), name='moon', in_air=False))
    kit.lamp((-3.0, -3.5, 3.0), (0, 0, 1.0), 120, 1.5, (0.55, 0.6, 1.0), name='front', in_air=False)
    kit.camera((0.0, -4.5, 1.75), (0.0, 0, 1.22), lens=28, fstop=3.5, focus=(0, -0.2, 1.2))
