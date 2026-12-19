"""强制转发: two empty chairs in a bare room, their shadows long on the wall under one low lamp; out of the first one's shadow a
ribbon of shadow peels off the wall and carries a cursed playing card over to the second's."""
import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.08, saturation=0.9, vignette=0.7, look='AgX - High Contrast')
CURSE = (0.62, 0.20, 1.0)
WALL_Y = 2.4


def build(bpy, kit):
    from mathutils import Matrix, Vector
    kit.world(0.004, (0.35, 0.4, 0.6))
    lamp_at = Vector((-0.7, -1.3, 0.5))

    def on_wall(p):
        """Where a point's shadow falls on the wall, from the lamp."""
        p = Vector(p)
        t = (WALL_Y - lamp_at.y) / (p.y - lamp_at.y)
        return lamp_at + (p - lamp_at) * t

    # Two empty chairs a step apart, side on to the lamp: their shadows long on the wall.
    def stand(objs, at, turn=0.0):
        pts = np.array([o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box])
        lo, hi = pts.min(0), pts.max(0)
        foot = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
        L.place(objs, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-foot))
        return hi - lo
    size = stand(L.model('dining_chair_02'), Vector((-0.55, 1.0, 0.0)), -1.5708)
    stand(L.model('dining_chair_02'), Vector((0.45, 1.0, 0.0)), 1.5708)
    first_top = on_wall(Vector((-0.55, 1.0, size[2] * 0.95)))
    second_seat = on_wall(Vector((0.45, 1.0, size[2] * 0.62)))

    # Out of the first chair's shadow a ribbon of shadow peels off the wall, ink and smoke, and carries a card over to the second's.
    ink = kit.Mat('shadow')
    ip = ink.at()
    ink.stuff((0.004, 0.003, 0.006), 0.3, bump=ink.noise(ip, 30, 6, 0.6), depth=0.001, Coat_Weight=0.2, Coat_Roughness=0.35)
    lift = Vector((0, -0.55, 0))
    path = [first_top + Vector((0, -0.02, 0)), first_top + lift * 0.7 + Vector((0.25, 0, 0.25)), (first_top + second_seat) / 2 + lift + Vector((0, 0, 0.35)),
            second_seat + lift * 0.6 + Vector((-0.1, 0, 0.12))]
    L.tube('shadow ribbon', [tuple(p) for p in path], lambda u: 0.05 * (1 - u) + 0.012, ink.mat, sides=24, rings=200)
    smoke = kit.Mat('smoke')
    sm = smoke.noise(smoke.at('Object', 1.0), 6, 10, 0.62, 1.0)
    smoke.air(smoke.math('MULTIPLY', smoke.ramp(sm, 0.42, 0.62), 60.0), (0.02, 0.015, 0.03), 0.2)
    L.tube('smoke', [tuple(p) for p in path], lambda u: 0.22 * (1 - u) ** 2 + 0.07, smoke.mat, sides=32, rings=260)
    hand_world, thumb = path[-1], path[-1]

    # The card: cursed, its print gone dark and violet fire in its edges, at the ribbon's end.
    card = L.card('s1', 0.08, 0.0, size=1.0, front=L.burning_print('s1', CURSE), back=L.burning_print('back', CURSE))
    card.rotation_mode = 'QUATERNION'
    card.rotation_quaternion = Vector((0.2, -1, 0.1)).normalized().to_track_quat('Z', 'Y') @ Matrix.Rotation(0.5, 3, 'Z').to_quaternion()
    card.location = hand_world + Vector((0.03, -0.02, -0.06))
    L.unseen(kit.lamp(tuple(card.location + Vector((0, -0.12, 0))), None, 14, 0.06, CURSE, 'POINT', name='curse'))
    L.unseen(kit.lamp(tuple(card.location + Vector((0, 0.10, 0.05))), None, 8, 0.06, CURSE, 'POINT', name='curse behind'))
    L.specks(70, tuple(card.location - Vector((0.4, 0.3, 0.4))), tuple(card.location + Vector((0.4, 0.3, 0.5))), CURSE, 60, seed=5)

    # The place: a bare concrete wall and floor, a pipe and a switch box on the wall, one hard low lamp, haze.
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('concrete_floor_worn_001', 'diff', fp), (0.4, 0.4, 0.42), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('concrete_floor_worn_001', 'rough', fp), 0.7),
             bump=fl.scan('concrete_floor_worn_001', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(fl.mat)
    wl = kit.Mat('wall')
    wp = wl.at('Object', 0.45)
    wl.stuff(wl.mix(0.6, (0.55, 0.53, 0.5), wl.scan('concrete_floor_damaged_01', 'diff', wp), 'MIX'), wl.scan('concrete_floor_damaged_01', 'rough', wp),
             bump=wl.scan('concrete_floor_damaged_01', 'disp', wp), depth=0.015)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, WALL_Y, 3), rotation=(1.5708, 0, 0))
    w = bpy.context.object
    w.scale = (16, 6, 1)
    w.data.materials.append(wl.mat)
    steel = kit.Mat('steel')
    steel.stuff((0.32, 0.3, 0.28), 0.45, Metallic=1.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.035, depth=6, location=(2.3, WALL_Y - 0.06, 3))
    bpy.context.object.data.materials.append(steel.mat)
    L.cuboid('switch', (1.85, WALL_Y - 0.13, 1.25), (2.15, WALL_Y - 0.01, 1.65), steel.mat, bevel=0.01)
    L.haze((0, 0, 2.2), (12, 10, 4.5), 0.006, (0.75, 0.74, 0.72), 0.55, 0.03, 0.8)
    lamp = kit.lamp(tuple(lamp_at), (0.0, WALL_Y, 1.9), 420, 0.03, (1.0, 0.76, 0.5), 'SPOT', name='low')
    lamp.data.spot_size, lamp.data.spot_blend = 1.5, 0.9
    L.unseen(lamp)
    L.unseen(kit.lamp((5.0, -1.0, 4.0), (0.0, WALL_Y, 1.0), 60, 1.5, (0.5, 0.6, 1.0), name='cold', in_air=False))
    kit.camera((0.3, -2.6, 1.1), (0.0, WALL_Y, 1.3), lens=34, fstop=2.8, focus=tuple(card.location))
