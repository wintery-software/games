"""Absolute zero (绝对零度, and whatever else freezes all the others over at once): the cold goes off in the middle of the table. Frost runs out
over the cloth in ferns, crystals of ice burst up out of it behind its front, the larger the farther out, and a low cold fog is driven
out before it; the ice stands, then melts back into the cloth.

1 unit is 175 mm on the table: the front is at R at UP, where the hands are. The air is a landing's (dust.py), as cold. Filmed as a curse is
(curse.py): what is on the cloth, what is over it, and of each the light it gives off itself, where it has only just frozen.
"""
import math, os, random

try:
    import numpy as np
except ImportError:
    np = None

import dust
from ice import mesh_of, moved, rough
from ice import picture as image
from scene import CAST, cleared, lit, material, picture, told

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (880, 800)
AIM = (0, 0, 0.1)
FAR = 26.0
SPAN = 3.95
UP, GO, FRAMES = 46, 96, 156
LAYERS, ACROSS = CAST, 3
R = 1.65
RES = 288
# The picture of the frost: so wide (units).
WIDE = 4.0


def reached(r):
    """When the front comes by (s)."""
    return 0.05 + (UP / 60 - 0.08) * (np.maximum(r, 0) / R) ** 1.6


def ferns(size):
    """The frost, as a picture of the whole: how much there is, and when it comes."""
    rnd = random.Random(9)
    much, born = np.zeros((size, size), np.float32), np.full((size, size), 9.0, np.float32)
    px = size / WIDE
    points = []

    def run(x, y, a, length, wide, strong, depth):
        n = max(2, int(length * px / 0.7))
        step, turn = length / n, rnd.uniform(-0.35, 0.35)
        next_at = rnd.uniform(0.03, 0.07)
        for i in range(n):
            u = i / n
            x += math.cos(a) * step
            y += math.sin(a) * step
            a += turn * step + rnd.gauss(0, 0.010)
            points.append((x, y, depth * 0.045, wide * (1 - 0.7 * u), strong * (1 - 0.45 * u)))
            if depth < 3 and u * length > next_at and u < 0.95:
                next_at += rnd.uniform(0.026, 0.05) * (1.25 if depth == 0 else 0.9)
                for side in (-1, 1):
                    if rnd.random() < 0.88:
                        # (The farther out the wider apart the arms are: the longer what branches off them.)
                        far = 0.25 + 0.75 * min(1, math.hypot(x, y) / R)
                        run(x, y, a + side * rnd.uniform(0.85, 1.1), min(0.55, length * rnd.uniform(0.2, 0.34)) * (1 - 0.5 * u) * far, wide * 0.65, strong * 0.82, depth + 1)
    arms = 22
    for i in range(arms):
        a = (i + rnd.uniform(-0.3, 0.3)) / arms * 2 * math.pi
        run(0.012 * math.cos(a), 0.012 * math.sin(a), a, R * rnd.choice((0.62, 0.8, 1.0, 1.14)) * rnd.uniform(0.92, 1.08), 1.7, rnd.uniform(0.75, 1.0), 0)
    p = np.array(points)
    print('ferns', len(p))
    cx, cy = (p[:, 0] + WIDE / 2) * px, (WIDE / 2 - p[:, 1]) * px
    when = reached(np.hypot(p[:, 0], p[:, 1])) + p[:, 2]
    for dx in range(-2, 3):
        for dy in range(-2, 3):
            ix, iy = np.round(cx).astype(int) + dx, np.round(cy).astype(int) + dy
            ok = (ix >= 0) & (ix < size) & (iy >= 0) & (iy < size)
            near = np.exp(-((ix - cx) ** 2 + (iy - cy) ** 2) / (0.5 + p[:, 3] ** 2 * 0.5)) * p[:, 4]
            np.maximum.at(much, (iy[ok], ix[ok]), near[ok].astype(np.float32))
            real = ok & (near > 0.04)
            np.minimum.at(born, (iy[real], ix[real]), when[real].astype(np.float32))
    return much, born


def build(bpy, work):
    dust.RES = RES
    dust.FRAMES = FRAMES
    dust.build(bpy, work)
    # (Nothing is put down here: the air alone is taken from a landing.)
    for name in ('minion', 'baize'):
        bpy.data.objects.remove(bpy.data.objects[name])
    bpy.ops.mesh.primitive_plane_add(size=WIDE, location=(0, 0, 0.0015))
    bpy.context.object.name = 'frost'
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
    bpy.context.object.name = 'cloth'

    size = 2200
    much, since = ferns(size)
    x, y = np.meshgrid((np.arange(size) + 0.5) / size * WIDE - WIDE / 2, WIDE / 2 - (np.arange(size) + 0.5) / size * WIDE)
    r = np.hypot(x, y)
    # Between the ferns: a bloom, thick here and thin there, ragged where it ends.
    edge = np.clip((R * 0.96 + 1.5 * (rough(x * 2.2 + 20, y * 2.2 + 20, 51, 5) - 0.5) - r) / 0.55, 0, 1) ** 1.3
    cloud = np.clip(0.10 + 2.0 * (rough(x * 3.4 + 40, y * 3.4 + 40, 37, 5) - 0.46), 0, 0.8) * edge
    grain = rough(x * 70 + 99, y * 70 + 99, 39, 2)
    image(bpy, work, 'zero-frost', np.stack([much * np.clip((R * 1.2 - r) / 0.15, 0, 1), np.minimum(since, reached(r) + 0.12), cloud, grain], -1))
    bpy.data.images['zero-frost'].use_fake_user = True

    # The ice: crystals in clumps, thrown outward, small in the middle, the largest where the front ends.
    rng = np.random.default_rng(31)
    cv, cf, root, born, tall, left = [], [], [], [], [], []

    def crystal(px, py, a, lean, long, wide, when, till):
        out = np.array([math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)])
        one = np.cross(out, [0.3, 0.2, 0.9])
        one /= np.linalg.norm(one)
        two, foot, n, turn = np.cross(out, one), np.array([px, py, 0.004]), len(cv), rng.uniform()
        sides = [wide * rng.uniform(0.65, 1.25) for _ in range(6)]
        for up, k in ((-0.02, 0.92), (rng.uniform(0.6, 0.82), 1.0)):
            for i in range(6):
                q = (i + turn) / 6 * 2 * math.pi
                cv.append(foot + out * long * up + (one * math.cos(q) + two * math.sin(q)) * sides[i] * k)
                tall.append(max(0, up))
        cv.append(foot + out * long)
        tall.append(1)
        cf.append([n + 5 - i for i in range(6)])
        for i in range(6):
            j = (i + 1) % 6
            cf.append([n + i, n + j, n + 6 + j, n + 6 + i]), cf.append([n + 6 + i, n + 6 + j, n + 12])
        root.extend([foot] * 13), born.extend([when] * 13), left.extend([till] * 13)
    for _ in range(560):
        far = math.sqrt(rng.uniform(0.004, 1.0))
        # (In bands, as the cold came in goes; more of it far out.)
        if rng.random() > 0.25 + 0.75 * far ** 1.5 * (0.45 + 0.55 * math.sin(far * 15.0 + 0.6)):
            continue
        r0, a0 = far * R * 1.02, rng.uniform(0, 2 * math.pi)
        lump = rng.random() ** 1.7
        big = (0.35 + 0.65 * far) * (0.5 + 0.5 * lump)
        when = float(reached(np.array(r0)))
        till = GO / 60 + 0.10 * (1 - far) + rng.uniform(0, 0.28)
        for _ in range(int(4 + 8 * lump)):
            px, py = r0 * math.cos(a0) + rng.normal(0, 0.035), r0 * math.sin(a0) + rng.normal(0, 0.035)
            long = 0.27 * big * rng.uniform(0.35, 1.1)
            crystal(px, py, a0 + rng.normal(0, 0.6), rng.uniform(0.15, 1.15), long, long * rng.uniform(0.09, 0.17) + 0.003, when + rng.uniform(0, 0.07), till)
    print('crystals', len(cv) // 13)
    stems = mesh_of(bpy, 'crystals', np.array(cv), cf, False, root=np.array(root), born=np.array(born), tall=np.array(tall), left=np.array(left))

    def stand(n, time, pos):
        """Up out of its root, a little too far and back; down into it again as it melts."""
        age = n.maths('SUBTRACT', time, n.attr('born'))
        g = n.maths('MULTIPLY', n.ramp(age, 0.0, 0.13), n.maths('ADD', 1.0, n.maths('MULTIPLY', n.maths('EXPONENT', n.maths('MULTIPLY', age, -14.0)), 0.6)))
        g = n.maths('MULTIPLY', g, n.ramp(n.maths('SUBTRACT', time, n.attr('left')), 0.5, 0.0))
        r = n.attr('root', 'FLOAT_VECTOR')
        arm = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', pos, r), arm.inputs[0]), n.put(g, arm.inputs['Scale'])
        return n.vec('ADD', r, arm.outputs[0]), n.maths('COMPARE', g, 0.0, 0.004)
    moved(bpy, stems, stand)

    # Splinters and grains thrown out before the front.
    gv, gf, given = [], [], []
    for _ in range(1500):
        far, a = math.sqrt(rng.uniform(0.01, 1)), rng.uniform(0, 2 * math.pi)
        p = np.array([far * R * math.cos(a), far * R * math.sin(a), 0.02])
        n, size_ = len(gv), 0.0022 + 0.009 * rng.random() ** 4
        for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            gv.append(p + np.array(v) * size_ * rng.uniform(0.6, 1.7))
        gf += [[n + i, n + j, n + k] for i, j, k in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        out, up = rng.uniform(0.4, 2.4), rng.uniform(0.5, 2.6)
        given.append((*p, float(reached(np.array(far * R))) + rng.uniform(-0.02, 0.05), math.cos(a) * out + rng.normal(0, 0.4), math.sin(a) * out + rng.normal(0, 0.4), up, rng.uniform(0.35, 0.95)))
    g = np.repeat(np.array(given), 6, 0)
    bits = mesh_of(bpy, 'grains of ice', np.array(gv), gf, False, root=g[:, :3], born=g[:, 3], speed=g[:, 4:7], life=g[:, 7])

    def fly(n, time, pos):
        age = n.maths('MAXIMUM', n.maths('SUBTRACT', time, n.attr('born')), 0.0)
        far = n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, n.maths('EXPONENT', n.maths('MULTIPLY', age, -4.0))), 0.25)
        size_ = n.ramp(n.maths('DIVIDE', age, n.attr('life')), 1.0, 0.25)
        r = n.attr('root', 'FLOAT_VECTOR')
        arm, go = (n.new('ShaderNodeVectorMath', operation='SCALE') for _ in range(2))
        n.put(n.vec('SUBTRACT', pos, r), arm.inputs[0]), n.put(size_, arm.inputs['Scale'])
        n.put(n.attr('speed', 'FLOAT_VECTOR'), go.inputs[0]), n.put(far, go.inputs['Scale'])
        drop = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', age, age), -0.55), drop.inputs[2])
        at = n.vec('ADD', n.vec('ADD', n.vec('ADD', r, go.outputs[0]), arm.outputs[0]), drop.outputs[0])
        return at, n.maths('MAXIMUM', n.maths('LESS_THAN', age, 0.0005), n.maths('LESS_THAN', size_, 0.01))
    moved(bpy, bits, fly)


def sim(bpy, work):
    import shutil
    shutil.rmtree(os.path.join(work, 'cache'), ignore_errors=True)
    domain = bpy.data.objects['domain']
    domain.modifiers['fluid'].domain_settings.cache_directory = os.path.join(work, 'cache')
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        print('air', bpy.ops.fluid.bake_all())


def dress(bpy, film, of):
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transmission_bounces, s.cycles.transparent_max_bounces = 10, 3, 8, 12
    s.cycles.volume_step_rate = 1.0
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.cycles.film_transparent_glass, s.cycles.film_transparent_roughness = True, 0.4
    stems, bits, frost, cloth, air = (bpy.data.objects[k] for k in ('crystals', 'grains of ice', 'frost', 'cloth', 'domain'))
    for o in (stems, bits):
        o.visible_camera = not is_under
        o.hide_render = is_under and is_fire
    air.hide_render = is_under
    f = air.modifiers['fluid'].domain_settings
    if hasattr(f, 'cache_frame_offset'):
        f.cache_frame_offset = -dust.LEAD
    frost.hide_render = not is_under
    cloth.hide_render = not is_under or is_fire
    cloth.is_shadow_catcher = True

    # The ice: clear, its root and its core clouded; alight as it freezes, the light going up it.
    for o in (stems, bits):
        n, out = material(bpy, o.name, o)
        t = n.maths('DIVIDE', picture(n, FRAMES), 60.0)
        glass, white, through = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeBsdfTranslucent')
        glass.inputs['Base Color'].default_value, glass.inputs['IOR'].default_value = (0.86, 0.95, 1, 1), 1.31
        glass.inputs['Transmission Weight'].default_value, glass.inputs['Roughness'].default_value = 1, 0.04
        white.inputs['Color'].default_value, through.inputs['Color'].default_value = (0.62, 0.86, 1.0, 1), (0.42, 0.78, 1.0, 1)
        snow, both = n.new('ShaderNodeMixShader'), n.new('ShaderNodeMixShader')
        snow.inputs[0].default_value = 0.4
        n.t.links.new(white.outputs[0], snow.inputs[1]), n.t.links.new(through.outputs[0], snow.inputs[2])
        n.t.links.new(glass.outputs[0], both.inputs[1]), n.t.links.new(snow.outputs[0], both.inputs[2])
        up = told(n, 'tall') if o is stems else 0.5
        n.put(n.maths('ADD', 0.25, n.maths('MULTIPLY', n.ramp(up, 0.9, 0.0), 0.48)), both.inputs[0])
        if is_fire:
            age = n.maths('SUBTRACT', t, told(n, 'born'))
            new = n.maths('MULTIPLY', n.ramp(age, -0.01, 0.03), n.maths('EXPONENT', n.maths('MULTIPLY', n.maths('MAXIMUM', age, 0.0), -6.5)))
            # (And a little of it stays, deep in the ice, till it melts.)
            new = n.maths('MAXIMUM', new, n.maths('MULTIPLY', n.ramp(age, -0.01, 0.03), 0.11))
            e, sum_ = n.new('ShaderNodeEmission'), n.new('ShaderNodeAddShader')
            n.put(n.maths('MULTIPLY', new, n.maths('ADD', 0.35, n.maths('MULTIPLY', n.ramp(up, 1.0, 0.1), 1.3)) if o is stems else 1.6), e.inputs[1])
            n.t.links.new(both.outputs[0], sum_.inputs[0]), n.t.links.new(e.outputs[0], sum_.inputs[1]), n.t.links.new(sum_.outputs[0], out.inputs[0])
        else:
            n.t.links.new(both.outputs[0], out.inputs[0])

    # The frost in the cloth.
    n, out = material(bpy, 'frost', frost)
    t = n.maths('DIVIDE', picture(n, FRAMES), 60.0)
    im, uv, parts = n.new('ShaderNodeTexImage', image=bpy.data.images['zero-frost']), n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateColor')
    n.put(uv.outputs['UV'], im.inputs[0]), n.put(im.outputs['Color'], parts.inputs[0])
    age = n.maths('SUBTRACT', t, parts.outputs[1])
    come = n.ramp(age, 0.0, 0.10)
    # (It goes in spots: the thin first.)
    thick = n.maths('ADD', n.maths('MULTIPLY', parts.outputs[0], 0.85), n.maths('MULTIPLY', parts.outputs[2], n.maths('ADD', 0.18, n.maths('MULTIPLY', im.outputs['Alpha'], 0.55))))
    gone = n.ramp(t, GO / 60 + 0.1, FRAMES / 60 - 0.06, 'LINEAR')
    much = n.maths('MULTIPLY', n.maths('MULTIPLY', come, n.ramp(n.maths('SUBTRACT', thick, n.maths('MULTIPLY', gone, 1.15)), 0.0, 0.9, 'LINEAR')), 1.15)
    none, there = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    b = n.new('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (0.46, 0.66, 0.86, 1), 0.45
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.012
    n.put(thick, bump.inputs['Height']), n.put(bump.outputs[0], b.inputs['Normal'])
    if is_fire:
        new = n.maths('MULTIPLY', come, n.maths('EXPONENT', n.maths('MULTIPLY', n.maths('MAXIMUM', age, 0.0), -8.0)))
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', new, 2.0), b.inputs['Emission Strength'])
    n.put(n.maths('MINIMUM', much, 0.92), there.inputs[0])
    n.t.links.new(none.outputs[0], there.inputs[1]), n.t.links.new(b.outputs[0], there.inputs[2]), n.t.links.new(there.outputs[0], out.inputs[0])

    # The fog.
    n, out = material(bpy, 'fog', air)
    dens, at = n.new('ShaderNodeAttribute', attribute_name='density').outputs['Fac'], n.new('ShaderNodeNewGeometry').outputs['Position']
    r = n.vec('LENGTH', n.vec('MULTIPLY', at, (1, 1, 0)))
    much = n.maths('MULTIPLY', n.maths('POWER', n.maths('MULTIPLY', dens, n.ramp(r, 1.66, 1.25)), 1.2), 9.0)
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Color'].default_value, vol.inputs['Anisotropy'].default_value = (0.82, 0.92, 1.0, 1), 0.25
    n.put(much, vol.inputs['Density'])
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    lit(bpy, is_fire, 4000, 0.65)
