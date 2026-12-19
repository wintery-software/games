"""清道夫: an empty card room after closing: cards dropped all over the boards, a broom left leaning on the table, and in the
dustpan before us the swept-up cards, the lowest of them on top catching fire and going to ash."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.08, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
LAMP = (1.0, 0.66, 0.36)
FIRE = (1.0, 0.38, 0.06)
CARD = 0.42


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(17)
    kit.world(0.012, (0.5, 0.45, 0.4))

    def bounds(objs):
        bpy.context.view_layer.update()
        pts = np.array([o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box])
        return pts.min(0), pts.max(0)

    def stand(objs, at, turn=0.0, tilt=None):
        lo, hi = bounds(objs)
        foot = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
        T = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z')
        if tilt is not None:
            T = T @ tilt
        L.place(objs, T @ Matrix.Translation(-foot))
        return hi - lo

    faces = [f for f in L.faces_() if f[1:] not in ('3',)]
    pick = lambda: faces[int(rng.integers(len(faces)))]

    # The dustpan, before us, a heap of swept-up cards in it.
    pan = L.model('dustpan')
    size = stand(pan, Vector((0.12, -0.30, 0.0)), 2.6)
    lo, hi = bounds(pan)
    mid = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    for k in range(9):
        c = L.card(pick(), rng.uniform(-0.04, 0.04), 0.0, size=CARD)
        c.location = tuple(mid + Vector((rng.normal(0, 0.03), rng.normal(0, 0.03), 0.012 + 0.004 * k)))
        c.rotation_euler = (rng.normal(0, 0.12), rng.normal(0, 0.12), rng.uniform(-math.pi, math.pi))
    # (The lowest card, on top of the heap: caught, its edges eaten by fire, a thin smoke going up off it.)
    low = L.card('c3', 0.03, 0.0, size=CARD, front=L.burning_print('c3', FIRE), back=L.burning_print('back', FIRE))
    top_at = mid + Vector((0.0, 0.01, 0.06))
    low.location = tuple(top_at)
    low.rotation_euler = (0.10, -0.06, 0.5)
    fl = kit.lamp(tuple(top_at + Vector((0, 0, 0.05))), None, 6, 0.02, FIRE, 'POINT', name='embers')
    L.unseen(fl)
    smoke = kit.Mat('smoke')
    sm = smoke.noise(smoke.at('Object', 1.0), 7, 10, 0.62, 1.0)
    smoke.air(smoke.math('MULTIPLY', smoke.ramp(sm, 0.5, 0.7), 10.0), (0.25, 0.24, 0.23), 0.3)
    wisp = [top_at + Vector((0, 0, 0.01)), top_at + Vector((0.02, 0.02, 0.18)), top_at + Vector((-0.04, 0.05, 0.42)), top_at + Vector((0.03, 0.10, 0.75))]
    L.tube('smoke', [tuple(p) for p in wisp], lambda u: 0.008 + 0.035 * u, smoke.mat, sides=24, rings=160)
    ash = kit.Mat('ash')
    ash.stuff((0.05, 0.048, 0.045), 0.95)
    for k in range(40):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=tuple(top_at + Vector((rng.normal(0, 0.04), rng.normal(0, 0.04), rng.uniform(-0.03, 0.0)))))
        o = bpy.context.object
        o.scale = (rng.uniform(0.002, 0.006), rng.uniform(0.002, 0.006), 0.0008)
        o.data.materials.append(ash.mat)

    # The broom, left leaning on the table behind.
    broom = L.model('wooden_broom')
    lean = 0.3
    foot = Vector((-0.3, 1.0, 0.0))
    stand(broom, foot, 0.0, Matrix.Rotation(-lean, 4, 'X') @ Matrix.Rotation(0.4, 4, 'Z'))

    # The cards left on the floor, face up and down, thinning out toward us.
    for k in range(70):
        r = rng.uniform(0, 1)
        at = Vector((rng.normal(-0.2, 0.7), 0.1 + r * 2.4, 0.002 + rng.uniform(0, 0.003)))
        c = L.card(pick(), rng.uniform(-0.03, 0.03), 0.0, size=CARD)
        c.location = tuple(at)
        c.rotation_euler = (0 if rng.random() < 0.6 else math.pi, rng.normal(0, 0.03), rng.uniform(-math.pi, math.pi))

    # The room: old boards, the card table under its hanging lamp behind, dust in the air.
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 2, 0))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('boards', 'wood_planks_grey', 0.9, dark=0.30, tint=(1.0, 0.78, 0.58), depth=0.004, rough=0.75))
    felt = kit.Mat('felt')
    felt.stuff(felt.mix(felt.ramp(felt.noise(felt.at(), 8, 6), 0.3, 0.7), (0.02, 0.10, 0.06), (0.03, 0.14, 0.08)), 0.95, Sheen_Weight=0.8)
    tx, ty = -1.0, 2.0
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.9, depth=0.06, location=(tx, ty, 0.78))
    bpy.context.object.data.materials.append(felt.mat)
    wood = kit.scanned('wood', 'wood_planks_grey', 3.0, dark=0.18, tint=(1.0, 0.7, 0.45), depth=0.002, rough=0.5)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.94, depth=0.05, location=(tx, ty, 0.745))
    bpy.context.object.data.materials.append(wood)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.07, depth=0.72, location=(tx, ty, 0.36))
    bpy.context.object.data.materials.append(wood)
    for k in range(14):
        c = L.card(pick(), 0.0, 0.0, size=CARD)
        a, r = rng.uniform(0, 2 * math.pi), 0.75 * math.sqrt(rng.random())
        c.location = (tx + r * math.cos(a), ty + r * math.sin(a), 0.812)
        c.rotation_euler = (0 if rng.random() < 0.5 else math.pi, 0, rng.uniform(-math.pi, math.pi))
    shade = kit.Mat('shade')
    shade.stuff((0.05, 0.12, 0.06), 0.4, 0.6)
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=0.32, radius2=0.08, depth=0.22, location=(tx, ty, 1.85))
    o = bpy.context.object
    o.data.materials.append(shade.mat)
    o.modifiers.new('thick', 'SOLIDIFY').thickness = 0.004
    lm.string('flex', (tx, ty, 1.96), (tx, ty, 3.2), shade.mat, 0.004)
    bulb = kit.Mat('bulb')
    bulb.stuff((1, 1, 1), 0.2, emit=LAMP, strength=40.0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.04, location=(tx, ty, 1.78))
    bpy.context.object.data.materials.append(bulb.mat)
    lamp = kit.lamp((tx, ty, 1.76), (tx, ty, 0), 900, 0.12, LAMP, 'SPOT', name='lamp')
    lamp.data.spot_size, lamp.data.spot_blend = math.radians(95), 0.5
    lm.haze('dust', (0, 1.5, 1.5), (7, 6, 3.2), 0.05, (0.75, 0.68, 0.58), scale=1.5, base=0.006)
    lm.motes('motes', 300, (-1.2, -0.6, 0.2), (2.0, 3.2, 2.4), (0.0005, 0.0016), colour=(0.8, 0.7, 0.55), seed=2)
    kit.lamp((-1.8, 2.4, 2.2), (0, 0.3, 1.1), 180, 0.6, (0.55, 0.65, 0.95), name='window')
    kit.lamp((1.6, -1.0, 1.6), (0.12, -0.3, 0.0), 40, 0.5, (1.0, 0.78, 0.55), name='key')
    kit.camera((0.55, -1.0, 0.34), (-0.2, 0.8, 0.32), lens=30, fstop=2.8, focus=tuple(top_at))
