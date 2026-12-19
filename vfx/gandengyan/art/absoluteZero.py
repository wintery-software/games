"""绝对零度: a card table in the middle of a game, frozen through: frost run out over the felt from the near seat, and at every
other seat the hand of cards, the drink and the chair's edge of the table sealed in ice."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.07, saturation=0.9, vignette=0.65, look='AgX - High Contrast')
COLD = (0.35, 0.72, 1.0)
TOP = 0.76


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(8)
    kit.world(0.006, (0.4, 0.55, 0.8))

    # The table: felt in a leather rail on dark wood, rimed over.
    felt = kit.Mat('felt')
    p = felt.at('Object', 1.6)
    # (frost over it in feathers and patches, thicker toward the rail)
    rad = felt.new('ShaderNodeVectorMath', operation='LENGTH')
    felt.to(felt.at('Object'), rad.inputs[0])
    frost = felt.math('MULTIPLY', felt.ramp(felt.noise(felt.at('Object', 1.0), 9, 10, 0.62), 0.38, 0.62), felt.ramp(rad.outputs['Value'], 0.2, 1.2))
    cloth = felt.mix(1.0, felt.scan('scuba_suede', 'diff', p), (0.05, 0.22, 0.12), 'MULTIPLY')
    felt.stuff(felt.mix(frost, cloth, (0.72, 0.8, 0.86)), felt.mix(frost, (0.95,) * 3, (0.45,) * 3), bump=felt.math('ADD', felt.scan('scuba_suede', 'disp', p), felt.math('MULTIPLY', frost, felt.noise(felt.at('Object', 1.0), 220, 4))), depth=0.002,
               Sheen_Weight=0.6, Sheen_Roughness=0.5, Sheen_Tint=(0.4, 0.8, 0.5))
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.32, depth=0.06, location=(0, 0, TOP - 0.03))
    top = bpy.context.object
    top.data.materials.append(felt.mat)
    leather = kit.Mat('rail')
    lp = leather.at('Object', 2.0)
    leather.stuff(leather.mix(1.0, leather.scan('brown_leather', 'diff', lp), (0.35, 0.18, 0.1), 'MULTIPLY'), leather.scan('brown_leather', 'rough', lp),
                  bump=leather.scan('brown_leather', 'disp', lp), depth=0.003, Coat_Weight=0.3, Coat_Roughness=0.3)
    bpy.ops.mesh.primitive_torus_add(major_segments=160, minor_segments=32, major_radius=1.36, minor_radius=0.075, location=(0, 0, TOP + 0.02))
    rail = bpy.context.object
    rail.scale = (1, 1, 0.8)
    rail.data.materials.append(leather.mat)
    bpy.ops.object.shade_smooth()
    wood = kit.Mat('table wood')
    wp = wood.at('Object', 1.0)
    wood.stuff(wood.scan('dark_wood', 'diff', wp), wood.scan('dark_wood', 'rough', wp), bump=wood.scan('dark_wood', 'disp', wp), depth=0.002)
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.4, depth=0.1, location=(0, 0, TOP - 0.1))
    base = bpy.context.object
    base.data.materials.append(wood.mat)

    # Each other seat: its hand of cards laid down, a glass by it, sealed in a block of ice.
    ice = L.ice_mat('ice', cloud=0.06, cracks=0.35, scale=3.0)
    glass = kit.Mat('glass')
    glass.stuff((1, 1, 1), 0.02, Transmission_Weight=1.0, IOR=1.5)
    whisky = kit.Mat('whisky')
    whisky.stuff((0.8, 0.35, 0.08), 0.02, Transmission_Weight=1.0, IOR=1.33)
    held = []
    faces = L.faces_()
    for k, ang in enumerate((math.radians(150), math.radians(90), math.radians(30))):
        at = Vector((math.cos(ang) * 0.7, math.sin(ang) * 0.7, TOP))
        toward = -at.normalized()
        spin = math.atan2(toward.y, toward.x) - math.pi / 2
        for j in range(5):
            c = L.card(faces[int(rng.integers(len(faces)))], 0.0, 0.0, size=0.5)
            c.location = at + Vector((0, 0, 0.0008 + j * 0.0005))
            c.rotation_euler = (0, 0, spin + (j - 2) * 0.22)
            held.append(c)
        g_at = at + Vector((-toward.y, toward.x, 0)) * 0.2 + toward * 0.05
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.038, depth=0.09, location=tuple(g_at + Vector((0, 0, 0.045))))
        g = bpy.context.object
        g.data.materials.append(glass.mat)
        bpy.ops.object.shade_smooth()
        g.modifiers.new('wall', 'SOLIDIFY').thickness = 0.003
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.034, depth=0.03, location=tuple(g_at + Vector((0, 0, 0.02))))
        bpy.context.object.data.materials.append(whisky.mat)
        held.append(g)
        # the block over them, rough-cut, a little askew
        mid = (at + g_at) / 2
        size = Vector((0.36, 0.3, 0.13 + rng.uniform(0, 0.03)))
        b = L.cuboid('block', (-size.x / 2, -size.y / 2, 0), (size.x / 2, size.y / 2, size.z), ice, bevel=0.012)
        b.matrix_world = Matrix.Translation(mid + Vector((0, 0, -0.004))) @ Matrix.Rotation(spin + rng.normal(0, 0.08), 4, 'Z')
        bpy.ops.object.select_all(action='DESELECT')
        b.modifiers.new('rough', 'DISPLACE').strength = 0.004
        L.unseen(kit.lamp(tuple(mid + Vector((0, 0, size.z * 0.7))), None, 0.8, 0.02, COLD, 'POINT', name='in the ice'))
    L.rime(held, 0.3)
    L.rime([rail, base], 0.45)
    # Spikes of it where the frost met each block, and along the rail.
    spike = L.ice_mat('spike', cloud=0.35, cracks=0.3, scale=6.0)
    for k, ang in enumerate((150, 90, 30)):
        a = math.radians(ang)
        L.spikes((math.cos(a) * 0.48, math.sin(a) * 0.48, TOP), 8, 0.18, spike, seed=4 + k, height=(0.03, 0.09), thick=(0.006, 0.018), tilt=(0.6, 1.1), ring=(0.3, 1.0))

    # Cold mist low over the felt, the frost's own glitter in the air; one lamp over the table, gone cold.
    L.haze((0, 0, TOP + 0.08), (3, 3, 0.16), 0.025, (0.8, 0.88, 1.0), 0.4, 0.6, 0.3)
    L.haze((0, 0, 1.6), (8, 8, 3), 0.006, (0.8, 0.85, 0.95), 0.5, 0.1, 0.8)
    lamp_objs = L.model('hanging_industrial_lamp')
    pts = np.array([o.matrix_world @ Vector(c) for o in lamp_objs if o.type == 'MESH' for c in o.bound_box])
    foot = Vector(((pts[:, 0].min() + pts[:, 0].max()) / 2, (pts[:, 1].min() + pts[:, 1].max()) / 2, pts[:, 2].min()))
    L.place(lamp_objs, Matrix.Translation((0.0, 0.35, 1.95)) @ Matrix.Translation(-foot))
    over = kit.lamp((0.0, 0.35, 1.93), (0.0, 0.35, 0), 300, 0.06, (0.72, 0.86, 1.0), 'SPOT', name='over')
    over.data.spot_size = 1.4
    L.unseen(over)
    L.unseen(kit.lamp((-3.0, 3.0, 2.0), (0, 0, TOP), 120, 1.0, (0.45, 0.65, 1.0), name='rim', in_air=False))
    kit.camera((0.1, -1.1, 1.32), (0.0, 0.45, 0.8), lens=36, fstop=2.2, focus=(0.0, 0.7, TOP + 0.08))
