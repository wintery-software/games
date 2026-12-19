"""诅咒傀儡: a marionette as big as a man, sewn together out of old linen, hanging dead from its strings on an empty stage."""
import math

import numpy as np

LOOK = dict(exposure=0.05, bloom=0.06, saturation=0.95, vignette=0.65, look='AgX - High Contrast')
WARM = (1.0, 0.80, 0.58)

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-minmuscle-minweight': 0.9,
    'macrodetails/proportions/male-young-minmuscle-minweight-uncommonproportions': 0.5,
    'expression/units/caucasian/eye-left-closure': 1.0, 'expression/units/caucasian/eye-right-closure': 1.0,
    'expression/units/caucasian/mouth-compression': 0.6, 'mouth/mouth-angles-down': 0.6,
    'cheek/l-cheek-volume-decr': 0.6, 'cheek/r-cheek-volume-decr': 0.6,
}


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(8)
    kit.world(0.015, (0.6, 0.5, 0.45))

    b = kit.Body(SHAPES)
    # Hung up by its hands, its head and its knees, and let go limp in between.
    b.turn('root', (0, 0, 1), -14)
    lm.aim(b, 'spine03', (0.04, -0.10, 1))
    lm.aim(b, 'spine01', (0.03, -0.12, 1))
    lm.aim(b, 'neck01', (0.22, -0.30, 1))
    lm.aim(b, 'head', (0.48, -0.22, 0.85))
    for side, s, up in (('L', 1, 1.0), ('R', -1, 0.35)):
        lm.limb(b, ['upperarm01.' + side, 'upperarm02.' + side], (s * 0.58, -0.10, -0.80))
        lm.limb(b, ['lowerarm01.' + side, 'lowerarm02.' + side], (s * 0.42, -0.22, 0.88 * up))
        lm.aim(b, 'wrist.' + side, (s * 0.15, -0.05, -1))
        lm.hand_curl(b, side, 0.35, 0.2, seed=3 + s)
        lm.limb(b, ['upperleg01.' + side, 'upperleg02.' + side], (s * 0.06, -0.30 if s > 0 else -0.16, -1))
        lm.limb(b, ['lowerleg01.' + side, 'lowerleg02.' + side], (-s * 0.04, 0.16, -1))
        lm.aim(b, 'foot.' + side, (s * 0.12, -0.35, -1))
    posed = b.posed()
    el, er = lm.eyes(b, posed)
    mid = (el + er) / 2
    mouth = (lm.group_mid(b, posed, 'helper-upper-teeth') + lm.group_mid(b, posed, 'helper-lower-teeth')) / 2
    print('eyes', mid, 'top', posed[:, 2].max(), 'low', posed[:, 2].min())

    # It: old linen, yellowed and stained, sewn up at every joint.
    m = kit.Mat('linen')
    p = m.at('Object', 4.0)
    weave = m.scan('rough_linen', 'disp', p)
    tone = m.scan('rough_linen', 'diff', p)
    stain = m.ramp(m.noise(m.at(), 5.0, 8, 0.65, 0.3), 0.50, 0.72)
    patch = m.ramp(m.noise(m.at(), 2.2, 2, 0.5), 0.35, 0.65)
    col = m.mix(1.0, tone, m.mix(patch, (0.40, 0.29, 0.17), (0.30, 0.24, 0.18)), 'MULTIPLY')
    col = m.mix(stain, col, m.mix(1.0, col, (0.30, 0.20, 0.12), 'MULTIPLY'))
    grime = m.ramp(m.noise(m.at(), 14, 8, 0.7), 0.55, 0.75)
    col = m.mix(m.math('MULTIPLY', grime, 0.6), col, (0.05, 0.035, 0.025))
    m.stuff(col, 0.85, bump=m.math('ADD', weave, m.math('MULTIPLY', m.noise(m.at(), 60, 6, 0.6), 0.5)), depth=0.0035, Sheen_Weight=0.15, Sheen_Roughness=0.35,
            Subsurface_Weight=0.05, Subsurface_Scale=0.002)
    body = b.part('puppet', ['body'], m.mat, at=posed)
    kit.finer(body, 2)

    # Its seams, sewn with black waxed thread; its mouth sewn shut; buttons where its eyes were.
    th = kit.Mat('thread')
    th.stuff((0.018, 0.014, 0.012), 0.42, Coat_Weight=0.3)
    rings = []
    for bone, t, reach in (('neck02', 0.2, 0.09), ('spine04', 0.3, 0.22),
                           ('upperarm01.L', 0.15, 0.08), ('upperarm01.R', 0.15, 0.08), ('lowerarm01.L', 0.02, 0.065), ('lowerarm01.R', 0.02, 0.065),
                           ('wrist.L', 0.0, 0.05), ('wrist.R', 0.0, 0.05), ('lowerleg01.L', 0.02, 0.09), ('lowerleg01.R', 0.02, 0.09),
                           ('upperleg01.L', 0.15, 0.12), ('upperleg01.R', 0.15, 0.12)):
        r = lm.ring(b, posed, bone, t, reach, 0.004 if len(lm.ring(b, posed, bone, t, reach)) > 14 else 0.009)
        print('seam', bone, len(r))
        if len(r) > 8:
            rings.append(r)
    lm.stitches('seams', rings, th.mat, half=0.0055, step=0.0085, wide=0.0009, cross=True)
    # (Down its front, throat to belly.)
    used = np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']]))
    neck_z, belly_z = b.bones['neck01'][1][2] - 0.03, b.bones['spine05'][1][2] + 0.05
    front = used[(np.abs(b.v[used, 0]) < 0.006) & (b.v[used, 2] < neck_z) & (b.v[used, 2] > belly_z) & (b.v[used, 1] < -0.04)]
    front = front[np.argsort(b.v[front, 2])]
    lm.stitches('chest seam', [posed[front]], th.mat, half=0.006, step=0.009, wide=0.0009, closed_=False, cross=True)
    # (Its mouth.)
    hm = lm.frames(b)['head'].to_3x3()
    side, upv, fwd = np.array(hm @ Vector((1, 0, 0))), np.array(hm @ Vector((0, 0, 1))), np.array(hm @ Vector((0, -1, 0)))
    near = lambda q: posed[used][np.argmin(np.linalg.norm(posed[used] - q, axis=1))]
    lips = [near(mouth + side * x + fwd * 0.03) + fwd * 0.0008 for x in np.linspace(-0.024, 0.024, 9)]
    cu = bpy.data.curves.new('mouth', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', 0.0008, 2
    for q in lips:
        for k in (-1, 1):
            sp = cu.splines.new('POLY')
            sp.points.add(2)
            for j, v in enumerate((q - upv * 0.009 - side * 0.003 * k, q + fwd * 0.0022, q + upv * 0.009 + side * 0.003 * k)):
                sp.points[j].co = (*v, 1)
    o = bpy.data.objects.new('mouth', cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(th.mat)
    for e, colour in ((el, (0.012, 0.010, 0.010)), (er, (0.16, 0.035, 0.025))):
        bm = kit.Mat('button')
        bm.stuff(colour, 0.18, bump=bm.noise(bm.at(), 140, 4), depth=0.0002, Coat_Weight=0.8, Coat_Roughness=0.1)
        at = near(e + fwd * 0.03) + fwd * 0.0035
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.0145, depth=0.0035)
        bt = bpy.context.object
        bt.name = 'button'
        bev = bt.modifiers.new('round', 'BEVEL')
        bev.width, bev.segments = 0.0012, 4
        bt.data.materials.append(bm.mat)
        bpy.ops.object.shade_smooth()
        bt.matrix_world = Matrix.Translation(at) @ Vector((0, 0, 1)).rotation_difference(Vector(fwd)).to_matrix().to_4x4()
        for k in (-1, 1):
            a0 = at + fwd * 0.002 + (side + upv * k) * 0.0042
            a1 = at + fwd * 0.002 - (side + upv * k) * 0.0042
            lm.string('button thread', a0, a1, th.mat, 0.0007)

    # Its strings, up to the bar it hangs from.
    wood = kit.scanned('bar', 'wood_planks_grey', 4.0, dark=0.35, tint=(1.0, 0.75, 0.55), depth=0.002, rough=0.7)
    bar = np.array([mid[0] - 0.02, mid[1] + 0.05, 2.62])
    for size, at in (((0.62, 0.035, 0.03), bar), ((0.035, 0.40, 0.03), bar + [0, 0, -0.035])):
        bpy.ops.mesh.primitive_cube_add(size=1, location=tuple(at))
        o = bpy.context.object
        o.name, o.scale = 'bar', size
        bev = o.modifiers.new('round', 'BEVEL')
        bev.width, bev.segments = 0.006, 3
        o.data.materials.append(wood)
    cord = kit.Mat('string')
    cord.stuff((0.62, 0.58, 0.50), 0.45, Sheen_Weight=0.5)
    fr = lm.frames(b)
    ends = []
    for side_, s in (('L', 1), ('R', -1)):
        w = lm.where(b, 'wrist.' + side_)
        ends.append((w + [0, 0.012, 0.012], bar + [s * 0.30, 0, 0]))
        k = lm.where(b, 'lowerleg01.' + side_)
        ends.append((k + [0, -0.045, 0.0], bar + [s * 0.12, -0.18, -0.035]))
    head = lm.where(b, 'head')
    for s in (-1, 1):
        ends.append((near(mid + side * s * 0.075 + upv * 0.04) + side * s * 0.002, bar + [s * 0.05, 0.19, -0.035]))
    back = lm.where(b, 'spine01')
    ends.append((back + [0, 0.10, 0.02], bar + [0, 0.19, -0.035]))
    for a, z in ends:
        lm.string('string', a, z, cord.mat, 0.0008)

    # The stage: a red curtain behind, boards far under its feet, one lamp on it from above.
    n = 360
    xs = np.linspace(-2.6, 2.6, n)
    zs = np.linspace(-0.6, 3.8, 60)
    X, Z = np.meshgrid(xs, zs)
    fold = 0.07 * np.sin(X * 13 + 0.6 * np.sin(X * 3.1)) + 0.03 * np.sin(X * 29 + 1.3) + 0.02 * (Z / 3.8) * np.sin(X * 7)
    co = np.stack([X, 1.35 + fold, Z], -1).reshape(-1, 3)
    i = np.arange(n * 60).reshape(60, n)
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    v = kit.Mat('curtain')
    vp = v.at('Object', 3.0)
    v.stuff(v.mix(1.0, v.scan('velour_velvet', 'diff', vp), (0.20, 0.012, 0.012), 'MULTIPLY'), 0.8, bump=v.scan('velour_velvet', 'disp', vp), depth=0.002, Sheen_Weight=1.0, Sheen_Roughness=0.3, Sheen_Tint=(1.0, 0.35, 0.3))
    kit.finer(kit.mesh('curtain', co, f, v.mat), 1)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -0.45))
    floor = bpy.context.object
    floor.data.materials.append(kit.scanned('boards', 'wood_planks_grey', 1.2, dark=0.45, tint=(1.0, 0.8, 0.62), depth=0.004, rough=0.9))

    lm.haze('air', (0, 0.3, 1.5), (5, 3, 4.5), 0.03, (0.8, 0.75, 0.7), scale=2.0, base=0.006)
    lm.motes('dust', 300, (-0.9, -0.7, 0.6), (0.9, 0.8, 2.6), (0.0005, 0.0018), colour=(0.8, 0.72, 0.6), seed=4)
    spot = kit.lamp((0.25, -0.65, 3.4), (0, 0.05, 1.5), 700, 0.06, WARM, 'SPOT', name='spot')
    spot.data.spot_size, spot.data.spot_blend = math.radians(30), 0.35
    kit.lamp((-1.0, 0.9, 2.3), (0, 0, 1.6), 45, 0.25, (0.70, 0.80, 1.0), name='rim', in_air=False).data.spread = 0.6
    kit.lamp((1.0, 0.8, 2.1), (0, 0, 1.6), 35, 0.25, (1.0, 0.70, 0.5), name='rim2', in_air=False).data.spread = 0.6
    kit.lamp((0.0, 0.2, 3.3), (0, 1.35, 1.2), 70, 2.5, (1.0, 0.55, 0.4), name='curtain', in_air=False)
    kit.lamp((-0.8, -1.6, 1.2), (0, 0, 1.4), 12, 1.2, (0.75, 0.80, 1.0), name='fill', in_air=False)
    kit.camera((0.05, -1.50, 1.56), (-0.03, 0.0, 1.51), lens=40, fstop=2.4, focus=mid + [0, -0.03, -0.05])
