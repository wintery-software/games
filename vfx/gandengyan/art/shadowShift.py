"""暗影转嫁: two people out of the shot, only their shadows on a bare wall under one low lamp; out of the man's shadow an arm of
shadow comes off the wall and presses a cursed playing card to the shadow of the woman."""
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

    # The two, out of the shot (the camera does not see them; the lamp does): in profile to it, a step apart.
    before = set(bpy.data.objects)
    a = L.Person({**L.MAN, 'macrodetails/caucasian-male-old': 0.4}, clothes=('male_elegantsuit01', 'shoes04'), hair='short04')
    a.limb('L', (0.05, 0.2, -1), (0.1, 0.05, -1))
    a.limb('R', (-0.05, 0.2, -1), (-0.1, 0.05, -1))
    a.look(down=4)
    a.make('first', at=(-0.6, 1.0, 0), turn=-1.5708)
    b = L.Person(L.WOMAN, clothes=('female_elegantsuit01', 'shoes05'), hair='bob02')
    b.limb('L', (0.25, -0.2, -1), (0.1, -0.6, -0.6))
    b.limb('R', (-0.45, -0.45, -0.75), (-0.35, -0.75, 0.35))
    b.look(down=6, turn=-8)
    b.bend(forward=-8)
    b.make('next', at=(0.4, 1.0, 0), turn=1.5708)
    for o in set(bpy.data.objects) - before:
        o.visible_camera = False
        o.visible_glossy = False
        o.visible_transmission = False
    shoulder_a = on_wall(a.where('upperarm01.R'))
    chest_b = on_wall(Vector(b.where('spine01')) + Vector((-0.12, 0, 0.08)))

    # The arm: a man's arm and hand, but of shadow, out of the wall at his shadow's shoulder, the card between its fingers.
    h = L.Person(L.MAN, clothes=(), hair=None)
    h.limb('L', (1, 0, 0), (1, 0, 0))
    hb = h.b
    i_, l_ = (hb.bones[k + '.L'][1] for k in ('finger2-1', 'finger5-1'))
    across = (l_ - i_) / np.linalg.norm(l_ - i_)
    for f in range(3, 6):
        for k, d in ((1, 30), (2, 45), (3, 30)):
            hb.turn(f'finger{f}-{k}.L', tuple(across), -d)
    hb.turn('finger2-1.L', tuple(across), -12)
    posed = hb.posed()
    pw = lambda bone, k=1: (np.array(hb.full[bone]) @ np.append(hb.bones[bone][k], 1))[:3]
    shoulder = hb.bones['upperarm01.L'][1]
    ink = kit.Mat('shadow')
    ip = ink.at()
    sheen = ink.noise(ip, 30, 6, 0.6)
    ink.stuff((0.004, 0.003, 0.006), 0.3, bump=sheen, depth=0.001, Sheen_Weight=0.35, Sheen_Roughness=0.4, Sheen_Tint=CURSE, Coat_Weight=0.2, Coat_Roughness=0.35)
    arm = hb.part('shadow arm', ['body'], ink.mat, keep=lambda v: v[:, 0] > shoulder[0] + 0.05, at=posed)
    kit.finer(arm, 2)
    hand_at = Vector(pw('finger3-1.L'))
    root_at = Vector(pw('upperarm01.L')) + Vector((0.06, 0, 0))
    # Laid so: its root in the wall at his shadow's shoulder, the hand off the wall at her shadow's chest.
    hand_to = chest_b + Vector((-0.05, -0.32, 0))
    root_to = shoulder_a + Vector((0, 0.05, 0))
    reach = (hand_to - root_to)
    S = reach.length / (hand_at - root_at).length
    R = (hand_at - root_at).normalized().rotation_difference(reach.normalized()).to_matrix().to_4x4()
    R = Matrix.Rotation(-0.9, 4, reach.normalized()) @ R
    M = Matrix.Translation(hand_to) @ R @ Matrix.Scale(S, 4) @ Matrix.Translation(-hand_at)
    arm.matrix_world = M
    # Its smoke: where it leaves the wall, and thin along the arm.
    smoke = kit.Mat('smoke')
    sm = smoke.noise(smoke.at('Object', 1.0), 6, 10, 0.62, 1.0)
    smoke.air(smoke.math('MULTIPLY', smoke.ramp(sm, 0.42, 0.62), 60.0), (0.02, 0.015, 0.03), 0.2)
    path = [root_to + Vector((0, 0.06, 0)), M @ root_at, M @ Vector(pw('lowerarm01.L')), M @ Vector(pw('wrist.L'))]
    L.tube('smoke', [tuple(p) for p in path], lambda u: 0.22 * (1 - u) ** 2 + 0.06, smoke.mat, sides=32, rings=260)

    # The card: cursed, its print gone dark and violet fire in its edges, pressed toward her.
    card = L.card('s1', 0.08, 0.0, size=1.0, front=L.burning_print('s1', CURSE), back=L.burning_print('back', CURSE))
    hand_world = M @ hand_at
    thumb = M @ Vector(pw('finger1-3.L', 2))
    card.rotation_mode = 'QUATERNION'
    card.rotation_quaternion = Vector((0.2, -1, 0.1)).normalized().to_track_quat('Z', 'Y') @ Matrix.Rotation(0.5, 3, 'Z').to_quaternion()
    card.location = (hand_world + thumb) / 2 + Vector((0.04, -0.03, -0.08))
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
    kit.camera((0.35, -2.4, 1.35), (0.15, WALL_Y, 1.75), lens=40, fstop=2.8, focus=tuple(card.location))
