"""A minion landing (its hexagon slapped down on the table): sand and dust driven out from under it.

1 unit is 100 mm on the table; the minion lands at 0, at picture 0. The air under it is pressed out all round at once, and takes
the dust with it: low, rolling up at its front as it slows, then hanging and thinning (Mantaflow). The grains are heavier: each is
thrown, slowed by the air, falls, bounces and rolls to rest (worked out here, step by step).
"""
import math, os, random

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 640)
FRAMES = 126
AIM = (0, 0, 0.14)
FAR = 26.0
SPAN = 3.8
LAYERS = (('light', 'light', 1.0), ('cover', 'cover', 1.0))
ACROSS = 2
# The hexagon: from its middle to a side, its corners rounded.
APOTHEM = 0.33
RES = 288
# The air is let run a little before the first picture: what is pressed out is out as it lands.
LEAD = 2
# How fast the air comes out (units a second).
PUSH = 9.0
FASTER = 2.4
BLAST = 1.55
# How much the air goes on turning over once the push is gone.
STIR = 1.15
GRAINS = 3000
# What falls on a table this small would fall too fast to be seen as heavy: as if it were four times the size.
G = 24.5


def out_to(a):
    """How far the hexagon goes from its middle this way (a corner at the top)."""
    t = (a + 2 * math.pi) % (math.pi / 3)
    return min(APOTHEM / math.cos(t - math.pi / 6 if t > 0 else math.pi / 6), APOTHEM * 1.09)


def build(bpy, work):
    s = bpy.context.scene
    link = s.collection.objects.link
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    domain = bpy.context.object
    domain.name = 'domain'
    domain.scale = (4.4, 4.4, 1.0)
    d = domain.modifiers.new('fluid', 'FLUID')
    d.fluid_type = 'DOMAIN'
    d = d.domain_settings
    d.domain_type = 'GAS'
    d.resolution_max = RES
    d.cache_directory = os.path.join(work, 'cache')
    d.cache_type = 'ALL'
    d.cache_frame_start, d.cache_frame_end = 0, FRAMES + LEAD
    d.use_adaptive_domain = False
    d.use_adaptive_timesteps = True
    d.cfl_condition = 2
    d.timesteps_min, d.timesteps_max = 1, 8
    d.time_scale = FASTER
    # (Dust weighs: it spreads along the table rather than rising.)
    d.gravity = (0, 0, -9.81)
    d.alpha, d.beta = -0.12, 0
    d.vorticity = 0.22
    d.use_dissolve_smoke = True
    d.dissolve_speed = 125
    d.use_dissolve_smoke_log = True
    d.use_noise = RES > 240
    d.noise_scale = 2
    d.noise_strength = 0.7
    d.noise_pos_scale = 2.2
    d.use_collision_border_bottom = True
    for side in ('front', 'back', 'left', 'right', 'top'):
        setattr(d, 'use_collision_border_' + side, False)

    # Not as much of it everywhere: the sand lay in patches.
    tex = bpy.data.textures.new('patches', 'CLOUDS')
    tex.noise_scale, tex.noise_depth, tex.contrast, tex.intensity = 0.07, 4, 1.8, 1.0

    # Where the air comes out: round its edge, a low wall whose faces look outward, stronger here and weaker there.
    rnd = random.Random(12)
    for part in range(2):
        n, verts, faces = 180, [], []
        waves = [(rnd.uniform(0.05, 0.16), rnd.randint(3, 17), rnd.uniform(0, 6.28)) for _ in range(5)]
        for i in range(n):
            a = 2 * math.pi * i / n
            k = sum(w * math.sin(f * a + p) for w, f, p in waves)
            r = out_to(a) + 0.02 + 0.025 * part
            high = (0.05 if part == 0 else 0.1) * (1 + k)
            verts += [(r * math.cos(a), r * math.sin(a), 0.004), ((r + 0.02 - 0.05 * part) * math.cos(a), (r + 0.02 - 0.05 * part) * math.sin(a), high)]
        for i in range(n):
            j = (i + 1) % n
            # (Facing outward; gaps in the second.)
            if part == 0 or math.sin(i * 0.5 + 2 * math.sin(i * 0.21)) > -0.2:
                faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
        me = bpy.data.meshes.new('edge')
        me.from_pydata(verts, [], faces)
        o = bpy.data.objects.new('edge', me)
        link(o)
        w = o.modifiers.new('fluid', 'FLUID')
        w.fluid_type = 'FLOW'
        w = w.flow_settings
        w.flow_type, w.flow_behavior, w.flow_source = 'SMOKE', 'INFLOW', 'MESH'
        w.use_plane_init = True
        w.surface_distance = 1.1
        w.volume_density = 0
        w.temperature = 0
        w.use_initial_velocity = True
        w.velocity_factor = 0
        w.use_texture, w.noise_texture, w.texture_size = True, tex, 0.6
        # (Mantaflow counts a speed in its own cells, so many to a frame of 25 a second.)
        # (And no faster than 100 of them: the rest is the air's own time going the faster.)
        fast = min(100, PUSH / FASTER / (2.5 * 4.4 / RES))
        # A hard push, gone in no time; what comes after it is dust alone, drawn after.
        for f, v, dens, on in ((0, fast * (1, 0.55)[part], 1.6, True), (3, fast * (0.6, 0.4)[part], 1.5, True), (8, fast * 0.1, 0.7, True), (12, 0.0, 0.0, True), (13, 0.0, 0.0, False)):
            for key, value in (('velocity_normal', v), ('density', dens), ('use_inflow', on)):
                setattr(w, key, value)
                w.keyframe_insert(key, frame=f)
        o.hide_render = True
        o.display_type = 'WIRE'

    domain.display_type = 'WIRE'

    # The air itself pressed outward under it as it comes down, and for a moment after.
    bpy.ops.object.effector_add(type='FORCE', location=(0, 0, 0.0))
    o = bpy.context.object
    o.field.falloff_type, o.field.use_radial_max, o.field.radial_max, o.field.radial_falloff = 'TUBE', True, 1.9, 0.6
    o.field.use_max_distance, o.field.distance_max, o.field.falloff_power = True, 0.22, 0.0
    for f, v in ((0, BLAST), (5, BLAST * 0.8), (16, BLAST * 0.12), (40, 0.0)):
        o.field.strength = v
        o.field.keyframe_insert('strength', frame=f)

    # And the air left turning over: the dust goes on curling, and opens as it thins.
    for size, part in ((0.42, 1.0), (0.17, 0.6)):
        bpy.ops.object.effector_add(type='TURBULENCE', location=(0.3 * part, 0.7 * part, 0.1))
        o = bpy.context.object
        o.field.size, o.field.flow, o.field.seed = size, 0.0, int(size * 100)
        for f, v in ((0, 0.0), (6, STIR * 0.4), (18, STIR), (70, STIR * 0.7), (FRAMES, STIR * 0.4)):
            o.field.strength = v * part
            o.field.keyframe_insert('strength', frame=f)

    # The minion: never seen, only in the way of the light.
    n = 120
    verts = [(out_to(2 * math.pi * i / n) * math.cos(2 * math.pi * i / n), out_to(2 * math.pi * i / n) * math.sin(2 * math.pi * i / n), z) for z in (0.0, 0.035) for i in range(n)]
    me = bpy.data.meshes.new('minion')
    me.from_pydata(verts, [], [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
    o = bpy.data.objects.new('minion', me)
    link(o)
    o.visible_camera = False
    w = o.modifiers.new('fluid', 'FLUID')
    w.fluid_type = 'EFFECTOR'

    # The table, as a dark green that gives a little light back.
    bpy.ops.mesh.primitive_plane_add(size=30)
    baize = bpy.context.object
    baize.name = 'baize'
    baize.visible_camera = False
    mat = bpy.data.materials.new('baize')
    mat.use_nodes = True
    next(x for x in mat.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.03, 0.12, 0.06, 1)
    baize.data.materials.append(mat)


def grains(np):
    """Each grain's way, 120 steps a second: where it is at each picture and half picture, how large, and what colour."""
    rng = np.random.default_rng(3)
    n = GRAINS
    a = rng.uniform(0, 2 * np.pi, n)
    # (Thrown out in tongues, more here than there.)
    keep = 0.5 + 0.5 * np.sin(a * 7 + 1.3) * np.sin(a * 3 + 0.4) + 0.35 * np.sin(a * 13)
    a = np.where(rng.random(n) < 0.1 + 0.9 * keep, a, rng.uniform(0, 2 * np.pi, n))
    size = 0.0032 + 0.011 * rng.random(n) ** 4
    r = np.array([out_to(v) for v in a]) + rng.uniform(-0.02, 0.05, n)
    p = np.stack([r * np.cos(a), r * np.sin(a), size + rng.uniform(0, 0.02, n)], axis=1)
    way = a + rng.normal(0, 0.28, n)
    up = np.radians(np.clip(np.abs(rng.normal(20, 17, n)) + 5, 5, 72))
    fast = (1.2 + 5.6 * rng.random(n) ** 1.7) * (1.15 - 0.4 * (up / np.radians(72)))
    v = np.stack([np.cos(way) * np.cos(up), np.sin(way) * np.cos(up), np.sin(up)], axis=1) * fast[:, None]
    # (Not all in the same instant.)
    late = np.abs(rng.normal(0, 0.02, n))
    drag = 1.15 * (0.008 / size) ** 0.8
    spin = rng.normal(0, 14, (n, 3))
    turn = rng.uniform(0, 6.28, (n, 3))
    step, out, turns = 1 / 480, [], []
    for k in range(FRAMES * 8 + 9):
        if k % 4 == 0:
            out.append(p.copy())
            turns.append(turn.copy())
        on = k * step >= late
        air = v.copy()
        v[on] += (-air[on] * drag[on, None] * (0.6 + 0.25 * np.linalg.norm(air[on], axis=1))[:, None] + np.array([0, 0, -G])) * step
        p[on] += v[on] * step
        turn[on] += spin[on] * step
        hit = (p[:, 2] < size * 0.7) & on
        p[hit, 2] = size[hit] * 0.7
        down = hit & (v[:, 2] < 0)
        v[down, 2] *= -rng.uniform(0.1, 0.42, down.sum())
        v[down, :2] *= rng.uniform(0.45, 0.8, (down.sum(), 1))
        v[down, :2] += rng.normal(0, 0.12, (down.sum(), 2)) * np.minimum(1, np.abs(v[down, 2:3]) * 3)
        spin[down] *= 0.6
        still = hit & (np.abs(v[:, 2]) < 0.16)
        v[still, 2] = 0
        v[still, :2] *= np.exp(-14 * step)
        spin[still] *= np.exp(-18 * step)
    tone = rng.random(n)
    return np.array(out), np.array(turns), size, tone


def sim(bpy, work):
    import shutil, struct
    import numpy as np
    s = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.name.startswith('grains')]:
        bpy.data.objects.remove(o)
    way, turns, size, tone = grains(np)
    rng = np.random.default_rng(8)
    n = len(size)
    # A grain: eight corners, none alike.
    cube = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], dtype=np.float64) * 0.62
    own = cube[None] * rng.uniform(0.6, 1.25, (n, 8, 3)) * size[:, None, None]
    faces = np.array([(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])

    def at(k):
        x, y, z = turns[k].T
        cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
        m = np.stack([cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz, cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz, -sy, sx * cy, cx * cy], axis=1).reshape(n, 3, 3)
        return (np.einsum('nij,nkj->nki', m, own) + way[k][:, None]).reshape(-1, 3)
    path = os.path.join(work, 'grains.pc2')
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, n * 8, 0.0, 0.5, len(way)))
        for k in range(len(way)):
            f.write(at(k).astype('<f4').tobytes())
    me = bpy.data.meshes.new('grains')
    me.from_pydata(at(0).tolist(), [], (faces[None] + np.arange(n)[:, None, None] * 8).reshape(-1, 4).tolist())
    me.attributes.new('tone', 'FLOAT', 'POINT').data.foreach_set('value', np.repeat(tone, 8).astype(np.float32))
    o = bpy.data.objects.new('grains', me)
    s.collection.objects.link(o)
    c = o.modifiers.new('way', 'MESH_CACHE')
    c.cache_format, c.filepath, c.frame_start, c.frame_scale, c.interpolation = 'PC2', path, 0, 2, 'LINEAR'
    c.forward_axis, c.up_axis = 'POS_Y', 'POS_Z'
    r = o.modifiers.new('round', 'SUBSURF')
    r.levels, r.render_levels = 0, 1
    if os.environ.get('DRY'):
        return
    shutil.rmtree(os.path.join(work, 'cache'), ignore_errors=True)
    domain = bpy.data.objects['domain']
    # (Opened again, the folder may be another's.)
    domain.modifiers['fluid'].domain_settings.cache_directory = os.path.join(work, 'cache')
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        print('air', bpy.ops.fluid.bake_all())


THICK = 15.0


def dress(bpy, film, of):
    """The dust and the sand as they take light, and the light: made again at every render."""
    s = bpy.context.scene
    from mathutils import Vector
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    s.cycles.volume_bounces, s.cycles.max_bounces = 4, 8
    s.cycles.volume_step_rate = 1.0
    domain, sand = bpy.data.objects['domain'], bpy.data.objects['grains']
    domain.modifiers['fluid'].domain_settings.cache_frame_offset = -LEAD if hasattr(domain.modifiers['fluid'].domain_settings, 'cache_frame_offset') else 0

    mat = bpy.data.materials.new('dust')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    new = nt.nodes.new

    def maths(op, a, b, clamp=False):
        m = new('ShaderNodeMath')
        m.operation, m.use_clamp = op, clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                nt.links.new(v, m.inputs[i])
        return m.outputs[0]

    def ramp(v, none, full):
        m = new('ShaderNodeMapRange')
        m.interpolation_type = 'SMOOTHSTEP'
        m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = none, full
        nt.links.new(v, m.inputs['Value'])
        return m.outputs[0]
    out, vol, dens = new('ShaderNodeOutputMaterial'), new('ShaderNodeVolumePrincipled'), new('ShaderNodeAttribute')
    dens.attribute_name = 'density'
    vol.inputs['Color'].default_value = (0.78, 0.62, 0.43, 1)
    vol.inputs['Anisotropy'].default_value = 0.2
    at, part = new('ShaderNodeNewGeometry'), new('ShaderNodeSeparateXYZ')
    nt.links.new(at.outputs['Position'], part.inputs[0])
    flat, off = new('ShaderNodeVectorMath'), new('ShaderNodeVectorMath')
    flat.operation, off.operation = 'MULTIPLY', 'LENGTH'
    flat.inputs[1].default_value = (1, 1, 0)
    nt.links.new(at.outputs['Position'], flat.inputs[0])
    nt.links.new(flat.outputs[0], off.inputs[0])
    # (None at the air's own edges, where the box it is simulated in would show.)
    much = maths('MULTIPLY', dens.outputs['Fac'], ramp(off.outputs['Value'], 2.1, 1.7))
    much = maths('MULTIPLY', maths('POWER', much, 1.25), THICK)
    vol.inputs['Density Attribute'].default_value = ''
    nt.links.new(much, vol.inputs['Density'])
    nt.links.new(vol.outputs[0], out.inputs['Volume'])
    domain.data.materials.clear()
    domain.data.materials.append(mat)

    mat = bpy.data.materials.new('sand')
    mat.use_nodes = True
    nt = mat.node_tree
    b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
    tone, tones = nt.nodes.new('ShaderNodeAttribute'), nt.nodes.new('ShaderNodeValToRGB')
    tone.attribute_name = 'tone'
    e = tones.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.2, 0.12, 0.06, 1)
    e[1].position, e[1].color = 1.0, (0.92, 0.8, 0.6, 1)
    e.new(0.5).color = (0.62, 0.42, 0.22, 1)
    e.new(0.85).color = (0.76, 0.58, 0.35, 1)
    nt.links.new(tone.outputs['Fac'], tones.inputs[0])
    nt.links.new(tones.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    sand.data.materials.clear()
    sand.data.materials.append(mat)

    # The lamp over the table, a little behind and to the left, and the dark room.
    def area(at_, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = at_
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(at_)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    area((-3.5, 5.0, 6.5), 1.6, 4200, (1.0, 0.95, 0.88))
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.9, 0.95, 1, 1), 0.3
