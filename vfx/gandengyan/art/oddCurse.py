"""奇数诅咒: the odd numbers burn in the air over an empty shroud fallen in a heap on the mud, and out of the ground before it a
chain comes up and winds round a card, dragging it under."""
import math, os

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
# The curse's colour, as a light.
CURSE = (0.42, 1.0, 0.06)
ODD = ('3', '7', '9', 'A', 'K')

def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(14)
    kit.world(0.035, hdri='kloppenheim_02', turn=2.0)

    # The ground: black mud, cracked and wet, heaved up where the chain comes out.
    stands = [((-0.02, 0.26, 0.0),)]
    n = 700
    x, y = np.meshgrid(np.linspace(-2.6, 2.6, n), np.linspace(-1.5, 5.0, n))
    pts = np.stack([x, y, np.zeros_like(x)], -1).reshape(-1, 3)
    z = 0.10 * (kit.fbm(pts * 1.3, 3, 5) - 0.5) + 0.05 * (kit.fbm(pts * 7, 9, 5) - 0.5)
    for at, *_ in stands:
        d = np.hypot(pts[:, 0] - at[0], pts[:, 1] - at[1])
        lump = kit.fbm(pts * 16 + at[0], 4, 4)
        z += 0.085 * np.exp(-(((d - 0.095) / 0.075) ** 2)) * (0.35 + 1.3 * lump) - 0.05 * np.exp(-((d / 0.06) ** 2))
    pts[:, 2] = z
    i = np.arange(n * n).reshape(n, n)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    g = kit.Mat('ground')
    gp = g.at('Object', 0.9)
    disp = g.mix(0.5, g.scan('mud_cracked_dry_03', 'disp', gp), g.scan('brown_mud_03', 'disp', gp))
    wet = g.ramp(g.noise(g.at(), 2.6, 6), 0.46, 0.60)
    g.stuff(g.mix(1.0, g.scan('brown_mud_03', 'diff', gp), (0.22, 0.18, 0.15), 'MULTIPLY'), g.mix(wet, (0.62,) * 3, (0.10,) * 3), bump=disp, depth=0.03, Specular_IOR_Level=0.6)
    g.raised(disp, 0.045, 0.5)
    kit.finer(kit.mesh('ground', pts, faces, g.mat), 1, True)

    # The figure: a body under a wet black shroud, let fall over it and settled (Blender's cloth).
    def fallen():
        b = kit.Body({'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-averagemuscle-minweight': 1.0})
        for side, s in (('L', 1), ('R', -1)):
            b.turn('upperarm01.' + side, (0, 1, 0), 34 * s)
        b.turn('neck01', (1, 0, 0), 16)
        b.turn('head', (1, 0, 0), 16)
        under = b.part('under', ['body'])
        # (Closed: no inside of a mouth for the cloth to be caught in.)
        whole = under.modifiers.new('whole', 'REMESH')
        whole.mode, whole.voxel_size = 'VOXEL', 0.012
        kit.applied(under)
        co, no = kit.points(under)
        kit.put(under, co + no * 0.006)
        top = kit.points(under)[0][:, 2].max()
        print('top', top)
        under.modifiers.new('hit', 'COLLISION')
        under.collision.thickness_outer, under.collision.cloth_friction = 0.012, 18
        k = 210
        cx, cy = np.meshgrid(np.linspace(-1.75, 1.75, k), np.linspace(-1.75, 1.75, k))
        round_ = np.hypot(cx, cy) < 1.74
        cv = np.stack([cx, cy + 0.02, np.full_like(cx, top + 0.03) + 0.004 * np.sin(cx * 9) * np.cos(cy * 7)], -1).reshape(-1, 3)
        ci = np.arange(k * k).reshape(k, k)
        cf = np.stack([ci[:-1, :-1], ci[:-1, 1:], ci[1:, 1:], ci[1:, :-1]], -1).reshape(-1, 4)
        cf = cf[round_.ravel()[cf].all(1)]
        used = np.unique(cf)
        new = np.zeros(k * k, int)
        new[used] = np.arange(len(used))
        shroud = kit.mesh('shroud', cv[used], new[cf])
        cl = shroud.modifiers.new('cloth', 'CLOTH')
        cl.settings.quality, cl.settings.mass, cl.settings.air_damping = 12, 0.22, 2.5
        cl.settings.tension_stiffness = cl.settings.compression_stiffness = 18
        cl.settings.shear_stiffness, cl.settings.bending_stiffness = 6, 0.12
        cl.collision_settings.collision_quality, cl.collision_settings.use_self_collision, cl.collision_settings.distance_min, cl.collision_settings.self_distance_min = 6, True, 0.010, 0.006
        cl.point_cache.frame_end = 110
        bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0.0))
        floor = bpy.context.object
        floor.modifiers.new('hit', 'COLLISION')
        sc = bpy.context.scene
        sc.frame_end = 110
        for f in range(1, 111):
            sc.frame_set(f)
        shroud = kit.applied(shroud)
        for o in (under, floor):
            bpy.data.objects.remove(o)
        return shroud
    shroud = kit.mesh('shroud', *kit.kept('oddCurse-shroud-3', fallen))
    # (Nobody in it now: let down flat into a heap on the mud where it stood.)
    co, _ = kit.points(shroud)
    co = co * [0.8, 0.8, 1.0]
    co[:, 2] = 0.012 + co[:, 2] * 0.035 + 0.035 * kit.fbm(co * [3, 3, 0] + 2, 6, 4)
    kit.put(shroud, co)
    kit.finer(shroud, 2)
    shroud.location, shroud.rotation_euler = (0.3, 0.95, 0.0), (0, 0, 0.6)
    c = kit.Mat('shroud')
    here = c.new('ShaderNodeNewGeometry').outputs['Position']
    tear = c.noise(c.at(), 26, 7, 0.6)
    threads = c.scan('rough_linen', 'disp', c.at('Object', 5.0))
    cloth = c.mix(c.ramp(tear, 0.4, 0.65), (0.010, 0.010, 0.011), (0.050, 0.046, 0.042))
    b = c.stuff(cloth, c.ramp(tear, 0.3, 0.7, 0.35, 0.72), bump=c.mix(0.5, threads, tear), depth=0.006, Sheen_Weight=0.35, Sheen_Roughness=0.4)
    rot = c.noise(c.at('Object', (1, 1, 0.22)), 17, 7, 0.62)
    c.to(c.ramp(rot, 0.70, 0.685), b.inputs['Alpha'])
    shroud.data.materials.append(c.mat)
    th = shroud.modifiers.new('thick', 'SOLIDIFY')
    th.thickness = 0.004

    # Out of the mud before it a chain comes up and winds round a card, dragging it under.
    import lib_curses as LC
    fe = LC.iron(kit, rust=0.7)
    card_at = np.array([-0.08, 0.02, 0.035])
    path = [(-0.02, 0.26, -0.3), (-0.02, 0.26, 0.08), (-0.04, 0.14, 0.10), card_at + [0.03, 0.02, 0.012], card_at + [0.0, -0.06, 0.012], card_at + [-0.05, -0.02, -0.004]]
    pts = []
    for k in range(len(path) - 1):
        for u in np.linspace(0, 1, 12, endpoint=False):
            pts.append(np.array(path[k]) * (1 - u) + np.array(path[k + 1]) * u)
    pts.append(np.array(path[-1]))
    LC.chain(kit, pts, fe, 0.065, 0.042, 0.0075, seed=4)
    card = LC.card(kit, 's7', size=(0.063 * 3.2, 0.088 * 3.2))
    card.matrix_world = Matrix.Translation(Vector(card_at)) @ Matrix.Rotation(-0.5, 4, 'Z') @ Matrix.Rotation(0.12, 4, 'X')

    # The numbers: iron, red hot and more, burning away.
    fire = kit.Mat('number')
    fp = fire.at()
    coal = fire.noise(fp, 16, 9, 0.65, 0.4)
    heat = fire.ramp(coal, 0.42, 0.66)
    fire.stuff((0.012, 0.012, 0.008), 0.7, bump=coal, depth=0.02, emit=fire.mix(fire.ramp(heat, 0.2, 1.0), (0.10, 0.80, 0.0), (0.46, 1.0, 0.05)), strength=fire.math('ADD', 0.22, fire.math('MULTIPLY', fire.math('POWER', heat, 1.6), 8.0)))
    font = None
    # (Liberation Serif, SIL Open Font License: kit.ASSETS/fonts.)
    for path in (os.path.join(kit.ASSETS, 'fonts', 'LiberationSerif-Bold.ttf'),):
        if os.path.exists(path):
            font = bpy.data.fonts.load(path)
            break
    spots = [(-0.82, 0.62, 0.98, 0.60), (-0.62, 0.80, 1.58, 0.56), (0.0, 1.0, 2.02, 0.62), (0.64, 0.80, 1.56, 0.56), (0.84, 0.62, 0.96, 0.60)]
    flames = []
    for ch, (nx, ny, nz, size) in zip(ODD, spots):
        cu = bpy.data.curves.new(ch, 'FONT')
        cu.body, cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.align_x, cu.align_y = ch, size, 0.018, 0.006, 3, 'CENTER', 'CENTER'
        if font:
            cu.font = font
        o = bpy.data.objects.new(ch, cu)
        bpy.context.scene.collection.objects.link(o)
        o.location, o.rotation_euler = (nx, ny, nz), (math.pi / 2 - 0.05, rng.uniform(-0.12, 0.12), -nx * 0.35 + rng.uniform(-0.1, 0.1))
        cu.materials.append(fire.mat)
        flames.append((nx, ny, nz, size))
        kit.lamp((nx, ny - 0.16, nz), None, 4.0, 0.10, CURSE, 'POINT', name='number ' + ch)
    # (What burns off them, going up.)
    for nx, ny, nz, size in flames:
        bpy.ops.mesh.primitive_cube_add(size=1, location=(nx, ny, nz + 0.10))
        a = bpy.context.object
        a.name, a.scale = 'flame', (size * 1.25, 0.26, size * 1.9)
        q = kit.Mat('flame')
        op = q.new('ShaderNodeTexCoord').outputs['Object']
        wp = q.new('ShaderNodeNewGeometry').outputs['Position']
        sh = q.new('ShaderNodeMapping')
        q.to(wp, sh.inputs[0])
        sh.inputs['Scale'].default_value = (1, 1, 0.36)
        sep = q.new('ShaderNodeSeparateXYZ')
        q.to(op, sep.inputs[0])
        out = q.math('SQRT', q.math('ADD', q.math('POWER', q.math('MULTIPLY', sep.outputs[0], 2.0), 2), q.math('POWER', q.math('MULTIPLY', sep.outputs[1], 2.0), 2)))
        up = q.ramp(sep.outputs[2], -0.32, 0.5, 0.0, 1.0, 'LINEAR')
        shape = q.math('SUBTRACT', q.ramp(out, 1.0, 0.1, 0.0, 0.62), q.math('MULTIPLY', up, 0.46))
        body = q.math('MULTIPLY', q.ramp(q.math('ADD', q.noise(sh.outputs[0], 15, 8, 0.6, 1.4), shape), 0.80, 1.08), q.ramp(sep.outputs[2], -0.46, -0.28))
        q.air(q.math('MULTIPLY', body, 0.6), (0.05, 0.06, 0.04), 0.2, q.mix(body, (0.08, 0.75, 0.0), (0.42, 1.0, 0.06)), q.math('MULTIPLY', q.math('POWER', body, 1.4), 7.0))
        a.data.materials.append(q.mat)

    # The mist along the ground, and higher and thinner.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.9, 1.5))
    air = bpy.context.object
    air.name, air.scale = 'mist', (5.2, 6.4, 3.1)
    v = kit.Mat('mist')
    vp = v.new('ShaderNodeNewGeometry').outputs['Position']
    sp = v.new('ShaderNodeSeparateXYZ')
    v.to(vp, sp.inputs[0])
    low = v.ramp(sp.outputs[2], 0.75, 0.0)
    curl = v.ramp(v.noise(vp, 1.7, 9, 0.6, 0.9), 0.42, 0.72)
    v.air(v.math('ADD', 0.012, v.math('ADD', v.math('MULTIPLY', v.math('MULTIPLY', low, curl), 0.75), v.math('MULTIPLY', curl, 0.055))), (0.72, 0.80, 0.78), 0.5)
    air.data.materials.append(v.mat)

    # Ash, some of it alight.
    e = kit.Mat('ash')
    e.stuff((0.02, 0.02, 0.02), 1.0, emit=(0.40, 1.0, 0.05), strength=e.math('MULTIPLY', e.math('POWER', e.new('ShaderNodeObjectInfo').outputs['Random'], 3), 60.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(e.mat)
    one.hide_render = True
    for i in range(220):
        o = bpy.data.objects.new('ash', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = (rng.uniform(-1.2, 1.2), rng.uniform(-0.7, 1.8), rng.uniform(0.2, 2.7))
        s = 0.0013 + 0.004 * rng.random() ** 4
        o.scale = (s, s * 0.4, s * rng.uniform(1, 3))
        o.rotation_euler = rng.normal(0, 1, 3)

    # A cold moon behind it through the mist; a little of it round the front, on the card.
    kit.lamp((0.4, 5.0, 3.4), (0, 0.6, 0.9), 620, 0.8, (0.45, 0.68, 1.0), name='moon')
    kit.lamp((-2.0, -1.6, 1.7), (0, -0.1, 0.6), 110, 0.7, (0.58, 0.74, 1.0), name='front', in_air=False)
    kit.lamp((1.4, 0.3, 0.9), (0.1, -0.4, 0.25), 22, 0.4, CURSE, name='side', in_air=False)
    kit.camera((0.1, -1.4, 0.75), (0.0, 0.5, 0.62), lens=28, fstop=2.2, focus=tuple(card_at))
