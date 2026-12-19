"""致命狙击: through a rifle's scope, at night in the rain: one card stood up on the low wall of a roof across the street, the
city's glow behind it, the crosshair on it, and the red dot of the laser already on it."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=0.95, vignette=0.3, look='AgX - High Contrast')
RED = (1.0, 0.02, 0.01)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(8)
    kit.world(0.02, hdri='cobblestone_street_night', turn=2.2)

    # The single played: one card stood up on the roof's low wall, wedged against a chip of concrete, the city behind it.
    c = L.card(kit, 's1')
    c.matrix_world = Matrix.Translation((0.0, 1.52, 0.9 + 0.0435)) @ Matrix.Rotation(math.radians(82), 4, 'X') @ Matrix.Translation((0, 0, 0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=(0.01, 1.565, 0.915))
    chip = bpy.context.object
    chip.scale = (0.045, 0.03, 0.022)
    head = Vector((0.0, 1.515, 0.9 + 0.046))

    # The roof he stands on: wet concrete, a low wall behind him, the city beyond.
    con = kit.scanned('roof', 'concrete_floor_damaged_01', 0.8, dark=0.4, depth=0.006, rough=0.35)
    L.grid(kit, 'roof', (-8, 8), (-6, 3.0), 60, lambda p: 0 * p[:, 0], con, finer=0)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.6, 0.45))
    wall = bpy.context.object
    wall.scale = (16, 0.3, 0.9)
    wall.data.materials.append(con)
    chip.data.materials.append(con)
    # (Lights of the city far off behind, out of focus.)
    lit = kit.Mat('windows')
    lit.stuff((0, 0, 0), 1.0, emit=lit.mix(lit.new('ShaderNodeObjectInfo').outputs['Random'], (1.0, 0.62, 0.3), (0.55, 0.7, 1.0)), strength=lit.math('MULTIPLY', lit.new('ShaderNodeObjectInfo').outputs['Random'], 30.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    one = bpy.context.object
    one.data.materials.append(lit.mat)
    one.hide_render = True
    for i in range(320):
        o = bpy.data.objects.new('window', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = (rng.uniform(-14, 14), rng.uniform(40, 90), rng.uniform(-2, 12))
        o.scale = (0.03,) * 3

    # Rain, and the air wet with it.
    rain = kit.Mat('rain')
    rain.stuff((0.8, 0.85, 0.9), 0.05, Transmission_Weight=1.0, IOR=1.33)
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=1, depth=1)
    drop = bpy.context.object
    drop.data.materials.append(rain.mat)
    drop.hide_render = True
    for i in range(1400):
        o = bpy.data.objects.new('rain', drop.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = (rng.uniform(-1.6, 1.6), rng.uniform(-6.0, 1.4), rng.uniform(0.0, 3.2))
        o.scale = (0.0009, 0.0009, rng.uniform(0.10, 0.22))
        o.rotation_euler = (0.08, 0.12, 0)
    L.mist(kit, (0, -3.0, 1.5), (20.0, 14.0, 3.4), (0.7, 0.75, 0.85), low=0.3, thick=0.1, base=0.003, high=0.005, size=1.0, forward=0.6)

    # The laser: from off to the right, along the street, its dot on his brow.
    brow = head + Vector((0.008, -0.004, 0.012))
    src = Vector((3.5, -20.0, 1.4))
    way = (brow - src).normalized()
    # (Its end: the light of it near him, in a cone as narrow as a lamp can be, so a dot.)
    las = kit.lamp(tuple(brow - way * 0.7), tuple(brow), 700, 0.0, RED, 'SPOT', name='laser')
    las.data.spot_size, las.data.spot_blend, las.data.shadow_soft_size = math.radians(1.0), 0.05, 0.0
    beam = kit.Mat('beam')
    beam.air(0.0, (0.5, 0.5, 0.5), 0.0, RED, 2.5)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1, depth=1)
    bm = bpy.context.object
    d = brow - way * 0.05 - src
    bm.matrix_world = Matrix.Translation(src + d / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((0.004, 0.004, d.length, 1))
    bm.data.materials.append(beam.mat)

    # The light on it: the city's glow from behind, and a little from a street lamp below.
    kit.lamp((1.2, 4.0, 3.0), tuple(head), 600, 1.0, (0.55, 0.68, 1.0), name='city')
    kit.lamp((-1.5, -3.0, -1.0), tuple(head), 25, 0.5, (1.0, 0.75, 0.45), name='street', in_air=False)

    # The scope: the camera far off, its long glass; the ring of the tube round what it sees, the reticle in it.
    cam_at = Vector((0.25, -5.0, 1.3))
    aim = head + Vector((0, 0, -0.01))
    lens = 480
    cam = kit.camera(tuple(cam_at), tuple(aim), lens=lens, fstop=5.6, focus=tuple(head))
    look = (aim - cam_at).normalized()
    rot = cam.rotation_euler.to_matrix()
    # (The tube's ring, a little way in front of the lens: out of focus, as it is in a scope.)
    ring_d = 6.0
    half_h = ring_d * (36 * 1152 / 1320) / 2 / lens
    hole = half_h * 0.93
    n = 128
    vs, fs = [], []
    for k in range(n):
        t = 2 * math.pi * k / n
        vs.append((hole * math.cos(t), hole * math.sin(t), 0))
        vs.append((hole * 4 * math.cos(t), hole * 4 * math.sin(t), 0))
    for k in range(n):
        a, c = 2 * k, 2 * ((k + 1) % n)
        fs.append((a, c, c + 1, a + 1))
    tube = kit.Mat('tube')
    tube.stuff((0.0, 0.0, 0.0), 1.0)
    ring = kit.mesh('scope ring', vs, fs, tube.mat, smooth=False)
    ring.matrix_world = Matrix.Translation(cam_at + look * ring_d) @ rot.to_4x4()
    ring.visible_shadow = False
    # (The reticle: fine lines lit dim red, thick posts out at the edge, in the same focus as him.)
    ret_d = (head - cam_at).length - 0.25
    half = ret_d * (36 * 1152 / 1320) / 2 / lens * 0.93
    rm = kit.Mat('reticle')
    rm.stuff((0.0, 0.0, 0.0), 1.0)
    bars = []
    thin, thick, gap = half * 0.004, half * 0.018, half * 0.06
    for (x0, y0, x1, y1, w) in ((-half, 0, -gap, 0, thin), (gap, 0, half, 0, thin), (0, -half, 0, -gap, thin), (0, gap, 0, half, thin),
                                (-half * 1.2, 0, -half * 0.55, 0, thick), (half * 0.55, 0, half * 1.2, 0, thick), (0, -half * 1.2, 0, -half * 0.55, thick)):
        if x0 == x1:
            bars.append(((x0 - w, y0), (x0 + w, y0), (x0 + w, y1), (x0 - w, y1)))
        else:
            bars.append(((x0, y0 - w), (x1, y0 - w), (x1, y0 + w), (x0, y0 + w)))
    for k in range(1, 5):
        for s in (-1, 1):
            m = gap + (half * 0.55 - gap) * k / 5
            r_ = thin * 2.6
            bars.append(((s * m - r_, -r_), (s * m + r_, -r_), (s * m + r_, r_), (s * m - r_, r_)))
            bars.append(((-r_, s * m - r_), (r_, s * m - r_), (r_, s * m + r_), (-r_, s * m + r_)))
    vs, fs = [], []
    for q in bars:
        i = len(vs)
        vs += [(x, y, 0) for x, y in q]
        fs.append((i, i + 1, i + 2, i + 3))
    ret = kit.mesh('reticle', vs, fs, rm.mat, smooth=False)
    ret.matrix_world = Matrix.Translation(cam_at + look * ret_d) @ rot.to_4x4()
    ret.visible_shadow = False
    L.unseen_lamps()
