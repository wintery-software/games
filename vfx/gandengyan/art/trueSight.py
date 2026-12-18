"""核磁共振: a great eye opens in the night sky, and its light finds the trap hidden in the road."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.08, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
GOLD = (1.0, 0.70, 0.30)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(61)
    kit.world(0.03, (0.25, 0.32, 0.55))
    E = Vector((0, 92, 22))
    RE = 14.0
    k = RE / 11.0
    trap = Vector((1.75, 1.0, 0.0))
    TURN = 0.45

    # The eye: a ball as big as a house, its iris gold and alight, its pupil black, wet over it.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=RE, location=E)
    eye = bpy.context.object
    eye.data.polygons.foreach_set('use_smooth', np.ones(len(eye.data.polygons), bool))
    look = (trap - E).normalized()
    eye.rotation_mode = 'QUATERNION'
    eye.rotation_quaternion = (-look).to_track_quat('Y', 'Z')
    m = kit.Mat('eye')
    op = m.new('ShaderNodeTexCoord').outputs['Object']
    sep = m.new('ShaderNodeSeparateXYZ')
    m.to(op, sep.inputs[0])
    x, y, z = sep.outputs
    r = m.math('DIVIDE', m.math('SQRT', m.math('ADD', m.math('MULTIPLY', x, x), m.math('MULTIPLY', z, z))), RE)
    front = m.ramp(y, 0.0, -RE * 0.5)
    ang = m.math('ARCTAN2', z, x)
    fibre = m.noise(m.new('ShaderNodeCombineXYZ').outputs[0], 1, 1)
    cx = m.new('ShaderNodeCombineXYZ')
    m.to(m.math('MULTIPLY', ang, 6.0), cx.inputs[0]), m.to(m.math('MULTIPLY', r, 3.0), cx.inputs[1])
    fibre = m.noise(cx.outputs[0], 3.0, 8, 0.65)
    iris = m.math('MULTIPLY', m.ramp(r, 0.47, 0.44), front)
    pupil = m.math('MULTIPLY', m.ramp(r, 0.19, 0.17), front)
    ring = m.math('MULTIPLY', m.ramp(r, 0.40, 0.46), iris)
    glow = m.math('MULTIPLY', m.math('SUBTRACT', iris, pupil), m.math('ADD', m.math('MULTIPLY', fibre, 1.4), m.math('MULTIPLY', m.ramp(r, 0.2, 0.38), 0.5)))
    glow = m.math('MULTIPLY', glow, m.math('SUBTRACT', 1.0, m.math('MULTIPLY', ring, 0.8)))
    sclera = m.mix(m.ramp(m.noise(op, 0.5, 6, 0.6, 0.5), 0.5, 0.7), (0.55, 0.50, 0.48), (0.45, 0.12, 0.10))
    colour = m.mix(iris, sclera, (0.05, 0.03, 0.01))
    colour = m.mix(pupil, colour, (0.0, 0.0, 0.0))
    m.stuff(colour, 0.35, emit=m.mix(m.ramp(fibre, 0.3, 0.8), (1.0, 0.45, 0.08), (1.0, 0.85, 0.45)), strength=m.math('MULTIPLY', glow, 4.5), Coat_Weight=1.0, Coat_Roughness=0.03)
    eye.data.materials.append(m.mat)
    # Its lids: the cloud, parted round it in the shape of an eye.
    # (parted round where it looks out, its iris, not round its middle; and no shadow of it on its own look)
    iris_at = E + look * RE
    lids = L.box('lids', (iris_at.x, E.y - RE * 1.1, iris_at.z), (150 * k, 14 * k, 60 * k))
    lids.visible_shadow = False
    c = kit.Mat('lids')
    cp = c.new('ShaderNodeTexCoord').outputs['Object']
    cs = c.new('ShaderNodeSeparateXYZ')
    c.to(cp, cs.inputs[0])
    lx = c.math('ABSOLUTE', c.math('MULTIPLY', cs.outputs[0], 150 * k / (RE * 1.05)))
    lz = c.math('ABSOLUTE', c.math('MULTIPLY', cs.outputs[2], 60 * k / (RE * 0.6)))
    almond = c.math('SUBTRACT', lz, c.math('SUBTRACT', 1.0, c.math('POWER', lx, 2)))
    billow = c.noise(c.at('Object', (1, 0.3, 0.5)), 6.0, 12, 0.62, 0.6)
    open_ = c.ramp(c.math('ADD', almond, c.math('MULTIPLY', c.math('SUBTRACT', billow, 0.5), 0.35)), -0.05, 0.25)
    dens = c.math('MULTIPLY', open_, c.ramp(billow, 0.30, 0.55))
    c.air(c.math('MULTIPLY', dens, 1.6), (0.30, 0.32, 0.40), 0.35)
    lids.data.materials.append(c.mat)
    sky = L.box('sky', (0, 140, 50), (500, 40, 110))
    s = kit.Mat('sky')
    s.air(s.math('MULTIPLY', s.ramp(s.noise(s.at('Object', (1, 0.3, 0.6)), 5.0, 12, 0.6, 0.5), 0.45, 0.62), 0.25), (0.22, 0.25, 0.34), 0.35)
    sky.data.materials.append(s.mat)

    # The light of the storm round it, on its white and on the cloud of its lids (not on the air between).
    for dz in (-0.9, 0.9):
        L.unseen(kit.lamp(tuple(E + Vector((dz * RE, -RE * 2.4, dz * RE * 0.6))), tuple(E), 2.2e4, RE, (0.75, 0.8, 1.0), name='storm light', in_air=False))

    # Its look: a beam down onto the road, where it finds the trap.
    spot = bpy.data.lights.new('look', 'SPOT')
    spot.energy, spot.color, spot.spot_size, spot.spot_blend, spot.shadow_soft_size = 4e6, GOLD, math.radians(2.8), 0.6, 2.0
    so = bpy.data.objects.new('look', spot)
    bpy.context.scene.collection.objects.link(so)
    so.location = E + look * (RE + 1)
    so.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    L.haze((0, 60, 22), (120, 160, 46), 0.0006, (0.85, 0.8, 0.7), 0.7)

    # The road, straight away into the dark, and the land either side.
    rd = kit.Mat('road')
    rp = rd.at('Object', 0.3)
    sepr = rd.new('ShaderNodeSeparateXYZ')
    rd.to(rd.at('Object'), sepr.inputs[0])
    dash = rd.math('MULTIPLY', rd.ramp(rd.math('ABSOLUTE', sepr.outputs[0]), 0.09, 0.06), rd.ramp(rd.math('SINE', rd.math('MULTIPLY', sepr.outputs[1], 0.9)), -0.1, 0.1))
    edge = rd.ramp(rd.math('ABSOLUTE', rd.math('SUBTRACT', rd.math('ABSOLUTE', sepr.outputs[0]), 3.4)), 0.08, 0.05)
    paint = rd.math('MULTIPLY', rd.math('MAXIMUM', dash, edge), rd.ramp(rd.noise(rp, 30, 4), 0.25, 0.4))
    base = rd.mix(1.0, rd.scan('asphalt_02', 'diff', rp), (0.45, 0.45, 0.47), 'MULTIPLY')
    rd.stuff(rd.mix(paint, base, (0.75, 0.72, 0.62)), rd.mix(paint, rd.scan('asphalt_02', 'rough', rp), (0.5, 0.5, 0.5)), bump=rd.scan('asphalt_02', 'disp', rp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 120, 0.01))
    road = bpy.context.object
    # (its size put into the mesh, so the asphalt and its lines are in metres)
    road.data.transform(Matrix.Diagonal((7.4, 260, 1, 1)))
    road.data.materials.append(rd.mat)
    n = 260
    gx, gy = np.meshgrid(np.linspace(-160, 160, n), np.linspace(-10, 320, n))
    pts = np.stack([gx, gy, np.zeros_like(gx)], -1).reshape(-1, 3)
    far = np.clip((np.abs(pts[:, 0]) - 6) / 30, 0, 1) * np.clip((pts[:, 1] - 40) / 120, 0, 1)
    pts[:, 2] = -0.02 + 0.3 * (kit.fbm(pts * 0.15, 3, 4) - 0.5) * np.clip(np.abs(pts[:, 0]) - 4.5, 0, 1) + far * 14 * kit.fbm(pts * 0.012, 5, 5) ** 1.5
    i = np.arange(n * n).reshape(n, n)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    land = kit.Mat('land')
    lp = land.at('Object', 0.25)
    land.stuff(land.mix(1.0, land.scan('rocks_ground_05', 'diff', lp), (0.3, 0.3, 0.28), 'MULTIPLY'), 0.9, bump=land.scan('rocks_ground_05', 'disp', lp), depth=0.05)
    kit.mesh('land', pts, faces, land.mat)

    # The trap: a great steel jaw-trap set open in the road, the leaves that hid it blown off; and round it the mark the light
    # leaves, as it shows it. (Built at a real trap's size, then made larger, S times.)
    import lib_curses as LC
    S, R = 3.3, 0.105
    steel = LC.iron(kit, 0.25, 18.0, 'trap steel', dark=0.55, bare=(0.05, 0.20), shine=(0.22, 0.45))
    before = set(bpy.data.objects)

    def jaw(side, teeth=8, depth=0.028, gap=0.004, band=0.020, thick=0.0065, shift=0.0):
        """One jaw: an arch of flat steel, its teeth along one edge (lib: deathTrap's)."""
        n = teeth * 2
        s_ = np.linspace(0, 1, n * 6 + 1)
        tri = np.clip(1 - np.abs(((s_ * teeth + shift) % 1) * 2 - 1), 0, 1) ** 0.9
        a_ = math.pi * (0.03 + 0.94 * s_)
        cx, cz = np.cos(a_), np.sin(a_)
        y_tooth = side * (gap - depth * tri + depth * 0.5)
        y_back = side * (gap + depth * 0.5 + band)
        rings = []
        for q in range(len(s_)):
            ri, ro = R - thick / 2, R + thick / 2
            rings += [(ri * cx[q], y_tooth[q], ri * cz[q]), (ro * cx[q], y_tooth[q], ro * cz[q]), (ro * cx[q], y_back, ro * cz[q]), (ri * cx[q], y_back, ri * cz[q])]
        fs = []
        for q in range(len(s_) - 1):
            for j in range(4):
                a0, a1 = q * 4 + j, q * 4 + (j + 1) % 4
                fs.append((a0, a1, a1 + 4, a0 + 4) if side > 0 else (a0, a0 + 4, a1 + 4, a1))
        last = (len(s_) - 1) * 4
        fs += [(0, 1, 2, 3)[::side], (last, last + 1, last + 2, last + 3)[::-side]]
        o = kit.mesh('jaw', rings, fs, steel, smooth=False)
        bv = o.modifiers.new('edge', 'BEVEL')
        bv.width, bv.segments, bv.limit_method = 0.0006, 2, 'ANGLE'
        return o
    # (Set: each jaw laid down flat, out to its side, its teeth up; the two a ring round the pan.)
    lift = 0.004 + 0.028 * 0.5 + 0.020
    for side, shift in ((1, 0.0), (-1, 0.5)):
        o = jaw(side, shift=shift)
        o.rotation_euler = (-math.pi / 2 * side, 0, 0)
        o.location = (0, 0, lift)
    # The base: a bar under the jaws, posts at its ends for their hinges, the pan in the middle, the dog over one jaw to hold it.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.004))
    bar = bpy.context.object
    bar.scale = (2 * R + 0.05, 0.018, 0.008)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.036, depth=0.005, location=(0, 0, 0.026))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.006, depth=0.024, location=(0, 0, 0.014))
    for sx in (-1, 1):
        x = sx * (R + 0.006)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, 0.022))
        bpy.context.object.scale = (0.010, 0.016, 0.044)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.0055, depth=0.03, location=(x, 0, lift), rotation=(math.pi / 2, 0, 0))
        # (the leaf spring, pressed down flat: out, round and back, its eye over the jaws' ends)
        path = [(x, 0, 0.040), (x + sx * 0.06, 0, 0.026), (x + sx * 0.16, 0, 0.020), (x + sx * 0.23, 0, 0.022), (x + sx * 0.25, 0, 0.014), (x + sx * 0.23, 0, 0.006), (x + sx * 0.16, 0, 0.006), (x + sx * 0.06, 0, 0.007)]
        kit.horn('spring', path, lambda u: 0.0085, steel, rings=160, sides=16, ridge=0, waves=1, flat=0.28)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.016, minor_radius=0.004, location=(x, 0, 0.028), rotation=(0, math.pi / 2, 0))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, R * 0.62, 0.050))
    dog = bpy.context.object
    dog.scale, dog.rotation_euler = (0.010, R * 0.95, 0.004), (math.radians(-10), 0, 0)
    for o in set(bpy.data.objects) - before:
        if o.type == 'MESH' and not o.data.materials:
            o.data.materials.append(steel)
    # Its chain, off to the side to a stake in the verge.
    links = LC.link_mesh(kit, 0.022, 0.014, 0.0026, steel)
    LC.chain(kit, [(-R - 0.03, 0.0, 0.008), (-R - 0.10, 0.06, 0.005), (-R - 0.20, 0.16, 0.005), (-R - 0.24, 0.34, 0.006), (-R - 0.30, 0.48, 0.006)], steel, data=links, seed=4)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.022, minor_radius=0.004, location=(-R - 0.31, 0.50, 0.004))
    bpy.context.object.data.materials.append(steel)
    root = bpy.data.objects.new('trap', None)
    bpy.context.scene.collection.objects.link(root)
    for o in set(bpy.data.objects) - before - {root}:
        if o.parent is None and not o.hide_render:
            o.parent = root
    root.location, root.rotation_euler, root.scale = trap, (0, 0, TURN), (S, S, S)
    # The leaves that hid it, blown off round it; a few still on it.
    leaf = kit.Mat('leaf')
    lpos = leaf.at('Object', 30)
    leaf.stuff(leaf.mix(leaf.ramp(leaf.noise(lpos, 1, 4), 0.35, 0.65), (0.17, 0.08, 0.03), (0.30, 0.18, 0.06)), 0.65, bump=leaf.noise(lpos, 3, 4), depth=0.001, Subsurface_Weight=0.15)
    # (a leaf: pointed at both ends, a crease down it, curled)
    t_ = np.linspace(0, 1, 13)
    ring_ = [(u - 0.5, 0.42 * math.sin(math.pi * u) ** 0.8) for u in t_] + [(u - 0.5, -0.42 * math.sin(math.pi * u) ** 0.8) for u in t_[-2:0:-1]]
    lv = [(0.0, 0.0, 0.0)] + [(x, y, 0.35 * y * y + 0.08 * x * x) for x, y in ring_]
    lf = [(0, 1 + i, 1 + (i + 1) % len(ring_)) for i in range(len(ring_))]
    one = kit.mesh('leaf', lv, lf, leaf.mat)
    one.hide_render = True
    leaf_data = one.data
    for i in range(90):
        a, r = rng.uniform(0, 2 * math.pi), (rng.uniform(0.95, 2.6) if i > 8 else rng.uniform(0.1, 0.7))
        o = bpy.data.objects.new('leaf', leaf_data)
        bpy.context.scene.collection.objects.link(o)
        o.location = (trap.x + r * math.cos(a), trap.y + r * math.sin(a), 0.015 + (rng.random() < 0.15) * rng.uniform(0.1, 0.8))
        o.scale = (rng.uniform(0.06, 0.10),) * 3
        o.rotation_euler = (rng.normal(0, 0.3), rng.normal(0, 0.3), rng.uniform(0, 2 * math.pi))
    mark = kit.Mat('mark')
    mp = mark.new('ShaderNodeTexCoord').outputs['Object']
    ms = mark.new('ShaderNodeSeparateXYZ')
    mark.to(mp, ms.inputs[0])
    mr = mark.math('SQRT', mark.math('ADD', mark.math('MULTIPLY', ms.outputs[0], ms.outputs[0]), mark.math('MULTIPLY', ms.outputs[1], ms.outputs[1])))
    band = mark.math('ADD', mark.math('MULTIPLY', mark.ramp(mr, 0.92, 0.96), mark.ramp(mr, 1.0, 0.96)), mark.math('MULTIPLY', mark.ramp(mr, 0.80, 0.82), mark.ramp(mr, 0.84, 0.82)))
    ticks = mark.math('MULTIPLY', mark.ramp(mark.math('SINE', mark.math('MULTIPLY', mark.math('ARCTAN2', ms.outputs[1], ms.outputs[0]), 36.0)), 0.6, 0.9), mark.math('MULTIPLY', mark.ramp(mr, 0.84, 0.86), mark.ramp(mr, 0.92, 0.90)))
    lit = mark.math('ADD', band, ticks)
    b = mark.stuff((0, 0, 0), 1, emit=GOLD, strength=mark.math('MULTIPLY', lit, 6.0))
    mark.to(mark.math('MINIMUM', lit, 1.0), b.inputs['Alpha'])
    bpy.ops.mesh.primitive_plane_add(size=2, location=(trap.x, trap.y, 0.018))
    ring = bpy.context.object
    ring.scale = (1.25, 1.25, 1)
    ring.data.materials.append(mark.mat)
    L.unseen(kit.lamp(tuple(trap + Vector((0, 0, 0.6))), None, 40, 0.3, GOLD, 'POINT', name='mark'))
    L.specks(160, (trap.x - 3, trap.y + 4, 0.3), (trap.x + 3, trap.y + 30, 7), GOLD, 30, size=(0.01, 0.03), seed=4)

    L.unseen(kit.lamp((-20, 60, 25), (0, 10, 0), 9000, 10, (0.45, 0.55, 0.85), name='moon', in_air=False))
    # (the storm's own dim light on the cloud round the eye, from far off over our shoulder)
    L.unseen(kit.lamp((-60, -30, 70), tuple(E), 3.0e5, 20, (0.5, 0.58, 0.85), name='sky light'))
    # (the cold of the night on the steel's near side, the eye's light being behind it)
    L.unseen(kit.lamp((0.6, -1.2, 1.8), tuple(trap), 70, 1.5, (0.55, 0.65, 1.0), name='fill', in_air=False))
    cam = Vector((1.55, -0.5, 0.78))
    kit.camera(tuple(cam), tuple(cam + Vector((0.0, 1, math.tan(math.radians(-12))))), lens=22, fstop=5.6, focus=trap)
