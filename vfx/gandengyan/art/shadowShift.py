"""暗影转嫁: a hand of shadow comes up out of one man's shadow and carries a cursed playing card over to the next."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.08, saturation=0.95, vignette=0.62, look='AgX - High Contrast')
CURSE = (0.62, 0.20, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(71)
    kit.world(0.01, (0.35, 0.4, 0.6))

    # The one it comes from (left, turned to her, at ease now), and the next (right, a hand up against it).
    a = L.Person({**L.MAN, 'macrodetails/caucasian-male-old': 0.4}, skin='middleage_caucasian_male', clothes=('male_elegantsuit01', 'shoes04'), hair='short04', hair_tint=(0.7, 0.7, 0.7))
    a.limb('L', (0.18, 0.05, -1), (0.12, -0.25, -1))
    a.limb('R', (-0.18, 0.05, -1), (-0.12, -0.25, -1))
    a.look(down=8, turn=10)
    a.make('first', at=(-1.1, 0.3, 0), turn=0.75)
    b = L.Person(L.WOMAN, skin='young_caucasian_female', clothes=('female_elegantsuit01', 'shoes05'), hair='bob02')
    b.limb('L', (0.25, -0.2, -1), (0.1, -0.6, -0.6))
    b.limb('R', (-0.45, -0.45, -0.75), (-0.35, -0.75, 0.35))
    b.look(down=10, turn=-12)
    b.bend(forward=-6)
    b.make('next', at=(1.0, 0.1, 0), turn=-0.55)
    chest = Vector(b.where('spine01')) + Vector((-0.42, -0.2, 0.02))

    # The hand: a man's arm and hand, but of shadow, reaching down to her, the card between its fingers.
    h = L.Person(L.MAN, clothes=(), hair=None)
    h.limb('L', (1, 0, 0), (1, 0, 0))
    hb = h.b
    w, i_, l_ = (hb.bones[k + '.L'][1] for k in ('wrist', 'finger2-1', 'finger5-1'))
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
    ink.stuff((0.004, 0.003, 0.006), 0.28, bump=sheen, depth=0.001, Sheen_Weight=0.8, Sheen_Roughness=0.25, Sheen_Tint=CURSE, Coat_Weight=0.5, Coat_Roughness=0.15)
    arm = hb.part('shadow arm', ['body'], ink.mat, keep=lambda v: v[:, 0] > shoulder[0] + 0.05, at=posed)
    kit.finer(arm, 2)
    co, _ = kit.points(arm)
    hand_at = pw('finger3-1.L')
    # Laid so: the hand at her chest, the arm rising to it out of the floor, out of his shadow.
    reach = Vector((0.45, -0.1, 0.88)).normalized()
    R = reach.to_track_quat('X', 'Z').to_matrix().to_4x4() @ Matrix.Rotation(-0.5, 4, 'X')
    S = 1.25
    M = Matrix.Translation(chest + Vector((-0.18, -0.02, 0.10))) @ R @ Matrix.Scale(S, 4) @ Matrix.Translation(-Vector(hand_at))
    arm.matrix_world = M
    root = M @ Vector(pw('upperarm01.L') + np.array([0.06, 0, 0]))
    # Its smoke: thick round the arm, a trail of it back down to the floor in the first man's shadow.
    floor = Vector((root.x - 0.12, root.y + 0.04, 0.0))
    path = [floor, floor + Vector((0.04, -0.01, 0.2)), root, M @ Vector(pw('lowerarm01.L')), M @ Vector(pw('wrist.L'))]
    smoke = kit.Mat('smoke')
    sm = smoke.noise(smoke.at('Object', 1.0), 6, 10, 0.62, 1.0)
    along = smoke.new('ShaderNodeTexCoord')
    smoke.air(smoke.math('MULTIPLY', smoke.ramp(sm, 0.42, 0.62), 60.0), (0.02, 0.015, 0.03), 0.2)
    L.tube('smoke', [tuple(p) for p in path], lambda u: 0.16 * (1 - u) ** 2 + 0.07, smoke.mat, sides=32, rings=260)
    L.tube('smoke core', [tuple(p) for p in path[:3]], lambda u: 0.10 * (1 - u) ** 2 + 0.045, ink.mat, sides=24, rings=200)
    # Where it comes up: a low swirl of it on the floor.
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.32, depth=0.08, location=(floor.x, floor.y, 0.03))
    pool = bpy.context.object
    pool.data.materials.append(smoke.mat)

    # The card: cursed, its print gone dark and violet fire in its edges.
    card = L.card('s1', 0.08, 0.0, size=1.0, front=L.burning_print('s1', CURSE), back=L.burning_print('back', CURSE))
    hand_world = M @ Vector(hand_at)
    thumb = M @ Vector(pw('finger1-3.L', 2))
    card.rotation_mode = 'QUATERNION'
    card.rotation_quaternion = (Vector((0.15, -1, 0.35))).normalized().to_track_quat('Z', 'Y') @ Matrix.Rotation(0.4, 3, 'Z').to_quaternion()
    card.location = (hand_world + thumb) / 2 + Vector((0.02, -0.04, -0.10))
    L.unseen(kit.lamp(tuple(card.location + Vector((0, -0.12, 0))), None, 18, 0.06, CURSE, 'POINT', name='curse'))
    L.unseen(kit.lamp(tuple(card.location + Vector((0, 0.10, 0.05))), None, 10, 0.06, CURSE, 'POINT', name='curse behind'))
    L.specks(90, tuple(card.location - Vector((0.5, 0.4, 0.5))), tuple(card.location + Vector((0.5, 0.4, 0.6))), CURSE, 60, seed=5)

    # The room: a bare floor, a wall far behind lit cold, haze.
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('concrete_floor_worn_001', 'diff', fp), (0.35, 0.35, 0.37), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('concrete_floor_worn_001', 'rough', fp), 0.6),
             bump=fl.scan('concrete_floor_worn_001', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, 1.5, 2.2), (12, 10, 4.5), 0.004, (0.7, 0.72, 0.8), 0.55, 0.03, 0.8)
    # One hard low lamp far behind the first man, so his shadow falls long across the floor to her.
    L.unseen(kit.lamp((-5.5, 1.6, 1.5), (0.0, 0.2, 0.6), 2400, 0.15, (0.75, 0.82, 1.0), name='low'))
    L.unseen(kit.lamp((2.8, 2.5, 2.2), (1.0, 0, 1.4), 220, 0.6, (0.6, 0.7, 1.0), name='rim', in_air=False))
    kit.lamp((0.5, -3.5, 2.2), (0, 0, 1.2), 25, 2.0, (0.6, 0.65, 0.9), name='front', in_air=False)
    kit.camera((0.15, -3.6, 1.35), (0.05, 0.2, 0.95), lens=40, fstop=2.8, focus=tuple(card.location))
