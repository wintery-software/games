"""Dust, as it lights: thrown out under a cube that lands or knocks (puff), off a column smashed (burst), and after a column
that falls away (crumble). Each a fluid of Blender's (Mantaflow), and pictures of it (Cycles) by the light of six sides, so
that the game lights it with its own lights (src/puzzles/anycube/dust.ts).

    blender -b --factory-startup --python vfx/anycube/dust.py -- <work folder> <log> <puff|burst|crumble> [sim,render] [res] [size]
    node vfx/anycube/flipbook.mjs <work folder>/dust-puff/pictures public/textures/anycube/puff

1 unit is a cell (100 mm), up is z, the top of the column at 0. The game's view is always from a corner, 35.26 degrees up. Each
picture is taken in two halves, behind the middle and before it, for the cube to stand between; each half twice: by a red light
from the right, a green one from above and a blue one from before; and the same from the left, below and behind.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

WORK, LOG, KIND, *more = sys.argv[sys.argv.index('--') + 1:]
sys.stdout = sys.stderr = open(LOG, 'w', buffering=1)
STAGES = (more[0] if more else 'sim,render').split(',')
PICTURES = 32
# How long it lasts in the game (s); the box it is worked out in (its middle, its sides); what the picture takes in (wide, high, about z).
KINDS = {
    'puff': dict(long=1.0, box=((0, 0, 0.15), (3.0, 3.0, 1.5)), span=(2.6, 2.6, 0.0), res=224, thick=26),
    'burst': dict(long=1.3, box=((0, 0, 0.6), (4.0, 4.0, 2.8)), span=(4.4, 4.4, 0.75), res=144, thick=20),
    'crumble': dict(long=1.6, box=((0, 0, -2.2), (2.6, 2.6, 6.0)), span=(2.8, 5.6, -1.6), res=176, thick=16),
}
K = KINDS[KIND]
RES = int(more[1]) if len(more) > 1 else K['res']
SIZE = int(more[2]) if len(more) > 2 else 128
PLACE = os.path.join(WORK, 'dust-' + KIND)
CACHE = os.path.join(PLACE, 'cache')
EL = math.asin(1 / math.sqrt(3))
BIG = max(K['box'][1])
FPS = 24
# A picture of ours to a frame of its.
FASTER = K['long'] / PICTURES * FPS
s = bpy.context.scene


def speed(v):
    """`v` cells a second, as Mantaflow counts it: in its own cells, a tenth of a second to a frame of 25 a second."""
    return v / FASTER / (2.5 * BIG / RES) * 25 / FPS * FASTER / FASTER


def box(name, at, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o


def solid(o):
    m = o.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'EFFECTOR'
    o.hide_render = True
    return o


def flow(o, keys, **props):
    """Dust out of `o`: at each of `keys`' frames, how much and how fast out of its faces."""
    m = o.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'FLOW'
    f = m.flow_settings
    f.flow_type, f.flow_behavior, f.flow_source = 'SMOKE', 'INFLOW', 'MESH'
    f.surface_distance, f.temperature, f.use_initial_velocity, f.velocity_factor = 0.6, 0, True, 0
    f.use_texture, f.noise_texture, f.texture_size = True, PATCHES, 0.5
    for k, v in props.items():
        setattr(f, k, v)
    for at, much, fast in keys:
        for key, value in (('density', much), ('velocity_normal', speed(fast)), ('use_inflow', much > 0)):
            setattr(f, key, value)
            f.keyframe_insert(key, frame=at)
    o.hide_render = True
    return f


def stir(size, keys, at=(0.3, 0.2, 0.3)):
    bpy.ops.object.effector_add(type='TURBULENCE', location=at)
    o = bpy.context.object
    o.field.size, o.field.flow, o.field.seed = size, 0.0, int(size * 100)
    for f, v in keys:
        o.field.strength = v
        o.field.keyframe_insert('strength', frame=f)


def build():
    global PATCHES
    bpy.ops.wm.read_factory_settings(use_empty=True)
    globals()['s'] = bpy.context.scene
    s.render.fps = FPS
    s.frame_start, s.frame_end = 1, PICTURES + 1
    PATCHES = bpy.data.textures.new('patches', 'CLOUDS')
    PATCHES.noise_scale, PATCHES.noise_depth, PATCHES.contrast, PATCHES.intensity = 0.16, 4, 2.2, 0.95
    domain = box('domain', *K['box'])
    domain.display_type = 'WIRE'
    d = domain.modifiers.new('fluid', 'FLUID')
    d.fluid_type = 'DOMAIN'
    d = d.domain_settings
    d.domain_type, d.resolution_max, d.cache_directory, d.cache_type = 'GAS', RES, CACHE, 'ALL'
    d.cache_frame_start, d.cache_frame_end = 1, PICTURES + 1
    d.use_adaptive_domain = False
    d.use_adaptive_timesteps, d.cfl_condition, d.timesteps_min, d.timesteps_max = True, 2, 2, 10
    d.time_scale = FASTER
    # (Dust weighs a little: it spreads and sinks.)
    d.alpha, d.beta, d.vorticity = -0.25, 0, 0.18
    d.use_dissolve_smoke, d.use_dissolve_smoke_log, d.dissolve_speed = True, True, 60
    d.use_noise, d.noise_scale, d.noise_strength, d.noise_pos_scale = True, 2, 0.6, 2.0
    for side in ('front', 'back', 'left', 'right', 'top', 'bottom'):
        setattr(d, 'use_collision_border_' + side, False)
    rnd = random.Random(5)
    if KIND == 'puff':
        # A column's top, and the cube on it: pressed out of between them all round, low.
        solid(box('column', (0, 0, -0.5), (0.96, 0.96, 1.0)))
        solid(box('cube', (0, 0, 0.43), (0.82, 0.82, 0.82)))
        for side in range(4):
            a = side * math.pi / 2
            for part in range(5):
                along = -0.34 + part * 0.17 + rnd.uniform(-0.03, 0.03)
                o = box('edge', (0, 0, 0), (0.02, 0.15, 0.035))
                o.location = (math.cos(a) * 0.43 - math.sin(a) * along, math.sin(a) * 0.43 + math.cos(a) * along, 0.03)
                o.rotation_euler.z = a + rnd.uniform(-0.35, 0.35)
                k = rnd.uniform(0.5, 1.3)
                flow(o, ((1, 1.5 * k, 2.6 * k), (3, 1.0 * k, 1.5 * k), (6, 0.35 * k, 0.4), (7, 0, 0)))
        stir(0.3, ((1, 0), (5, 0.9), (32, 0.4)))
    if KIND == 'burst':
        # A cell of a column gone to pieces: out of it on every side, more up than down, on the stump it leaves.
        solid(box('stump', (0, 0, -0.5), (0.96, 0.96, 1.0)))
        for i in range(26):
            at = Vector((rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), rnd.uniform(0.08, 0.95)))
            o = box('lump', at, (0.16, 0.16, 0.16))
            o.rotation_euler = [rnd.uniform(0, 3) for _ in range(3)]
            f = flow(o, ((1, 1.2, 1.6), (3, 1.0, 1.0), (6, 0.3, 0.2), (8, 0, 0)))
            way = Vector((at.x * 2.6, at.y * 2.6, at.z * 1.6 + 0.4)) * rnd.uniform(0.6, 1.4)
            for frame, k in ((1, 1.0), (4, 0.7), (8, 0.1)):
                f.velocity_coord = [speed(v) * k for v in way]
                f.keyframe_insert('velocity_coord', frame=frame)
        stir(0.45, ((1, 0), (5, 1.4), (32, 0.6)), (0.4, 0.2, 0.8))
        stir(0.2, ((1, 0), (5, 0.7), (32, 0.3)), (-0.3, 0.5, 0.4))
    if KIND == 'crumble':
        # The column's stuff, going down as it falls: its dust left hanging after it.
        for i in range(34):
            z = -3.9 * (i + rnd.random()) / 34
            a = rnd.uniform(0, 2 * math.pi)
            o = box('lump', (math.cos(a) * 0.36, math.sin(a) * 0.36, z), (0.2, 0.2, 0.2))
            o.rotation_euler = [rnd.uniform(0, 3) for _ in range(3)]
            late = 0.02 + 0.12 * (3.9 + z) / 3.9
            for f in range(1, 18):
                t = max(0, (f - 1) / PICTURES * K['long'] - late)
                # (The dust lags behind the stone.)
                o.location = (math.cos(a) * (0.36 + 0.14 * t), math.sin(a) * (0.36 + 0.14 * t), z - 0.5 * 9 * t * t)
                o.keyframe_insert('location', frame=f)
            k = rnd.uniform(0.4, 1.2)
            flow(o, ((1, 0.9 * k, 0.5), (4, 1.0 * k, 0.7), (9, 0.6 * k, 0.5), (15, 0.15, 0.2), (16, 0, 0)), velocity_factor=0.35)
        stir(0.5, ((1, 0), (6, 1.5), (32, 0.8)), (0.2, 0.3, -1))
        stir(0.22, ((1, 0), (6, 0.8), (32, 0.4)), (-0.3, 0.1, -2))
    os.makedirs(PLACE, exist_ok=True)


def sim():
    import shutil
    shutil.rmtree(CACHE, ignore_errors=True)
    domain = bpy.data.objects['domain']
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        print('sim', bpy.ops.fluid.bake_all())


def dress():
    domain = bpy.data.objects['domain']
    mat = bpy.data.materials.new('dust')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    new, link = nt.nodes.new, nt.links.new

    def maths(op, a, b=0.0):
        m = new('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                link(v, m.inputs[i])
        return m.outputs[0]
    out, vol, dens, at = new('ShaderNodeOutputMaterial'), new('ShaderNodeVolumePrincipled'), new('ShaderNodeAttribute'), new('ShaderNodeNewGeometry')
    dens.attribute_name = 'density'
    vol.inputs['Color'].default_value = (0.85, 0.85, 0.85, 1)
    vol.inputs['Anisotropy'].default_value = 0.15
    vol.inputs['Density Attribute'].default_value = ''
    # Which half: before the upright plane through the middle that faces the eye, or behind it.
    half = new('ShaderNodeVectorMath')
    half.name, half.operation = 'half', 'DOT_PRODUCT'
    link(at.outputs['Position'], half.inputs[0])
    here = new('ShaderNodeMapRange')
    here.interpolation_type = 'SMOOTHSTEP'
    here.inputs['From Min'].default_value, here.inputs['From Max'].default_value = -0.04, 0.04
    link(half.outputs['Value'], here.inputs['Value'])
    # (None at the box's own edges, where they would show.)
    (cx, cy, cz), (wx, wy, wz) = K['box']
    off = new('ShaderNodeVectorMath')
    off.operation = 'SUBTRACT'
    off.inputs[1].default_value = (cx, cy, cz)
    link(at.outputs['Position'], off.inputs[0])
    part = new('ShaderNodeSeparateXYZ')
    link(off.outputs[0], part.inputs[0])
    much = dens.outputs['Fac']
    for i, w in enumerate((wx, wy, wz)):
        edge = new('ShaderNodeMapRange')
        edge.interpolation_type = 'SMOOTHSTEP'
        edge.inputs['From Min'].default_value, edge.inputs['From Max'].default_value = w / 2 - 0.03, w / 2 - 0.35
        link(maths('ABSOLUTE', part.outputs[i]), edge.inputs['Value'])
        much = maths('MULTIPLY', much, edge.outputs[0])
    link(maths('MULTIPLY', maths('MULTIPLY', much, here.outputs[0]), K['thick']), vol.inputs['Density'])
    link(vol.outputs[0], out.inputs['Volume'])
    domain.data.materials.clear()
    domain.data.materials.append(mat)
    return half


def render():
    half = dress()
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    s.render.engine = 'CYCLES'
    s.cycles.device = 'GPU'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.denoiser = 96, True, 'OPENIMAGEDENOISE'
    s.cycles.volume_bounces, s.cycles.max_bounces = 5, 8
    s.render.film_transparent = True
    wide, high, about = K['span']
    s.render.resolution_x, s.render.resolution_y = SIZE, round(SIZE * high / wide)
    s.render.image_settings.file_format, s.render.image_settings.color_mode, s.render.image_settings.color_depth = 'PNG', 'RGBA', '16'
    s.view_settings.view_transform = 'Raw'
    world = bpy.data.worlds.new('dark')
    world.use_nodes = True
    (world.node_tree.nodes.get('Background') or world.node_tree.nodes.new('ShaderNodeBackground')).inputs[1].default_value = 0
    s.world = world
    # The eye: from the corner, looking down on it.
    toward = Vector((math.cos(EL) / math.sqrt(2), -math.cos(EL) / math.sqrt(2), math.sin(EL)))
    cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(wide, high)
    cam.location = Vector((0, 0, about)) + toward * 30
    cam.rotation_euler = toward.to_track_quat('Z', 'Y').to_euler()
    s.collection.objects.link(cam)
    s.camera = cam
    bpy.context.view_layer.update()
    right, up, back = (cam.matrix_world.to_3x3().col[i].copy() for i in range(3))
    suns = []
    for i in range(3):
        l = bpy.data.lights.new('side', 'SUN')
        l.color = [(1, 0, 0), (0, 1, 0), (0, 0, 1)][i]
        l.energy, l.angle = math.pi, 0.35
        o = bpy.data.objects.new('side', l)
        s.collection.objects.link(o)
        suns.append(o)
    for f in range(PICTURES):
        s.frame_set(f + 2)
        for h, to in (('back', -1), ('front', 1)):
            half.inputs[1].default_value = (to / math.sqrt(2), -to / math.sqrt(2), 0)
            for side, sign in (('a', 1), ('b', -1)):
                for o, way in zip(suns, (right, up, back)):
                    o.rotation_euler = (way * sign).to_track_quat('Z', 'Y').to_euler()
                s.render.filepath = os.path.join(PLACE, 'pictures', f'{h}-{side}-{f:02d}.png')
                bpy.ops.render.render(write_still=True)
        print('picture', f)


try:
    import time
    t0 = time.time()
    blend = os.path.join(WORK, f'dust-{KIND}.blend')
    if 'sim' in STAGES:
        build()
        bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=False)
        sim()
        bpy.ops.wm.save_mainfile()
        print('sim took', round(time.time() - t0))
    else:
        bpy.ops.wm.open_mainfile(filepath=blend)
        s = bpy.context.scene
    if 'render' in STAGES:
        render()
    print('DONE', round(time.time() - t0))
except Exception:
    import traceback
    traceback.print_exc()
bpy.ops.wm.quit_blender()
