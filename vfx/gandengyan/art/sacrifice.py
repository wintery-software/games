"""献祭: a hooded figure at a stone altar lets two playing cards fall into the fire on it."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.05, bloom=0.08, saturation=1.0, vignette=0.62, look='AgX - High Contrast')
FIRE = (1.0, 0.32, 0.06)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(17)
    kit.world(0.01, (0.4, 0.4, 0.6))
    top = 1.0

    # The altar: one block of dark stone, a bowl of iron on it, and the fire.
    st = kit.Mat('altar')
    sp = st.at('Object', 0.9)
    chips = st.noise(st.at('Object', 2.0), 5, 8, 0.65)
    st.stuff(st.mix(1.0, st.scan('rock_boulder_cracked', 'diff', sp), (0.42, 0.40, 0.40), 'MULTIPLY'), st.math('MULTIPLY', st.scan('rock_boulder_cracked', 'rough', sp), 0.95),
             bump=st.math('ADD', st.scan('rock_boulder_cracked', 'disp', sp), st.math('MULTIPLY', chips, 0.4)), depth=0.02)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.15, top / 2))
    altar = bpy.context.object
    altar.scale = (1.5, 0.8, top)
    bev = altar.modifiers.new('bevel', 'BEVEL')
    bev.width, bev.segments = 0.02, 3
    altar.data.materials.append(st.mat)
    # a step under it
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.15, 0.06))
    step = bpy.context.object
    step.scale = (1.9, 1.2, 0.12)
    step.modifiers.new('bevel', 'BEVEL').width = 0.015
    step.data.materials.append(st.mat)
    # The bowl, turned on a lathe.
    iron = kit.Mat('iron')
    ip = iron.at('Object', 2.0)
    iron.stuff(iron.mix(1.0, iron.scan('rusty_metal_02', 'diff', ip), (0.35, 0.32, 0.3), 'MULTIPLY'), iron.scan('rusty_metal_02', 'rough', ip), 0.8, iron.scan('rusty_metal_02', 'disp', ip), 0.003)
    prof = [(0.0, 0.0), (0.12, 0.0), (0.14, 0.02), (0.30, 0.10), (0.42, 0.20), (0.44, 0.22), (0.42, 0.23), (0.40, 0.21), (0.28, 0.12), (0.0, 0.05)]
    k = 64
    verts, faces = [], []
    for j, (r, z) in enumerate(prof):
        for i in range(k):
            a = i / k * 2 * math.pi
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(k):
            faces.append((j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i))
    bowl = kit.mesh('bowl', verts, faces, iron.mat)
    bowl.location = (0, 0.15, top)
    kit.finer(bowl, 1)
    # Coals in it.
    coal = kit.Mat('coal')
    cp = coal.at()
    hot = coal.ramp(coal.crack(cp, 30), 0.0, 0.05, 1.0, 0.0)
    coal.stuff((0.02, 0.018, 0.016), 0.8, bump=coal.noise(cp, 40, 6), depth=0.004, emit=FIRE, strength=coal.math('MULTIPLY', hot, 18.0))
    for i in range(36):
        a, r = rng.uniform(0, 2 * math.pi), 0.3 * math.sqrt(rng.random())
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rng.uniform(0.03, 0.06), location=(r * math.cos(a), 0.15 + r * math.sin(a), top + 0.13 + rng.uniform(0, 0.04)))
        o = bpy.context.object
        o.scale = rng.uniform(0.7, 1.2, 3)
        o.data.materials.append(coal.mat)
    L.flame((0, 0.15, top + 0.12), (0.6, 0.6, 1.05), strength=30.0, density=1.0, seed=1)
    L.flame((0.04, 0.14, top + 0.12), (0.42, 0.42, 0.75), (1, 0.25, 0.03), (1, 0.75, 0.3), strength=45.0, seed=2, name='heart of the fire')
    L.unseen(kit.lamp((0, 0.15, top + 0.5), None, 70, 0.2, FIRE, 'POINT', name='fire', in_air=False))
    L.unseen(kit.lamp((0, -0.1, top + 0.35), None, 20, 0.15, (1, 0.45, 0.12), 'POINT', name='fire front', in_air=False))

    # The figure: robed and hooded in red so dark it is all but black, leaning over the fire, its hands over it.
    m = L.Person(L.MAN, skin='middleage_caucasian_male', clothes=(), hair=None)
    m.bend(forward=16)
    m.look(down=22)
    m.limb('L', (0.25, -0.75, -0.5), (0.05, -0.85, -0.15))
    m.limb('R', (-0.25, -0.75, -0.5), (-0.05, -0.85, -0.15))
    m.spread('L', 0.6), m.spread('R', 0.6)
    m.make('priest', at=(0, 0.85, 0.12), size=1.04, skip=('eyes', 'eyebrows', 'eyelashes'))
    L.robe(m, L.robe_mat('robe', (0.07, 0.008, 0.007), 0.5), deep=0.3)
    hands = [Vector(m.where('finger3-1.' + s)) for s in 'LR']
    print('hands', hands)

    # The two cards: let go of, falling into the fire, catching as they go.
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.4
    for i, (face, h, drop, tumble) in enumerate((('h1', hands[0], 0.06, (0.35, 0.25, 0.35)), ('s1', hands[1], 0.25, (-0.25, -0.2, -0.45)))):
        o = L.card(face, rng.uniform(-0.2, 0.2), 0.1, size=0.62, front=L.burning_print(face))
        o.data.materials[1] = L.burning_print('back')
        o.rotation_mode = 'XYZ'
        for fr in (0, 2):
            o.location = Vector((0.13 * (1 if i == 0 else -1), 0.02, top + 0.62 - drop * 0.8 - (fr - 1) * 0.03))
            o.rotation_euler = (math.pi / 2 - 0.45 + tumble[0] + (fr - 1) * 0.05, tumble[1], tumble[2] + (fr - 1) * 0.04)
            o.keyframe_insert('location', frame=fr), o.keyframe_insert('rotation_euler', frame=fr)
    sc.frame_set(1)

    # Candles either side, the hall, its smoke, sparks going up.
    flame_m = L.glow('candle flame', (1.0, 0.62, 0.25), 40.0)
    for x in (-1.15, 1.15):
        got = L.model('brass_candleholders')
        tops = [o for o in got if o.parent is None]
        tree = lambda o: [o] + [c for k in o.children for c in tree(k)]

        def height(o):
            zs = [(w.matrix_world @ Vector(c)).z for w in tree(o) if w.type == 'MESH' for c in w.bound_box]
            return (max(zs) - min(zs)) if zs else 0
        tall = max(tops, key=height)
        for o in tops:
            if o is not tall:
                for k in tree(o):
                    bpy.data.objects.remove(k)
        zs = [(w.matrix_world @ Vector(c)) for w in tree(tall) if w.type == 'MESH' for c in w.bound_box]
        lo = Vector((sum(v.x for v in zs) / len(zs), sum(v.y for v in zs) / len(zs), min(v.z for v in zs)))
        hz = max(v.z for v in zs) - lo.z
        tall.matrix_world = Matrix.Translation((x, 0.0, top)) @ Matrix.Translation(-lo) @ tall.matrix_world
        print('candles', hz)
        # The flames: one on each of its candles' tops.
        for w in tree(tall):
            if w.type != 'MESH':
                continue
            co = np.array([w.matrix_world @ v.co for v in w.data.vertices])
            if not len(co):
                continue
            # (The candles' tops: the highest points in their own little places.)
            cells = {}
            for v in co:
                key = (round(v[0] / 0.03), round(v[1] / 0.03))
                if key not in cells or v[2] > cells[key][2]:
                    cells[key] = v
            peaks = [v for k2, v in cells.items() if all(v[2] >= cells.get((k2[0] + a, k2[1] + b), v)[2] for a in (-1, 0, 1) for b in (-1, 0, 1))]
            peaks = [v for v in peaks if v[2] > co[:, 2].max() - 0.25]
            for tip in peaks:
                bpy.ops.mesh.primitive_uv_sphere_add(radius=0.008, location=(tip[0], tip[1], tip[2] + 0.018))
                fo = bpy.context.object
                fo.scale = (1, 1, 2.4)
                fo.data.materials.append(flame_m)
        L.unseen(kit.lamp((x, 0.0, top + hz + 0.03), None, 10, 0.03, (1, 0.6, 0.25), 'POINT', name='candle'))
    wall = kit.Mat('wall')
    wp = wall.at('Object', 0.9)
    wall.stuff(wall.mix(1.0, wall.scan('castle_brick_07', 'diff', wp), (0.18, 0.17, 0.17), 'MULTIPLY'), 0.9, bump=wall.scan('castle_brick_07', 'disp', wp), depth=0.03)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 4.2, 3), rotation=(math.pi / 2, 0, 0))
    w = bpy.context.object
    w.scale = (12, 7, 1)
    w.data.materials.append(wall.mat)
    fl = kit.Mat('floor')
    fp = fl.at('Object', 0.5)
    fl.stuff(fl.mix(1.0, fl.scan('slate_floor', 'diff', fp), (0.35, 0.34, 0.34), 'MULTIPLY'), fl.math('MULTIPLY', fl.scan('slate_floor', 'rough', fp), 0.8), bump=fl.scan('slate_floor', 'disp', fp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(fl.mat)
    L.haze((0, 1.0, 2.5), (10, 5, 5), 0.006, (0.8, 0.75, 0.7), 0.5, 0.03, 1.0)
    L.specks(180, (-0.6, -0.3, top + 0.3), (0.6, 0.6, 3.0), (1, 0.4, 0.08), 70, seed=7)
    L.unseen(kit.lamp((-2.5, 2.4, 3.2), (0, 0.8, 1.6), 140, 0.8, (0.45, 0.55, 0.9), name='cold behind', in_air=False))
    L.unseen(kit.lamp((2.4, 2.6, 2.8), (0, 0.8, 1.6), 110, 0.8, (0.45, 0.55, 0.9), name='cold behind 2', in_air=False))
    # (the figure's edge, from behind and above: its hood and shoulders drawn out of the dark)
    L.unseen(kit.lamp((0.2, 2.3, 2.9), (0, 0.85, 1.6), 260, 0.6, (0.5, 0.6, 1.0), name='rim', in_air=False))
    kit.camera((0.3, -2.6, 1.78), (0.0, 0.5, 1.42), lens=33, fstop=2.4, focus=(0, 0.4, 1.5))
