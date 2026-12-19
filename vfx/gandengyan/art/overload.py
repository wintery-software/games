"""过载: a power strip on the floor of a dark room, every socket taken, burning out: sparks spray from it, smoke rises, and
two playing cards ride out of it on an arc of current, more of them blown about the boards."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=-0.3, bloom=0.09, saturation=1.0, vignette=0.65, look='AgX - High Contrast')
ARC = (0.45, 0.85, 1.0)
SPARK = (1.0, 0.55, 0.18)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(11)
    kit.world(0.004, (0.35, 0.4, 0.7))

    # The floor: old boards; the wall behind with its skirting.
    fl = kit.Mat('boards')
    fp = fl.at('Object', 0.7)
    fl.stuff(fl.mix(1.0, fl.scan('old_planks_02', 'diff', fp), (0.6, 0.55, 0.5), 'MULTIPLY'), fl.scan('old_planks_02', 'rough', fp), bump=fl.scan('old_planks_02', 'disp', fp), depth=0.003)
    bpy.ops.mesh.primitive_plane_add(size=8)
    bpy.context.object.data.materials.append(fl.mat)
    wall = kit.Mat('wall')
    wp = wall.at('Object', 0.5)
    wall.stuff(wall.mix(0.4, (0.32, 0.33, 0.34), wall.scan('concrete_floor_damaged_01', 'diff', wp), 'MIX'), 0.85, bump=wall.scan('concrete_floor_damaged_01', 'disp', wp), depth=0.004)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.35, 1.0), rotation=(math.pi / 2, 0, 0))
    w = bpy.context.object
    w.scale = (8, 2, 1)
    w.data.materials.append(wall.mat)
    paint = kit.Mat('skirting')
    paint.stuff((0.55, 0.54, 0.5), 0.45)
    L.cuboid('skirting', (-4, 0.33, 0), (4, 0.35, 0.09), paint.mat, bevel=0.003)

    # The strip, white plastic, its sockets all taken by plugs, cords run off every way.
    plastic = kit.Mat('plastic')
    plastic.stuff((0.72, 0.71, 0.68), 0.38, bump=plastic.noise(plastic.at('Object', 1.0), 200, 3), depth=0.0003)
    black = kit.Mat('black plastic')
    black.stuff((0.02, 0.02, 0.022), 0.4)
    burnt = kit.Mat('burnt')
    burnt.stuff(burnt.mix(burnt.ramp(burnt.noise(burnt.at('Object', 1.0), 60, 6), 0.4, 0.6), (0.01, 0.009, 0.008), (0.28, 0.22, 0.15)), 0.8, bump=burnt.noise(burnt.at('Object', 1.0), 120, 6), depth=0.002)
    sx, sy = 0.36, 0.06
    L.cuboid('strip', (-sx / 2, -sy / 2, 0.0), (sx / 2, sy / 2, 0.038), plastic.mat, bevel=0.008)
    plugs = []
    for i in range(6):
        x = -sx / 2 + 0.035 + i * 0.058
        mat = burnt.mat if i in (3, 4) else (black.mat if i % 2 else plastic.mat)
        hgt = 0.032 + 0.008 * (i % 3)
        L.cuboid('plug', (x - 0.019, -0.02, 0.038), (x + 0.019, 0.02, 0.038 + hgt), mat, bevel=0.005)
        plugs.append(Vector((x, 0, 0.038 + hgt)))
        # its cord, out of its top and down to the boards, away
        end = Vector((x * 3.5 + rng.normal(0, 0.2), rng.choice([-1, 1]) * rng.uniform(0.25, 0.8), 0.006))
        mid = Vector((x, 0, 0.038 + hgt + 0.03)) + (end - Vector((x, 0, 0))) * 0.15
        cord = [(x, 0, 0.038 + hgt), tuple(mid), tuple((mid + end) / 2 + Vector((0, 0, -0.02))), tuple(end)]
        L.tube('cord', cord, lambda u: 0.0035, black.mat if i % 2 else plastic.mat, sides=10, rings=60)
    L.tube('lead', [(sx / 2, 0, 0.02), (sx / 2 + 0.06, 0, 0.008), (0.5, 0.2, 0.006), (0.7, 0.33, 0.006)], lambda u: 0.004, plastic.mat, sides=10, rings=60)

    # Where it is burning out: between the two burnt plugs, current arcing, a white-hot spot, sparks spraying.
    heart = (plugs[3] + plugs[4]) / 2 + Vector((0, -0.012, -0.01))
    bolt = L.glow('arc', ARC, 90.0)
    for k in range(4):
        L.lightning(tuple(plugs[3] + Vector((0.01, -0.01, -0.01 * k))), tuple(plugs[4] + Vector((-0.01, -0.01, -0.012 * k))), 0.0009, 0.25, 70 + k, bolt, branches=1, reach=0.4, levels=5)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.006, location=tuple(heart))
    bpy.context.object.data.materials.append(L.glow('hot', (1.0, 0.9, 0.8), 60.0))
    kit.lamp(tuple(heart + Vector((0, -0.03, 0.02))), None, 2, 0.01, (0.75, 0.85, 1.0), 'POINT', name='arc light')
    kit.lamp(tuple(heart + Vector((0, -0.05, 0.05))), None, 3, 0.02, SPARK, 'POINT', name='spark light')
    spark = L.glow('spark', SPARK, 35.0)
    for k in range(55):
        v = Vector((rng.normal(0, 0.9), rng.normal(-0.5, 0.6), rng.uniform(0.6, 1.8))) * rng.uniform(0.5, 1.2)
        t0, t1 = rng.uniform(0.02, 0.14), 0.0
        t1 = t0 + rng.uniform(0.02, 0.05)
        pts = [tuple(heart + v * t - Vector((0, 0, 4.9 * t * t))) for t in np.linspace(t0, t1, 6)]
        if min(p[2] for p in pts) < 0.002:
            continue
        L.tube('spark', pts, lambda u: 0.0004 * (1 - u) + 0.00015, spark, sides=6, rings=12)

    # Smoke off it, up the wall.
    smoke = kit.Mat('smoke')
    sm = smoke.noise(smoke.at('Object', 1.0), 9, 10, 0.62, 1.0)
    smoke.air(smoke.math('MULTIPLY', smoke.ramp(sm, 0.45, 0.68), 30.0), (0.08, 0.08, 0.09), 0.3)
    path = [tuple(heart), tuple(heart + Vector((0.02, 0.05, 0.12))), tuple(heart + Vector((-0.03, 0.12, 0.3))), tuple(heart + Vector((0.05, 0.2, 0.55)))]
    L.tube('smoke', path, lambda u: 0.02 + 0.12 * u, smoke.mat, sides=24, rings=120)

    # The two cards it throws out, on an arc of current, and others blown about the boards.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    out = [heart, heart + Vector((-0.05, -0.08, 0.16)), heart + Vector((-0.2, -0.16, 0.22)), heart + Vector((-0.36, -0.2, 0.16))]
    L.lightning(tuple(out[0]), tuple(out[-1]), 0.0011, 0.12, 81, bolt, branches=2, reach=0.25, levels=6)
    for k, (u, f) in enumerate(((0.55, 'd12'), (0.92, 'c7'))):
        at = out[1] * (1 - u) + out[2] * u if u < 0.7 else out[2] * 0.4 + out[3] * 0.6
        c = L.card(f, 0.06, 0.0, size=0.42)
        L.aim(c, at, Vector((rng.normal(0, 0.3), -1, 0.5)), spin=rng.uniform(-0.8, 0.8))
        L.unseen(kit.lamp(tuple(at + Vector((0, -0.03, 0))), None, 0.4, 0.02, ARC, 'POINT', name='card light'))
    for k in range(5):
        c = L.card(L.faces_()[int(rng.integers(len(L.faces_())))], 0.0, 0.0, size=0.42)
        c.location = (rng.uniform(-0.6, 0.6), rng.uniform(-0.5, -0.1), 0.0008 + k * 0.0004)
        c.rotation_euler = (0, math.pi if k == 2 else 0, rng.uniform(0, 6.3))

    # The room dark but for it, and the street's light through a window, cold, from behind at the left.
    L.unseen(kit.lamp((-1.6, 2.0, 1.6), (0, 0, 0), 90, 0.6, (0.5, 0.6, 0.95), 'SPOT', name='window')).data.spot_size = 0.8
    L.haze((0, 0, 0.6), (3, 3, 1.2), 0.01, (0.8, 0.8, 0.85), 0.5, 0.2, 0.3)
    kit.camera((-0.12, -0.62, 0.17), (0.02, 0.05, 0.07), lens=32, fstop=2.0, focus=tuple(heart))
