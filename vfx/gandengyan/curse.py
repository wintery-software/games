"""A curse: a sigil burns itself into the baize under whom it is on. The fire runs along its strokes from its seven points; they glow
like embers in a black crust, low flames on them, and a dark smoke winds up off it; then the flames go out and the embers cool.

1 unit is 100 mm on the table, the sigil's middle at 0 and its outer ring 1 unit out. Flames and smoke are
worked out where they are seen, each bit of them by the stroke it came off. It is filmed by two layers, what is in the baize and what is over it (the cards lie between the
two), and twice each: by the room's lamp, and by the fire's own light alone, in no colour, for the game to give it the card's.
"""
import math, os, random

try:
    import numpy as np
except ImportError:
    np = None

from ice import Nodes, mesh_of, moved

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 704)
AIM = (0, 0, 0.42)
FAR = 26.0
SPAN = 3.2
# All alight by, let go from, and all (60 a second).
UP, GO, FRAMES = 40, 100, 162
LAYERS = (('under', 'under', 1.0), ('under cover', 'under', 'a'), ('under glow', 'under fire', 4.0),
          ('over', 'over', 1.0), ('over cover', 'over', 'a'), ('over glow', 'over fire', 4.0))
ACROSS = 3
BOX = (3.0, 3.0, 1.9)
# The picture of its strokes: this many dots to a side, this many units; and how far from a stroke it tells (units).
DOTS, SIDE, NEAR = 1536, 2.6, 0.16
POINTS = 7


def strokes():
    """Each stroke: its corners, how wide, and when the fire is at each corner (0 to 1)."""
    rnd = random.Random(13)
    out = []
    tip = lambda i, r=1.0: (r * math.sin(2 * math.pi * i / POINTS), r * math.cos(2 * math.pi * i / POINTS))
    part = 2 * math.pi / POINTS
    # The rings: from each point, both ways, to meet half way.
    for r, w, since, long in ((1.0, 0.03, 0.0, 0.2), (0.82, 0.016, 0.16, 0.24)):
        for i in range(POINTS):
            for way in (-1, 1):
                n = 14
                a = [i * part + way * part / 2 * k / n for k in range(n + 1)]
                out.append(([(r * math.sin(x), r * math.cos(x)) for x in a], w, [since + long * k / n for k in range(n + 1)]))
    # The star: across from point to point.
    for i in range(POINTS):
        a, b = tip(i, 0.82), tip(i + 3, 0.82)
        n = 24
        out.append(([(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)], 0.022, [0.2 + 0.55 * k / n for k in range(n + 1)]))
    # Marks between the rings, each a stem and what hangs on it.
    for i in range(POINTS * 3):
        if i % 3 == 0:
            continue
        a = i * part / 3
        c, s = math.cos(a), math.sin(a)
        at = lambda x, y: ((0.91 + y) * s + x * c, (0.91 + y) * c - x * s)
        stem = rnd.uniform(-0.016, 0.016)
        lines = [[(stem, -0.055), (stem, 0.055)]]
        for _ in range(rnd.randint(2, 3)):
            y, side = rnd.uniform(-0.04, 0.05), rnd.choice((-1, 1))
            lines.append([(stem, y), (stem + side * rnd.uniform(0.03, 0.05), y + rnd.uniform(-0.04, 0.04))])
        since = rnd.uniform(0.35, 0.7)
        for line in lines:
            out.append(([at(*p) for p in line], 0.014, [since, since + 0.08]))
    # An eye at its middle, upright.
    n = 20
    for side in (-1, 1):
        line = [(side * 0.15 * math.sin(math.pi * k / n), 0.3 * math.cos(math.pi * k / n)) for k in range(n + 1)]
        out.append((line, 0.022, [0.7 + 0.2 * k / n for k in range(n + 1)]))
    out.append(([(0, 0.14), (0, 0), (0, -0.14)], 0.05, [0.95, 0.9, 0.95]))
    for r, ways in ((0.4, 24),):
        for i in range(ways):
            a, b = 2 * math.pi * i / ways, 2 * math.pi * (i + 0.6) / ways
            out.append(([(r * math.sin(a), r * math.cos(a)), (r * math.sin(b), r * math.cos(b))], 0.014, [0.62, 0.66]))
    # (Drawn by a hand: nothing in it quite true.)
    bent = lambda x, y: (x + 0.010 * math.sin(7.1 * y + 1) + 0.005 * math.sin(19 * y), y + 0.010 * math.sin(6.3 * x + 2) + 0.005 * math.sin(23 * x + 1))
    return [([bent(*p) for p in line], w, when) for line, w, when in out]


def drawn(path, bpy):
    """The strokes as a picture: red, how far from the nearest one's edge; green, when the fire is there."""
    side = np.linspace(-SIDE / 2, SIDE / 2, DOTS, dtype=np.float32)
    far, when = np.full((DOTS, DOTS), NEAR, np.float32), np.ones((DOTS, DOTS), np.float32)
    dot = lambda v: int(np.clip((v + SIDE / 2) / SIDE * (DOTS - 1), 0, DOTS - 1))
    for line, w, at in strokes():
        for (a, b), (ta, tb) in zip(zip(line, line[1:]), zip(at, at[1:])):
            x0, x1 = dot(min(a[0], b[0]) - NEAR - w), dot(max(a[0], b[0]) + NEAR + w) + 1
            y0, y1 = dot(min(a[1], b[1]) - NEAR - w), dot(max(a[1], b[1]) + NEAR + w) + 1
            x, y = side[None, x0:x1], side[y0:y1, None]
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = np.clip(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1)
            d = np.hypot(x - a[0] - t * dx, y - a[1] - t * dy) - w / 2
            near = d < far[y0:y1, x0:x1]
            far[y0:y1, x0:x1][near] = d[near]
            when[y0:y1, x0:x1][near] = (ta + t * (tb - ta))[near]
    px = np.ones((DOTS, DOTS, 4), np.float32)
    px[..., 0], px[..., 1], px[..., 2] = np.clip((far + 0.04) / (NEAR + 0.04), 0, 1), np.clip(when, 0, 1), 0
    old = bpy.data.images.get('curse-lines.png')
    if old:
        bpy.data.images.remove(old)
    im = bpy.data.images.new('curse-lines.png', DOTS, DOTS, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw, im.file_format = path, 'PNG'
    im.save()
    bpy.data.images.remove(im)


def build(bpy, work):
    drawn(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'curse-lines.png'), bpy)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, BOX[2] / 2 + 0.003))
    air = bpy.context.object
    air.name, air.scale = 'air', BOX

    # Sparks off it.
    rng = np.random.default_rng(6)
    lines = strokes()
    verts, faces, given, starts = [], [], [], []
    ball = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)])
    for i in range(420):
        line, _, at = lines[rng.integers(len(lines))]
        k = rng.integers(len(line))
        n = len(verts)
        size = rng.uniform(0.0035, 0.0085)
        verts += list(ball * rng.uniform(0.6, 1.3, (6, 3)) * size)
        faces += [[n + a, n + b, n + c] for a, b, c in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))]
        born = (at[k] * (UP - 10) + (rng.uniform(0, 8) if rng.random() < 0.4 else rng.uniform(0, GO - 10))) / 60
        given.append((born, rng.uniform(0.35, 1.0), rng.uniform(0.7, 2.2), rng.uniform(0, 6.283), rng.uniform(0.02, 0.09)))
        starts.append((*line[k], 0.02))
    g, p = np.repeat(np.array(given), 6, 0), np.repeat(np.array(starts), 6, 0)
    sparks = mesh_of(bpy, 'sparks', np.array(verts), faces, False, born=g[:, 0], life=g[:, 1], climb=g[:, 2], phase=g[:, 3], sway=g[:, 4], start=p)

    def how(n, time, pos):
        age = n.maths('SUBTRACT', time, n.attr('born'))
        t = n.maths('DIVIDE', age, n.attr('life'))
        gone = n.maths('ADD', n.maths('LESS_THAN', t, 0.0), n.maths('GREATER_THAN', t, 1.0))
        left = n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, gone), n.maths('SUBTRACT', 1.0, n.maths('POWER', n.maths('MAXIMUM', t, 0.0), 3.0)))
        own = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(pos, own.inputs[0]), n.put(left, own.inputs['Scale'])
        at = n.new('ShaderNodeCombineXYZ')
        swing = n.maths('ADD', n.maths('MULTIPLY', age, 7.0), n.attr('phase'))
        wide = n.maths('MULTIPLY', n.attr('sway'), n.maths('MULTIPLY', t, 2.0))
        n.put(n.maths('MULTIPLY', n.maths('SINE', swing), wide), at.inputs[0])
        n.put(n.maths('MULTIPLY', n.maths('COSINE', n.maths('MULTIPLY', swing, 0.8)), wide), at.inputs[1])
        n.put(n.maths('MULTIPLY', n.attr('climb'), n.maths('MULTIPLY', age, n.maths('SUBTRACT', 1.25, n.maths('MULTIPLY', t, 0.4)))), at.inputs[2])
        # (Round its middle as they go up, as the smoke does.)
        turn = n.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS')
        n.put(n.vec('ADD', n.attr('start', 'FLOAT_VECTOR'), at.outputs[0]), turn.inputs['Vector'])
        n.put(n.maths('MULTIPLY', age, 0.7), turn.inputs['Angle'])
        return n.vec('ADD', own.outputs[0], turn.outputs[0]), gone
    moved(bpy, sparks, how, False)

    bpy.ops.mesh.primitive_plane_add(size=SIDE, location=(0, 0, 0.001))
    bpy.context.object.name = 'burnt'


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    """'under', what is in the baize, 'over', what is over it: by the lamp, or ('… fire') by the fire alone."""
    from mathutils import Vector
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 4, 1, 16
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.18, 768
    air, burnt, sparks = (bpy.data.objects[k] for k in ('air', 'burnt', 'sparks'))
    air.visible_camera = sparks.visible_camera = not is_under
    burnt.visible_camera = is_under

    def new(name, *on):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.clear()
        for o in on:
            o.data.materials.clear()
            o.data.materials.append(mat)
        n = Nodes(mat.node_tree, 'shader')
        return n, n.new('ShaderNodeOutputMaterial')

    def picture(n):
        v = n.new('ShaderNodeValue')
        v.outputs[0].default_value = 0
        v.outputs[0].keyframe_insert('default_value', frame=0)
        v.outputs[0].default_value = FRAMES
        v.outputs[0].keyframe_insert('default_value', frame=FRAMES)
        a = n.t.animation_data.action
        for c in a.layers[0].strips[0].channelbags[0].fcurves if hasattr(a, 'layers') and a.layers else a.fcurves:
            for k in c.keyframe_points:
                k.interpolation = 'LINEAR'
        return v.outputs[0]

    def drawing(n, at):
        """The strokes' picture where `at` is: how far from the nearest (units), and when the fire is there (0 to 1)."""
        im = n.new('ShaderNodeTexImage', interpolation='Cubic', extension='EXTEND')
        here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'curse-lines.png')
        im.image = bpy.data.images.get('curse-lines.png') or bpy.data.images.load(here)
        im.image.colorspace_settings.name = 'Non-Color'
        n.put(n.vec('ADD', n.vec('DIVIDE', at, (SIDE, SIDE, 1)), (0.5, 0.5, 0)), im.inputs[0])
        told = n.new('ShaderNodeSeparateColor')
        n.put(im.outputs[0], told.inputs[0])
        return n.maths('SUBTRACT', n.maths('MULTIPLY', told.outputs[0], NEAR + 0.04), 0.04), told.outputs[1]

    # The crust, and the embers in it.
    n, out = new('burnt', burnt)
    at = n.new('ShaderNodeTexCoord').outputs['Object']
    d, when = drawing(n, at)
    f = picture(n)

    def noise(scale, detail=4.0, w=None, rough=0.55):
        x = n.new('ShaderNodeTexNoise', noise_dimensions='4D' if w is not None else '3D')
        n.put(at, x.inputs['Vector'])
        x.inputs['Scale'].default_value, x.inputs['Detail'].default_value, x.inputs['Roughness'].default_value = scale, detail, rough
        if w is not None:
            n.put(w, x.inputs['W'])
        return x.outputs[0]
    ragged = noise(26, 6, rough=0.65)
    d = n.maths('ADD', d, n.maths('MULTIPLY', n.maths('SUBTRACT', ragged, 0.5), 0.05))
    since = n.maths('SUBTRACT', f, n.maths('MULTIPLY', when, UP - 10))
    on = n.ramp(since, 0.0, 6.0)
    # Cooling: here sooner, there later.
    patches = noise(9, 3)
    cool = n.maths('SUBTRACT', 1.0, n.ramp(f, n.maths('ADD', GO - 6, n.maths('MULTIPLY', patches, 26)), n.maths('ADD', GO + 22, n.maths('MULTIPLY', patches, 46))))
    # (The crust goes back from its edges as it goes cold: there is no mark left on a table.)
    ebb = n.maths('MULTIPLY', n.ramp(f, GO + 14, FRAMES - 4), 0.085)
    crust = n.maths('MULTIPLY', n.ramp(n.maths('ADD', d, ebb), 0.05, 0.022), on)
    cracks = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    n.put(at, cracks.inputs['Vector'])
    cracks.inputs['Scale'].default_value = 38
    crack = n.ramp(cracks.outputs[0], 0.16, 0.0)
    breath = n.ramp(noise(5, 2, n.maths('MULTIPLY', f, 0.035)), 0.3, 0.72)
    core = n.ramp(d, 0.010, -0.012)
    heat = n.maths('MULTIPLY', core, n.maths('ADD', 0.06, n.maths('ADD', n.maths('MULTIPLY', crack, 0.45), n.maths('MULTIPLY', n.maths('POWER', n.ramp(noise(17, 6, n.maths('MULTIPLY', f, 0.02), 0.7), 0.36, 0.7), 1.6), 1.1))))
    heat = n.maths('ADD', heat, n.maths('MULTIPLY', n.ramp(d, 0.034, 0.0), 0.025))
    heat = n.maths('MULTIPLY', n.maths('MULTIPLY', heat, n.maths('MULTIPLY', on, cool)), n.maths('ADD', 0.45, n.maths('MULTIPLY', breath, 1.2)))
    # (Whitest as the fire first gets there.)
    heat = n.maths('MULTIPLY', heat, n.maths('ADD', 1.0, n.maths('MULTIPLY', n.ramp(since, 16.0, 2.0), 1.6)))
    body, clear, mix = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    ash = n.new('ShaderNodeMix', data_type='RGBA')
    n.put(n.ramp(ragged, 0.45, 0.75), ash.inputs[0])
    ash.inputs[6].default_value, ash.inputs[7].default_value = (0.012, 0.010, 0.009, 1), (0.10, 0.09, 0.085, 1)
    n.put(ash.outputs[2], body.inputs['Base Color'])
    body.inputs['Roughness'].default_value = 0.85
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.02
    n.put(n.maths('ADD', n.maths('MULTIPLY', n.ramp(d, -0.02, 0.02), 0.7), n.maths('MULTIPLY', ragged, 0.8)), bump.inputs['Height'])
    n.put(bump.outputs[0], body.inputs['Normal'])
    if is_fire:
        body.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', heat, 1.5), body.inputs['Emission Strength'])
    n.put(crust, mix.inputs[0])
    n.t.links.new(clear.outputs[0], mix.inputs[1]), n.t.links.new(body.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])

    # The flames and the smoke: off the strokes, drawn up and torn, the more the higher, and wound round its middle as they go.
    n, out = new('air', air)
    f = picture(n)
    t = n.maths('DIVIDE', f, 60.0)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    local = n.new('ShaderNodeSeparateXYZ')
    n.put(at, local.inputs[0])
    x, y, z = local.outputs
    r = n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', x, x), n.maths('MULTIPLY', y, y)))

    def blown(scale, climb, much, twist, seed):
        """Where what is here now came off the baize."""
        o = n.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS')
        n.put(at, o.inputs['Vector']), n.put(n.maths('MULTIPLY', z, twist), o.inputs['Angle'])
        up = n.new('ShaderNodeCombineXYZ')
        up.inputs[0].default_value = seed
        n.put(n.maths('MULTIPLY', t, -climb), up.inputs[2])
        v = n.new('ShaderNodeTexNoise')
        n.put(n.vec('ADD', n.vec('MULTIPLY', at, (1, 1, 0.62)), up.outputs[0]), v.inputs['Vector'])
        v.inputs['Scale'].default_value, v.inputs['Detail'].default_value, v.inputs['Roughness'].default_value = scale, 4.0, 0.6
        off = n.new('ShaderNodeVectorMath', operation='SCALE')
        n.put(n.vec('SUBTRACT', v.outputs['Color'], (0.5, 0.5, 0.5)), off.inputs[0]), n.put(n.maths('MULTIPLY', n.maths('POWER', z, 0.8), much), off.inputs['Scale'])
        return n.vec('MULTIPLY', n.vec('ADD', o.outputs[0], off.outputs[0]), (1, 1, 0)), v.outputs[0]

    def cooling(after, long):
        return n.ramp(f, GO + after + long, GO + after)
    inside = n.maths('MULTIPLY', n.ramp(r, 1.46, 1.2), n.ramp(z, BOX[2], BOX[2] * 0.55))
    # Flames: tongues, here and there along the strokes, never the same ones for long.
    foot, lick = blown(5.5, 1.5, 1.5, 0.5, 0.0)
    d, when = drawing(n, foot)
    since = n.maths('SUBTRACT', f, n.maths('MULTIPLY', when, UP - 10))
    where = n.new('ShaderNodeTexNoise', noise_dimensions='4D')
    n.put(foot, where.inputs['Vector']), n.put(n.maths('MULTIPLY', t, 1.5), where.inputs['W'])
    where.inputs['Scale'].default_value, where.inputs['Detail'].default_value = 4.2, 2.0
    # (They leap up as the fire first gets there, and burn low after.)
    tall = n.maths('MULTIPLY', n.maths('MULTIPLY', n.ramp(since, 0.0, 5.0), cooling(0, 22)), n.maths('ADD', n.maths('MULTIPLY', n.ramp(where.outputs[0], 0.40, 0.68), 0.36), n.maths('MULTIPLY', n.ramp(since, 22.0, 5.0), 0.30)))
    body = n.maths('SUBTRACT', 1.0, n.maths('DIVIDE', z, n.maths('MAXIMUM', tall, 0.001)))
    thin = n.maths('DIVIDE', d, n.maths('ADD', 0.012, n.maths('MULTIPLY', n.maths('MAXIMUM', body, 0.0), 0.040)))
    fire = n.maths('MULTIPLY', n.maths('POWER', n.ramp(thin, 1.0, 0.0), 1.5), n.ramp(body, 0.0, 0.55))
    fire = n.maths('MULTIPLY', fire, n.ramp(lick, 0.3, 0.62))
    # Smoke, black: off all of it, in strands that part the higher they are.
    root, drift = blown(2.6, 0.55, 1.35, 0.75, 4.0)
    d2, when2 = drawing(n, root)
    since2 = n.maths('SUBTRACT', n.maths('SUBTRACT', f, n.maths('MULTIPLY', when2, UP - 10)), n.maths('MULTIPLY', z, 34.0))
    gone = n.maths('SUBTRACT', 1.0, n.ramp(n.maths('SUBTRACT', f, n.maths('MULTIPLY', z, 22.0)), GO + 8, GO + 36))
    strand = n.maths('POWER', n.ramp(d2, n.maths('ADD', 0.05, n.maths('MULTIPLY', z, 0.06)), 0.0), 1.2)
    soot = n.maths('MULTIPLY', n.maths('MULTIPLY', strand, n.ramp(drift, 0.40, 0.66)), n.maths('MULTIPLY', n.ramp(since2, 0.0, 14.0), gone))
    soot = n.maths('MULTIPLY', soot, n.maths('MULTIPLY', n.ramp(z, 1.5, 0.1), n.ramp(z, 0.0, 0.12)))
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Color'].default_value = (0.07, 0.07, 0.075, 1)
    vol.inputs['Anisotropy'].default_value = 0.2
    last = n.ramp(f, FRAMES - 2, FRAMES - 24)
    n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', soot, n.maths('MULTIPLY', inside, last)), 11.0), vol.inputs['Density'])
    if is_fire:
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', fire, inside), 13.0), vol.inputs['Emission Strength'])
        vol.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])

    n, out = new('sparks', sparks)
    e = n.new('ShaderNodeEmission')
    e.inputs[1].default_value = 22.0 if is_fire else 0.0
    n.t.links.new(e.outputs[0], out.inputs[0])

    def lamp(where, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = where
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(where)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.9, 0.95, 1, 1), 0.0 if is_fire else 0.25
    if not is_fire:
        lamp((-3.5, 5.0, 6.5), 1.6, 2600, (1.0, 0.95, 0.88))
