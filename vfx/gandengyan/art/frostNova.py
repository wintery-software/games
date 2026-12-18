"""冰霜新星: a man frozen solid in a block of ice where he stood, and spikes of frost burst out round it."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.08, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
COLD = (0.35, 0.75, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(5)
    kit.world(0.02, hdri='snowy_field', turn=1.2)

    # The man: caught as he threw his arms up before his face.
    p = L.Person(L.MAN, skin='young_caucasian_male', clothes=('male_casualsuit01', 'shoes03'), hair='short01')
    p.limb('L', (0.35, -0.55, 0.25), (-0.55, -0.35, 0.75))
    p.limb('R', (-0.45, -0.45, 0.05), (0.35, -0.55, 0.75))
    p.spread('L', 1.3), p.spread('R', 1.3)
    p.bend(forward=8, turn=-10)
    p.look(down=10, turn=-20)
    p.limb('L', (0.08, -0.25, -1), (0.05, 0.05, -1), 'leg')
    p.limb('R', (-0.10, 0.22, -1), (-0.08, 0.35, -1), 'leg')
    frost = L.frost_skin()
    objs = p.make('man', at=(0, 0, 0), turn=0.25)
    # (Rimed over: his skin and clothes white with it.)
    for k, o in objs.items():
        if k in ('body',):
            o.data.materials[0] = frost
    ice = L.ice_mat('ice', cloud=0.12, cracks=0.8)
    block = L.frozen(p, ice, seed=3, margin=(0.16, 0.16, 0.10))

    # Spikes bursting out from its foot, more and longer near it.
    spike = L.ice_mat('spike', cloud=0.35, cracks=0.3, scale=4.0)
    L.spikes((0, 0, 0), 24, 0.72, spike, seed=1, height=(0.7, 1.6), thick=(0.08, 0.18), tilt=(0.35, 0.85), ring=(0.6, 0.85))
    L.spikes((0, 0, 0), 34, 1.5, spike, seed=2, height=(0.25, 0.75), thick=(0.04, 0.10), tilt=(0.75, 1.25), ring=(0.5, 1.0))
    L.spikes((0, 0, 0), 30, 2.6, spike, seed=7, height=(0.12, 0.35), thick=(0.025, 0.06), tilt=(0.9, 1.35), ring=(0.5, 1.0))

    # The ground: snow, and frost run out over it from the ice.
    g = kit.Mat('snow')
    gp = g.at('Object', 0.6)
    rad = g.new('ShaderNodeVectorMath', operation='LENGTH')
    g.to(g.at('Object'), rad.inputs[0])
    frosty = g.ramp(rad.outputs['Value'], 2.8, 0.6)
    g.stuff(g.mix(1.0, g.mix(frosty, g.scan('snow_02', 'diff', gp), (0.75, 0.86, 0.95)), (0.62, 0.66, 0.72), 'MULTIPLY'), g.mix(frosty, (0.7,) * 3, (0.15,) * 3), bump=g.scan('snow_02', 'disp', gp), depth=0.03,
            Subsurface_Weight=0.4, Subsurface_Radius=(0.6, 0.8, 1.0), Subsurface_Scale=0.02, Coat_Weight=g.math('MULTIPLY', frosty, 0.8), Coat_Roughness=0.05)
    bpy.ops.mesh.primitive_plane_add(size=40)
    bpy.context.object.data.materials.append(g.mat)

    # Shards thrown out, the cold in the air, and the light of it at the foot of the ice.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    for i in range(70):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(0.7, 2.6)
        z = rng.uniform(0.05, 1.4) * (1 - r / 3.2)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
        o = bpy.context.object
        co, _ = kit.points(o)
        kit.put(o, co * rng.uniform(0.3, 1.0, 3) * rng.uniform(0.015, 0.05))
        o.data.materials.append(spike)
        o.rotation_euler = rng.uniform(0, 6, 3)
        for fr in (0, 2):
            rr = r + (fr - 1) * 0.12
            o.location = (rr * math.cos(a), rr * math.sin(a), z + (fr - 1) * 0.02)
            o.keyframe_insert('location', frame=fr)
    sc.frame_set(1)
    L.haze((0, 2, 2), (20, 16, 4), 0.003, (0.75, 0.85, 1.0), 0.5, 0.03, 0.8)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.4, depth=0.35, location=(0, 0, 0.17))
    mist = bpy.context.object
    mm = kit.Mat('mist')
    mp = mm.new('ShaderNodeNewGeometry').outputs['Position']
    mm.air(mm.math('MULTIPLY', mm.ramp(mm.noise(mp, 3.0, 8, 0.6, 0.5), 0.45, 0.75), 0.6), (0.8, 0.9, 1.0), 0.4)
    mist.data.materials.append(mm.mat)
    L.specks(320, (-2.5, -1.5, 0.0), (2.5, 2.5, 3.0), (0.7, 0.9, 1.0), 8, size=(0.001, 0.003), seed=9)
    L.unseen(kit.lamp((0, 0, 0.12), None, 260, 0.25, COLD, 'POINT', name='nova'))
    L.unseen(kit.lamp((0, -0.2, 1.75), None, 6, 0.1, COLD, 'POINT', name='in the ice'))

    kit.lamp((1.6, 4.5, 3.4), (0, 0, 1.0), 1100, 1.5, (0.55, 0.72, 1.0), name='moon')
    kit.lamp((-3.0, 1.5, 2.0), (0, 0, 1.0), 380, 1.0, (0.45, 0.65, 1.0), name='rim')
    kit.lamp((-1.8, -3.5, 2.2), (0, 0, 1.0), 70, 2.0, (0.75, 0.85, 1.0), name='front', in_air=False)
    kit.camera((0.95, -3.6, 0.7), (0.05, 0, 1.12), lens=34, fstop=2.8, focus=(0, -0.45, 1.1))
