"""双数诅咒: two dolls of sacking and twine laid out on the black earth, a long pin through each."""
import math

import numpy as np

LOOK = dict(exposure=-0.15, bloom=0.06, saturation=0.92, vignette=0.65, look='AgX - High Contrast')
CURSE = (0.85, 0.06, 0.02)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(12)
    kit.world(0.008, (0.4, 0.5, 0.8))

    # Sacking, old and stained, sewn up the sides; darker and wet where the pin went in.
    def sacking(name, wound):
        m = kit.Mat(name)
        p = m.at('Object', 7.0)
        d = m.scan('hessian_230', 'diff', p)
        disp = m.scan('hessian_230', 'disp', p)
        pos = m.new('ShaderNodeTexCoord').outputs['Object']
        sep = m.new('ShaderNodeSeparateXYZ')
        m.to(pos, sep.inputs[0])
        # (The seam: round its edge, where front and back are sewn.)
        seam = m.ramp(m.math('ABSOLUTE', sep.outputs[1]), 0.0035, 0.0)
        stitch = m.math('MULTIPLY', seam, m.ramp(m.math('SINE', m.math('MULTIPLY', m.math('ADD', sep.outputs[0], sep.outputs[2]), 900.0)), 0.2, 0.7))
        dirt = m.ramp(m.noise(m.at(), 18, 6, 0.6), 0.45, 0.75)
        dv = m.new('ShaderNodeVectorMath', operation='DISTANCE')
        m.to(pos, dv.inputs[0])
        dv.inputs[1].default_value = wound
        blood = m.ramp(m.math('ADD', dv.outputs['Value'], m.math('MULTIPLY', m.math('SUBTRACT', m.noise(m.at(), 50, 6, 0.6), 0.5), 0.04)), 0.027, 0.016)
        col = m.mix(1.0, d, (0.50, 0.33, 0.17), 'MULTIPLY')
        col = m.mix(m.math('MULTIPLY', dirt, 0.8), col, (0.05, 0.035, 0.022))
        col = m.mix(blood, col, (0.07, 0.0015, 0.001))
        col = m.mix(stitch, col, (0.02, 0.015, 0.012))
        m.stuff(col, m.mix(blood, (0.92,) * 3, (0.18,) * 3), bump=m.math('ADD', disp, m.math('MULTIPLY', seam, -0.8)), depth=0.0012, Sheen_Weight=m.ramp(blood, 0.0, 1.0, 0.25, 0.0), Sheen_Roughness=0.5, Coat_Weight=m.ramp(blood, 0.3, 1.0, 0.0, 0.7), Coat_Roughness=0.15)
        m.raised(m.math('ADD', disp, m.math('MULTIPLY', seam, -1.0)), 0.0012, 0.5)
        return m.mat
    twine = kit.Mat('twine')
    tp = twine.at('Object', (1, 1, 1))
    fibre = twine.noise(tp, 900, 4, 0.6)
    twine.stuff(twine.mix(twine.ramp(fibre, 0.3, 0.7), (0.035, 0.022, 0.012), (0.11, 0.075, 0.04)), 0.9, bump=fibre, depth=0.0004, Sheen_Weight=0.08)
    thread = kit.Mat('thread')
    thread.stuff((0.012, 0.010, 0.010), 0.6, Sheen_Weight=0.4)

    def doll(at, turn, wound, seed, tilt=0.0, arm=(0.0, 0.0)):
        """A doll of sacking, stood up in its own frame (z up, looking down -y), laid on its back on the ground at `at`."""
        r = np.random.default_rng(seed)
        # (Lumps of stuffing, run together: a head, a body, arms and legs, flat as sewn from two pieces.)
        lumps = [((0, 0, 0.168), (0.044, 0.030, 0.047)), ((0, 0, 0.130), (0.024, 0.018, 0.020)), ((0, 0, 0.092), (0.043, 0.024, 0.050)), ((0, 0, 0.062), (0.040, 0.022, 0.030))]
        for s in (-1, 1):
            a = math.radians(24 + arm[0 if s < 0 else 1])
            for k in range(7):
                u = k / 6
                lumps.append(((s * (0.030 + 0.062 * u * math.cos(a)), 0, 0.116 - 0.062 * u * math.sin(a)), (0.017 - 0.002 * u,) * 2 + (0.017 - 0.002 * u,)))
            for k in range(7):
                u = k / 6
                lumps.append(((s * (0.019 + 0.008 * u), 0, 0.050 - 0.060 * u), (0.019 - 0.002 * u, 0.016, 0.019 - 0.002 * u)))
        bits = []
        for c, sz in lumps:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1, location=c)
            b = bpy.context.object
            b.scale = sz
            bits.append(b)
        for x in bpy.context.view_layer.objects:
            x.select_set(x in bits)
        bpy.context.view_layer.objects.active = bits[0]
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
        bpy.ops.object.join()
        o = bpy.context.object
        o.name = 'doll'
        rm = o.modifiers.new('even', 'REMESH')
        rm.mode, rm.voxel_size = 'VOXEL', 0.0018
        sm = o.modifiers.new('soft', 'SMOOTH')
        sm.factor, sm.iterations = 0.8, 12
        kit.applied(o)
        co, _ = kit.points(o)
        # (Lumpy, as stuffed by hand.)
        co = co * (1 + 0.04 * (kit.fbm(co * 30 + seed, seed, 4) - 0.5))[:, None]
        kit.put(o, co)
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        o.data.materials.append(sacking('sacking', wound))
        kit.finer(o, 1)
        parts = [o]
        # Twine round its neck, its waist, its wrists and ankles.
        def ring(c, axis, rad, turns=3, wide=0.006):
            c = np.array(c, float)
            pts = []
            n = 60 * turns
            for k in range(n + 1):
                t = 2 * math.pi * turns * k / n
                off = (k / n - 0.5) * wide
                if axis == 'z':
                    pts.append(c + [rad * math.cos(t), rad * math.sin(t) * 0.8, off])
                else:
                    pts.append(c + [off, rad * math.cos(t) * 0.9, rad * math.sin(t)])
            return pts
        for c, axis, rad in (((0, 0, 0.133), 'z', 0.0215), ((0, 0, 0.074), 'z', 0.0375), ((-0.080, 0, 0.088), 'x', 0.0150), ((0.080, 0, 0.088), 'x', 0.0150)):
            parts.append(kit.horn('twine', ring(c, axis, rad), lambda u: 0.0011, twine.mat, rings=360, sides=8, ridge=0, waves=1))
        # Its face: eyes sewn shut, crossed, and its mouth sewn up.
        face_y = -0.0300
        for s in (-1, 1):
            ex, ez = s * 0.016, 0.174
            for d in (-1, 1):
                parts.append(kit.horn('stitch', [(ex - 0.006, face_y + 0.002, ez - d * 0.006), (ex, face_y - 0.0012, ez), (ex + 0.006, face_y + 0.002, ez + d * 0.006)], lambda u: 0.00085, thread.mat, rings=20, sides=8, ridge=0, waves=1))
        for k in range(6):
            x = -0.012 + 0.0048 * k
            parts.append(kit.horn('stitch', [(x - 0.001, face_y + 0.004, 0.152 + 0.004), (x, face_y - 0.0004, 0.152), (x + 0.001, face_y + 0.004, 0.152 - 0.004)], lambda u: 0.0007, thread.mat, rings=16, sides=6, ridge=0, waves=1))
        parts.append(kit.horn('stitch', [(-0.015, face_y + 0.002, 0.1525), (0, face_y - 0.0008, 0.152), (0.015, face_y + 0.002, 0.1515)], lambda u: 0.0006, thread.mat, rings=30, sides=6, ridge=0, waves=1))
        e = L.holder(parts, 'doll')
        e.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'Y') @ Matrix.Rotation(-math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, 0))
        return e

    # Lying head up the picture, side by side, one a little across the other.
    wounds = [(0.012, -0.022, 0.100), (-0.004, -0.028, 0.178)]
    d1 = doll((-0.062, -0.02, 0.020), 0.16, wounds[0], 1, tilt=0.12, arm=(4, -10))
    d2 = doll((0.066, 0.012, 0.020), -0.12, wounds[1], 2, tilt=-0.10, arm=(-12, 6))

    # The pins: long, steel, with heads of glass; through the heart of one, the head of the other, into the ground.
    pin_m = kit.Mat('pin')
    pin_m.stuff((0.75, 0.74, 0.72), 0.18, 1.0)
    glass = kit.Mat('bead')
    glass.stuff((0.5, 0.01, 0.01), 0.05, Transmission_Weight=0.85, IOR=1.5, Coat_Weight=1.0, Coat_Roughness=0.02)
    bpy.context.view_layer.update()
    for dl, w, tilt in ((d1, wounds[0], (0.22, -0.30)), (d2, wounds[1], (0.10, -0.55))):
        tip = np.array(dl.matrix_world @ Vector(w))
        tip[2] = max(tip[2], 0.03)
        print('pin', tip)
        way = np.array([tilt[0], tilt[1], 1.0])
        way /= np.linalg.norm(way)
        bottom = tip - way * 0.06
        top = tip + way * 0.065
        kit.horn('pin', [bottom, (bottom + top) / 2, top], lambda u: 0.0015 * (0.3 + 0.7 * min(1, u * 8)), pin_m.mat, rings=40, sides=16, ridge=0, waves=1)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=0.0085, location=tuple(top + way * 0.006))
        b = bpy.context.object
        b.data.materials.append(glass.mat)
        b.data.polygons.foreach_set('use_smooth', np.ones(len(b.data.polygons), bool))

    # The ground: black earth and dead leaves; a low mist.
    g = kit.scanned('earth', 'forest_ground_04', 1.6, dark=0.22, tint=(0.9, 0.85, 0.85), depth=0.012, rough=1.0)
    L.grid(kit, 'ground', (-1.5, 1.5), (-1.0, 3.0), 200, lambda p: 0.006 * (kit.fbm(p * 6, 3, 4) - 0.5), g, finer=1)
    L.mist(kit, (0, 1.0, 0.4), (3.0, 4.0, 1.0), (0.7, 0.74, 0.8), low=0.08, thick=0.8, base=0.02, high=0.1, size=4.0, forward=0.5, floor=-0.1)

    # The moon from above and behind; a red glow low on the right, as of a fire banked.
    kit.lamp((-0.4, 0.9, 1.0), (0, 0, 0.02), 90, 0.4, (0.55, 0.68, 1.0), name='moon')
    kit.lamp((0.6, 0.15, 0.10), (0, 0, 0.03), 9, 0.3, CURSE, name='glow')
    kit.lamp((-0.3, -0.5, 0.6), (0, 0, 0.03), 1.2, 0.6, (0.6, 0.7, 1.0), name='fill', in_air=False)
    kit.camera((0.0, -0.27, 0.40), (0.0, 0.065, 0.01), lens=50, fstop=3.2, focus=(0.0, 0.03, 0.03))
