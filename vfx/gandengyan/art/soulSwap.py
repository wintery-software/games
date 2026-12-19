"""移形换位: a card table late at night under one hanging lamp; the two hands of cards on it rise off the felt as two streams
of light, cross in an arc over the middle of it and come down each in the other's place."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=-0.15, bloom=0.10, saturation=0.95, vignette=0.65, look='AgX - High Contrast')
GOLD = (1.0, 0.62, 0.22)
CYAN = (0.25, 0.75, 1.0)
TOP = 0.76
NEAR = ['d3', 'h7', 'c10', 's12', 'h1']
FAR = ['s2', 'd11', 'c7', 'h13', 's3']


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(51)
    kit.world(0.003, (0.35, 0.4, 0.6))

    def stand(objs, at, turn=0.0):
        """A model's foot, in the middle, set at `at`, turned `turn` about z."""
        pts = np.array([o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box])
        lo, hi = pts.min(0), pts.max(0)
        foot = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
        L.place(objs, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-foot))
        return hi - lo

    # The table: green felt in a padded leather rail.
    felt = kit.Mat('felt')
    p = felt.at('Object', 1.6)
    felt.stuff(felt.mix(1.0, felt.scan('scuba_suede', 'diff', p), (0.05, 0.22, 0.12), 'MULTIPLY'), 0.95, bump=felt.scan('scuba_suede', 'disp', p), depth=0.002,
               Sheen_Weight=0.6, Sheen_Roughness=0.5, Sheen_Tint=(0.4, 0.8, 0.5))
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.32, depth=0.06, location=(0, 0, TOP - 0.03))
    bpy.context.object.data.materials.append(felt.mat)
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
    bpy.context.object.data.materials.append(wood.mat)

    # Each hand: where it lay, and its five cards on their way along an arc to the other's place, turning as they go.
    near_at, far_at = Vector((-0.78, 0.05, TOP)), Vector((0.78, 0.15, TOP))
    gold = L.ghost_mat('stream gold', GOLD, 3.0)
    cyan = L.ghost_mat('stream cyan', CYAN, 3.0)

    def arc(a, b, side, u):
        mid = (a + b) / 2 + Vector((0, side * 0.55, 0.9 if side < 0 else 0.6))
        return (1 - u) ** 2 * a + 2 * (1 - u) * u * mid + u ** 2 * b

    for faces, a, b, side, colour, mat, seed in ((NEAR, near_at, far_at, -1, GOLD, gold, 3), (FAR, far_at, near_at, 1, CYAN, cyan, 4)):
        path = [arc(a, b, side, u) for u in np.linspace(0.0, 1.0, 24)]
        o = L.tube('stream', [tuple(q) for q in path], lambda u: 0.016 * math.sin(math.pi * u) ** 0.5 + 0.003, mat, sides=20, rings=200)
        o.visible_shadow = False
        for i, f in enumerate(faces):
            u = 0.18 + i * 0.15 + rng.normal(0, 0.01)
            at = arc(a, b, side, u)
            ahead = (arc(a, b, side, u + 0.02) - at).normalized()
            c = L.card(f, 0.04, 0.0, size=0.7)
            face = (Vector((0.15, -1.0, 0.2)) + ahead * 0.6 + Vector(rng.normal(0, 0.25, 3))).normalized()
            L.aim(c, at, face, spin=rng.uniform(-0.8, 0.8))
            L.unseen(kit.lamp(tuple(at + Vector((0, -0.05, 0))), None, 0.4, 0.05, colour, 'POINT', name='card glow'))
        # Where the hand lay: a glow on the felt it has left.
        L.unseen(kit.lamp(tuple(a + Vector((0, 0, 0.06))), None, 10, 0.08, colour, 'POINT', name='left'))
        L.specks(15, tuple(Vector((min(a.x, b.x), min(a.y, b.y), TOP)) - Vector((0.2, 0.2, 0))), tuple(Vector((max(a.x, b.x), max(a.y, b.y), TOP + 0.7)) + Vector((0.2, 0.2, 0))),
                 colour, 12, size=(0.0008, 0.002), seed=seed, name='speck')

    # What is left about the table: a pack of cigarettes and a lighter by the near rail, a glass of whisky.
    stand(L.model('cigarette_pack'), Vector((-0.42, -0.86, TOP)), 0.5)
    stand(L.model('vintage_lighter'), Vector((-0.22, -0.95, TOP)), -0.3)
    glass = kit.Mat('glass')
    glass.stuff((1, 1, 1), 0.02, Transmission_Weight=1.0, IOR=1.5)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.042, depth=0.095, location=(0.55, -0.7, TOP + 0.0475))
    g = bpy.context.object
    g.data.materials.append(glass.mat)
    bpy.ops.object.shade_smooth()
    m = g.modifiers.new('wall', 'SOLIDIFY')
    m.thickness = 0.004
    whisky = kit.Mat('whisky')
    whisky.stuff((0.8, 0.35, 0.08), 0.02, Transmission_Weight=1.0, IOR=1.33)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.037, depth=0.035, location=(0.55, -0.7, TOP + 0.022))
    bpy.context.object.data.materials.append(whisky.mat)
    bpy.ops.object.shade_smooth()

    # The lamp over the table, the only light in the room, and smoke in the air under it.
    lamp_objs = L.model('hanging_industrial_lamp')
    size = stand(lamp_objs, Vector((0, 0, 0)))
    L.place(lamp_objs, Matrix.Translation((0.05, 0.1, 1.92)))
    L.unseen(kit.lamp((0.05, 0.1, 1.9), (0.05, 0.1, 0), 380, 0.06, (1.0, 0.72, 0.45), 'SPOT', name='over')).data.spot_size = 1.3
    L.haze((0, 0, 1.6), (6, 6, 2.6), 0.012, (0.8, 0.78, 0.75), 0.6, 0.5, 1.2)
    # The room behind, far and dark: a few low lamps of a bar out of focus.
    for i in range(4):
        at = (rng.uniform(-4.5, 4.5), rng.uniform(6.0, 7.5), rng.uniform(1.0, 1.4))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=at)
        bpy.context.object.data.materials.append(L.glow('bar', (1.0, 0.6, 0.3), 6))
    L.unseen(kit.lamp((3.5, 3.0, 2.5), (0, 0, TOP), 40, 2.0, (0.45, 0.55, 0.9), name='cold', in_air=False))
    kit.camera((-0.6, -1.62, 1.0), (0.12, 0.2, 1.06), lens=28, fstop=2.4, focus=(0.0, 0.1, TOP + 0.5))
