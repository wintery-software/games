"""The cube going into the lava: what it throws up. A liquid of Blender's (Mantaflow) pressed out all round a cube
that goes down into it, up and out in sheets that tear into drops and fall back; and pictures of it: how hot it is (the game makes its glow of that, as it does the sea's: src/puzzles/anycube/lava.ts).

    blender -b --factory-startup --python vfx/anycube/splash.py -- <work folder> <log> [sim,render] [res] [size]
    node vfx/anycube/flipbook.mjs <work folder>/splash/pictures public/textures/anycube/splash

1 unit is a cell (100 mm), up is z, the sea's top at 0. The game's view is always from a corner, 35.26 degrees up. Each picture
is taken in two halves, behind the middle and before it, for the cube to go down between.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

WORK, LOG, *more = sys.argv[sys.argv.index('--') + 1:]
sys.stdout = sys.stderr = open(LOG, 'w', buffering=1)
STAGES = (more[0] if more else 'sim,render').split(',')
RES = int(more[1]) if len(more) > 1 else 100
SIZE = int(more[2]) if len(more) > 2 else 176
PICTURES = 32
"""How long it lasts in the game (s)."""
LONG = 0.8
"""What it falls by (cells/s²): less than the cube does, for the eye to follow it."""
G = 42
BOX = ((0, 0, 0.45), (3.4, 3.4, 2.5))
SPAN = (4.0, 4.0, 0.85)
PLACE = os.path.join(WORK, 'splash')
CACHE = os.path.join(PLACE, 'cache')
EL = math.asin(1 / math.sqrt(3))
FPS = 24
# Mantaflow falls at 9.81 of our units: its time goes so much the faster.
FASTER = LONG / PICTURES * FPS * math.sqrt(G / 9.81)


def speed(v):
    """`v` cells a second, as Mantaflow counts it: in its own cells, a tenth of a second to a frame of 25 a second."""
    return v * LONG / PICTURES / (2.5 / FPS * FASTER * max(BOX[1]) / RES)


def box(name, at, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = FPS
    s.frame_start, s.frame_end = 1, PICTURES + 2
    domain = box('domain', *BOX)
    d = domain.modifiers.new('fluid', 'FLUID')
    d.fluid_type = 'DOMAIN'
    d = d.domain_settings
    d.domain_type, d.resolution_max, d.cache_directory, d.cache_type = 'LIQUID', RES, CACHE, 'ALL'
    d.cache_frame_start, d.cache_frame_end = 1, PICTURES + 2
    d.use_adaptive_timesteps, d.cfl_condition, d.timesteps_min, d.timesteps_max = True, 3, 1, 6
    d.time_scale = FASTER
    d.use_mesh, d.mesh_scale, d.mesh_particle_radius = True, 2, 1.45
    d.mesh_smoothen_pos, d.mesh_smoothen_neg = 1, 1
    d.particle_radius, d.particle_number, d.particle_randomness = 1.1, 3, 0.4
    for side in ('front', 'back', 'left', 'right', 'bottom'):
        setattr(d, 'use_collision_border_' + side, True)
    d.use_collision_border_top = False
    pool = box('pool', (0, 0, -0.45), (3.38, 3.38, 0.9))
    m = pool.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'FLOW'
    m.flow_settings.flow_type, m.flow_settings.flow_behavior = 'LIQUID', 'GEOMETRY'
    pool.hide_render = True
    # The cube: in at the first picture, held up by the melt, then going under (as stage.ts has it: sunkIn).
    cube = box('cube', (0, 0, 0), (0.84, 0.84, 0.84))
    m = cube.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'EFFECTOR'
    cube.hide_render = True
    for f in range(1, PICTURES + 3):
        t = max(0, (f - 1) / PICTURES * LONG)
        deep = 0.55 * (1 - math.exp(-t / 0.05)) + 0.75 * t
        cube.location = (0, 0, 0.42 - min(deep, 1.05))
        cube.keyframe_insert('location', frame=f)
    # What it presses out of its way: up along its sides and out, here more, there less.
    rnd = random.Random(11)
    for side in range(4):
        a = side * math.pi / 2
        for part in range(8):
            along = -0.46 + part * 0.131 + rnd.uniform(-0.02, 0.02)
            # (Here and there nothing.)
            k = rnd.choice((0, 0.3, 0.45, 0.6, 0.8, 1.0))
            if not k:
                continue
            o = box('edge', (0, 0, 0), (0.07, 0.12, 0.08))
            o.location = (math.cos(a) * 0.5 - math.sin(a) * along, math.sin(a) * 0.5 + math.cos(a) * along, 0.06)
            o.rotation_euler.z = a + rnd.uniform(-0.4, 0.4)
            o.hide_render = True
            m = o.modifiers.new('fluid', 'FLUID')
            m.fluid_type = 'FLOW'
            f = m.flow_settings
            f.flow_type, f.flow_behavior, f.use_initial_velocity = 'LIQUID', 'INFLOW', True
            out, up, aside = rnd.uniform(1.6, 3.6), 8.2 * k, along * 3 + rnd.uniform(-0.6, 0.6)
            way = (math.cos(a) * out - math.sin(a) * aside, math.sin(a) * out + math.cos(a) * aside, up)
            # (Drying up, its last drops slower.)
            stop = rnd.choice((2, 3, 3, 4))
            for frame, much in ((1, 1.0), (stop, 0.6)):
                f.velocity_coord = [speed(v) * much for v in way]
                f.keyframe_insert('velocity_coord', frame=frame)
            for frame, on in ((1, True), (stop, True), (stop + 1, False)):
                f.use_inflow = on
                f.keyframe_insert('use_inflow', frame=frame)
    os.makedirs(PLACE, exist_ok=True)


def sim():
    import shutil
    shutil.rmtree(CACHE, ignore_errors=True)
    domain = bpy.data.objects['domain']
    with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
        print('sim', bpy.ops.fluid.bake_all())


def dress():
    """It shows how hot it is (500 K: 0, 1400 K: 1): the more the fresher, cooling where it is thin and flung far. The sea's own level is not shown, but where its crust is broken."""
    domain = bpy.data.objects['domain']
    mat = bpy.data.materials.new('melt')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    new, link = nt.nodes.new, nt.links.new

    def maths(op, a, b=0.0, clamp=False):
        m = new('ShaderNodeMath')
        m.operation, m.use_clamp = op, clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                link(v, m.inputs[i])
        return m.outputs[0]

    def ramp(v, none, full):
        m = new('ShaderNodeMapRange')
        m.interpolation_type = 'SMOOTHSTEP'
        m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = none, full
        link(v, m.inputs['Value'])
        return m.outputs[0]
    at = new('ShaderNodeNewGeometry')
    part = new('ShaderNodeSeparateXYZ')
    link(at.outputs['Position'], part.inputs[0])
    x, y, z = part.outputs
    off = maths('SQRT', maths('ADD', maths('MULTIPLY', x, x), maths('MULTIPLY', y, y)))
    noise = new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 5.0, 5.0
    link(at.outputs['Position'], noise.inputs['Vector'])
    rough = noise.outputs['Fac']
    age = new('ShaderNodeValue')
    age.name = 'age'
    age.outputs[0].default_value = 0
    # Its light side and its dark: skin freezing on it, the more the longer it is out.
    skin = maths('MULTIPLY', ramp(rough, 0.44, 0.62), maths('MULTIPLY', age.outputs[0], 0.42))
    high = ramp(z, 0.1, 1.3)
    heat = maths('SUBTRACT', 0.975, maths('MULTIPLY', high, maths('ADD', 0.09, maths('MULTIPLY', age.outputs[0], 0.16))))
    heat = maths('SUBTRACT', heat, maths('MULTIPLY', ramp(rough, 0.35, 0.65), 0.1))
    heat = maths('SUBTRACT', heat, skin, True)
    # What of it is seen.
    up = ramp(z, 0.09, 0.2)
    broken = maths('ADD', off, maths('MULTIPLY', maths('SUBTRACT', rough, 0.5), 1.1))
    hole = ramp(broken, 0.98, 0.72)
    edge = ramp(maths('MAXIMUM', maths('ABSOLUTE', x), maths('ABSOLUTE', y)), 1.6, 1.4)
    seen = maths('MULTIPLY', maths('MULTIPLY', maths('MAXIMUM', up, hole), edge), ramp(z, -0.14, -0.1))
    half = new('ShaderNodeVectorMath')
    half.name, half.operation = 'half', 'DOT_PRODUCT'
    link(at.outputs['Position'], half.inputs[0])
    seen = maths('MULTIPLY', seen, ramp(half.outputs['Value'], -0.01, 0.01))
    glow, none, mix, out = new('ShaderNodeEmission'), new('ShaderNodeBsdfTransparent'), new('ShaderNodeMixShader'), new('ShaderNodeOutputMaterial')
    link(heat, glow.inputs['Color'])
    link(seen, mix.inputs[0])
    link(none.outputs[0], mix.inputs[1])
    link(glow.outputs[0], mix.inputs[2])
    link(mix.outputs[0], out.inputs['Surface'])
    domain.data.materials.clear()
    domain.data.materials.append(mat)
    return half, age


def render():
    s = bpy.context.scene
    half, age = dress()
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    s.render.engine, s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'CYCLES', 'GPU', 64, False
    s.cycles.transparent_max_bounces = 32
    s.render.film_transparent = True
    wide, high, about = SPAN
    s.render.resolution_x, s.render.resolution_y = SIZE, round(SIZE * high / wide)
    s.render.image_settings.file_format, s.render.image_settings.color_mode, s.render.image_settings.color_depth = 'PNG', 'RGBA', '16'
    s.view_settings.view_transform = 'Raw'
    toward = Vector((math.cos(EL) / math.sqrt(2), -math.cos(EL) / math.sqrt(2), math.sin(EL)))
    cam = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', max(wide, high)
    cam.location = Vector((0, 0, about)) + toward * 30
    cam.rotation_euler = toward.to_track_quat('Z', 'Y').to_euler()
    s.collection.objects.link(cam)
    s.camera = cam
    for f in range(PICTURES):
        s.frame_set(f + 2)
        age.outputs[0].default_value = f / PICTURES
        for h, to in (('back', -1), ('front', 1)):
            half.inputs[1].default_value = (to / math.sqrt(2), -to / math.sqrt(2), 0)
            s.render.filepath = os.path.join(PLACE, 'pictures', f'{h}-a-{f:02d}.png')
            bpy.ops.render.render(write_still=True)
        print('picture', f)


try:
    import time
    t0 = time.time()
    blend = os.path.join(WORK, 'splash.blend')
    if 'sim' in STAGES:
        build()
        bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=False)
        sim()
        bpy.ops.wm.save_mainfile()
        print('sim took', round(time.time() - t0))
    else:
        bpy.ops.wm.open_mainfile(filepath=blend)
    if 'render' in STAGES:
        render()
    print('DONE', round(time.time() - t0))
except Exception:
    import traceback
    traceback.print_exc()
bpy.ops.wm.quit_blender()
