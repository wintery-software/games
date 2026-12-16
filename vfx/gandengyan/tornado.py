"""The whirlwind (混沌漩涡): dust wound up off the table into a funnel, kept turning, then let go.

1 unit is 100 mm on the table. Bands of dust wind up the funnel's side, spinning, and give the air their speed; a vortex
keeps it turning and draws it up and in; the air does the rest (Mantaflow).
"""
import math, random

FPS = 24
# The pictures rendered, of the frames simulated; how they are played (the game's own clock): come up, go round, go.
FIRST, LAST = 4, 63
# The funnel: how high, how wide at its foot and at its rim.
HIGH, FOOT, RIM = 3.3, 0.26, 2.15
# What the camera looks at, from how far, and how wide the picture is there.
AIM = (0, 0, 1.25)
FAR = 26.0
SPAN = 6.2
END = 80
THICK = 1.7
# Where its eye ends, and where what strays does (the funnel's own radii: none, all); how far its streaks stand apart.
EYE, STRAY, CRISP = (0.45, 0.85), (1.6, 1.15), 1.7
# The fastest it goes (units a second), for the pictures of its speed.
SPEED = 5.9
# The farthest it goes in a frame (pictures' widths).
REACH = 0.04
# Turns a second, at the foot and at the rim: a whirlwind goes round the slower the farther out.
TURNS = (2.3, 0.75)

radius = lambda u: FOOT + (RIM - FOOT) * u ** 1.25


def band(bpy, name, seed, start, twist, low, high, wide):
    """A strip wound round the funnel's side."""
    n, rnd = 90, random.Random(seed)
    waves = [(rnd.uniform(0.03, 0.09), rnd.uniform(2, 9), rnd.uniform(0, 6.28)) for _ in range(3)]
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n
        u = low + (high - low) * t
        a = start + twist * t
        r = radius(u) * (1 + sum(k * math.sin(f * t * 3 + p) for k, f, p in waves))
        w = wide * math.sin(math.pi * min(1, max(0, t))) ** 0.5 * (0.5 + 0.5 * u)
        for e in (-0.5, 0.5):
            uu = min(1.04, max(0.01, u + e * w))
            rr = r * radius(uu) / max(radius(u), 1e-4)
            verts.append((rr * math.cos(a), rr * math.sin(a), uu * HIGH))
    for i in range(n):
        faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def key(o, path, points, index=-1):
    for f, v in points:
        if index >= 0:
            getattr(o, path)[index] = v
            o.keyframe_insert(path, index=index, frame=f)
        else:
            setattr(o, path, v)
            o.keyframe_insert(path, frame=f)


def halved(nt, much):
    """Only the half of it on one side of its middle, as the camera sees it: what lights it, and shades it, is all of it.
    `half` (bake.py): which way the half is, and how far along that its middle."""
    way = nt.nodes.new('ShaderNodeCombineXYZ')
    way.name = 'half way'
    far = nt.nodes.new('ShaderNodeValue')
    far.name = 'half far'
    far.outputs[0].default_value = -1e3
    at = nt.nodes.new('ShaderNodeNewGeometry')
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    nt.links.new(at.outputs['Position'], dot.inputs[0])
    nt.links.new(way.outputs[0], dot.inputs[1])

    def maths(op, a, b):
        m = nt.nodes.new('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                nt.links.new(v, m.inputs[i])
        return m.outputs[0]

    inside = maths('GREATER_THAN', dot.outputs['Value'], far.outputs[0])
    path = nt.nodes.new('ShaderNodeLightPath')
    seen = maths('MAXIMUM', inside, maths('SUBTRACT', 1.0, path.outputs['Is Camera Ray']))
    return maths('MULTIPLY', much, seen)


def build(bpy, res, cache):
    s = bpy.context.scene
    s.render.fps = FPS
    s.frame_start, s.frame_end = 1, END
    link = s.collection.objects.link

    # The air.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 2.15))
    domain = bpy.context.object
    domain.name = 'domain'
    domain.scale = (6.2, 6.2, 4.3)
    m = domain.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'DOMAIN'
    d = m.domain_settings
    d.domain_type = 'GAS'
    d.resolution_max = res
    d.cache_directory = cache
    d.cache_type = 'ALL'
    d.cache_frame_start, d.cache_frame_end = 1, END
    d.use_adaptive_domain = False
    d.use_adaptive_timesteps = True
    d.cfl_condition = 3
    d.timesteps_min, d.timesteps_max = 2, 8
    d.gravity = (0, 0, 0)
    d.alpha, d.beta = 0, 0
    d.vorticity = 0.3
    d.use_dissolve_smoke = True
    d.dissolve_speed = 7
    d.use_dissolve_smoke_log = True
    d.use_noise = True
    d.noise_scale = 2
    d.noise_strength = 0.5
    d.noise_pos_scale = 1.6
    d.use_collision_border_bottom = True
    for side in ('front', 'back', 'left', 'right', 'top'):
        setattr(d, 'use_collision_border_' + side, False)

    # Dust in clumps, not an even sheet.
    tex = bpy.data.textures.new('clumps', 'CLOUDS')
    tex.noise_scale = 0.32
    tex.noise_depth = 4
    tex.contrast = 2.6
    tex.intensity = 0.92

    def emits(o, density, on, off, far, speed, turns):
        e = o.modifiers.new('fluid', 'FLUID')
        e.fluid_type = 'FLOW'
        w = e.flow_settings
        w.flow_type = 'SMOKE'
        w.flow_behavior = 'INFLOW'
        w.flow_source = 'MESH'
        w.use_plane_init = True
        w.surface_distance = far
        w.volume_density = 0
        w.temperature = 0
        w.use_initial_velocity = True
        w.velocity_factor = speed
        w.velocity_coord = (0, 0, 0.35)
        w.use_texture = True
        w.noise_texture = tex
        w.texture_size = 0.7
        key(w, 'density', [(1, 0.0), (on, density), (off, density), (off + 8, 0.0)])
        key(w, 'use_inflow', [(1, True), (off + 8, True), (off + 9, False)])
        a = 0.0
        for f in range(1, END + 1):
            o.rotation_euler[2] = a
            o.keyframe_insert('rotation_euler', index=2, frame=f)
            a += 2 * math.pi * turns / FPS * min(1, 0.45 + f / 18)
        o.hide_render = True
        o.display_type = 'WIRE'

    rnd = random.Random(7)
    # Short bands, each at its own height and pace, so that they shear past one another.
    for i in range(12):
        mid = (i + 0.5) / 12
        low, high = max(0, mid - rnd.uniform(0.14, 0.26)), min(1, mid + rnd.uniform(0.14, 0.26))
        o = band(bpy, f'band {i}', i, i * 2.4 + rnd.uniform(-0.3, 0.3), rnd.uniform(2.4, 4.2), low, high, rnd.uniform(0.03, 0.05) + 0.03 * mid)
        # (It winds up out of the table as it comes, the lowest first.)
        for f in range(1, 18):
            k = min(1, max(0, (f - 5 * mid) / 11))
            o.scale = [0.3 + 0.7 * k] * 2 + [max(0.06, math.sin(k * math.pi / 2))]
            o.keyframe_insert('scale', frame=f)
        turns = TURNS[0] + (TURNS[1] - TURNS[0]) * mid ** 0.7
        emits(o, rnd.uniform(1.5, 2.6) * (1 + 0.5 * mid), 4 + round(5 * mid), 44, 0.9, 1.0, turns)
    # What it tears off the table round its foot.
    bpy.ops.mesh.primitive_torus_add(location=(0, 0, 0.06), major_radius=0.8, minor_radius=0.07, major_segments=64, minor_segments=8)
    ring = bpy.context.object
    ring.name = 'foot'
    ring.scale = (1, 1, 0.6)
    emits(ring, 0.7, 4, 42, 0.4, 1.0, 1.4)

    def field(kind, at, **kw):
        bpy.ops.object.effector_add(type=kind, location=at)
        o = bpy.context.object
        for k, v in kw.items():
            setattr(o.field, k, v)
        return o

    strong = lambda o, v: [setattr(o.field, 'strength', 0) or o.field.keyframe_insert('strength', frame=1), setattr(o.field, 'strength', v) or o.field.keyframe_insert('strength', frame=14), o.field.keyframe_insert('strength', frame=50), setattr(o.field, 'strength', v * 0.25) or o.field.keyframe_insert('strength', frame=64)]
    strong(field('VORTEX', (0, 0, 0), falloff_type='TUBE', use_max_distance=True, distance_max=3.4, use_radial_max=True, radial_max=2.5, radial_falloff=1.0), 8.0)
    # A little in to the axis; its eye stays open.
    strong(field('FORCE', (0, 0, 0), falloff_type='TUBE', use_radial_max=True, radial_max=3.0, use_max_distance=True, distance_max=3.2), -0.25)

    domain.display_type = 'WIRE'
    look(bpy, domain)


def look(bpy, domain):
    """The dust as it takes light, and the light: made again at every render, so that it is tuned without the air being simulated again."""
    s = bpy.context.scene
    link = s.collection.objects.link
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    domain.data.materials.clear()
    mat = bpy.data.materials.new('dust')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    vol = nt.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (0.86, 0.86, 0.86, 1)
    vol.inputs['Anisotropy'].default_value = 0.25
    # (None at the air's own edges, where the box it is simulated in would show.)
    at = nt.nodes.new('ShaderNodeNewGeometry')
    part = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(at.outputs['Position'], part.inputs[0])
    dens = nt.nodes.new('ShaderNodeAttribute')
    dens.attribute_name = 'density'
    much = dens.outputs['Fac']
    flat = nt.nodes.new('ShaderNodeVectorMath')
    flat.operation = 'MULTIPLY'
    flat.inputs[1].default_value = (1, 1, 0)
    nt.links.new(at.outputs['Position'], flat.inputs[0])
    off = nt.nodes.new('ShaderNodeVectorMath')
    off.operation = 'LENGTH'
    nt.links.new(flat.outputs[0], off.inputs[0])
    for value, full, none in ((off.outputs['Value'], RIM + 0.15, RIM + 0.6), (part.outputs['Z'], HIGH, HIGH + 0.55)):
        fade = nt.nodes.new('ShaderNodeMapRange')
        fade.interpolation_type = 'SMOOTHSTEP'
        fade.inputs['From Min'].default_value = none
        fade.inputs['From Max'].default_value = full
        nt.links.new(value, fade.inputs['Value'])
        times = nt.nodes.new('ShaderNodeMath')
        times.operation = 'MULTIPLY'
        nt.links.new(much, times.inputs[0])
        nt.links.new(fade.outputs[0], times.inputs[1])
        much = times.outputs[0]

    def maths(op, a, b):
        m = nt.nodes.new('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                nt.links.new(v, m.inputs[i])
        return m.outputs[0]

    def ramp(v, none, full):
        m = nt.nodes.new('ShaderNodeMapRange')
        m.interpolation_type = 'SMOOTHSTEP'
        m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = none, full
        nt.links.new(v, m.inputs['Value'])
        return m.outputs[0]

    # How far out of the funnel's own side it is (1: on it). Its eye is clear, and what strays far outside is thin.
    up = maths('MAXIMUM', maths('DIVIDE', part.outputs['Z'], HIGH), 0.0)
    side = maths('ADD', maths('MULTIPLY', maths('POWER', up, 1.25), RIM - FOOT), FOOT)
    out_of = maths('DIVIDE', off.outputs['Value'], side)
    much = maths('MULTIPLY', much, ramp(out_of, *EYE))
    much = maths('MULTIPLY', much, maths('MAXIMUM', ramp(out_of, *STRAY), ramp(part.outputs['Z'], 0.4, 0.15)))
    # Thin dust thinner, thick dust thicker: the streaks stand apart.
    much = maths('POWER', much, CRISP)
    thick = nt.nodes.new('ShaderNodeMath')
    thick.operation = 'MULTIPLY'
    thick.inputs[1].default_value = THICK
    nt.links.new(much, thick.inputs[0])
    vol.inputs['Density Attribute'].default_value = ''
    nt.links.new(halved(nt, thick.outputs[0]), vol.inputs['Density'])
    nt.links.new(vol.outputs[0], out.inputs['Volume'])
    domain.data.materials.append(mat)

    # A lamp over the table, off to a side, and the room.
    lamp = bpy.data.lights.new('lamp', 'AREA')
    lamp.energy = 1150
    lamp.size = 1.5
    o = bpy.data.objects.new('lamp', lamp)
    o.location = (-8.0, 2.5, 5.5)
    link(o)
    from mathutils import Vector
    o.rotation_euler = (Vector((0, 0, 1.4)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    world = bpy.data.worlds.new('room')
    s.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background') or world.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (1, 1, 1, 1)
    bg.inputs[1].default_value = 0.07
