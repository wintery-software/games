"""绝对零度: a hooded mage of the ice, arms raised; round them every other figure stands sealed in a block of ice."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.09, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
COLD = (0.35, 0.72, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(8)
    kit.world(0.015, hdri='snowy_field', turn=2.4)

    # The mage: robed and hooded in pale grey, arms up, the cold coming off the hands.
    m = L.Person(L.MAN, skin='middleage_caucasian_male', clothes=(), hair=None)
    m.limb('L', (0.75, 0.05, 0.75), (0.45, -0.05, 1.0))
    m.limb('R', (-0.75, 0.05, 0.75), (-0.45, -0.05, 1.0))
    m.spread('L', 1.5), m.spread('R', 1.5)
    m.look(down=8)
    mage = m.make('mage', at=(0, 0, 0), size=1.08, skip=('eyes', 'eyebrows', 'eyelashes'))
    cloth = L.robe_mat('robe', (0.035, 0.05, 0.075), 0.6)
    robe = L.robe(m, cloth, deep=0.2)
    for side in 'LR':
        hand = Vector(m.where('finger3-1.' + side))
        L.unseen(kit.lamp(tuple(hand + Vector((0, -0.05, 0.08))), None, 30, 0.05, COLD, 'POINT', name='hand'))
        core = L.glow('frost', (0.6, 0.85, 1.0), 40.0)
        for k in range(14):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
            o = bpy.context.object
            co, _ = kit.points(o)
            kit.put(o, co * rng.uniform(0.004, 0.012) * np.array([1, 1, rng.uniform(2, 4)]))
            o.location = hand + Vector(rng.normal(0, 0.09, 3)) + Vector((0, 0, 0.1))
            o.rotation_euler = rng.uniform(0, 6, 3)
            o.data.materials.append(core)
    eyes = Vector(m.mid_eyes())
    for dx in (-0.032, 0.032):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.006, location=tuple(eyes + Vector((dx, -0.07, 0.0))))
        bpy.context.object.data.materials.append(L.glow('eye', (0.5, 0.85, 1.0), 60.0))

    # The others: each where it stood, sealed in ice.
    ice = L.ice_mat('ice', cloud=0.14, cracks=0.45)
    stands = [
        ((-1.45, -0.55, 0), 0.9, 'young_caucasian_female', L.WOMAN, ('female_elegantsuit01', 'shoes05'), 'bob02', lambda p: (p.limb('L', (0.3, -0.8, 0.3), (0.1, -1, 0.5)), p.limb('R', (-0.3, 0.2, -1)), p.limb('L', (0.05, -0.3, -1), None, 'leg'))),
        ((1.5, -0.45, 0), -0.8, 'young_african_male', L.MAN, ('male_casualsuit05', 'shoes02'), 'short03', lambda p: (p.limb('L', (0.6, -0.6, 0.4), (0.2, -0.9, 0.6)), p.limb('R', (-0.5, -0.7, 0.4), (-0.1, -1, 0.7)), p.bend(forward=12))),
        ((-0.95, 1.3, 0), 0.4, 'middleage_asian_male', L.MAN, ('male_worksuit01', 'shoes01'), 'short01', lambda p: (p.limb('L', (0.4, -0.3, -1)), p.limb('R', (-1, -0.2, 0.3), (-0.6, -0.6, 0.5)), p.limb('R', (-0.05, 0.3, -1), None, 'leg'))),
        ((1.05, 1.4, 0), -0.5, 'young_caucasian_male2', L.MAN, ('male_casualsuit03', 'shoes02'), 'short02', lambda p: (p.limb('L', (0.5, -0.5, -0.5)), p.limb('R', (-0.4, -0.8, 0.1), (-0.1, -1, 0.3)), p.look(turn=20))),
    ]
    for i, (at, turn, skin, shape, clothes, hair, pose) in enumerate(stands):
        p = L.Person(shape, skin=skin, clothes=clothes, hair=hair)
        pose(p)
        objs = p.make('frozen', at=at, turn=turn, sub=1)
        L.rime([o for o in objs.values() if o.type == 'MESH'], 0.5)
        L.frozen(p, ice, seed=10 + i)

    # The ground: frozen hard, frost run out over it from the mage's feet.
    g = kit.Mat('ground')
    gp = g.at('Object', 0.5)
    rad = g.new('ShaderNodeVectorMath', operation='LENGTH')
    g.to(g.at('Object'), rad.inputs[0])
    frosty = g.ramp(rad.outputs['Value'], 3.2, 0.4)
    rime = g.noise(g.at('Object', 1.0), 14, 8, 0.65)
    g.stuff(g.mix(1.0, g.mix(frosty, g.scan('snow_02', 'diff', gp), (0.70, 0.82, 0.92)), (0.6, 0.65, 0.72), 'MULTIPLY'), g.mix(frosty, (0.7,) * 3, (0.12,) * 3), bump=g.math('ADD', g.scan('snow_02', 'disp', gp), g.math('MULTIPLY', rime, 0.3)), depth=0.03,
            Subsurface_Weight=0.4, Subsurface_Radius=(0.6, 0.8, 1.0), Subsurface_Scale=0.02, Coat_Weight=g.math('MULTIPLY', frosty, 0.8), Coat_Roughness=0.05)
    bpy.ops.mesh.primitive_plane_add(size=40)
    bpy.context.object.data.materials.append(g.mat)
    spike = L.ice_mat('spike', cloud=0.35, cracks=0.3, scale=4.0)
    L.spikes((0, 0, 0), 40, 3.2, spike, seed=4, height=(0.1, 0.35), thick=(0.02, 0.06), tilt=(0.9, 1.3), ring=(0.2, 1.0))

    # Snow in the air, a cold haze, and a swirl of frost round the mage.
    L.haze((0, 2, 2), (20, 16, 5), 0.003, (0.75, 0.85, 1.0), 0.5, 0.03, 0.8)
    L.specks(500, (-3, -2, 0.0), (3, 3.5, 3.5), (0.75, 0.9, 1.0), 6, size=(0.001, 0.003), seed=9)
    L.unseen(kit.lamp((0, -0.2, 2.25), None, 40, 0.1, COLD, 'POINT', name='over'))

    kit.lamp((0.6, 5.0, 3.6), (0, 0, 1.0), 1400, 1.5, (0.55, 0.72, 1.0), name='moon')
    kit.lamp((-3.4, 1.0, 2.2), (0, 0, 1.0), 300, 1.0, (0.45, 0.65, 1.0), name='rim')
    kit.lamp((3.4, 1.0, 2.2), (0, 0, 1.0), 300, 1.0, (0.45, 0.65, 1.0), name='rim 2')
    kit.lamp((-1.5, -4.0, 2.4), (0, 0, 1.0), 60, 2.0, (0.75, 0.85, 1.0), name='front', in_air=False)
    kit.camera((0.0, -3.9, 0.7), (0.0, 0, 1.42), lens=29, fstop=3.2, focus=(0, -0.2, 1.5))
