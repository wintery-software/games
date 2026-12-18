"""A card burning where it is (献祭, and every card thrown away): fire eats across the paper; before it the paper browns, at it an edge
glows, behind it what is left is black, curls up and goes to flakes of ash, which the hot air takes.

1 unit is a card's height, its middle at 0; the camera is straight over it (z). Two of them: 'burn-up', a card held up (what is hot goes up
the card), and 'burn-flat', one lying on the table (it comes up at the lens). The fire and its smoke are Mantaflow's, let out where the
paper burns just then; the paper and its ash are worked out here.

What the film holds: the light of the sheet itself (its glowing edge, the gloss of the char) and how much it hides; how much is left of the
card's own face there (its colour times that), and how far aside on the card one sees it, for the curl; and, apart, the fire, the sparks and
the smoke before it, and how much they hide.
"""
import math, os, random

try:
    import numpy as np
except ImportError:
    np = None

from ice import Nodes, cells, mesh_of, moved, rough

VIEWS = {'front': 90.0}
FILMS = ('burn-up', 'burn-flat')
TILE = (416, 544)
SPAN = 1.26
LOW, TOP = -0.66, -0.66 + SPAN * TILE[1] / TILE[0]
AIM = (0, (LOW + TOP) / 2, 0)
FAR = 7.0
FPS = 60
FRAMES = 156
LAYERS = (('sheet', 'sheet', 4.0), ('cover', 'cover', 1.0), ('face', 'face', 1.0), ('across', 'aside', 'r'),
          ('air', 'air', 6.0), ('air cover', 'air', 'a'), ('up', 'aside', 'g'))
ACROSS = 4
W, H = 63 / 88, 1.0
RES = 0.0042
FLAKES = 520
# How far aside 'aside' tells (0 to 1 is ± half of it).
ASIDE = 0.4
FIRE = 160
LEAD = 1

# Where it catches: (x, y, when).
LIT = ((-0.30, -0.5, 0.0), (0.358, -0.22, 0.10), (0.10, -0.5, 0.16), (-0.358, 0.16, 0.34))


def burns(x, y):
    """When the fire is at each place (s)."""
    bent = 0.8 + 0.55 * rough(x * 3.2 + 7, y * 3.2 + 7, 51, 4)
    t = np.min([when + np.hypot(x - a, (y - b) * np.where(y > b, 0.72, 1.25)) * bent / 0.64 for a, b, when in LIT], axis=0)
    return t + 0.05 * (rough(x * 14 + 9, y * 14 + 9, 52, 3) - 0.5)


def build(bpy, work):
    s = bpy.context.scene
    # (Which way is up is each fire's own.)
    s.use_gravity = False
    rng = np.random.default_rng(17)
    nx, ny = round(W / RES) + 1, round(H / RES) + 1
    x, y = np.meshgrid(np.linspace(-W / 2, W / 2, nx), np.linspace(-H / 2, H / 2, ny))
    t = burns(x, y)
    print('burnt by', t.max())
    gy, gx = np.gradient(burns(x, y), y[:, 0], x[0])
    for _ in range(12):
        # (Smoothed: the curl is larger than the paper's grain.)
        for g in (gx, gy):
            g[1:-1, 1:-1] = (g[1:-1, 1:-1] * 2 + g[2:, 1:-1] + g[:-2, 1:-1] + g[1:-1, 2:] + g[1:-1, :-2]) / 6
    long = np.maximum(np.hypot(gx, gy), 0.3)
    way = np.stack([gx / long, gy / long, np.zeros_like(x)], -1).reshape(-1, 3)
    seeds = np.stack([rng.uniform(-W / 2, W / 2, FLAKES), rng.uniform(-H / 2, H / 2, FLAKES)], 1)
    of, _ = cells(x + 0.05 * (rough(x * 9 + 3, y * 9 + 3, 53) - 0.5), y + 0.05 * (rough(x * 9 + 3, y * 9 + 3, 54) - 0.5), seeds)
    index = np.arange(nx * ny).reshape(ny, nx)
    quad = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
    part = of.ravel()[quad[:, 0]]
    key = quad * 1000 + part[:, None]
    names, back = np.unique(key.ravel(), return_inverse=True)
    v, k = names // 1000, names % 1000
    go = burns(seeds[:, 0], seeds[:, 1]) + 0.2 + rng.uniform(0, 0.24, FLAKES)
    # (None gone before the fire has been all over it.)
    late = np.zeros(FLAKES)
    np.maximum.at(late, k, t.ravel()[v])
    go = np.maximum(go, late + 0.05)
    axis = rng.normal(0, 1, (FLAKES, 3)) * (1, 1, 0.6)
    axis /= np.linalg.norm(axis, axis=1)[:, None]
    flat = np.stack([x.ravel()[v], y.ravel()[v], np.zeros(len(v))], 1)
    sheet = mesh_of(bpy, 'sheet', flat, back.reshape(-1, 4), True, burns=t.ravel()[v], way=way[v], middle=np.concatenate([seeds, np.zeros((FLAKES, 1))], 1)[k],
                    go=go[k], speed=np.concatenate([rng.normal(0, 0.13, (FLAKES, 2)), rng.uniform(0.0, 0.25, (FLAKES, 1))], 1)[k], axis=axis[k], spin=rng.uniform(1.5, 7, FLAKES)[k],
                    life=rng.uniform(0.35, 1.0, FLAKES)[k], at=flat, wave=rng.uniform(0, 6.28, FLAKES)[k])
    sheet['is flat'] = 0.0

    def curl(n, time, pos):
        """The sheet before any of it is ash: it lifts where it burns, and is drawn back towards what is whole."""
        age = n.maths('SUBTRACT', time, n.attr('burns'))
        k = n.ramp(age, -0.16, 0.30)
        back_ = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.attr('way', 'FLOAT_VECTOR'), back_.inputs[0]), n.put(n.maths('MULTIPLY', k, 0.045), back_.inputs['Scale'])
        noise = n.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 7
        n.put(pos, noise.inputs['Vector'])
        up = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('ADD', n.maths('MULTIPLY', n.maths('POWER', k, 1.6), 0.13), n.maths('MULTIPLY', n.maths('MULTIPLY', k, 0.10), n.maths('SUBTRACT', noise.outputs[0], 0.5))), up.inputs[2])
        return n.vec('ADD', n.vec('ADD', pos, back_.outputs[0]), up.outputs[0]), age

    def gone(n, time, pos):
        place, age = curl(n, time, pos)
        middle, _ = curl(n, time, n.attr('middle', 'FLOAT_VECTOR'))
        t = n.maths('MAXIMUM', n.maths('SUBTRACT', time, n.attr('go')), 0.0)
        turn = n.new('ShaderNodeVectorRotate', rotation_type='AXIS_ANGLE')
        n.put(place, turn.inputs['Vector']), n.put(middle, turn.inputs['Center']), n.put(n.attr('axis', 'FLOAT_VECTOR'), turn.inputs['Axis'])
        n.put(n.maths('MULTIPLY', n.attr('spin'), n.maths('MULTIPLY', t, n.ramp(t, 0.0, 0.25))), turn.inputs['Angle'])
        size = n.ramp(n.maths('DIVIDE', t, n.attr('life')), 1.0, 0.15)
        arm, drift = (n.new('ShaderNodeVectorMath', operation='SCALE') for _ in range(2))
        n.put(n.vec('SUBTRACT', turn.outputs[0], middle), arm.inputs[0]), n.put(size, arm.inputs['Scale'])
        n.put(n.attr('speed', 'FLOAT_VECTOR'), drift.inputs[0]), n.put(t, drift.inputs['Scale'])
        # (Up with the hot air, from side to side in it: up the card, or at the lens.)
        rise = n.maths('ADD', n.maths('MULTIPLY', t, 0.10), n.maths('MULTIPLY', n.maths('MULTIPLY', t, t), 0.55))
        side = n.maths('MULTIPLY', n.maths('SINE', n.maths('ADD', n.maths('MULTIPLY', t, 7.0), n.attr('wave'))), n.maths('MULTIPLY', t, 0.07))
        held = n.new('ShaderNodeValue')
        held.label = 'flat'
        up = n.new('ShaderNodeCombineXYZ')
        n.put(side, up.inputs[0]), n.put(n.maths('MULTIPLY', rise, n.maths('SUBTRACT', 1.0, held.outputs[0])), up.inputs[1]), n.put(n.maths('MULTIPLY', rise, n.maths('ADD', 0.25, held.outputs[0])), up.inputs[2])
        return n.vec('ADD', n.vec('ADD', middle, arm.outputs[0]), n.vec('ADD', drift.outputs[0], up.outputs[0])), n.maths('LESS_THAN', size, 0.01)
    moved(bpy, sheet, gone)

    # Where the fire comes out: the sheet where it burns just now.
    front = mesh_of(bpy, 'front', flat, back.reshape(-1, 4), True, burns=t.ravel()[v], way=way[v])
    front.hide_render = True
    front.display_type = 'WIRE'

    def alight(n, time, pos):
        place, age = curl(n, time, pos)
        return place, n.maths('SUBTRACT', 1.0, n.maths('MULTIPLY', n.maths('GREATER_THAN', age, -0.015), n.maths('LESS_THAN', age, 0.075)))
    moved(bpy, front, alight)
    w = front.modifiers.new('fluid', 'FLUID')
    w.fluid_type = 'FLOW'
    w = w.flow_settings
    w.flow_type, w.flow_behavior, w.flow_source = 'BOTH', 'INFLOW', 'MESH'
    w.use_plane_init, w.surface_distance = True, 0.9
    w.fuel_amount, w.density, w.temperature = 1.5, 0.3, 2.6
    w.smoke_color = (0.5, 0.47, 0.44)
    w.use_initial_velocity, w.velocity_factor, w.velocity_random = True, 0.0, 0.35
    tex = bpy.data.textures.new('patches', 'CLOUDS')
    tex.noise_scale, tex.contrast, tex.intensity = 0.10, 2.4, 0.95
    w.use_texture, w.noise_texture, w.texture_size = True, tex, 0.7
    tongues = w
    for f in range(0, FRAMES, 6):
        tongues.texture_offset = f * 0.035
        tongues.keyframe_insert('texture_offset', frame=f)

    for film in FILMS:
        isflat = film == 'burn-flat'
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, (LOW + TOP) / 2 + 0.06, 0.33))
        o = bpy.context.object
        o.name = 'fire ' + film
        o.scale = (SPAN + 0.1, TOP - LOW + 0.16, 0.86)
        o.display_type = 'WIRE'
        d = o.modifiers.new('fluid', 'FLUID')
        d.fluid_type = 'DOMAIN'
        d = d.domain_settings
        d.domain_type, d.resolution_max = 'GAS', FIRE
        d.cache_directory, d.cache_type = os.path.join(work, 'cache-' + film), 'ALL'
        d.cache_frame_start, d.cache_frame_end = 0, FRAMES
        d.use_adaptive_domain, d.use_adaptive_timesteps, d.cfl_condition, d.timesteps_min, d.timesteps_max = False, True, 3, 1, 6
        d.gravity = (0, 0, -9.81) if isflat else (0, -9.81, 0)
        pace(d, film)
        d.vorticity = 0.12
        d.burning_rate, d.flame_smoke, d.flame_vorticity, d.flame_ignition, d.flame_max_temp = 0.72, 1.0, 0.45, 1.5, 3.0
        d.use_dissolve_smoke, d.dissolve_speed, d.use_dissolve_smoke_log = True, 70, True
        d.use_noise = False
        for side in ('front', 'back', 'left', 'right', 'top', 'bottom'):
            setattr(d, 'use_collision_border_' + side, False)

    # Sparks off its edge.
    sv, sf, given = [], [], []
    spots = rng.integers(0, nx * ny, 260)
    for i in spots:
        n, size = len(sv), 0.0011 + 0.0021 * rng.random() ** 2
        p = np.array([x.ravel()[i], y.ravel()[i], 0.05])
        for c in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            sv.append(p + np.array(c) * size)
        sf += [[n + a, n + b, n + c] for a, b, c in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        given.append((*p, t.ravel()[i] + rng.uniform(0, 0.4), *(rng.normal(0, 0.2, 2)), rng.uniform(0.1, 0.4), rng.uniform(0.25, 0.9), rng.uniform(0, 6.28)))
    g = np.repeat(np.array(given), 6, 0)
    sparks = mesh_of(bpy, 'sparks', np.array(sv), sf, False, root=g[:, :3], born=g[:, 3], speed=g[:, 4:7], life=g[:, 7], wave=g[:, 8])

    def fly(n, time, pos):
        age = n.maths('SUBTRACT', time, n.attr('born'))
        size = n.ramp(n.maths('DIVIDE', age, n.attr('life')), 1.0, 0.3)
        r = n.attr('root', 'FLOAT_VECTOR')
        arm, drift = (n.new('ShaderNodeVectorMath', operation='SCALE') for _ in range(2))
        n.put(n.vec('SUBTRACT', pos, r), arm.inputs[0]), n.put(size, arm.inputs['Scale'])
        n.put(n.attr('speed', 'FLOAT_VECTOR'), drift.inputs[0]), n.put(age, drift.inputs['Scale'])
        rise = n.maths('ADD', n.maths('MULTIPLY', age, 0.45), n.maths('MULTIPLY', n.maths('MULTIPLY', age, age), 0.5))
        held = n.new('ShaderNodeValue')
        held.label = 'flat'
        up = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('MULTIPLY', n.maths('SINE', n.maths('ADD', n.maths('MULTIPLY', age, 13.0), n.attr('wave'))), n.maths('MULTIPLY', age, 0.06)), up.inputs[0])
        n.put(n.maths('MULTIPLY', rise, n.maths('SUBTRACT', 1.0, held.outputs[0])), up.inputs[1]), n.put(n.maths('MULTIPLY', rise, n.maths('ADD', 0.2, held.outputs[0])), up.inputs[2])
        return n.vec('ADD', n.vec('ADD', r, arm.outputs[0]), n.vec('ADD', drift.outputs[0], up.outputs[0])), n.maths('MAXIMUM', n.maths('LESS_THAN', age, 0.0), n.maths('LESS_THAN', size, 0.01))
    moved(bpy, sparks, fly)


def pace(d, film):
    # (Up the card it has farther to go, and is seen to.)
    d.time_scale, d.beta = (2.0, 3.2) if film == 'burn-flat' else (1.5, 1.9)
    d.alpha = 0.2


WANTED = FILMS


def sim(bpy, work):
    import shutil
    for film in WANTED:
        o = bpy.data.objects['fire ' + film]
        o.hide_viewport = False
        bpy.context.view_layer.update()
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            if o.modifiers['fluid'].domain_settings.has_cache_baked_any:
                bpy.ops.fluid.free_all()
        pace(o.modifiers['fluid'].domain_settings, film)
        o.modifiers['fluid'].domain_settings.cache_directory = os.path.join(work, 'cache-' + film)
        shutil.rmtree(os.path.join(work, 'cache-' + film), ignore_errors=True)
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            print('fire', film, bpy.ops.fluid.bake_all())


def dress(bpy, film, of):
    """For a pass: 'sheet', the paper's own light (the card's face black); 'face', how much is left of that face; 'aside', where on the card it is seen; 'air', the fire, sparks and smoke before it."""
    s = bpy.context.scene
    from mathutils import Vector
    isflat = film == 'burn-flat'
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    for g in bpy.data.node_groups:
        for x in g.nodes:
            if x.label == 'flat':
                x.outputs[0].default_value = 1.0 if isflat else 0.0
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 5, 1, 12
    s.cycles.volume_step_rate = 0.6
    made = {}

    def new(name):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.clear()
        n = Nodes(mat.node_tree, 'shader')
        made[name] = mat
        return n, n.new('ShaderNodeOutputMaterial')

    def attr(n, name, out='Fac'):
        return n.new('ShaderNodeAttribute', attribute_name=name).outputs[out]

    def clock(n):
        v = n.new('ShaderNodeValue')
        v.outputs[0].driver_add('default_value').driver.expression = f'frame/{FPS}'
        return v.outputs[0]

    def colours(n, v, *stops):
        c = n.new('ShaderNodeValToRGB')
        e = c.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (p, rgb) in zip(e, stops):
            el.position, el.color = p, (*rgb, 1)
        n.put(v, c.inputs[0])
        return c.outputs[0]

    n, out = new('paper')
    t, at = clock(n), attr(n, 'at', 'Vector')
    age = n.maths('SUBTRACT', t, attr(n, 'burns'))
    fine = n.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = 26, 6
    n.put(at, fine.inputs['Vector'])
    rag = n.maths('MULTIPLY', n.maths('SUBTRACT', fine.outputs[0], 0.5), 0.10)
    ragged = n.maths('ADD', age, rag)
    if of == 'face':
        # Whole, then brown, then black.
        c = colours(n, n.ramp(ragged, -0.17, 0.02, 'LINEAR'), (0.0, (1, 1, 1)), (0.35, (0.92, 0.78, 0.55)), (0.65, (0.42, 0.22, 0.09)), (0.9, (0.04, 0.025, 0.02)), (1.0, (0, 0, 0)))
        # (As the room's light falls on it, where it bends away from flat.)
        turned = n.new('ShaderNodeNewGeometry').outputs['Normal']
        lit = n.maths('ABSOLUTE', n.vec('DOT_PRODUCT', turned, tuple(Vector((0.05, 0.5, 0.86)).normalized())))
        e = n.new('ShaderNodeEmission')
        mul = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(c, mul.inputs[0]), n.put(n.maths('MINIMUM', n.maths('DIVIDE', lit, 0.8597), 1.0), mul.inputs['Scale'])
        n.put(mul.outputs[0], e.inputs['Color'])
        n.t.links.new(e.outputs[0], out.inputs[0])
    elif of == 'aside':
        where = n.new('ShaderNodeNewGeometry').outputs['Position']
        off = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', at, where), off.inputs[0])
        off.inputs['Scale'].default_value = 1 / ASIDE
        half = n.vec('ADD', off.outputs[0], (0.5, 0.5, 0.5))
        e = n.new('ShaderNodeEmission')
        n.put(n.vec('MINIMUM', n.vec('MAXIMUM', half, (0, 0, 0)), (1, 1, 1)), e.inputs['Color'])
        n.t.links.new(e.outputs[0], out.inputs[0])
    elif of == 'sheet':
        # The glowing edge; embers left here and there in the black, going out; ash going grey.
        edge = n.maths('MULTIPLY', n.ramp(ragged, -0.012, 0.004), n.ramp(ragged, 0.055, 0.012))
        crawl = n.new('ShaderNodeTexNoise', noise_dimensions='4D')
        crawl.inputs['Scale'].default_value, crawl.inputs['Detail'].default_value = 17, 4
        n.put(at, crawl.inputs['Vector']), n.put(n.maths('MULTIPLY', t, 2.2), crawl.inputs['W'])
        left = n.maths('MULTIPLY', n.ramp(crawl.outputs[0], 0.56, 0.70), n.maths('MULTIPLY', n.ramp(ragged, 0.0, 0.04), n.ramp(ragged, 0.75, 0.10)))
        hot = n.maths('ADD', edge, n.maths('MULTIPLY', left, 0.45))
        glow = n.new('ShaderNodeEmission')
        n.put(colours(n, hot, (0.0, (0, 0, 0)), (0.25, (0.55, 0.035, 0.002)), (0.6, (1.0, 0.16, 0.012)), (1.0, (1.0, 0.42, 0.07))), glow.inputs['Color'])
        n.put(n.maths('MULTIPLY', n.maths('POWER', hot, 1.3), 5.5), glow.inputs['Strength'])
        char = n.new('ShaderNodeBsdfPrincipled')
        n.put(colours(n, n.ramp(ragged, 0.15, 0.85, 'LINEAR'), (0.0, (0.010, 0.009, 0.009)), (0.5, (0.022, 0.021, 0.021)), (1.0, (0.16, 0.155, 0.15))), char.inputs['Base Color'])
        char.inputs['Roughness'].default_value = 0.55
        bump = n.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.6, 0.01
        n.put(fine.outputs[0], bump.inputs['Height'])
        n.t.links.new(bump.outputs[0], char.inputs['Normal'])
        # (The card's face is the game's: black here.)
        black = n.new('ShaderNodeEmission')
        black.inputs['Strength'].default_value = 0
        mix, both = n.new('ShaderNodeMixShader'), n.new('ShaderNodeAddShader')
        n.put(n.ramp(ragged, -0.05, 0.0), mix.inputs[0])
        n.t.links.new(black.outputs[0], mix.inputs[1]), n.t.links.new(char.outputs[0], mix.inputs[2])
        n.t.links.new(mix.outputs[0], both.inputs[0]), n.t.links.new(glow.outputs[0], both.inputs[1])
        n.t.links.new(both.outputs[0], out.inputs[0])
    n, out = new('spark')
    e = n.new('ShaderNodeEmission')
    e.inputs['Color'].default_value, e.inputs['Strength'].default_value = (1.0, 0.22, 0.025, 1), 22
    n.t.links.new(e.outputs[0], out.inputs[0])

    n, out = new('fire')
    flame, dens = attr(n, 'flame'), attr(n, 'density')
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (0.36, 0.33, 0.31, 1)
    # (A flame hides a little of what is behind it: over a white card it would be no colour at all.)
    n.put(n.maths('ADD', n.maths('MULTIPLY', n.ramp(dens, 0.02, 1.0, 'LINEAR'), 8.0), n.maths('MULTIPLY', n.ramp(flame, 0.04, 0.7), 42.0)), vol.inputs['Density'])
    n.put(colours(n, flame, (0.0, (0.8, 0.04, 0.002)), (0.4, (1.0, 0.15, 0.008)), (0.8, (1.0, 0.36, 0.045)), (1.0, (1.0, 0.60, 0.17))), vol.inputs['Emission Color'])
    n.put(n.maths('MULTIPLY', n.maths('POWER', n.ramp(flame, 0.06, 0.9), 1.5), 26.0), vol.inputs['Emission Strength'])
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    for name, mat in (('sheet', 'paper'), ('sparks', 'spark'), *(('fire ' + f, 'fire') for f in FILMS)):
        o = bpy.data.objects[name]
        o.data.materials.clear()
        o.data.materials.append(made[mat])
    bpy.data.objects['sheet'].hide_render = of == 'air'
    bpy.data.objects['sparks'].hide_render = of != 'air'
    for f in FILMS:
        o = bpy.data.objects['fire ' + f]
        o.hide_render = of != 'air' or f != film
        o.hide_viewport = f != film

    def lamp(where, to, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = where
        o.rotation_euler = (Vector(to) - Vector(where)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    lamp((0.3, 3.0, 3.4), (0, 0, 0), 2.0, 130, (1.0, 0.95, 0.88))
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.09, 0.08, 1)
