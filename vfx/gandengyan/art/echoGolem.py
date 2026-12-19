"""回声魔像: a golem of cut stone bound in riveted iron, seen from low against the light from behind, a dark mass with its runes burning in it, standing in the flooded floor of a hall: it has struck
the ground, and its blow goes out through the water in rings."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.07, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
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
# The rings its blow sends through the water: how far out, how high, how bright.
RINGS = ((0.95, 0.016, 1.0), (1.6, 0.013, 0.8), (2.35, 0.010, 0.6), (3.2, 0.008, 0.4))
WAVE = 0.13


def build(bpy, kit):
    import bmesh
    import lib_minions as lm
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    rng = np.random.default_rng(31)
    kit.world(0.01, (0.4, 0.45, 0.5))

    b = kit.Body(SHAPES)
    # Planted wide, leaning in, its right fist just brought down, its left drawn back.
    lm.aim(b, 'spine03', (0, -0.30, 1))
    lm.aim(b, 'spine01', (0, -0.22, 1))
    for side, s in (('L', 1), ('R', -1)):
        lm.limb(b, ['upperleg01.' + side, 'upperleg02.' + side], (s * 0.32, -0.10, -1))
        lm.limb(b, ['lowerleg01.' + side, 'lowerleg02.' + side], (s * 0.10, 0.10, -1))
        lm.aim(b, 'foot.' + side, (s * 0.2, -1, -0.3))
    lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.50, -0.12, -0.86))
    lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (0.18, -0.35, -0.92))
    lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.46, -0.25, -0.85))
    lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.12, -0.40, -0.91))
    for side, s in (('L', 1), ('R', -1)):
        lm.hand_curl(b, side, 1.0, 0.9, seed=4 + s)
    lm.aim(b, 'neck01', (0, -0.60, 1))
    lm.aim(b, 'head', (0, -0.05, 1))
    posed = b.posed()
    used = np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']]))
    drop = posed[used, 2].min()
    posed[:, 2] -= drop
    # (Made huge, and broader the higher up: a mass of shoulders.)
    def widen(p):
        p = np.array(p, float) * S
        p[..., 0] *= 1.08 + 0.22 * np.clip((p[..., 2] - 1.3) / 1.0, 0, 1)
        return p
    W = lambda bone, end='head': widen(lm.where(b, bone, end) - [0, 0, drop])

    # Its stone: quarried, cut, a little weathered.
    rock = kit.Mat('stone')
    rp = rock.at('Object', 1.1)
    rd = rock.scan('quarry_wall', 'disp', rp)
    chisel = rock.noise(rock.at('Object', (3, 3, 14)), 30, 4, 0.5)
    col = rock.mix(1.0, rock.scan('quarry_wall', 'diff', rp), (0.52, 0.51, 0.49), 'MULTIPLY')
    col = rock.mix(rock.math('MULTIPLY', rock.ramp(rock.noise(rock.at(), 2.5, 6, 0.6), 0.55, 0.75), 0.6), col, (0.09, 0.09, 0.08))
    rock.stuff(col, rock.math('MULTIPLY', rock.scan('quarry_wall', 'rough', rp), 1.0), bump=rock.math('ADD', rock.noise(rock.at(), 40, 6, 0.6), rock.math('MULTIPLY', chisel, 0.5)), depth=0.004)
    rock.raised(rd, 0.022, 0.5)

    # Its body: the man's shape made huge and blunt, cut into blocks with deep joints between them, the light it is bound with
    # deep in the joints.
    body = b.part('golem', ['body'], at=widen(posed))
    lm.closed(body, 0.03)
    lm.shell(body, 0.07)
    lm.smooth(body, 40, 0.5)
    co, no = kit.points(body)
    neck_top, wrists = W('head')[2] + 0.02, [W('wrist.L'), W('wrist.R')]
    faces = [list(p_.vertices) for p_ in body.data.polygons]
    fc = np.array([co[f_].mean(0) for f_ in faces])
    # (No hands and no head of the man's: blocks are put there.)
    from mathutils.kdtree import KDTree
    src = widen(posed[used])
    kd = KDTree(len(src))
    for i, v in enumerate(src):
        kd.insert(v, i)
    kd.balance()
    hand = np.zeros(len(posed))
    for k, (i, w) in b.weights.items():
        if k.startswith(('finger', 'metacarpal', 'wrist', 'head', 'jaw', 'eye', 'oculi', 'tongue', 'special0', 'temporalis', 'oris', 'levator', 'orbicularis', 'risorius')):
            hand[i] += w
    near = np.array([used[kd.find(v)[1]] for v in fc])
    drop_f = (fc[:, 2] > neck_top) | (hand[near] > 0.5)
    # (The blocks: cells round seeds spread over it, each block pushed out a little of its own way.)
    pick = [int(rng.integers(len(co)))]
    order = rng.permutation(len(co))
    for i in order:
        if np.min(np.linalg.norm(co[pick] - co[i], axis=1)) > 0.27:
            pick.append(int(i))
    seeds = co[pick]
    dist = np.linalg.norm(fc[:, None, :] - seeds[None], axis=2)
    two = np.sort(dist, 1)[:, :2]
    cell = np.argmin(dist, 1)
    seam = (two[:, 1] - two[:, 0]) < 0.024
    keep = ~seam & ~drop_f
    vcell = np.argmin(np.linalg.norm(co[:, None, :] - seeds[None], axis=2), 1)
    push = rng.uniform(-0.006, 0.02, len(seeds))
    co = co + no * push[vcell][:, None]
    bpy.data.objects.remove(body)
    blocks = kit.mesh('blocks', co, [f_ for f_, k_ in zip(faces, keep) if k_], rock.mat)
    t = blocks.modifiers.new('thick', 'SOLIDIFY')
    t.thickness, t.offset, t.use_rim = 0.07, -1, True
    bv = blocks.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method, bv.angle_limit = 0.012, 2, 'ANGLE', math.radians(40)
    kit.finer(blocks, 2)
    print('blocks', len(seeds))
    # (What is under the blocks: dark stone, the light breathing in it.)
    core = kit.Mat('core')
    cp = core.at('Object', 1.0)
    breath = core.ramp(core.noise(cp, 3.0, 4, 0.5), 0.35, 0.75)
    core.stuff((0.02, 0.02, 0.022), 0.6, emit=RUNE, strength=core.math('MULTIPLY', breath, 3.0))
    inner = b.part('core', ['body'], at=widen(posed))
    lm.closed(inner, 0.03)
    lm.shell(inner, -0.01)
    lm.smooth(inner, 20, 0.5)
    inner.data.materials.append(core.mat)
    ico, _ = kit.points(inner)
    keep_i = [list(p_.vertices) for p_ in inner.data.polygons if ico[list(p_.vertices)].mean(0)[2] < neck_top]
    bpy.data.objects.remove(inner)
    kit.mesh('core', ico, keep_i, core.mat)

    def stone(name, a, z, gx, gy, seed, pad=0.06, mat=rock.mat, box=0.0):
        a, z = np.array(a, float), np.array(z, float)
        d = z - a
        ln = np.linalg.norm(d)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1)
        o = bpy.context.object
        o.name = name
        co, _ = kit.points(o)
        co = co * (1 - box) + co / np.abs(co).max(1)[:, None] * box * 0.8
        r = np.random.default_rng(seed)
        chip = np.zeros(len(co))
        for _ in range(14):
            n = r.normal(size=3)
            n /= np.linalg.norm(n)
            chip = np.maximum(chip, co @ n - r.uniform(0.55, 0.75))
        co = co * (1 - chip[:, None]) * (1 + 0.08 * (kit.fbm(co * 2.2 + seed * 7, seed, 5) - 0.5))[:, None]
        kit.put(o, co * [gx, gy, ln * (0.5 - pad) + 0.03])
        o.matrix_world = Matrix.Translation((a + z) / 2) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        o.data.materials.append(mat)
        o.modifiers.new('finer', 'SUBSURF').levels = 1
        o.modifiers['finer'].render_levels = 2
        return o

    # Its head: one block, sunk between its shoulders, a heavy brow, eyes of the light it is bound with.
    hm = np.array(lm.frames(b)['head'].to_3x3())
    fwd, up, side_ = hm @ np.array([0, -1, 0]), hm @ np.array([0, 0, 1]), hm @ np.array([1, 0, 0])
    hd0 = W('head') - up * 0.19 + fwd * 0.05
    head = stone('head', hd0, hd0 + up * 0.36, 0.27, 0.25, 4, pad=0.0, box=0.7)
    brow = stone('brow', hd0 + up * 0.20 + fwd * 0.13 - side_ * 0.16, hd0 + up * 0.20 + fwd * 0.13 + side_ * 0.16, 0.07, 0.06, 7, pad=-0.05)
    glow = kit.Mat('eyes')
    glow.stuff((0.02, 0.02, 0.02), 0.4, emit=RUNE, strength=40.0)
    for s in (-1, 1):
        e = hd0 + up * 0.15 + fwd * 0.19 + side_ * s * 0.075
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=tuple(e))
        o = bpy.context.object
        o.scale = (0.032, 0.012, 0.014)
        o.rotation_euler = Matrix(hm).to_euler()
        o.data.materials.append(glow.mat)
    kit.lamp(tuple(hd0 + up * 0.15 + fwd * 0.30), None, 3.0, 0.05, RUNE, 'POINT', name='eyes')
    # Fists: great blocks.
    for side, s in (('L', 1), ('R', -1)):
        w_ = W('wrist.' + side)
        tip = W('finger3-2.' + side, 'tail')
        stone('fist', w_, w_ + (tip - w_) / np.linalg.norm(tip - w_) * 0.32, 0.18, 0.17, 16 + s, pad=-0.05, box=0.6)
    # Shoulders: slabs over them.
    for side, s in (('L', 1), ('R', -1)):
        sh = W('upperarm01.' + side)
        stone('shoulder', sh + [-s * 0.12, 0, 0.10], sh + [s * 0.22, 0, 0.02], 0.24, 0.22, 10 + s, pad=0.0)

    # Iron: bands round its forearms, upper arms and shins, riveted.
    iron = lm.iron('iron', dark=0.06, rust=0.5, wear=0.6)
    bpy.context.view_layer.update()
    g_ = bpy.context.evaluated_depsgraph_get()
    tree = BVHTree.FromObject(blocks.evaluated_get(g_), g_)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=16, ring_count=8)
    rivet = bpy.context.object
    rivet.hide_render = True
    rivet.data.materials.append(iron)

    def band(c, ax, width, thick=0.014, n=96, rivets=10, out=0.006, reach=0.3):
        ax = np.asarray(ax, float) / np.linalg.norm(ax)
        e1 = np.cross(ax, [0.3, 0.5, 0.8])
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(ax, e1)
        rad = []
        for k in range(n):
            a = 2 * math.pi * k / n
            dirv = np.cos(a) * e1 + np.sin(a) * e2
            hit = tree.ray_cast(Vector(c + dirv * reach), Vector(-dirv), reach)
            rad.append((np.array(hit[0]) - c) @ dirv + out if hit[0] is not None else np.nan)
        rad = np.array(rad)
        rad = np.where(np.isnan(rad) | (rad < 0.03), np.nanmedian(rad), rad)
        rad = np.maximum(rad, np.convolve(np.r_[rad[-3:], rad, rad[:3]], np.ones(7) / 7, 'same')[3:-3])
        v_, f_ = [], []
        for k in range(n):
            a = 2 * math.pi * k / n
            dirv = np.cos(a) * e1 + np.sin(a) * e2
            for h in (-width / 2, width / 2):
                v_.append(c + ax * h + dirv * rad[k])
        for k in range(n):
            k2 = (k + 1) % n
            f_.append((2 * k, 2 * k2, 2 * k2 + 1, 2 * k + 1))
        o = kit.mesh('band', v_, f_, iron)
        sd = o.modifiers.new('thick', 'SOLIDIFY')
        sd.thickness, sd.offset = thick, 1
        bvl = o.modifiers.new('round', 'BEVEL')
        bvl.width, bvl.segments = 0.003, 2
        for k in range(rivets):
            a = 2 * math.pi * (k + 0.5) / rivets
            dirv = np.cos(a) * e1 + np.sin(a) * e2
            r_ = rad[int(round(k * n / rivets + n / rivets / 2)) % n] + thick
            for h in (-width * 0.28, width * 0.28):
                rv = bpy.data.objects.new('rivet', rivet.data)
                bpy.context.scene.collection.objects.link(rv)
                rv.location = tuple(c + ax * h + dirv * r_)
                rv.scale = (0.009,) * 3
        return o
    for side in ('L', 'R'):
        e0, w0 = W('lowerarm01.' + side), W('wrist.' + side)
        for u in (0.55, 0.85):
            band(e0 + (w0 - e0) * u, w0 - e0, 0.07)
        a0, a1 = W('upperarm01.' + side), W('lowerarm01.' + side)
        band(a0 + (a1 - a0) * 0.6, a1 - a0, 0.06)
        k0, f0 = W('lowerleg01.' + side), W('foot.' + side)
        band(k0 + (f0 - k0) * 0.55, f0 - k0, 0.08)

    # Runes cut into it: down its chest, round its arms.
    bpy.context.view_layer.update()
    rune = kit.Mat('rune')
    rune.stuff((0.03, 0.03, 0.03), 0.5, emit=(0.6, 0.95, 1.0), strength=45.0)

    def carve(centre, toward, size, word, spread_up):
        cu = bpy.data.curves.new('runes', 'CURVE')
        cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', size * 0.08, 2
        across = np.cross(spread_up, toward)
        across /= np.linalg.norm(across)
        for k, ch in enumerate(word):
            base = centre + spread_up * (-k * size * 2.0) - across * size * 0.3
            for (x0, y0), (x1, y1) in GLYPHS[ch]:
                pts = []
                for t_ in np.linspace(0, 1, 10):
                    x, y = x0 + (x1 - x0) * t_, y0 + (y1 - y0) * t_
                    q = base + across * x * size + spread_up * (y - 0.8) * size
                    hit = tree.ray_cast(Vector(q - toward * 0.6), Vector(toward))
                    if hit[0] is not None:
                        pts.append(np.array(hit[0]) - toward * 0.003)
                if len(pts) > 1:
                    sp = cu.splines.new('POLY')
                    sp.points.add(len(pts) - 1)
                    for i, v in enumerate(pts):
                        sp.points[i].co = (*v, 1)
        r = bpy.data.objects.new('runes', cu)
        bpy.context.scene.collection.objects.link(r)
        cu.materials.append(rune.mat)
    chest_c = (W('spine02') + W('neck01')) / 2
    carve(chest_c + [0, 0, 0.12], np.array([0, 1.0, 0]), 0.085, ['ng', 'th', 'o'], np.array([0, 0, 1.0]))
    for side, s, word in (('L', 1, ['t', 'h']), ('R', -1, ['g', 'n'])):
        a0, a1 = W('upperarm01.' + side), W('lowerarm01.' + side)
        ax = (a1 - a0) / np.linalg.norm(a1 - a0)
        tt = np.array([0, 1.0, 0]) - ax * ax[1]
        tt /= np.linalg.norm(tt)
        carve(a0 + (a1 - a0) * 0.28, tt, 0.05, word, -ax)
    kit.lamp(tuple(chest_c + [0, -0.35, 0.05]), None, 6.0, 0.1, RUNE, 'POINT', name='runes')

    # The floor: flagstones under a hand of water, the rings going out through it from where the fist came down.
    centre = np.array([W('wrist.R')[0] * 0.6, W('wrist.R')[1] * 0.6 - 0.05, 0.0])
    gco, gf, _ = lm.grid_disc(0.02, 9.0, 600, 720, (centre[0], centre[1], 0.0))
    r_ = np.linalg.norm(gco[:, :2] - centre[:2], axis=1)
    h, crest = np.zeros(len(gco)), np.zeros(len(gco))
    for R, a, bright in RINGS:
        env = np.exp(-((r_ - R) / (WAVE * 0.55)) ** 2)
        wave = np.cos(2 * math.pi * (r_ - R) / WAVE)
        h += a * env * wave
        crest = np.maximum(crest, bright * env * np.clip(wave, 0, 1) ** 3 * (0.7 + 0.6 * kit.fbm(gco * [1.6, 1.6, 0] + R * 7, 11, 3)))
    h += 0.0015 * (kit.fbm(gco * [3, 3, 0] + 5, 3, 4) - 0.5)
    gco[:, 2] = h
    water = kit.Mat('water')
    wc = water.attr('crest')
    water.stuff((0.6, 0.7, 0.75), 0.03, Transmission_Weight=1.0, IOR=1.33, Emission_Color=(*RUNE, 1), Emission_Strength=water.math('MULTIPLY', water.math('POWER', wc, 1.5), 3.0))
    w_o = kit.mesh('water', gco, gf, water.mat, crest=crest)
    bpy.ops.mesh.primitive_plane_add(size=16, location=(0, 2, -0.05))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('flags', 'monastery_stone_floor', 0.55, dark=0.35, depth=0.02, rough=0.9))

    # The hall: a far wall of great blocks in the dark, dust, a shaft of daylight from a hole far up.
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 5.0, 3.0))
    wall = bpy.context.object
    wall.scale, wall.rotation_euler = (14, 8, 1), (math.radians(90), 0, 0)
    wall.data.materials.append(kit.scanned('wall', 'large_sandstone_blocks', 0.3, dark=0.3, depth=0.03, rough=1.0))
    lm.haze('dust', (0, 2.0, 2.4), (10, 6, 5), 0.045, (0.7, 0.72, 0.75), scale=1.2, base=0.016)
    lm.motes('grit', 60, (-2.0, -1.5, 0.1), (2.0, 1.5, 3.0), (0.0012, 0.004), colour=(0.45, 0.42, 0.38), seed=9)
    # (Lit from behind only: it stands against the light, a dark mass, its runes and its eyes the light on its front.)
    kit.lamp((0.3, 4.0, 6.5), (0.0, 0.5, 1.8), 3600, 3.0, (0.55, 0.72, 1.0), name='glow behind')
    sun = kit.lamp((-0.6, 4.5, 8.0), (0.0, 2.3, 0.0), 14000, 0.3, (1.0, 0.82, 0.62), 'SPOT', name='shaft')
    sun.data.spot_size, sun.data.spot_blend = math.radians(22), 0.2
    kit.lamp((2.8, 2.4, 3.4), (0, 0, 2.0), 900, 0.8, (0.75, 0.85, 1.0), name='rim', in_air=False)
    kit.lamp((-2.6, 2.2, 2.8), (0, 0, 2.0), 500, 0.8, (1.0, 0.8, 0.6), name='rim left', in_air=False)
    kit.camera((0.5, -2.75, 0.42), (0.0, 0.0, 1.35), lens=24, fstop=4.0, focus=W('spine02'))
