"""绝命陷阱: a steel bear trap in the dead leaves, snapped shut on the last playing card."""
import math

import numpy as np

LOOK = dict(exposure=-0.3, bloom=0.06, saturation=0.9, vignette=0.75, look='AgX - High Contrast')


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(9)
    kit.world(0.006, hdri='satara_night', turn=1.0)
    R = 0.105
    steel = L.iron(kit, 0.12, 18.0, 'trap steel', dark=0.45, bare=(0.035, 0.14), shine=(0.28, 0.5))

    def jaw(side, teeth=9, depth=0.026, gap=0.004, band=0.020, thick=0.0065, shift=0.0):
        """One jaw, shut: an arch of flat steel over the pan, its teeth to the other jaw's."""
        n = teeth * 2
        s = np.linspace(0, 1, n * 6 + 1)
        tri = 1 - np.abs(((s * teeth + shift) % 1) * 2 - 1)
        tri = np.clip(tri, 0, 1) ** 0.9
        a = math.pi * (0.03 + 0.94 * s)
        cx, cz = np.cos(a), np.sin(a)
        y_tooth = side * (gap - depth * tri + depth * 0.5)
        y_back = side * (gap + depth * 0.5 + band)
        rings = []
        for k in range(len(s)):
            ri, ro = R - thick / 2, R + thick / 2
            rings += [(ri * cx[k], y_tooth[k], ri * cz[k]), (ro * cx[k], y_tooth[k], ro * cz[k]), (ro * cx[k], y_back, ro * cz[k]), (ri * cx[k], y_back, ri * cz[k])]
        faces = []
        for k in range(len(s) - 1):
            for j in range(4):
                a0, a1 = k * 4 + j, k * 4 + (j + 1) % 4
                faces.append((a0, a1, a1 + 4, a0 + 4) if side > 0 else (a0, a0 + 4, a1 + 4, a1))
        last = (len(s) - 1) * 4
        faces += [(0, 1, 2, 3)[::side], (last, last + 1, last + 2, last + 3)[::-side]]
        o = kit.mesh('jaw', rings, faces, steel, smooth=False)
        bv = o.modifiers.new('edge', 'BEVEL')
        bv.width, bv.segments, bv.limit_method = 0.0006, 2, 'ANGLE'
        return o
    # (Snapping shut: in the time the shutter is open, from a little open to all but on the card.)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    for side, shift in ((1, 0.0), (-1, 0.5)):
        o = jaw(side, shift=shift)
        for fr, deg in ((0, 32.0), (2, 28.5)):
            o.rotation_euler = (math.radians(deg) * side, 0, 0)
            o.keyframe_insert('rotation_euler', frame=fr)
    sc.frame_set(1)

    # The base: a bar under the jaws, their hinges at its ends, the pan between; a spring out to each side.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.004))
    bar = bpy.context.object
    bar.scale = (2 * R + 0.04, 0.016, 0.006)
    bar.data.materials.append(steel)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.032, depth=0.004, location=(0, 0.0, 0.012))
    pan = bpy.context.object
    pan.data.materials.append(steel)
    for s in (-1, 1):
        x = s * (R + 0.004)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.007, depth=0.05, location=(x, 0, 0.012), rotation=(math.pi / 2, 0, 0))
        bpy.context.object.data.materials.append(steel)
        # (The leaf spring: out, round and back, its eye about the jaws' ends.)
        path = [(x, 0, 0.012), (x + s * 0.06, 0, 0.014), (x + s * 0.16, 0, 0.022), (x + s * 0.23, 0, 0.032), (x + s * 0.25, 0, 0.022), (x + s * 0.23, 0, 0.010), (x + s * 0.16, 0, 0.008), (x + s * 0.06, 0, 0.008)]
        kit.horn('spring', path, lambda u: 0.0085, steel, rings=160, sides=16, ridge=0, waves=1, flat=0.28)
    # A chain to a stake.
    links = L.link_mesh(kit, 0.022, 0.014, 0.0024, steel)
    L.chain(kit, [(-R - 0.01, 0.0, 0.006), (-R - 0.05, 0.08, 0.004), (-R - 0.10, 0.2, 0.004), (-R - 0.12, 0.4, 0.006)], steel, data=links, seed=4)

    # The card, caught: stood up between the jaws, their teeth through it, crumpled where they bite.
    def crumple(u, v, co):
        w, h = L.CARD
        bite = np.exp(-((v - 0.62) / 0.08) ** 2)
        co = co.copy()
        co[:, 2] += 0.006 * np.sin(u * 9.0) * bite + 0.003 * (kit.fbm(np.stack([u * 5, v * 5, np.zeros_like(u)], 1), 7, 4) - 0.5) + 0.012 * (v - 0.62) ** 2 * np.sign(v - 0.62)
        co[:, 0] *= 1 - 0.10 * bite
        return co
    # (On the pan, where it was the bait: lifted a little at one end by the jaws' coming.)
    c = L.card(kit, 'h1', shape=lambda u, v, co: co + np.stack([0 * u, 0 * u, 0.004 * np.clip(v - 0.7, 0, 1) ** 1.5 * 10 + 0.0015 * np.sin(u * math.pi)], 1), grid_=(30, 42))
    c.matrix_world = Matrix.Translation((0.004, 0.002, 0.0148)) @ Matrix.Rotation(0.10, 4, 'Z')

    # The ground: dead leaves, damp; mist in the trees.
    g = kit.scanned('forest floor', 'leaves_forest_ground', 2.6, dark=0.16, tint=(0.9, 0.9, 1.0), depth=0.012, rough=0.85)
    L.grid(kit, 'ground', (-2.5, 2.5), (-1.0, 6.0), 200, lambda p: 0.02 * (kit.fbm(p * 2.0, 2, 4) - 0.5) - 0.002 + 0.03 * np.clip(p[:, 1] - 0.5, 0, None) * (kit.fbm(p * 0.6, 5, 3) - 0.5), g, finer=1)
    L.mist(kit, (0, 2.5, 0.8), (5.0, 6.0, 1.8), (0.66, 0.74, 0.80), low=0.25, thick=0.8, base=0.015, high=0.10, size=2.2, forward=0.6, floor=-0.1)
    # Trunks far behind, in the mist.
    bark = kit.scanned('bark', 'bark_willow_02', 3.0, dark=0.5, depth=0.01)
    for x, y, r in ((-0.9, 2.4, 0.11), (0.55, 3.2, 0.14), (1.4, 2.2, 0.09), (-0.2, 4.2, 0.16), (-1.8, 3.6, 0.13)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=4.0, location=(x, y, 1.9))
        bpy.context.object.data.materials.append(bark)
    L.motes(kit, rng, 90, ((-0.6, 0.6), (-0.1, 1.2), (0.0, 0.5)), (0.9, 0.95, 1.0), power=8, size=(0.0006, 0.0012), name='dust')

    # The moon behind, through the trees; a lantern's warmth low from the left, as of whoever set it.
    kit.lamp((0.3, 1.6, 0.7), (0, 0, 0.06), 140, 0.5, (0.55, 0.70, 1.0), name='moon')
    kit.lamp((-0.45, -0.2, 0.30), (0, 0, 0.05), 16, 0.12, (1.0, 0.58, 0.28), name='lantern')
    kit.lamp((0.4, -0.4, 0.5), (0, 0, 0.06), 0.8, 0.5, (0.55, 0.68, 1.0), name='fill', in_air=False)
    kit.camera((0.06, -0.31, 0.27), (0.0, 0.0, 0.042), lens=50, fstop=2.8, focus=(0.0, -0.01, 0.05))
