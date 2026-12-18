"""回声魔像: a golem of quarried stone, runes cut in it burning, roaring: its voice going out through the dust of the hall in rings."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
RUNE = (0.25, 0.85, 1.0)
S = 1.45

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-maxmuscle-maxweight': 1.0,
    'macrodetails/proportions/male-young-maxmuscle-maxweight-uncommonproportions': 1.0,
}

# Runes (the old northern ones), as strokes in a box 0.6 wide and 1.6 high.
GLYPHS = {
    'f': [((0, 0), (0, 1.6)), ((0, 1.0), (0.6, 1.4)), ((0, 0.6), (0.6, 1.0))],
    'u': [((0, 0), (0, 1.6)), ((0, 1.6), (0.6, 1.1)), ((0.6, 1.1), (0.6, 0))],
    'th': [((0, 0), (0, 1.6)), ((0, 1.1), (0.5, 0.8)), ((0.5, 0.8), (0, 0.5))],
    'r': [((0, 0), (0, 1.6)), ((0, 1.6), (0.5, 1.25)), ((0.5, 1.25), (0, 0.9)), ((0, 0.9), (0.5, 0))],
    'g': [((0, 0), (0.6, 1.6)), ((0.6, 0), (0, 1.6))],
    'h': [((0, 0), (0, 1.6)), ((0.6, 0), (0.6, 1.6)), ((0, 1.1), (0.6, 0.5))],
    'n': [((0.3, 0), (0.3, 1.6)), ((0, 1.0), (0.6, 0.6))],
    't': [((0.3, 0), (0.3, 1.6)), ((0.3, 1.6), (0, 1.2)), ((0.3, 1.6), (0.6, 1.2))],
    'ng': [((0.3, 0), (0.6, 0.8)), ((0.6, 0.8), (0.3, 1.6)), ((0.3, 1.6), (0, 0.8)), ((0, 0.8), (0.3, 0))],
    'o': [((0, 0), (0.6, 0.9)), ((0.6, 0.9), (0.3, 1.6)), ((0.3, 1.6), (0, 0.9)), ((0, 0.9), (0.6, 0))],
    'z': [((0.3, 0), (0.3, 1.6)), ((0.3, 1.0), (0, 1.6)), ((0.3, 1.0), (0.6, 1.6))],
}


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    rng = np.random.default_rng(31)
    kit.world(0.01, (0.4, 0.45, 0.5))

    b = kit.Body(SHAPES)
    # Braced, its fists out low, its head thrust forward, roaring.
    lm.aim(b, 'spine03', (0, -0.18, 1))
    lm.aim(b, 'spine01', (0, -0.15, 1))
    for side, s in (('L', 1), ('R', -1)):
        lm.limb(b, ['upperarm01.' + side, 'upperarm02.' + side], (s * 0.62, -0.25, -0.75))
        lm.limb(b, ['lowerarm01.' + side, 'lowerarm02.' + side], (s * 0.25, -0.60, -0.76))
        lm.hand_curl(b, side, 1.0, 0.9, seed=4 + s)
        lm.limb(b, ['upperleg01.' + side, 'upperleg02.' + side], (s * 0.22, -0.18, -1))
        lm.limb(b, ['lowerleg01.' + side, 'lowerleg02.' + side], (s * 0.05, 0.12, -1))
    lm.aim(b, 'neck01', (0, -0.55, 1))
    lm.aim(b, 'head', (0, -0.30, 1))
    W = lambda bone, end='head': lm.where(b, bone, end) * S

    rock = kit.Mat('stone')
    rp = rock.at('Object', 1.2)
    rd = rock.scan('quarry_wall', 'disp', rp)
    moss = rock.ramp(rock.noise(rock.at(), 3, 6, 0.6), 0.55, 0.7)
    col = rock.mix(1.0, rock.scan('quarry_wall', 'diff', rp), (0.62, 0.58, 0.54), 'MULTIPLY')
    col = rock.mix(rock.math('MULTIPLY', moss, 0.5), col, (0.10, 0.10, 0.09))
    rock.stuff(col, rock.math('MULTIPLY', rock.scan('quarry_wall', 'rough', rp), 1.0), bump=rock.noise(rock.at(), 40, 6, 0.6), depth=0.004)
    rock.raised(rd, 0.035, 0.5)

    def stone(name, a, z, gx, gy, seed, pad=0.06):
        a, z = np.array(a, float), np.array(z, float)
        d = z - a
        ln = np.linalg.norm(d)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1)
        o = bpy.context.object
        o.name = name
        co, _ = kit.points(o)
        r = np.random.default_rng(seed)
        chip = np.zeros(len(co))
        for _ in range(18):
            n = r.normal(size=3)
            n /= np.linalg.norm(n)
            chip = np.maximum(chip, co @ n - r.uniform(0.42, 0.62))
        co = co * (1 - chip[:, None]) * (1 + 0.14 * (kit.fbm(co * 2.2 + seed * 7, seed, 5) - 0.5))[:, None]
        kit.put(o, co * [gx * S * 1.25, gy * S * 1.25, ln * (0.5 - pad) + 0.03])
        o.matrix_world = Matrix.Translation((a + z) / 2) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        o.data.materials.append(rock.mat)
        o.modifiers.new('finer', 'SUBSURF').levels = 1
        o.modifiers['finer'].render_levels = 2
        return o
    parts = []
    parts.append(stone('pelvis', W('spine05') + [0, 0, -0.10], W('spine04'), 0.30, 0.20, 1))
    parts.append(stone('belly', W('spine04'), W('spine03'), 0.25, 0.18, 2))
    chest = stone('chest', W('spine03'), W('neck01') + [0, 0, 0.02], 0.42, 0.27, 3, pad=0.02)
    parts.append(chest)
    hd0, hd1 = W('head'), W('head', 'tail')
    head = stone('head', hd0 + (hd1 - hd0) * 0.10, hd1, 0.19, 0.18, 4, pad=0.0)
    hm = np.array(lm.frames(b)['head'].to_3x3())
    fwd, up = hm @ np.array([0, -1, 0]), hm @ np.array([0, 0, 1])
    side_ = hm @ np.array([1, 0, 0])
    mouth = hd0 + (hd1 - hd0) * 0.28 + fwd * 0.24
    jaw = stone('jaw', hd0 + fwd * 0.06 - up * 0.06, hd0 + fwd * 0.30 - up * 0.18, 0.14, 0.07, 5, pad=0.0)
    parts += [head, jaw]
    for side, s in (('L', 1), ('R', -1)):
        sh = W('shoulder01.' + side, 'tail')
        parts.append(stone('shoulder', sh - [s * 0.10, 0, -0.06], sh + [s * 0.18, 0, 0.10], 0.20, 0.19, 10 + s))
        parts.append(stone('upperarm', W('upperarm01.' + side), W('upperarm02.' + side, 'tail'), 0.16, 0.16, 12 + s, pad=0.0))
        parts.append(stone('forearm', W('lowerarm01.' + side), W('lowerarm02.' + side, 'tail'), 0.18, 0.17, 14 + s, pad=0.0))
        parts.append(stone('fist', W('wrist.' + side), W('finger3-2.' + side, 'tail'), 0.17, 0.15, 16 + s, pad=-0.1))
        parts.append(stone('thigh', W('upperleg01.' + side), W('upperleg02.' + side, 'tail'), 0.19, 0.19, 18 + s, pad=0.0))
        parts.append(stone('shin', W('lowerleg01.' + side), W('lowerleg02.' + side, 'tail'), 0.17, 0.17, 20 + s, pad=0.0))
        parts.append(stone('foot', W('foot.' + side), W('foot.' + side, 'tail'), 0.13, 0.10, 22 + s, pad=-0.15))

    # What holds it together: light, in its joints and behind its eyes and mouth.
    glow = kit.Mat('core')
    glow.stuff((0.02, 0.02, 0.02), 0.4, emit=RUNE, strength=glow.math('ADD', 3.0, glow.math('MULTIPLY', glow.noise(glow.at(), 30, 4), 4.0)))
    joints = [W('neck01'), W('spine03')]
    for side in ('L', 'R'):
        joints += [W('upperarm01.' + side), W('lowerarm01.' + side)]
    for j in joints:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.05, location=tuple(j))
        o = bpy.context.object
        o.data.materials.append(glow.mat)
        kit.lamp(tuple(j + [0, -0.18, 0]), None, 1.0, 0.05, RUNE, 'POINT', name='joint')
    for s in (-1, 1):
        e = hd0 + (hd1 - hd0) * 0.50 + fwd * 0.27 + side_ * s * 0.08
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=tuple(e))
        o = bpy.context.object
        o.scale = (0.024, 0.014, 0.011)
        o.rotation_euler = (0, 0, 0)
        o.data.materials.append(glow.mat)
    kit.lamp(tuple(mouth + fwd * 0.02), None, 15, 0.05, RUNE, 'POINT', name='mouth')

    # Runes cut into it: down its chest, round its arms.
    bpy.context.view_layer.update()
    rune = kit.Mat('rune')
    rune.stuff((0.03, 0.03, 0.03), 0.5, emit=(0.6, 0.95, 1.0), strength=45.0)

    def carve(o, centre, toward, size, word, spread_up):
        g = bpy.context.evaluated_depsgraph_get()
        tree = BVHTree.FromObject(o.evaluated_get(g), g)
        mw = o.matrix_world
        inv = mw.inverted()
        cu = bpy.data.curves.new('runes', 'CURVE')
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', size * 0.07, 2
        across = np.cross(spread_up, toward)
        across /= np.linalg.norm(across)
        for k, ch in enumerate(word):
            base = centre + spread_up * (-k * size * 2.0) - across * size * 0.3
            for (x0, y0), (x1, y1) in GLYPHS[ch]:
                pts = []
                for t in np.linspace(0, 1, 8):
                    x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                    q = base + across * x * size + spread_up * (y - 0.8) * size
                    hit = tree.ray_cast(inv @ Vector(q - toward * 0.6), (inv.to_3x3() @ Vector(toward)).normalized())
                    if hit[0] is not None:
                        pts.append(np.array(mw @ hit[0]) - toward * 0.002)
                if len(pts) > 1:
                    sp = cu.splines.new('POLY')
                    sp.points.add(len(pts) - 1)
                    for i, v in enumerate(pts):
                        sp.points[i].co = (*v, 1)
        r = bpy.data.objects.new('runes', cu)
        bpy.context.scene.collection.objects.link(r)
        cu.materials.append(rune.mat)
    cam_at = np.array([0.55, -2.75, 1.15])
    chest_c = (W('spine03') + W('neck01')) / 2
    to = chest_c - cam_at
    to = (to + np.array([0, 1, 0]) * np.linalg.norm(to)) / 2
    to /= np.linalg.norm(to)
    carve(chest, chest_c + [0, 0, 0.30], to, 0.10, ['ng', 'th', 'o', 'r'], np.array([0, 0, 1.0]))
    for side, s, word in (('L', 1, ['t', 'h', 'z']), ('R', -1, ['g', 'n', 'u'])):
        fa = [p for p in parts if p.name.startswith('upperarm')][0 if s > 0 else 1]
        a0, a1 = W('upperarm01.' + side), W('upperarm02.' + side, 'tail')
        ax = (a1 - a0) / np.linalg.norm(a1 - a0)
        tt = np.array([0, 1.0, 0]) - ax * ax[1]
        tt /= np.linalg.norm(tt)
        carve(fa, a0 + (a1 - a0) * 0.30, tt, 0.05, word, -ax)

    # Its voice: rings of it going out through the dust, one after another, fading.
    way = fwd * 0.5 + np.array([-0.38, -0.35, -0.04])
    way /= np.linalg.norm(way)
    for k, (ring_r, thick, dens) in enumerate(((0.34, 0.026, 10.0), (0.64, 0.036, 7.0), (1.0, 0.05, 4.5), (1.44, 0.065, 2.8))):
        c = mouth + way * (0.42 + 0.55 * k)
        bpy.ops.mesh.primitive_torus_add(major_radius=ring_r, minor_radius=thick * 2.2, major_segments=96, minor_segments=24)
        o = bpy.context.object
        o.name = 'voice'
        o.matrix_world = Matrix.Translation(c) @ Vector((0, 0, 1)).rotation_difference(Vector(way)).to_matrix().to_4x4()
        m = kit.Mat('voice%d' % k)
        o.data.materials.append(m.mat)
        q = m.new('ShaderNodeSeparateXYZ')
        m.to(m.at('Object'), q.inputs[0])
        rad = m.math('SQRT', m.math('ADD', m.math('MULTIPLY', q.outputs[0], q.outputs[0]), m.math('MULTIPLY', q.outputs[1], q.outputs[1])))
        dd = m.math('SQRT', m.math('ADD', m.math('POWER', m.math('SUBTRACT', rad, ring_r), 2.0), m.math('MULTIPLY', q.outputs[2], q.outputs[2])))
        core = m.ramp(m.math('DIVIDE', dd, thick * 2.0), 1.0, 0.15)
        grain = m.ramp(m.noise(m.at('Object'), 7.0 / ring_r, 7, 0.65, 0.6), 0.35, 0.75, 0.05, 1.0)
        ring = m.math('MULTIPLY', core, grain)
        m.air(m.math('MULTIPLY', ring, dens), (0.78, 0.72, 0.62), 0.35, RUNE, m.math('MULTIPLY', ring, 0.6 * dens / 9.0))
    lm.motes('grit', 420, mouth + [-1.4, -1.8, -1.2], mouth + [1.4, 0.4, 0.8], (0.0012, 0.006), colour=(0.45, 0.42, 0.38), seed=9)

    # The hall: rubble underfoot, dust in the air, a shaft of daylight down through it from a hole far up.
    bpy.ops.mesh.primitive_plane_add(size=16, location=(0, 2, 0))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('rubble', 'rocks_ground_05', 0.9, dark=0.45, depth=0.04, rough=0.9))
    kit.finer(g, 4, True)
    lm.haze('dust', (0, 1.5, 2.2), (9, 7, 4.6), 0.025, (0.7, 0.65, 0.58), scale=1.2, base=0.004)
    sun = kit.lamp((-2.0, 2.5, 7.5), (0.2, 0.2, 1.0), 9000, 0.3, (1.0, 0.82, 0.62), 'SPOT', name='shaft')
    sun.data.spot_size, sun.data.spot_blend = math.radians(22), 0.15
    kit.lamp((2.2, 2.0, 3.4), (0, 0, 2.2), 380, 0.6, (1.0, 0.78, 0.55), name='rim', in_air=False)
    kit.lamp((-2.6, -1.4, 4.2), (0, 0, 2.0), 700, 1.0, (1.0, 0.85, 0.68), name='key')
    kit.lamp((-2.0, -2.5, 2.2), (0, 0, 2.0), 60, 1.5, (0.6, 0.7, 0.85), name='fill', in_air=False)
    kit.camera(tuple(cam_at), (0.05, 0.0, 2.05), lens=30, fstop=3.2, focus=mouth)
