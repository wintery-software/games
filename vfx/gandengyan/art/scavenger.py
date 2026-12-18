"""清道夫: a scavenger in a gas mask and a long hooded coat, stooped, dragging a sack of dropped playing cards off across the floor of an empty card room, more of them spilling out behind."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.06, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
LAMP = (1.0, 0.66, 0.36)

SHAPES = {
    'macrodetails/caucasian-male-old': 0.4, 'macrodetails/caucasian-male-young': 0.6, 'macrodetails/universal-male-young-averagemuscle-averageweight': 0.8,
    'macrodetails/proportions/male-young-averagemuscle-averageweight-uncommonproportions': 0.6,
}


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(17)
    kit.world(0.012, (0.5, 0.45, 0.4))

    b = kit.Body(SHAPES)
    # Stooped under the sack, mid-step, looking round at whoever saw him; cards in his other hand.
    lm.aim(b, 'spine04', (0, -0.28, 1))
    lm.aim(b, 'spine02', (0.03, -0.55, 0.83))
    lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.18, 0.50, -0.85))
    lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.10, 0.70, -0.70))
    lm.hand_curl(b, 'R', 1.0, 0.8, seed=3)
    lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.15, -0.10, -0.98))
    lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (0.05, -0.35, -0.93))
    lm.aim(b, 'wrist.L', (0.05, -0.3, -0.95))
    lm.hand_curl(b, 'L', 0.55, 0.7, seed=5)
    lm.limb(b, ['upperleg01.L', 'upperleg02.L'], (0.06, -0.42, -1))
    lm.limb(b, ['lowerleg01.L', 'lowerleg02.L'], (0.02, 0.02, -1))
    lm.aim(b, 'foot.L', (0.02, -1, -0.25))
    lm.limb(b, ['upperleg01.R', 'upperleg02.R'], (-0.06, 0.28, -1))
    lm.limb(b, ['lowerleg01.R', 'lowerleg02.R'], (-0.02, 0.55, -1))
    lm.aim(b, 'foot.R', (0, -0.2, -1))
    lm.aim(b, 'neck01', (0.12, -0.42, 1))
    lm.aim(b, 'head', (0.12, -0.08, 1))
    b.turn('head', (0, 0, 1), 26)
    posed = b.posed()
    used = np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']]))
    drop = posed[used, 2].min()
    posed[:, 2] -= drop
    W = lambda bone, end='head': lm.where(b, bone, end) - [0, 0, drop]
    el, er = lm.eyes(b, posed)
    mid = (el + er) / 2
    fr = lm.frames(b)
    hm = np.array(fr['head'].to_3x3())
    fwd, up = hm @ np.array([0, -1, 0]), hm @ np.array([0, 0, 1])
    print('eyes', mid, 'drop', drop, 'fwd', fwd)

    # His clothes: canvas, gloves of old leather, a coat of oiled wool over it all.
    canvas = kit.Mat('canvas')
    cp = canvas.at('Object', 4.0)
    canvas.stuff(canvas.mix(canvas.ramp(canvas.noise(canvas.at(), 5, 6), 0.4, 0.7), canvas.mix(1.0, canvas.scan('rough_linen', 'diff', cp), (0.22, 0.20, 0.15), 'MULTIPLY'), (0.04, 0.035, 0.03)), 0.9,
                 bump=canvas.math('ADD', canvas.scan('rough_linen', 'disp', cp), canvas.math('MULTIPLY', canvas.noise(canvas.at('Object', (1, 1, 0.25)), 14, 6, 0.6, 0.6), 3.0)), depth=0.010, Sheen_Weight=0.2)
    suit = b.part('suit', ['body'], canvas.mat, at=posed)
    sco, sno = kit.points(suit)
    kit.put(suit, sco + sno * 0.016)
    lm.smooth(suit, 6, 0.5)
    boot = kit.Mat('boots')
    bt = boot.at('Object', 3)
    boot.stuff(boot.mix(1.0, boot.scan('brown_leather', 'diff', bt), (0.12, 0.10, 0.08), 'MULTIPLY'), 0.45, bump=boot.scan('brown_leather', 'disp', bt), depth=0.002)
    bo = lm.closed(b.part('boots', ['body'], at=posed), 0.02)
    bco, _ = kit.points(bo)
    bfs = [list(p_.vertices) for p_ in bo.data.polygons]
    bfs = [f_ for f_ in bfs if bco[f_].mean(0)[2] < 0.34]
    bpy.data.objects.remove(bo)
    bo = kit.mesh('boots', bco, bfs, boot.mat)
    lm.smooth(bo, 10, 0.5)
    bo = lm.shell(kit.applied(bo), 0.030)
    t_ = bo.modifiers.new('thick', 'SOLIDIFY')
    t_.thickness = 0.004
    kit.finer(bo, 1)
    kit.finer(suit, 2)
    for k in ('helper-l-eye', 'helper-r-eye'):
        pass
    collider = lambda: lm.collider_with_ground(b, posed)
    top = posed[(np.abs(np.abs(posed[:, 0]) - 0.15) < 0.025) & (posed[:, 2] > 0.9)][:, 2].max()
    head_c = W('head') + hm @ np.array([0, 0.005, 0.09])
    neck0 = W('neck01')

    def ground(o):
        co, _ = kit.points(o)
        f = [list(p.vertices) for p in o.data.polygons]
        n = len(co)
        g = np.array([[-3, -3, -0.002], [3, -3, -0.002], [3, 3, -0.002], [-3, 3, -0.002]])
        bpy.data.objects.remove(o)
        return kit.mesh('collider', np.concatenate([co, g]), f + [[n, n + 1, n + 2, n + 3]], smooth=False)
    under = lambda: lm.shell(lm.closed(b.part('under', ['body'], at=posed), 0.012), 0.008)

    def coat_cloth():
        co, f, out = lm.grid_disc(0.085, 1.30, 64, 260, (neck0[0], neck0[1] + 0.02, top + 0.05))
        ang = np.arctan2(co[:, 0] - neck0[0], -(co[:, 1] - neck0[1] - 0.03))
        keep = np.abs(ang) > math.radians(30)
        f = f[keep[f].all(1)]
        used_ = np.unique(f)
        new = np.full(len(co), -1)
        new[used_] = np.arange(len(used_))
        return co[used_], new[f], out[used_]
    _, _, outr = coat_cloth()
    cco, cf = lm.drape('scavenger-coat-4', lambda: ground(under()), lambda: coat_cloth()[:2], frames=110,
                       pin=np.clip(1 - outr / 0.03, 0, 1), mass=0.35, stiff=12, bend=0.05)

    def hood_cloth():
        rows, cols = 60, 144
        out = []
        for i in range(rows):
            el_ = math.radians(88 - 128 * i / (rows - 1))
            r = 0.16 + 0.07 * max(0, -el_ / math.radians(40)) ** 1.5
            for j in range(cols):
                az = 2 * math.pi * j / cols
                local = np.array([math.cos(el_) * math.sin(az), -math.cos(el_) * math.cos(az), math.sin(el_)]) * r
                out.append(head_c + hm @ local + [0, 0, 0.02])
        out = np.array(out)
        f = []
        for i in range(rows - 1):
            for j in range(cols):
                az = 2 * math.pi * (j + 0.5) / cols
                el_ = math.radians(88 - 128 * (i + 0.5) / (rows - 1))
                azd = abs((az + math.pi) % (2 * math.pi) - math.pi)
                if (azd / math.radians(52)) ** 2 + ((el_ + math.radians(35)) / math.radians(65)) ** 2 < 1:
                    continue
                f.append([i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j])
        f = np.array(f)
        used_ = np.unique(f)
        new = np.full(len(out), -1)
        new[used_] = np.arange(len(used_))
        return out[used_], new[f]
    h0, _ = hood_cloth()
    hpin = np.clip(((h0 - head_c) @ (hm @ np.array([0, 0, 1.0])) - 0.10) / 0.04, 0, 1)
    hco, hf = lm.drape('scavenger-hood-6', lambda: ground(under()), hood_cloth, frames=45, pin=hpin, mass=0.15, stiff=20, bend=0.4)
    print('hood', hco.min(0), hco.max(0), 'head', head_c)
    wool = kit.Mat('coat')
    wp = wool.at('Object', 6.0)
    wear = wool.ramp(wool.noise(wool.at(), 5, 6, 0.6), 0.5, 0.75)
    wool.stuff(wool.mix(wear, wool.mix(1.0, wool.scan('caban', 'diff', wp), (0.055, 0.068, 0.075), 'MULTIPLY'), (0.06, 0.05, 0.04)), 0.9,
               bump=wool.math('ADD', wool.scan('caban', 'disp', wp), wool.math('MULTIPLY', wear, 0.5)), depth=0.0015, Sheen_Weight=0.2)
    for name, co, f in (('coat', cco, cf), ('hood', hco, hf)):
        o = kit.mesh(name, co, f, wool.mat)
        kit.finer(o, 1)
        t = o.modifiers.new('thick', 'SOLIDIFY')
        t.thickness = 0.005

    # (A strap across his chest, the sack's.)
    strap = [W('clavicle.R', 'tail') + [0, -0.03, 0.06], W('spine02') + [0.06, -0.16, -0.02], W('spine04') + [0.16, -0.12, 0.0], W('spine04') + [0.22, 0.05, 0.02]]
    lea = kit.Mat('strap')
    lea.stuff(lea.mix(1.0, lea.scan('brown_leather', 'diff', lea.at('Object', 3)), (0.3, 0.25, 0.2), 'MULTIPLY'), 0.6, bump=lea.scan('brown_leather', 'disp', lea.at('Object', 3)), depth=0.002)
    if False:
        kit.horn('strap', strap, lambda u: 0.022, lea.mat, rings=80, sides=16, ridge=0, waves=1, flat=0.25)

    # His mask (Poly Haven's old gas mask), on his face.
    mask = [o for o in lm.ph_model('old_gas_mask') if o.type == 'MESH']
    bpy.context.view_layer.update()
    allp = np.concatenate([np.array([o.matrix_world @ Vector(v.co) for v in o.data.vertices]) for o in mask])
    lo, hi = allp.min(0), allp.max(0)
    print('mask', [o.name for o in mask], lo, hi)
    front = allp[allp[:, 2] > hi[2] - 0.24]
    lo, hi = front.min(0), front.max(0)
    centre = (lo + hi) / 2
    size = (hi - lo)[0]
    print('mask front', lo, hi)
    face_at = mid + fwd * 0.045 - up * 0.035
    fit = Matrix.Translation(face_at) @ Matrix(np.c_[np.r_[hm, [[0, 0, 0]]], [0, 0, 0, 1]].tolist()) @ Matrix.Scale(0.19 / size, 4) @ Matrix.Translation(-centre)
    for o in mask:
        o.matrix_world = fit @ o.matrix_world

    # The sack on his back: sacking, stuffed lumpy with cards, its neck in his fist.
    hand = W('finger3-1.R')
    sack_c = np.array([hand[0] - 0.05, hand[1] + 0.78, 0.30])
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=96, ring_count=64)
    sack = bpy.context.object
    sack.name = 'sack'
    co, _ = kit.points(sack)
    lump = kit.fbm(co * 2.2, 4, 5) - 0.5
    shape = co * [0.36, 0.48, 0.32] * (1 + 0.22 * lump)[:, None]
    shape[:, 2] = np.maximum(shape[:, 2], -0.29)
    neck_dir = hand - sack_c
    nd = neck_dir / np.linalg.norm(neck_dir)
    toward = np.clip(shape @ nd / 0.42, 0, 1) ** 3
    shape = shape + toward[:, None] * (neck_dir * 0.85 - shape * 0.75 * toward[:, None])
    kit.put(sack, shape + sack_c)
    sack.data.polygons.foreach_set('use_smooth', np.ones(len(sack.data.polygons), bool))
    hs = kit.Mat('sacking')
    sp = hs.at('Object', 3.0)
    hs.stuff(hs.mix(1.0, hs.scan('hessian_230', 'diff', sp), hs.mix(hs.ramp(hs.noise(hs.at(), 4, 6), 0.4, 0.7), (0.55, 0.45, 0.32), (0.30, 0.24, 0.17)), 'MULTIPLY'), 0.95,
             bump=hs.math('ADD', hs.scan('hessian_230', 'disp', sp), hs.math('MULTIPLY', hs.noise(hs.at('Object', (1, 1, 3)), 9, 6, 0.6, 0.4), 1.5)), depth=0.006, Sheen_Weight=0.3)
    sack.data.materials.append(hs.mat)
    kit.finer(sack, 1)
    rope = kit.Mat('rope')
    rope.stuff((0.22, 0.17, 0.11), 0.9, bump=rope.noise(rope.at('Object', (1, 1, 30)), 20, 4), depth=0.002)
    tie = sack_c + neck_dir * 0.78
    bpy.ops.mesh.primitive_torus_add(major_radius=0.035, minor_radius=0.009, location=tuple(tie))
    t = bpy.context.object
    t.rotation_euler = Vector((0, 0, 1)).rotation_difference(Vector(nd)).to_euler()
    t.data.materials.append(rope.mat)

    # The cards: a fan of them in his hand, more falling out of a split in the sack, a trail of them behind.
    faces, back_ink, inks = lm.prints()
    pick = lambda: inks[faces[rng.integers(len(faces))]]
    lh = W('finger3-1.L')
    for k in range(0):
        o = lm.card(pick(), back_ink, bend=0.05)
        o.matrix_world = Matrix.Translation(lh + [0, -0.02, -0.03]) @ Matrix.Rotation(math.radians(80), 4, 'X') @ Matrix.Rotation(math.radians(-25 + 16 * k), 4, 'Y') @ Matrix.Translation((0, 0.035, 0))
    split = sack_c + np.array([0.12, 0.40, -0.18])
    for k in range(16):
        u = k / 15
        at = split + np.array([rng.normal(0, 0.05) + 0.05 * u, 0.10 * u + rng.normal(0, 0.03), -split[2] * u ** 0.7 + 0.01])
        o = lm.card(pick(), back_ink, bend=rng.uniform(-0.1, 0.1))
        o.location = tuple(at)
        o.rotation_euler = tuple(rng.uniform(-math.pi, math.pi, 3))
    for k in range(80):
        r = rng.uniform(0, 1)
        at = np.array([sack_c[0] + 0.05 + rng.normal(0, 0.25) * (0.4 + r), sack_c[1] + 0.25 + r * 2.4, 0.002 + rng.uniform(0, 0.004)])
        o = lm.card(pick(), back_ink, bend=rng.uniform(-0.03, 0.03))
        o.location = tuple(at)
        o.rotation_euler = (0 if rng.random() < 0.6 else math.pi, rng.normal(0, 0.03), rng.uniform(-math.pi, math.pi))
    for k in range(30):
        at = np.array([rng.uniform(-1.2, 1.4), rng.uniform(-1.0, 0.0), 0.002])
        o = lm.card(pick(), back_ink, bend=rng.uniform(-0.03, 0.03))
        o.location = tuple(at)
        o.rotation_euler = (0 if rng.random() < 0.5 else math.pi, 0, rng.uniform(-math.pi, math.pi))

    # The room: old boards, a card table under a hanging lamp behind him, dust.
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 2, 0))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('boards', 'wood_planks_grey', 0.9, dark=0.30, tint=(1.0, 0.78, 0.58), depth=0.004, rough=0.75))
    felt = kit.Mat('felt')
    felt.stuff(felt.mix(felt.ramp(felt.noise(felt.at(), 8, 6), 0.3, 0.7), (0.02, 0.10, 0.06), (0.03, 0.14, 0.08)), 0.95, Sheen_Weight=0.8)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.9, depth=0.06, location=(-1.2, 2.2, 0.78))
    bpy.context.object.data.materials.append(felt.mat)
    wood = kit.scanned('wood', 'wood_planks_grey', 3.0, dark=0.18, tint=(1.0, 0.7, 0.45), depth=0.002, rough=0.5)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.94, depth=0.05, location=(-1.2, 2.2, 0.745))
    bpy.context.object.data.materials.append(wood)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.07, depth=0.72, location=(-1.2, 2.2, 0.36))
    bpy.context.object.data.materials.append(wood)
    shade = kit.Mat('shade')
    shade.stuff((0.05, 0.12, 0.06), 0.4, 0.6)
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=0.32, radius2=0.08, depth=0.22, location=(-1.2, 2.2, 1.85))
    o = bpy.context.object
    o.data.materials.append(shade.mat)
    t = o.modifiers.new('thick', 'SOLIDIFY')
    t.thickness = 0.004
    lm.string('flex', (-1.2, 2.2, 1.96), (-1.2, 2.2, 3.2), shade.mat, 0.004)
    bulb = kit.Mat('bulb')
    bulb.stuff((1, 1, 1), 0.2, emit=LAMP, strength=40.0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.04, location=(-1.2, 2.2, 1.78))
    bpy.context.object.data.materials.append(bulb.mat)
    lamp = kit.lamp((-1.2, 2.2, 1.76), (-1.2, 2.2, 0), 900, 0.12, LAMP, 'SPOT', name='lamp')
    lamp.data.spot_size, lamp.data.spot_blend = math.radians(95), 0.5
    lm.haze('dust', (0, 1.5, 1.5), (7, 6, 3.2), 0.05, (0.75, 0.68, 0.58), scale=1.5, base=0.006)
    lm.motes('motes', 300, (-1.2, -0.6, 0.2), (2.0, 3.2, 2.4), (0.0005, 0.0016), colour=(0.8, 0.7, 0.55), seed=2)
    kit.lamp((-1.8, 2.4, 2.2), (0, 0.3, 1.1), 180, 0.6, (0.55, 0.65, 0.95), name='window')
    kit.lamp((2.0, -1.2, 2.4), (0, 0, 1.2), 150, 0.5, (1.0, 0.78, 0.55), name='key')
    kit.lamp((-1.2, -2.2, 2.0), (0, 0, 1.0), 35, 1.4, (0.7, 0.72, 0.85), name='fill', in_air=False)
    kit.camera((1.85, -2.0, 1.05), (-0.05, 0.12, 0.85), lens=32, fstop=2.8, focus=mid)
