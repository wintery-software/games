"""过载: lightning pours down out of the storm into a man, and the playing cards he must take fly in with it."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.05, bloom=0.09, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
BOLT = (0.62, 0.48, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(11)
    kit.world(0.012, (0.35, 0.4, 0.7))

    # The man: thrown back by it, arms flung out, his head back.
    p = L.Person({**L.MAN, 'macrodetails/universal-male-young-maxmuscle-averageweight': 0.3}, skin='young_caucasian_male2', clothes=('male_casualsuit05', 'shoes02'), hair='short02')
    p.bend(forward=-22, side=-4)
    p.look(down=-34, turn=8)
    p.limb('L', (1, 0.45, -0.55), (1, 0.25, -0.25))
    p.limb('R', (-1, 0.40, -0.45), (-1, 0.2, -0.15))
    p.spread('L', 1.6), p.spread('R', 1.6)
    p.limb('L', (0.16, 0.05, -1), (0.08, 0.12, -1), 'leg')
    p.limb('R', (-0.14, -0.10, -1), (-0.10, 0.05, -1), 'leg')
    p.make('man', at=(0, 0, 0.02))
    chest = Vector(p.where('spine01'))
    chest.y -= 0.12
    print('chest', chest)

    # The ground: wet, so it gives the light back.
    g = kit.Mat('ground')
    gp = g.at('Object', 0.35)
    wet = g.ramp(g.noise(g.at(), 1.6, 6), 0.42, 0.58)
    g.stuff(g.mix(1.0, g.scan('asphalt_02', 'diff', gp), (0.25, 0.25, 0.27), 'MULTIPLY'), g.mix(wet, (0.55,) * 3, (0.04,) * 3), bump=g.scan('asphalt_02', 'disp', gp), depth=0.01)
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(g.mat)

    # The storm over him.
    air = L.box('storm', (0, 3.0, 5.6), (22, 18, 3.6))
    m = kit.Mat('storm')
    pp = m.new('ShaderNodeNewGeometry').outputs['Position']
    sep = m.new('ShaderNodeSeparateXYZ')
    m.to(pp, sep.inputs[0])
    billow = m.noise(m.at('Object', (1, 1, 1)), 3.2, 12, 0.62, 0.6)
    low = m.ramp(sep.outputs[2], 4.0, 5.0)
    d = m.math('MULTIPLY', m.ramp(m.math('ADD', billow, m.math('MULTIPLY', low, 0.18)), 0.55, 0.72), 9.0)
    m.air(d, (0.30, 0.30, 0.36), 0.3)
    air.data.materials.append(m.mat)
    L.haze((0, 1.0, 2.0), (16, 14, 4.2), 0.002, (0.6, 0.62, 0.8), 0.5, 0.012, 0.7)

    bolt = L.glow('bolt', BOLT, 420.0)
    hot = L.glow('bolt core', (0.86, 0.82, 1.0), 900.0)
    tops = [(-1.6, 1.2, 4.3), (0.5, 2.0, 4.4), (1.9, 0.6, 4.2), (-0.4, -0.4, 4.4)]
    paths = []
    for i, t in enumerate(tops):
        pts = L.lightning(t, tuple(chest + Vector(rng.normal(0, 0.03, 3))), (0.0042, 0.005, 0.0038, 0.0035)[i], 0.075, 40 + i, bolt, branches=2, reach=0.18)
        
        paths.append(np.array(pts))
        kit.lamp((t[0] * 0.95, t[1], t[2] + 0.5), None, 260, 0.8, BOLT, 'POINT', name='in the cloud')
    core = L.glow('impact', (0.8, 0.75, 1.0), 120.0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.035, location=tuple(chest + Vector((0, -0.08, 0.02))))
    bpy.context.object.data.materials.append(core)
    # It crawls over him.
    for side in (-1, 1):
        hand = p.where('wrist.' + ('L' if side > 0 else 'R'))
        sh = p.where('upperarm01.' + ('L' if side > 0 else 'R'))
        for k in range(2):
            L.lightning(tuple(sh + rng.normal(0, 0.03, 3)), tuple(hand + rng.normal(0, 0.05, 3)), 0.0012, 0.10, 90 + k + side * 7, bolt, branches=1, reach=0.3, levels=5)
    kit.lamp(tuple(chest + Vector((0, -0.25, 0.05))), None, 8, 0.08, BOLT, 'POINT', name='chest')
    kit.lamp(tuple(chest + Vector((0, 0.3, 0.1))), None, 80, 0.1, BOLT, 'POINT', name='behind')

    # The cards: drawn down the lightning into him.
    faces = L.faces_()
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5
    for i in range(64):
        path = paths[i % len(paths)]
        u = rng.uniform(0.25, 0.95) ** 0.7
        o = L.card(faces[rng.integers(len(faces))], rng.uniform(-0.25, 0.25), rng.uniform(-0.2, 0.2), size=1.0)
        o.rotation_mode = 'QUATERNION'
        tumble = Matrix.Rotation(rng.uniform(0, 6.3), 3, 'X') @ Matrix.Rotation(rng.uniform(0, 6.3), 3, 'Y') @ Matrix.Rotation(rng.uniform(0, 6.3), 3, 'Z')
        spin = rng.normal(0, 0.25)
        off = rng.normal(0, 1, 3)
        off /= np.linalg.norm(off)
        for fr in (0, 2):
            uu = min(0.995, u + (fr - 1) * 0.025)
            k = uu * (len(path) - 1)
            pos = path[int(k)] * (1 - k % 1) + path[min(len(path) - 1, int(k) + 1)] * (k % 1)
            pos = pos + off * (0.9 * (1 - uu) ** 0.9 + 0.05)
            o.location = pos
            q = (tumble @ Matrix.Rotation(spin * (fr - 1), 3, 'X')).to_quaternion()
            o.rotation_quaternion = q if fr == 0 or q.dot(o.rotation_quaternion) > 0 else -q
            o.scale = (0.55 + 0.45 * (1 - uu),) * 3
            o.keyframe_insert('location', frame=fr), o.keyframe_insert('rotation_quaternion', frame=fr), o.keyframe_insert('scale', frame=fr)
    sc.frame_set(1)
    L.specks(160, (-1.5, -1.0, 0.3), (1.5, 1.2, 3.2), BOLT, 60, seed=12)

    L.unseen(kit.lamp((2.4, 2.8, 2.6), (0, 0, 1.3), 520, 0.8, (0.55, 0.6, 1.0), name='rim'))
    L.unseen(kit.lamp((-2.6, 2.2, 2.2), (0, 0, 1.3), 300, 0.8, (0.62, 0.5, 1.0), name='rim 2'))
    kit.lamp((-1.2, -3.0, 1.4), (0, 0, 1.3), 40, 1.5, (0.6, 0.66, 0.9), name='front', in_air=False)
    kit.camera((1.05, -1.95, 0.85), (0.0, 0, 1.82), lens=22, fstop=2.8, focus=tuple(chest + Vector((0, -0.1, 0))))
