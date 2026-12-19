"""深渊领主 summoned: as his effect goes off, the lord himself comes up out of his hexagon on the table, the pit open under it, swings
his torch over and down in a great arc of fire, and sinks back into the pit, which closes over him.

He is the one on his card (the card picture's scene: MakeHuman's body, burnt black and split, horns, an iron crown, slabs of the pit's
rock on his shoulders), rigged by his own bones. 1 unit is a metre of him; on the table, a metre of him is MM mm. The table is the
plane at PLANE: what is under it is not seen (a holdout), but for the hexagon, his token's picture, which opens into the pit. The fire
of his torch, and what stands up round the hexagon's edge, is Mantaflow's, baked. Every move eases out into the next (summon.track).

    python3 vfx/gandengyan/film.py summon-abyssLord --samples 48 --crf 20
"""
import math, os

VIEWS = {'tall': 69.0, 'low': 48.0}
# A metre of him, on the table (mm); the table's level in his scene.
MM = 200.0
PLANE = 0.95
# The token's picture, inside its rim (tokens.ts: a pointy hexagon, apothem 33 mm, its corners 7 mm round, the rim 4.4 mm in).
APOTHEM, ROUND = 28.6 / MM, 2.6 / MM
PIT = 0.5
TILE = (720, 900)
FAR = 4.5
SPAN = 1.8
AIM = (0.0, 0.0, PLANE + 0.7)
FRAMES = 100
LAYERS = (('light', 'light', 4.0), ('cover', 'cover', 1.0))
ACROSS = 2
RES = 144
# How the fire is seen: how thick its smoke, how bright its flame, and how quickly its flame thins out to nothing.
FIRE = dict(smoke=3.0, bright=65.0, steep=1.2, hot=(2.0, 3.0))
# When the pit is open (pictures), and when it has closed again.
OPEN, SHUT = (0, 10), (84, 95)


def hexagon(n=192, inset=0.0):
    """The token's picture's edge, a corner at the top (far side of the table, +y), corners rounded: n points round."""
    a = APOTHEM - ROUND
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n
        lo, hi = 0.0, 1.0
        for _ in range(40):
            r = (lo + hi) / 2
            x, y = r * math.cos(t), r * math.sin(t)
            # (Corner at the top: folded as tokens.ts does, x and y swapped.)
            px, py = y, x
            turn = (math.atan2(py, px) + 2 * math.pi) % (math.pi / 3)
            rr = math.hypot(px, py)
            u = math.cos(turn - math.pi / 6) * rr - a
            v = abs(math.sin(turn - math.pi / 6) * rr) - a / math.sqrt(3)
            d = (u if u <= 0 or v <= 0 else math.hypot(u, v)) - ROUND + inset
            lo, hi = (r, hi) if d < 0 else (lo, r)
        out.append((lo * math.cos(t), lo * math.sin(t)))
    return out


def unit(v):
    import numpy as np
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def along(keys, s):
    """A direction along a path of directions (Catmull-Rom through them, kept to length 1), s from 0 to len(keys) - 1."""
    import numpy as np
    k = [unit(x) for x in keys]
    n = len(k) - 1
    s = min(max(s, 0.0), n - 1e-9)
    i, t = int(s), s - int(s)
    p = [k[max(0, min(n, i + j))] for j in (-1, 0, 1, 2)]
    v = 0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t ** 2 + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3)
    return unit(v)


SHAPES = {
    'macrodetails/caucasian-male-old': 0.45, 'macrodetails/caucasian-male-young': 0.55,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.7, 'macrodetails/universal-male-old-maxmuscle-minweight': 0.45,
    'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.6,
    'head/head-rectangular': 0.5, 'head/head-fat-decr': 0.8, 'chin/chin-width-incr': 0.6, 'chin/chin-prominent-incr': 0.7, 'chin/chin-bones-incr': 0.8,
    'cheek/l-cheek-bones-incr': 1.0, 'cheek/r-cheek-bones-incr': 1.0, 'cheek/l-cheek-inner-decr': 1.0, 'cheek/r-cheek-inner-decr': 1.0,
    'cheek/l-cheek-volume-decr': 0.9, 'cheek/r-cheek-volume-decr': 0.9,
    'eyebrows/eyebrows-trans-down': 0.8, 'eyebrows/eyebrows-trans-forward': 1.0, 'eyebrows/eyebrows-angle-down': 1.0,
    'expression/units/caucasian/eyebrows-left-down': 0.9, 'expression/units/caucasian/eyebrows-right-down': 0.9,
    'expression/units/caucasian/nose-left-elevation': 0.5, 'expression/units/caucasian/nose-right-elevation': 0.5,
    'expression/units/caucasian/mouth-depression': 0.6,
}


def body(bpy, kit):
    """The lord, as on his card, at rest: his hide, eyes, horns, crown and slabs; and the bones that move them."""
    import numpy as np
    rng = np.random.default_rng(6)
    b = kit.Body(SHAPES)
    # (Where the card has his head: its horns and crown are put on as they are there, then taken back with the head to rest.)
    card = kit.Body.__new__(kit.Body)
    card.__dict__.update(b.__dict__)
    card.moves = {}
    for side, s in (('L', 1), ('R', -1)):
        card.turn('upperarm01.' + side, (0, 1, 0), 26 * s)
        card.turn('shoulder01.' + side, (0, 1, 0), -7 * s)
    card.turn('neck01', (1, 0, 0), 8)
    card.turn('head', (1, 0, 0), 13)
    worn = card.posed()
    to_rest = np.linalg.inv(np.array(card.full['head']))
    back = lambda o: kit.put(o, (np.c_[kit.points(o)[0], np.ones(len(o.data.vertices))] @ to_rest.T)[:, :3])
    eyes_at = {k: worn[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')}
    mid = (eyes_at['helper-l-eye'] + eyes_at['helper-r-eye']) / 2
    rest_eyes = {k: b.v[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in eyes_at}
    rest_mid = (rest_eyes['helper-l-eye'] + rest_eyes['helper-r-eye']) / 2

    arm = kit.rig(b, (0, 0, PLANE))

    # His hide: burnt black, split, and what it is made of seen in the splits (the card's).
    m = kit.Mat('hide')
    p = m.at()
    warp = m.new('ShaderNodeVectorMath', operation='ADD')
    n3 = m.new('ShaderNodeTexNoise')
    m.to(p, n3.inputs['Vector'])
    n3.inputs['Scale'].default_value, n3.inputs['Detail'].default_value = 14, 5
    off = m.new('ShaderNodeVectorMath', operation='SCALE')
    m.to(n3.outputs['Color'], off.inputs[0])
    off.inputs['Scale'].default_value = 0.05
    m.to(p, warp.inputs[0]), m.to(off.outputs[0], warp.inputs[1])
    q = warp.outputs[0]
    where = m.attr('hot')
    big, small = m.crack(q, 13), m.crack(q, 42)
    split = m.math('SUBTRACT', 1.0, m.ramp(big, 0.0, m.math('MULTIPLY', where, m.ramp(m.noise(p, 7, 3), 0.35, 0.65, 0.02, 0.055))))
    ps = m.at('Object', 2.6)
    scan, dust = m.scan('rock_boulder_cracked', 'disp', ps), m.scan('burned_ground_01', 'diff', m.at('Object', 3.4))
    fine = m.math('MULTIPLY', m.math('SUBTRACT', 1.0, m.ramp(small, 0.0, 0.07)), m.ramp(m.noise(p, 11, 3), 0.42, 0.62))
    grain = m.noise(p, 90, 8, 0.65)
    folds = m.noise(p, 22, 8, 0.6, 0.6)
    plate = m.ramp(big, 0.0, 0.22)
    height = m.math('ADD', m.math('MULTIPLY', plate, m.math('MULTIPLY', where, 0.9)), m.math('ADD', m.math('MULTIPLY', folds, 0.75), m.math('ADD', m.math('MULTIPLY', grain, 0.22), m.math('ADD', m.math('MULTIPLY', fine, -0.25), m.math('MULTIPLY', scan, 1.1)))))
    colour = m.mix(m.ramp(folds, 0.35, 0.7), (0.030, 0.011, 0.009), (0.115, 0.040, 0.030))
    colour = m.mix(0.55, colour, m.mix(1.0, dust, (0.55, 0.34, 0.28), 'MULTIPLY'))
    colour = m.mix(m.math('MULTIPLY', fine, 0.7), colour, (0.008, 0.004, 0.004))
    glow = m.math('MULTIPLY', m.math('POWER', split, 1.6), m.ramp(m.noise(p, 9, 3), 0.36, 0.62))
    m.stuff(colour, m.ramp(grain, 0.3, 0.7, 0.34, 0.62), emit=m.mix(m.ramp(glow, 0.15, 1.0), (1, 0.07, 0.0), (1, 0.33, 0.02)), strength=m.math('MULTIPLY', glow, 4.5), Specular_IOR_Level=0.6)
    m.raised(m.math('MULTIPLY', height, m.ramp(where, 0.2, 0.8, 0.34, 1.0)), 0.011, 0.3)

    # (From his hips up: the rest of him stays in the pit.)
    skin = b.part('body', ['body'], m.mat, keep=lambda v: v[:, 2] > 0.7, at=b.v)
    co, _ = kit.points(skin)
    face = np.clip(1.35 * np.exp(-(((co - rest_mid - [0, 0.0, -0.02]) / [0.10, 0.13, 0.125]) ** 2).sum(1)), 0, 1)
    at = skin.data.attributes.new('hot', 'FLOAT', 'POINT')
    at.data.foreach_set('value', np.clip(1.0 - 0.95 * face, 0.02, 1).astype(np.float32))
    kit.skinned(skin, b, arm)
    kit.finer(skin, 1).render_levels = 3

    for k in eyes_at:
        e = kit.Mat('eye')
        facing = e.new('ShaderNodeLayerWeight').outputs['Facing']
        e.stuff((0.02, 0.004, 0.002), 0.15, emit=(1, 0.42, 0.06), strength=e.ramp(facing, 0.75, 0.0, 6.0, 130.0))
        o = b.part(k, [k], e.mat, at=b.v)
        kit.finer(o, 2)
        kit.held(o, arm, 'head')

    # His horns: out, back, and up again to their points.
    h = kit.Mat('horn')
    hp = h.at()
    u = h.attr('along')
    streak = h.noise(h.at('Object', (1, 1, 1)), 60, 8, 0.7)
    hc = h.mix(h.ramp(u, 0.0, 0.9), (0.020, 0.014, 0.012), (0.34, 0.25, 0.17))
    hc = h.mix(h.ramp(streak, 0.35, 0.65), h.mix(0.65, hc, (0.004, 0.003, 0.003)), hc)
    hot = h.math('MULTIPLY', h.ramp(u, 0.16, 0.0), h.ramp(h.crack(hp, 34), 0.05, 0.0))
    h.stuff(hc, h.ramp(streak, 0.3, 0.7, 0.28, 0.55), bump=streak, depth=0.006, emit=(1, 0.12, 0.01), strength=h.math('MULTIPLY', hot, 14.0))
    on_head = []
    for s in (-1, 1):
        path = [mid + np.array(v) * [s, 1, 1] for v in ((0.040, 0.06, 0.060), (0.098, 0.075, 0.118), (0.180, 0.10, 0.135), (0.248, 0.09, 0.185), (0.268, 0.03, 0.262), (0.236, -0.04, 0.325), (0.180, -0.085, 0.352))]
        on_head.append(kit.horn('horn', path, lambda u: 0.050 * (1 - u) ** 0.78 + 0.0012, h.mat, rings=240, sides=48, ridge=0.16, waves=46, seed=s + 3))

    # His crown: black iron grown out of the skull, worn bright along its edges.
    c = kit.Mat('crown')
    cp = c.at()
    wear = c.noise(cp, 38, 8, 0.65)
    c.stuff(c.mix(c.ramp(wear, 0.42, 0.62), (0.020, 0.017, 0.017), (0.72, 0.42, 0.16)), c.ramp(wear, 0.3, 0.7, 0.42, 0.20), 1.0, c.noise(cp, 70, 8, 0.6), 0.004)
    skull = mid + np.array([0, 0.083, 0.070])
    for i in range(15):
        a = math.radians(-112 + 224 * i / 14) - math.pi / 2
        out = np.array([math.cos(a), math.sin(a), 0])
        foot = skull + out * [0.080, 0.111, 0] + [0, 0, 0.012 * math.sin(a)]
        tall = (0.135 if i % 2 == 0 else 0.075) * (1.25 if i == 7 else 1.0) * rng.uniform(0.9, 1.1)
        lean = rng.normal(0, 0.006, 3)
        on_head.append(kit.horn('point', [foot + out * 0.004 + [0, 0, -0.030], foot + out * 0.002, foot + out * 0.004 + [0, 0, tall * 0.5] + lean, foot - out * 0.012 + [0, 0, tall] + lean], lambda u: 0.021 * (1 - u) ** 0.85 + 0.0006, c.mat, rings=60, sides=8, ridge=0.02, waves=6, seed=i, flat=0.45))
    ring = [skull + np.array([math.cos(a) * 0.081, math.sin(a) * 0.112, -0.016 + 0.012 * math.sin(a)]) for a in np.linspace(math.radians(-210), math.radians(30), 26)]
    on_head.append(kit.horn('band', ring, lambda u: 0.021, c.mat, rings=200, sides=16, ridge=0.05, waves=90, seed=40, flat=0.42))
    for o in on_head:
        back(o)
        kit.held(o, arm, 'head')

    # On his shoulders: slabs of the pit's own rock, and spines.
    near = b.v[(np.abs(b.v[:, 0] - 0.16) < 0.02) & (b.v[:, 2] > 1.2)]
    shoulder = near[:, 2].max()
    r = kit.scanned('slag', 'volcanic_rock_tiles', 2.2, dark=0.42, tint=(1.0, 0.82, 0.75), depth=0.02, rough=0.8)
    for s, side in ((-1, 'R'), (1, 'L')):
        for i in range(7):
            u = i / 6
            at_ = np.array([s * (0.115 + 0.165 * u), 0.0 + rng.uniform(-0.015, 0.015), shoulder + 0.035 - 0.075 * u ** 1.6])
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1, location=(0, 0, 0))
            o = bpy.context.object
            co, no = kit.points(o)
            chip = np.zeros(len(co))
            for _ in range(22):
                d = rng.normal(size=3)
                d /= np.linalg.norm(d)
                chip = np.maximum(chip, co @ d - rng.uniform(0.62, 0.9))
            co = co * (1 - chip[:, None]) * (1 + 0.16 * (kit.fbm(co * 2.4 + i * 9, 5 + i, 6) - 0.5))[:, None]
            kit.put(o, co * np.array([0.070, 0.105, 0.046]) * rng.uniform(0.85, 1.15))
            o.location, o.rotation_euler = at_, (rng.uniform(-0.2, 0.2), s * (0.22 + 0.5 * u), rng.uniform(-0.4, 0.4))
            o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
            o.data.materials.append(r)
            # (The inner ones ride the collarbone; the outer, the top of the arm.)
            kit.held(o, arm, ('clavicle.' if u < 0.45 else 'shoulder01.') + side)
            if i in (2, 3, 4, 5):
                f = at_ + [0, 0.01, 0.018]
                o = kit.horn('spine', [f, f + [s * 0.03, 0.0, 0.055], f + [s * 0.075, 0.01, 0.10 + 0.07 * math.sin(math.pi * u)]], lambda u: 0.019 * (1 - u) ** 0.8 + 0.0006, h.mat, rings=100, sides=24, ridge=0.12, waves=20, seed=i + 60)
                kit.held(o, arm, ('clavicle.' if u < 0.45 else 'shoulder01.') + side)
    return b, arm, rest_mid


def torch(bpy, kit, b, arm):
    """The torch in his right hand: a charred haft, an iron collar, and its head of pitch-soaked rags, which burns."""
    import numpy as np
    J = lambda bone, end=1: np.array(b.bones[bone][end])
    wrist = J('wrist.R', 1)
    knuckles = (J('finger2-1.R', 1) + J('finger3-1.R', 1) + J('finger4-1.R', 1) + J('finger5-1.R', 1)) / 4
    hand = unit(knuckles - J('wrist.R', 1))
    across = unit(J('finger2-1.R', 1) - J('finger5-1.R', 1))
    across = unit(across - hand * across.dot(hand))
    palm = unit(np.cross(hand, across))
    # (The palm is the side his thumb closes over: towards his body at rest.)
    if palm[0] < 0:
        palm = -palm
    grip = wrist + hand * 0.055 + palm * 0.028
    # (Held as a club is, its head out along the arm a little.)
    up = unit(across * 0.8 + hand * 0.6)
    haft = kit.Mat('haft')
    hp = haft.at('Object', 6.0)
    haft.stuff(haft.mix(0.75, haft.scan('bark_willow_02', 'diff', hp), (0.05, 0.03, 0.02), 'MULTIPLY'), haft.math('MULTIPLY', haft.scan('bark_willow_02', 'rough', hp), 1.0), bump=haft.scan('bark_willow_02', 'disp', hp), depth=0.004)
    iron = kit.scanned('collar', 'rusty_metal_02', 9.0, dark=0.55, depth=0.002, rough=0.9, metal=0.85)
    rag = kit.Mat('rag')
    rp = rag.at('Object', 14.0)
    char = rag.ramp(rag.noise(rag.at(), 30, 6, 0.6), 0.35, 0.65)
    rag.stuff(rag.mix(char, rag.mix(0.6, rag.scan('hessian_230', 'diff', rp), (0.09, 0.07, 0.05), 'MULTIPLY'), (0.012, 0.010, 0.009)), 0.95,
              bump=rag.scan('hessian_230', 'disp', rp), depth=0.006, emit=(1, 0.28, 0.04), strength=rag.math('MULTIPLY', rag.ramp(rag.noise(rag.at(), 18, 4, 0.6), 0.55, 0.75), 6.0))
    parts = []
    n = 20
    path = lambda a, b_, k: [grip + up * (a + (b_ - a) * i / (k - 1)) for i in range(k)]
    parts.append(kit.horn('haft', path(-0.20, 0.30, n), lambda u: 0.019 * (1.0 + 0.12 * u), haft.mat, rings=60, sides=20, ridge=0.04, waves=9, seed=71, flat=1.0))
    parts.append(kit.horn('collar', path(0.27, 0.31, 6), lambda u: 0.026, iron, rings=8, sides=24, ridge=0.0, waves=1, seed=72, flat=1.0))
    head = kit.horn('rags', path(0.29, 0.45, 12), lambda u: 0.030 + 0.020 * math.sin(math.pi * min(1, u * 1.15)) ** 0.7, rag.mat, rings=60, sides=32, ridge=0.25, waves=14, seed=73, flat=1.0)
    parts.append(head)
    for o in parts:
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        kit.held(o, arm, 'wrist.R')
    # What burns: the rags, a little bigger, never seen.
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.045, depth=0.15)
    fuel = bpy.context.object
    fuel.name = 'fuel'
    from mathutils import Vector
    fuel.matrix_world = Vector(up).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    fuel.location = grip + up * 0.37
    fuel.hide_render = True
    fuel.display_type = 'WIRE'
    kit.held(fuel, arm, 'wrist.R')
    # Its light, on him and all round.
    l = bpy.data.lights.new('torchlight', 'POINT')
    l.color, l.shadow_soft_size = (1.0, 0.42, 0.12), 0.06
    lo = bpy.data.objects.new('torchlight', l)
    bpy.context.scene.collection.objects.link(lo)
    lo.location = grip + up * 0.47
    kit.held(lo, arm, 'wrist.R')
    return grip, up, fuel, lo


def pose_of(t, b, grip_up):
    """The turns of his bones at picture t: {bone: [(axis, degrees)]}; and where he is (rise), how he leans and how large he is."""
    import numpy as np
    from summon import track
    J = lambda bone, end=0: np.array(b.bones[bone][1 + end])

    def arm_turns(side, keys, poles, s, bend):
        """An arm whose upper arm points along `keys` (at s), its elbow towards `poles`, bent so far (degrees)."""
        u0 = unit(J('upperarm02.' + side, 1) - J('upperarm01.' + side))
        f0 = unit(J('wrist.' + side) - J('lowerarm01.' + side))
        n0 = unit(np.cross(u0, f0))
        d = along(keys, s)
        pole = along(poles, s)
        hand_side = unit(-(pole - d * pole.dot(d)))
        axis = np.cross(u0, d)
        ang = math.degrees(math.atan2(np.linalg.norm(axis), u0.dot(d)))
        axis = unit(axis) if np.linalg.norm(axis) > 1e-6 else np.array([0, 0, 1.0])
        # (The elbow's own axis, once the arm is turned; twisted about the arm till it is the one wanted.)
        from mathutils import Quaternion, Vector
        n_arc = np.array(Quaternion(Vector(axis), math.radians(ang)) @ Vector(n0))
        want = unit(np.cross(d, hand_side))
        twist = math.degrees(math.atan2(np.cross(n_arc, want).dot(d), n_arc.dot(want)))
        bent0 = math.degrees(math.acos(np.clip(u0.dot(f0), -1, 1)))
        return {'upperarm01.' + side: [(axis, ang), (d, twist)], 'lowerarm01.' + side: [(n0, bend - bent0)]}

    turns = {}
    # The right arm: up and back with the torch, over and down before him, through.
    turns.update(arm_turns('R', [(-0.62, -0.10, -0.78), (-0.72, 0.42, 0.55), (-0.20, -0.78, 0.60), (0.32, -0.74, -0.59), (0.42, -0.55, -0.72)],
                           [(-0.3, 0.2, -0.95), (-0.55, -0.70, -0.45), (-0.55, 0.30, -0.78), (-0.40, 0.55, -0.73), (-0.2, 0.5, -0.85)],
                           track(t, 0.0, [(5, 32, 1.0, 1.4, 2.6), (30, 43, 1.0, 1.8, 1.4), (41, 54, 1.0, 1.3, 2.4), (52, 80, 1.0, 1.5, 3.0)]),
                           track(t, 35, [(5, 30, 70, 1.4, 2.6), (32, 46, -80, 2.0, 1.6), (46, 68, 25, 1.3, 3.0)])))
    # The left: out, clawed, thrown back as he swings.
    turns.update(arm_turns('L', [(0.62, -0.05, -0.78), (0.80, -0.35, 0.05), (0.70, 0.45, -0.25), (0.62, 0.10, -0.75)],
                           [(0.3, 0.85, -0.4), (0.2, 0.9, -0.35), (0.3, 0.8, -0.5), (0.3, 0.85, -0.4)],
                           track(t, 0.0, [(6, 32, 1.0, 1.4, 2.6), (34, 54, 1.0, 1.8, 2.2), (56, 90, 1.0, 1.8, 2.0)]),
                           track(t, 30, [(6, 32, 55, 1.4, 2.6), (34, 54, -30, 1.8, 2.2), (56, 90, -15, 1.8, 2.0)])))
    twist = track(t, 0.0, [(10, 36, -26, 1.8, 2.4), (34, 52, 52, 2.0, 2.2), (54, 86, -26, 1.8, 2.0)])
    crunch = track(t, 0.0, [(32, 48, 16, 2.0, 2.0), (48, 76, -16, 1.6, 2.4)])
    for bone, k in (('spine03', 0.35), ('spine02', 0.3), ('spine01', 0.35)):
        turns[bone] = [((0, 0, 1), twist * k), ((1, 0, 0), crunch * k)]
    look_up = track(t, 0.0, [(4, 30, -16, 1.2, 3.0), (34, 50, 12, 2.0, 2.0), (50, 80, -8, 1.6, 2.4)])
    look_side = track(t, 0.0, [(10, 34, -16, 1.8, 2.4), (34, 52, 28, 2.0, 2.2), (54, 84, -12, 1.8, 2.0)])
    turns['neck01'] = [((1, 0, 0), look_up * 0.5), ((0, 0, 1), look_side * 0.4)]
    turns['head'] = [((1, 0, 0), look_up * 0.5), ((0, 0, 1), look_side * 0.6)]
    # The torch hand: cocked back as he lifts it, snapped through as he swings.
    hand_axis = unit(np.cross(unit(J('wrist.R', 1) - J('wrist.R')), grip_up))
    turns['wrist.R'] = [(hand_axis, track(t, 0.0, [(8, 32, -35, 1.5, 2.5), (36, 50, 70, 2.2, 1.6), (50, 70, -20, 1.4, 3.0)]))]
    # A fist round the haft; the other hand, a claw.
    for side, curl in (('R', 1.0), ('L', 0.55)):
        knuckles = unit(J('finger2-1.' + side) - J('finger5-1.' + side))
        for f in (2, 3, 4, 5):
            for j, deg in ((1, 62), (2, 78), (3, 55)):
                bone = f'finger{f}-{j}.{side}'
                fd = unit(J(bone, 1) - J(bone))
                palm = np.array([1.0 if side == 'R' else -1.0, 0, 0])
                sign = 1.0 if np.cross(knuckles, fd).dot(palm) > 0 else -1.0
                turns[bone] = [(knuckles, sign * deg * curl)]
    rise = track(t, -1.62, [(2, 30, 1.62, 1.0, 3.2), (60, 92, -1.70, 2.8, 1.1)])
    lean = track(t, -4.0, [(3, 30, -24, 1.0, 3.0), (32, 48, 12, 2.0, 2.0), (48, 70, -6, 1.3, 3.0), (62, 92, 22, 2.0, 1.6)])
    size = track(t, 0.84, [(2, 34, 0.16, 1.0, 3.0)])
    return turns, rise, lean, size


def opened(t):
    """How far open the pit is (0 to 1)."""
    from summon import ease
    return float(ease((t - OPEN[0]) / (OPEN[1] - OPEN[0]), 1.0, 2.2) * (1 - ease((t - SHUT[0]) / (SHUT[1] - SHUT[0]), 2.0, 1.2)))


def build(bpy, work):
    import sys
    import numpy as np
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import summon as kit
    kit.ASSETS = os.path.join(os.path.dirname(work), 'art', 'assets')
    s = bpy.context.scene
    b, arm, mid = body(bpy, kit)
    grip, up, fuel, light = torch(bpy, kit, b, arm)

    # How he moves: keyed at every picture, and on through the half picture each is open for.
    for f in range(-2, FRAMES + 2):
        turns, rise, lean, size = pose_of(f, b, up)
        kit.posed(arm, f, turns)
        arm.location = (0, 0, PLANE + rise)
        arm.rotation_euler = (math.radians(lean), 0, 0)
        arm.scale = (size, size, size)
        for k in ('location', 'rotation_euler', 'scale'):
            arm.keyframe_insert(k, frame=f)
        # (The torch's flame flickers.)
        light.data.energy = 26.0 * (0.8 + 0.2 * math.sin(f * 1.7) * math.sin(f * 0.63 + 1)) * float(np.clip((f - 4) / 10, 0, 1))
        light.data.keyframe_insert('energy', frame=f)
    kit.linear(arm, light.data)

    # The table: nothing under it is seen, but through the hexagon.
    edge = hexagon()
    far = [(9 * math.cos(2 * math.pi * i / len(edge)), 9 * math.sin(2 * math.pi * i / len(edge))) for i in range(len(edge))]
    n = len(edge)
    table = kit.mesh('table', [(x, y, PLANE) for x, y in edge] + [(x, y, PLANE) for x, y in far], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], smooth=False)
    hold = bpy.data.materials.new('table')
    hold.use_nodes = True
    hold.node_tree.nodes.clear()
    out = hold.node_tree.nodes.new('ShaderNodeOutputMaterial')
    hold.node_tree.links.new(hold.node_tree.nodes.new('ShaderNodeHoldout').outputs[0], out.inputs[0])
    table.data.materials.append(hold)

    # The pit: walls of its rock going down from the hexagon's edge, and what burns at its foot.
    deep = PLANE - PIT
    verts = [(x, y, PLANE - 0.001) for x, y in edge] + [(x * 1.25, y * 1.25, deep) for x, y in edge] + [(0, 0, deep)]
    faces = [(n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n)] + [(n + (i + 1) % n, n + i, 2 * n) for i in range(n)]
    pit = kit.mesh('pit', verts, faces, smooth=False)
    finer = pit.modifiers.new('finer', 'SUBSURF')
    finer.levels = finer.render_levels = 3
    finer.subdivision_type = 'SIMPLE'
    pm = kit.Mat('pit')
    pp = pm.at('Object')
    v = pm.new('ShaderNodeValue')
    for f in range(0, FRAMES + 1):
        v.outputs[0].default_value = opened(f)
        v.outputs[0].keyframe_insert('default_value', frame=f)
    kit.linear(pm.mat.node_tree)
    sep = pm.new('ShaderNodeSeparateXYZ')
    pm.to(pp, sep.inputs[0])
    z = sep.outputs[2]
    depth = pm.ramp(z, PLANE, deep)
    rough = pm.noise(pp, 9, 6, 0.6)
    lava = pm.math('MULTIPLY', pm.ramp(depth, 0.55, 0.98), pm.ramp(pm.crack(pp, 18), 0.0, 0.12, 1.0, 0.25))
    rock = pm.mix(1.0, pm.scan('volcanic_rock_tiles', 'diff', pm.at('Object', 4.0)), (0.30, 0.22, 0.2), 'MULTIPLY')
    sh = pm.stuff(rock, 0.85, bump=rough, depth=0.02, emit=pm.mix(pm.ramp(lava, 0.2, 1.0), (0.9, 0.03, 0.0), (1, 0.32, 0.04)),
                  strength=pm.math('MULTIPLY', pm.math('MULTIPLY', lava, 7.0), v.outputs[0]))
    # (Opening from the middle out: what is not open yet is nothing at all.)
    flat = pm.new('ShaderNodeVectorMath', operation='LENGTH')
    xy = pm.new('ShaderNodeVectorMath', operation='MULTIPLY')
    pm.to(pp, xy.inputs[0])
    xy.inputs[1].default_value = (1, 1, 0)
    pm.to(xy.outputs[0], flat.inputs[0])
    reach = pm.math('SUBTRACT', pm.math('MULTIPLY', v.outputs[0], 1.6), pm.math('ADD', pm.math('DIVIDE', flat.outputs['Value'], APOTHEM * 1.25), pm.math('MULTIPLY', pm.math('SUBTRACT', rough, 0.5), 0.5)))
    there = pm.ramp(reach, -0.05, 0.1)
    mix = pm.new('ShaderNodeMixShader')
    pm.to(there, mix.inputs[0])
    pm.t.links.new(pm.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
    pm.t.links.new(sh.outputs[0], mix.inputs[2])
    pm.t.links.new(mix.outputs[0], pm.out.inputs['Surface'])
    pit.data.materials.append(pm.mat)
    # Its light, up out of it.
    glow = kit.lamp((0, 0, PLANE - 0.12), (0, 0, PLANE + 2), 0.0, 0.2, (1, 0.3, 0.06), name='pit light')
    for f in range(0, FRAMES + 1):
        glow.data.energy = 220.0 * opened(f)
        glow.data.keyframe_insert('energy', frame=f)

    # The fire: Mantaflow's, in a box round all he reaches and no more, so its cells are fine enough for a torch's flame. (A box that
    # shrinks and grows to the smoke is not drawn by Cycles here: it is the whole box, and the smoke goes out through its walls.)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.05, PLANE + 0.9))
    box = bpy.context.object
    box.name, box.scale = 'fire', (1.7, 1.4, 1.9)
    d = box.modifiers.new('fluid', 'FLUID')
    d.fluid_type = 'DOMAIN'
    d = d.domain_settings
    d.domain_type = 'GAS'
    d.resolution_max = RES
    d.cache_directory = os.path.join(work, 'cache')
    d.cache_type = 'ALL'
    d.cache_data_format = 'OPENVDB'
    d.cache_frame_start, d.cache_frame_end = 0, FRAMES
    d.use_adaptive_domain = False
    for side in ('front', 'back', 'left', 'right', 'top', 'bottom'):
        setattr(d, 'use_collision_border_' + side, False)
    d.use_adaptive_timesteps = True
    d.cfl_condition = 2.5
    d.timesteps_min, d.timesteps_max = 1, 8
    d.alpha, d.beta = 0.4, 3.2
    d.vorticity = 0.9
    d.burning_rate, d.flame_smoke, d.flame_vorticity = 0.48, 0.35, 1.6
    d.flame_max_temp, d.flame_ignition = 2.2, 1.25
    d.use_dissolve_smoke = True
    d.dissolve_speed = 18
    d.use_dissolve_smoke_log = True
    # (No finer noise over it: Cycles does not read what that bakes, and draws the box full.)
    d.use_noise = False
    for side in ('front', 'back', 'left', 'right', 'top', 'bottom'):
        setattr(d, 'use_collision_border_' + side, False)
    box.display_type = 'WIRE'
    # The air the swing stirs, which tears the fire it leaves into tongues.
    for size, k, at in ((0.16, 9.0, (-0.3, -0.4, PLANE + 1.2)), (0.07, 5.0, (0.2, -0.2, PLANE + 0.9))):
        bpy.ops.object.effector_add(type='TURBULENCE', location=at)
        o = bpy.context.object
        o.field.size, o.field.strength, o.field.flow, o.field.seed = size, k, 0.6, int(size * 100)

    w = fuel.modifiers.new('fluid', 'FLUID')
    w.fluid_type = 'FLOW'
    w = w.flow_settings
    w.flow_type, w.flow_behavior, w.flow_source = 'BOTH', 'INFLOW', 'MESH'
    w.surface_distance = 0.05
    w.subframes = 4
    w.fuel_amount, w.temperature, w.density = 3.0, 2.0, 0.3
    w.smoke_color = (0.06, 0.05, 0.045)
    w.use_initial_velocity = True
    w.velocity_factor = 0.9
    for f, on in ((0, 0.0), (6, 0.0), (14, 1.0), (82, 1.0), (92, 0.0)):
        w.fuel_amount, w.density = 3.0 * on, 0.3 * on
        w.keyframe_insert('fuel_amount', frame=f)
        w.keyframe_insert('density', frame=f)

    # Fire up round the hexagon's edge as it opens, and again as it closes.
    ring = kit.mesh('rim', [(x * 1.06, y * 1.06, PLANE + 0.005) for x, y in edge] + [(x * 1.06, y * 1.06, PLANE + 0.06) for x, y in edge],
                    [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
    ring.hide_render = True
    ring.display_type = 'WIRE'
    w = ring.modifiers.new('fluid', 'FLUID')
    w.fluid_type = 'FLOW'
    w = w.flow_settings
    w.flow_type, w.flow_behavior, w.flow_source = 'BOTH', 'INFLOW', 'MESH'
    w.surface_distance = 0.05
    w.subframes = 1
    w.temperature = 2.0
    w.smoke_color = (0.05, 0.04, 0.035)
    tex = bpy.data.textures.new('tongues', 'CLOUDS')
    tex.noise_scale, tex.noise_depth, tex.contrast = 0.05, 3, 2.2
    w.use_texture, w.noise_texture, w.texture_size = True, tex, 0.4
    for f, k in ((0, 0.0), (2, 4.0), (14, 3.0), (30, 0.8), (44, 0.0), (74, 0.0), (82, 2.5), (92, 0.0)):
        w.fuel_amount, w.density = k, 0.25 * k
        w.keyframe_insert('fuel_amount', frame=f)
        w.keyframe_insert('density', frame=f)

    kit.world(0.02, (0.35, 0.45, 0.8))
    s.frame_set(0)


def sim(bpy, work):
    import shutil
    if os.environ.get('DRY'):
        return
    shutil.rmtree(os.path.join(work, 'cache'), ignore_errors=True)
    box = bpy.data.objects['fire']
    box.modifiers['fluid'].domain_settings.cache_directory = os.path.join(work, 'cache')
    with bpy.context.temp_override(object=box, active_object=box, selected_objects=[box]):
        print('fire', bpy.ops.fluid.bake_all())


def mix(bpy, work, wanted):
    """(The fire is read again at every picture.)"""


def dress(bpy, film, of):
    """The fire as it takes light and gives it, and the room's light on him: made again at every render."""
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import summon as kit
    from mathutils import Vector
    s = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT' and o.name.startswith('room')]:
        bpy.data.objects.remove(o)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 6, 1, 16
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.5, 1024
    s.cycles.sample_clamp_indirect = 6
    s.view_settings.look = 'None'
    box = bpy.data.objects['fire']
    f = kit.Mat('flame')
    flame, dens, heat = f.attr('flame'), f.attr('density'), f.attr('temperature')
    colour = f.new('ShaderNodeValToRGB')
    e = colour.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.5, 0.015, 0.0, 1)
    e[1].position, e[1].color = 1.0, (1.0, 0.72, 0.35, 1)
    e.new(0.4).color = (1.0, 0.16, 0.005, 1)
    e.new(0.75).color = (1.0, 0.42, 0.06, 1)
    # (Its light is its flame's, in tongues and licks of noise carried along with it; what is hottest is yellow. Kept below what the
    # room's own picture would wash out to white.)
    room = f.new('ShaderNodeNewGeometry').outputs['Position']
    tongues = f.ramp(f.noise(f.vec_scale(room, (1.0, 1.0, 0.5)), 4.0, 4, 0.55, 0.8), 0.3, 0.7)
    licks = f.ramp(f.noise(room, 10.0, 3, 0.5, 0.5), 0.25, 0.75)
    parted = f.math('ADD', 0.35, f.math('MULTIPLY', 0.65, f.math('MULTIPLY', tongues, f.math('ADD', 0.4, f.math('MULTIPLY', licks, 0.6)))))
    # (Blender hands the heat over as ignition + heat × (most - ignition), and nothing where there is none: the trail is where it is
    # still near its most.)
    hot = f.math('POWER', f.ramp(heat, FIRE['hot'][0], FIRE['hot'][1]), FIRE['steep'])
    glow = f.math('MULTIPLY', f.math('MAXIMUM', f.math('POWER', f.ramp(flame, 0.0, 0.4), FIRE['steep']), hot), parted)
    f.to(glow, colour.inputs[0])
    f.air(f.math('MULTIPLY', f.math('MULTIPLY', dens, f.math('ADD', 0.3, tongues)), FIRE['smoke']), (0.03, 0.026, 0.024), 0.35, colour.outputs[0],
          f.math('MULTIPLY', glow, FIRE['bright']))
    box.data.materials.clear()
    box.data.materials.append(f.mat)
    # The room's lamp over the table, behind and to the left (as every film of the table has it), and a cold light from the lens's side.
    for at, watts, size, colour_ in (((-1.75, 2.5, PLANE + 3.25), 900, 0.8, (1.0, 0.95, 0.88)), ((1.2, -3.0, PLANE + 2.4), 140, 1.2, (0.6, 0.72, 1.0))):
        o = kit.lamp(at, (0, 0, PLANE + 0.9), watts, size, colour_, name='room lamp')
