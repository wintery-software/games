"""电磁脉冲: a wet street at night. In front, on the asphalt, the pulse's device lies open, its coil still crawling with arcs;
from it a ring of blue lightning runs out along the ground. Inside the ring every street lamp has blown, dark, its glass
coming down in sparks; beyond it the lamps still burn. Cards lie scattered on the wet ground by the device."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.0, bloom=0.10, saturation=1.0, vignette=0.65, look='AgX - High Contrast')
ARC = (0.35, 0.80, 1.0)
SODIUM = (1.0, 0.62, 0.30)
R = 8.0


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(31)
    kit.world(0.004, (0.3, 0.35, 0.6))
    sc = bpy.context.scene

    # The street: wet asphalt, kerbs and pavements either side, the fronts of buildings beyond them.
    g = kit.Mat('wet street')
    gp = g.at('Object', 0.5)
    pud = g.ramp(g.noise(g.at('Object', 0.35), 1.5, 4, 0.5), 0.55, 0.60)
    g.stuff(g.mix(pud, g.mix(1.0, g.scan('asphalt_02', 'diff', gp), (0.25, 0.25, 0.27), 'MULTIPLY'), (0.01, 0.01, 0.012)),
            g.math('ADD', 0.03, g.math('MULTIPLY', g.math('MULTIPLY', g.scan('asphalt_02', 'rough', gp), 0.7), g.math('SUBTRACT', 1.0, pud))),
            bump=g.math('MULTIPLY', g.scan('asphalt_02', 'disp', gp), g.math('SUBTRACT', 1.0, pud)), depth=0.008)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 15, 0))
    st = bpy.context.object
    st.data.transform(Matrix.Diagonal((14, 60, 1, 1)))
    st.data.materials.append(g.mat)
    con = kit.Mat('pavement')
    cp = con.at('Object', 0.6)
    con.stuff(con.mix(1.0, con.scan('concrete_floor_worn_001', 'diff', cp), (0.35, 0.35, 0.36), 'MULTIPLY'), 0.6, bump=con.scan('concrete_floor_worn_001', 'disp', cp), depth=0.004)
    wall = kit.Mat('building')
    wp = wall.at('Object', 0.4)
    wall.stuff(wall.mix(1.0, wall.scan('castle_brick_07', 'diff', wp), (0.22, 0.2, 0.2), 'MULTIPLY'), 0.85, bump=wall.scan('castle_brick_07', 'disp', wp), depth=0.01)
    metal = kit.Mat('lamp post')
    metal.stuff((0.05, 0.055, 0.06), 0.45, metal=0.7)
    for s in (-1, 1):
        kerb = L.box('pavement', (s * 5.5, 15, 0.075), (3.0, 60, 0.15))
        kerb.data.materials.append(con.mat)
        fr = L.box('building', (s * 7.5, 15, 6), (1.0, 60, 12))
        fr.data.materials.append(wall.mat)
        # (windows: lit beyond the ring, dark inside it)
        for y in np.arange(-2, 42, 2.4):
            for z in (2.0, 4.6, 7.2, 9.8):
                d = math.hypot(s * 7.0, y)
                if d < R + 1.0 or rng.random() > 0.3:
                    continue
                w = L.box('window', (s * 6.985, y, z), (0.02, 1.1, 1.4))
                w.data.materials.append(L.glow('lit window', (1.0, 0.70, 0.40), rng.uniform(0.08, 0.3)))
                # (its frame: a cross of bars over the glass)
                for sz_, at_ in (((0.03, 1.1, 0.06), (s * 6.97, y, z + 0.15)), ((0.03, 0.06, 1.4), (s * 6.97, y, z))):
                    b_ = L.box('window bar', at_, sz_)
                    b_.data.materials.append(metal.mat)

    # The street lamps: poles along both kerbs; inside the ring their heads gone dark, their glass falling as sparks.
    spark = kit.Mat('spark')
    spark.stuff((0, 0, 0), 1.0, emit=(1.0, 0.6, 0.25), strength=spark.math('MULTIPLY', spark.new('ShaderNodeObjectInfo').outputs['Random'], 90.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(spark.mat)
    one.hide_render = True
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    for s in (-1, 1):
        for y in (3.0, 9.0, 15.0, 21.0, 27.0, 33.0):
            x = s * 4.3
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.07, depth=6.0, location=(x, y, 3.0))
            bpy.context.object.data.materials.append(metal.mat)
            arm = L.box('arm', (x - s * 0.6, y, 5.95), (1.3, 0.08, 0.08))
            arm.data.materials.append(metal.mat)
            head = L.box('lamp head', (x - s * 1.15, y, 5.85), (0.55, 0.25, 0.14))
            head.data.materials.append(metal.mat)
            alive = math.hypot(x, y) > R + 0.5
            glass = L.box('lamp glass', (x - s * 1.15, y, 5.775), (0.48, 0.2, 0.01))
            if alive:
                glass.data.materials.append(L.glow('sodium', SODIUM, 25.0))
                L.unseen(kit.lamp((x - s * 1.15, y, 5.7), (x - s * 1.15, y, 0), 700, 0.4, SODIUM, 'SPOT', spread=math.radians(130), name='street lamp', in_air=False))
            else:
                glass.data.materials.append(L.glow('dead glass', (0.03, 0.04, 0.06), 0.3))
                # (a last spit of sparks from the head, falling)
                for k in range(26):
                    o = bpy.data.objects.new('spark', one.data)
                    sc.collection.objects.link(o)
                    fall = rng.uniform(0.0, 3.5) ** 1.2
                    at = Vector((x - s * 1.15 + rng.normal(0, 0.15 + 0.1 * fall), y + rng.normal(0, 0.15 + 0.1 * fall), 5.75 - fall))
                    for fr in (0, 2):
                        o.location = at + Vector((0, 0, -(fr - 1) * 0.12))
                        o.keyframe_insert('location', frame=fr)
                    k_ = rng.uniform(0.006, 0.014)
                    o.scale = (k_, k_, k_)
    sc.frame_set(1)

    # The device in front: a hard case lying open on the asphalt, its coil still lit, arcs crawling off it to the wet ground.
    D = Vector((0.15, 0.0, 0.0))
    case = kit.Mat('case')
    case.stuff((0.008, 0.009, 0.01), 0.5, bump=case.noise(case.at('Object', 30), 1, 3), depth=0.0006)
    body = L.cuboid('case', tuple(D + Vector((-0.24, -0.17, 0.0))), tuple(D + Vector((0.24, 0.17, 0.12))), bevel=0.015)
    body.data.materials.append(case.mat)
    lid = L.cuboid('lid', (-0.24, -0.17, 0.0), (0.24, 0.17, 0.04), bevel=0.012)
    lid.data.materials.append(case.mat)
    lid.matrix_world = Matrix.Translation(D + Vector((0, 0.17, 0.12))) @ Matrix.Rotation(-1.9, 4, 'X') @ Matrix.Translation((0, -0.17, 0))
    foam = kit.Mat('foam')
    foam.stuff((0.012, 0.012, 0.012), 0.95)
    f_ = L.box('foam', tuple(D + Vector((0, 0, 0.115))), (0.44, 0.30, 0.01))
    f_.data.materials.append(foam.mat)
    copper = kit.Mat('copper')
    copper.stuff((0.95, 0.55, 0.35), 0.25, metal=1.0)
    for k in range(8):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.07, minor_radius=0.006, location=tuple(D + Vector((-0.08, 0, 0.13 + 0.012 * k))))
        bpy.context.object.data.materials.append(copper.mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.055, depth=0.1, location=tuple(D + Vector((-0.08, 0, 0.17))))
    bpy.context.object.data.materials.append(L.glow('core', ARC, 30.0))
    for k in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1, location=tuple(D + Vector((0.10 + 0.04 * k, -0.06, 0.125))))
        bpy.context.object.scale = (0.025, 0.04, 0.012)
        bpy.context.object.data.materials.append(L.glow('led', (1.0, 0.15, 0.1) if k == 2 else (0.2, 1.0, 0.4), 6.0))
    bolt = L.glow('bolt', (0.6, 0.88, 1.0), 18.0)
    top = D + Vector((-0.08, 0, 0.22))
    for k in range(6):
        a = rng.uniform(0, 2 * math.pi)
        L.lightning(top, Vector((top.x + math.cos(a) * rng.uniform(0.4, 0.9), top.y + math.sin(a) * rng.uniform(0.4, 0.9), 0.0)), 0.004, 0.2, 40 + k, bolt, levels=6)
    L.unseen(kit.lamp(tuple(top + Vector((0, 0, 0.15))), None, 120, 0.1, ARC, 'POINT', name='device', in_air=False))

    # The cards it was set among, scattered on the wet ground.
    for k, face in enumerate(('s7', 'h10', 'd3', 'c12', 's1', 'h13')):
        c = L.card(face, rng.uniform(-0.01, 0.01), 0.0, size=0.5)
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(0.45, 1.3)
        c.location = (D.x + math.cos(a) * r, D.y + math.sin(a) * r * 0.8 + 0.25, 0.003)
        c.rotation_euler = (0, 0, rng.uniform(0, 6.3))

    # The ring: blue lightning running out along the ground, a low wall of light, and its glow on the wet street.
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=0.6, major_segments=160, minor_segments=24, location=(D.x, D.y, 0.4))
    ring = bpy.context.object
    ring.scale = (1, 1, 0.6)
    f = kit.Mat('pulse')
    op = f.new('ShaderNodeTexCoord').outputs['Object']
    sep = f.new('ShaderNodeSeparateXYZ')
    f.to(op, sep.inputs[0])
    x, y, z = sep.outputs
    rr = f.math('SQRT', f.math('ADD', f.math('MULTIPLY', x, x), f.math('MULTIPLY', y, y)))
    tube = f.math('SQRT', f.math('ADD', f.math('POWER', f.math('SUBTRACT', rr, R), 2), f.math('POWER', f.math('DIVIDE', z, 0.6), 2)))
    lick = f.noise(f.at('Object', (1, 1, 2.0)), 1.2, 10, 0.62, 1.2)
    body_ = f.ramp(f.math('ADD', f.math('SUBTRACT', 1.0, f.math('DIVIDE', tube, 0.6)), f.math('MULTIPLY', f.math('SUBTRACT', lick, 0.5), 1.4)), 0.45, 0.9)
    ink = f.mix(f.ramp(body_, 0.15, 0.9), (0.20, 0.45, 1.0), (0.6, 0.95, 1.0))
    f.air(f.math('MULTIPLY', body_, 0.4), (0.05, 0.03, 0.08), 0.2, ink, f.math('MULTIPLY', f.math('POWER', body_, 1.5), 9.0))
    ring.data.materials.append(f.mat)
    for i in range(26):
        a = i / 36 * 2 * math.pi + rng.uniform(-0.05, 0.05)
        a2 = a + rng.uniform(0.10, 0.22)
        L.lightning(Vector((D.x + R * math.cos(a), D.y + R * math.sin(a), rng.uniform(0.05, 0.6))), Vector((D.x + R * math.cos(a2), D.y + R * math.sin(a2), rng.uniform(0.05, 0.6))), 0.007, 0.2, 7 + i, bolt, levels=6)
    for i in range(16):
        a = i / 16 * 2 * math.pi
        p_ = (D.x + R * math.cos(a), D.y + R * math.sin(a), 0.5)
        if abs(p_[0]) < 5.6:
            L.unseen(kit.lamp(p_, None, 500, 0.3, ARC, 'POINT', name='ring', in_air=False))

    L.haze((0, 15, 4), (14, 50, 8), 0.006, (0.7, 0.78, 0.9), 0.6, 0.01, 0.8)
    L.unseen(kit.lamp((0.0, 40, 20), (0, 10, 0), 4000, 8, (0.45, 0.55, 0.85), name='sky', in_air=False))
    kit.camera((0.75, -1.6, 0.42), (0.0, 6.0, 1.5), lens=24, fstop=2.8, focus=tuple(D + Vector((0, 0, 0.12))))
