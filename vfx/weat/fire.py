#!/usr/bin/env python3
"""The fires of Weat, and their smoke: simulated by Blender (Mantaflow), rendered (Cycles), and laid out as one grey picture of all their frames.

    python3 vfx/weat/fire.py [--only sim,render,pack] [--kinds ground,blaze,window,puff] [--res 1.0]

Run in WSL: it starts the Windows Blender, unseen. What is simulated and rendered stays in C:\\Users\\<user>\\wintery-vfx-bake\\weat-fire; what the
game reads goes to src/weat/fire.webp and src/weat/fireFrames.json. 1 unit is 1 m.

- ground: what burns on the ground, or in a wreck.  blaze: a great heap of it.  window: a room on fire, out at its window and up the wall
  (its sill at 0).  Each goes round and round: its end goes over into its start.  A frame tells how bright the fire is at each place (its
  square root); what colour that is, the game says.
- puff: a billow of smoke through its life, seen twice: how much it hides, and how light it is with the sky's light on it.

All are seen as the game sees them: with no perspective, from 30 degrees up.
"""
import argparse, json, math, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
try:
    import bpy
    import numpy as np
except ImportError:
    bpy = None

FPS = 24
FRAMES = 64
# So many of its first are not shown (it has only been lit), and so many of its last go over into its start.
BEFORE, OVER = 44, 16
ACROSS = 8
TILE = (96, 128)
PUFF_TILE, PUFFS = 64, 32
RAISED = math.pi / 6
FINER = 4
# How wide a picture is (m), how much of its height is under the fire's foot, and the room it is simulated in: from, to, and into how many along its longest side.
KINDS = {
    'ground': dict(wide=2.3, under=0.17, room=((-1.2, -1.2, -0.05), (1.2, 1.2, 3.55)), res=176),
    'blaze': dict(wide=4.6, under=0.19, room=((-2.5, -2.5, -0.05), (2.5, 2.5, 7.0)), res=208),
    'window': dict(wide=3.0, under=0.10, room=((-1.5, -1.2, -0.2), (1.5, 0.3, 4.2)), res=192),
}
PUFF = dict(wide=2.5, room=((-1.4, -1.4, -1.4), (1.4, 1.4, 1.4)), res=112, frames=84)

parser = argparse.ArgumentParser()
parser.add_argument('--only', default='sim,render,pack')
parser.add_argument('--kinds', default='ground,blaze,window,puff')
parser.add_argument('--res', type=float, default=1)
parser.add_argument('--every', type=int, default=1)
parser.add_argument('--samples', type=int, default=24)
parser.add_argument('--work', default='')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if bpy else None)
stages, kinds = args.only.split(','), args.kinds.split(',')

# ── In Blender ──


def scene(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = FPS
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    s.cycles.device, s.cycles.samples = 'GPU', args.samples * (3 if kind == 'puff' else 1)
    s.cycles.use_denoising = False
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 4, 2, 8
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Raw'
    o = s.render.image_settings
    o.file_format, o.color_mode, o.color_depth, o.exr_codec = 'OPEN_EXR', 'RGBA', '16', 'ZIP'
    w = bpy.data.worlds.new('none')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[1].default_value = 0
    s.world = w
    return s


def camera(s, wide, tile, under):
    """What is at (0, 0, 0) is in the middle, `under` of the picture's height up it."""
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    cam.data.type, cam.data.sensor_fit, cam.data.ortho_scale = 'ORTHO', 'HORIZONTAL', wide
    cam.data.clip_end = 100
    high = wide * tile[1] / tile[0]
    up = (0.5 - under) * high
    a = RAISED
    cam.location = (0, -30 * math.cos(a) + up * math.sin(a), 30 * math.sin(a) + up * math.cos(a))
    cam.rotation_euler = (math.pi / 2 - a, 0, 0)
    s.collection.objects.link(cam)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = tile[0] * FINER, tile[1] * FINER, 100


def room(name, lo, hi, res, frames, **sets):
    bpy.ops.mesh.primitive_cube_add(size=1, location=[(a + b) / 2 for a, b in zip(lo, hi)])
    o = bpy.context.object
    o.name = name
    o.scale = [b - a for a, b in zip(lo, hi)]
    d = o.modifiers.new('fluid', 'FLUID')
    d.fluid_type = 'DOMAIN'
    d = d.domain_settings
    d.domain_type, d.resolution_max = 'GAS', round(res * args.res)
    d.cache_directory, d.cache_type = os.path.join(args.work, 'cache-' + name), 'ALL'
    d.cache_frame_start, d.cache_frame_end = 1, frames
    d.use_adaptive_domain, d.use_adaptive_timesteps, d.cfl_condition, d.timesteps_min, d.timesteps_max = False, True, 3, 2, 8
    for side in ('front', 'back', 'left', 'right', 'top', 'bottom'):
        setattr(d, 'use_collision_border_' + side, False)
    for k, v in sets.items():
        setattr(d, k, v)
    return o


def burner(at, r, flat, fuel, seed, texture=0.35, up=0.0):
    """A lump of what burns: its fire comes and goes over it."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=at)
    o = bpy.context.object
    o.scale = (r, r * 0.9, r * flat)
    o.rotation_euler = (0, 0, seed * 1.7)
    o.hide_render = True
    m = o.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'FLOW'
    w = m.flow_settings
    w.flow_type, w.flow_behavior, w.flow_source = 'BOTH', 'INFLOW', 'MESH'
    w.surface_distance, w.volume_density = 0.6, 1.0
    w.fuel_amount, w.density, w.temperature = fuel, 0.15, 2.2
    w.use_initial_velocity, w.velocity_factor, w.velocity_random = True, 0, 0.5
    w.velocity_coord = (0, 0, up)
    t = bpy.data.textures.new('patches', 'CLOUDS')
    t.noise_scale, t.contrast, t.intensity = texture, 2.6, 0.9
    w.use_texture, w.noise_texture, w.texture_size = True, t, 1.0
    for f in range(1, BEFORE + FRAMES + OVER + 8, 5):
        w.texture_offset = seed * 9.1 + f * 0.045
        w.keyframe_insert('texture_offset', frame=f)
        # (It breathes.)
        w.fuel_amount = fuel * (0.72 + 0.4 * math.sin(f * 0.21 + seed * 2.3) * math.sin(f * 0.083 + seed))
        w.keyframe_insert('fuel_amount', frame=f)
    return o


def wall(name, boxes):
    """What the fire goes round; and is not seen."""
    for i, (lo, hi) in enumerate(boxes):
        bpy.ops.mesh.primitive_cube_add(size=1, location=[(a + b) / 2 for a, b in zip(lo, hi)])
        o = bpy.context.object
        o.name = f'{name} {i}'
        o.scale = [b - a for a, b in zip(lo, hi)]
        o.hide_render = True
        m = o.modifiers.new('fluid', 'FLUID')
        m.fluid_type = 'EFFECTOR'


def material(o, is_fire, size=1.0):
    m = bpy.data.materials.new(o.name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, v = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeVolumePrincipled')
    v.inputs['Density Attribute'].default_value = ''
    t.links.new(v.outputs[0], out.inputs['Volume'])
    attr = lambda name: next(x for x in [t.nodes.new('ShaderNodeAttribute')] if not setattr(x, 'attribute_name', name)).outputs['Fac']

    def maths(op, *vs):
        n = t.nodes.new('ShaderNodeMath')
        n.operation = op
        for i, x in enumerate(vs):
            if hasattr(x, 'is_output'):
                t.links.new(x, n.inputs[i])
            else:
                n.inputs[i].default_value = x
        return n.outputs[0]
    if is_fire:
        flame = attr('flame')
        # (Brightest where it burns hardest; and it hides a little of what is behind it in it, so that its tongues are told apart.)
        k = maths('MAXIMUM', maths('SUBTRACT', flame, 0.06), 0)
        # (Where it has only just left what burns it is not yet bright.)
        ramp = t.nodes.new('ShaderNodeMapRange')
        ramp.interpolation_type = 'SMOOTHSTEP'
        for name, x in (('From Min', 0.62), ('From Max', 0.98), ('To Min', 1.0), ('To Max', 0.10)):
            ramp.inputs[name].default_value = x
        t.links.new(flame, ramp.inputs['Value'])
        # (And it has no edge below: it comes up out of what burns, here lower and there higher.)
        at, part, noise = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 5.5 / size, 3
        t.links.new(at.outputs['Position'], part.inputs[0])
        t.links.new(at.outputs['Position'], noise.inputs['Vector'])
        foot = t.nodes.new('ShaderNodeMapRange')
        foot.interpolation_type = 'SMOOTHSTEP'
        foot.inputs['From Min'].default_value, foot.inputs['From Max'].default_value = -0.02, 0.30 * size
        t.links.new(maths('SUBTRACT', part.outputs[2], maths('MULTIPLY', maths('SUBTRACT', noise.outputs[0], 0.38), 0.75 * size)), foot.inputs['Value'])
        t.links.new(maths('MULTIPLY', maths('MULTIPLY', maths('MULTIPLY', maths('POWER', k, 1.7), ramp.outputs[0]), foot.outputs[0]), 13.0), v.inputs['Emission Strength'])
        t.links.new(maths('MULTIPLY', k, 3.0), v.inputs['Density'])
        v.inputs['Color'].default_value = (0, 0, 0, 1)
    else:
        t.links.new(maths('MULTIPLY', attr('density'), 7.0), v.inputs['Density'])
        v.inputs['Color'].default_value = (0.82, 0.82, 0.82, 1)
        v.inputs['Anisotropy'].default_value = 0.2
    o.data.materials.clear()
    o.data.materials.append(m)


def build(kind):
    s = scene(kind)
    if kind == 'puff':
        s.frame_start, s.frame_end = 1, PUFF['frames']
        o = room(kind, *PUFF['room'], PUFF['res'], PUFF['frames'], alpha=0.0, beta=0.04, vorticity=0.45, time_scale=1.0, use_noise=True, noise_scale=2, noise_strength=1.6)
        # A few billows let go close together, each on its way.
        for i, (x, y, z, r) in enumerate([(-0.24, 0.05, -0.42, 0.24), (0.26, -0.10, -0.34, 0.20), (0.02, 0.22, -0.18, 0.22), (0.10, -0.2, -0.60, 0.2), (-0.14, -0.24, -0.12, 0.15), (0.34, 0.16, -0.62, 0.14), (-0.34, 0.2, -0.68, 0.13)]):
            b = burner((x, y, z), r, 0.9, 0, i + 2, 0.22)
            w = b.modifiers['fluid'].flow_settings
            b.modifiers['fluid'].flow_settings.flow_type = 'SMOKE'
            w.density, w.temperature = 1.0, 1.4
            w.velocity_coord, w.velocity_random = (x * 1.4, y * 1.4, 0.5), 1.5
            w.use_inflow = True
            w.keyframe_insert('use_inflow', frame=1)
            w.use_inflow = False
            w.keyframe_insert('use_inflow', frame=7)
        camera(s, PUFF['wide'], (PUFF_TILE, PUFF_TILE), 0.5)
        for at, k, a in (((-3, -2, 7), 5.0, 0.6), ((5, -6, 3), 0.9, 1.2)):
            from mathutils import Vector
            l = bpy.data.lights.new('sky', 'SUN')
            l.energy, l.angle = k, a
            q = bpy.data.objects.new('sky', l)
            q.rotation_euler = Vector(at).to_track_quat('Z', 'Y').to_euler()
            s.collection.objects.link(q)
        s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.35
    else:
        k = KINDS[kind]
        n = BEFORE + FRAMES + OVER
        s.frame_start, s.frame_end = 1, n
        fire = dict(burning_rate=0.74, flame_smoke=0.4, flame_vorticity=0.75, flame_ignition=1.4, flame_max_temp=2.8, use_dissolve_smoke=True, dissolve_speed=26, use_dissolve_smoke_log=True)
        import random
        rnd = random.Random(7)
        if kind == 'ground':
            o = room(kind, *k['room'], k['res'], n, alpha=0.3, beta=1.5, vorticity=0.18, time_scale=1.0, **fire)
            for i, (x, y, r) in enumerate([(-0.05, 0.05, 0.24), (0.33, 0.12, 0.17), (-0.36, -0.08, 0.18), (0.14, -0.30, 0.15), (-0.18, 0.34, 0.15), (0.60, -0.12, 0.12), (-0.62, 0.18, 0.11), (-0.16, -0.46, 0.09), (0.44, 0.42, 0.09)]):
                burner((x, y, 0.03), r, 0.4, 1.15 + 0.5 * r, i, 0.16)
        elif kind == 'blaze':
            o = room(kind, *k['room'], k['res'], n, alpha=0.3, beta=1.5, vorticity=0.2, time_scale=1.0, **fire)
            for i in range(17):
                a, far = i * 2.4, 0.33 * math.sqrt(i + 0.3)
                r = 0.46 - far * 0.17 + rnd.uniform(-0.06, 0.08)
                burner((math.cos(a) * far, math.sin(a) * far, 0.06), r, 0.4, 1.35 + 0.35 * r, i, 0.3)
        else:
            o = room(kind, *k['room'], k['res'], n, alpha=0.3, beta=1.5, vorticity=0.2, time_scale=1.0, **fire)
            # The wall behind it, that it goes up; it comes over the sill from one side of the opening to the other.
            wall('wall', [((-3, 0.12, -2), (3, 1.4, 6))])
            for i, (x, y, z, r) in enumerate([(-0.62, 0.0, 0.08, 0.2), (-0.30, -0.02, 0.04, 0.16), (0.04, 0.0, 0.05, 0.15), (0.34, -0.02, 0.05, 0.17), (0.64, 0.0, 0.08, 0.18), (-0.54, 0.05, 0.62, 0.15), (0.50, 0.05, 0.78, 0.13)]):
                burner((x, y, z), r, 0.5, 1.5 + r, i, 0.16)
                bpy.context.object.modifiers['fluid'].flow_settings.velocity_coord = (0, -0.35, 0.3)
        camera(s, k['wide'], TILE, k['under'])
    material(o, kind != 'puff', {'blaze': 1.7, 'window': 0.6}.get(kind, 1.0))
    return s, o


def shown(kind):
    if kind == 'puff':
        return [round(5 + i * (PUFF['frames'] - 5) / (PUFFS - 1)) for i in range(PUFFS)]
    return list(range(BEFORE + 1, BEFORE + FRAMES + OVER + 1))


def read(path):
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    px = px.reshape(h, w, 4)[::-1]
    return px.reshape(h // FINER, FINER, w // FINER, FINER, 4).mean((1, 3))


def write(path, a):
    h, w = a.shape
    im = bpy.data.images.new('picture', w, h, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    out = np.ones((h, w, 4), dtype=np.float32)
    out[..., :3] = a[..., None]
    im.pixels.foreach_set(np.clip(out[::-1], 0, 1).ravel())
    im.filepath_raw, im.file_format = path, 'PNG'
    im.save()
    bpy.data.images.remove(im)


def edge(h, w, foot=False):
    e = lambda k: np.clip(np.minimum(np.arange(k) + 0.5, k - np.arange(k) - 0.5) / (k * 0.07) - 0.12, 0, 1)
    rows = e(h)
    if foot:
        rows[h // 2:] = np.clip((h - np.arange(h)[h // 2:] - 1) / 2, 0, 1)
    return rows[:, None] * e(w)[None, :]


def pack():
    raw = os.path.join(args.work, 'raw')
    told, tiles = {'fps': FPS, 'frames': FRAMES, 'across': ACROSS, 'tile': TILE, 'puff': {'tile': PUFF_TILE, 'frames': PUFFS, 'wide': PUFF['wide']}, 'kinds': {}}, []
    for kind, k in KINDS.items():
        all_ = np.stack([read(os.path.join(raw, f'{kind}-{f:03d}.exr'))[..., 0] for f in shown(kind)])
        for i in range(OVER):
            # (What comes after its end, over its start.)
            t = (i + 0.5) / OVER
            all_[i] = all_[i] * t + all_[FRAMES + i] * (1 - t)
        all_ = all_[:FRAMES] * edge(*all_.shape[1:], True)
        top = np.percentile(all_[all_ > 0.01], 97)
        print(kind, 'top', top, 'max', all_.max())
        light = all_.sum((1, 2))
        told['kinds'][kind] = {'wide': k['wide'], 'under': k['under'], 'light': [round(float(v), 2) for v in light / light.mean()]}
        tiles.append(np.sqrt(np.clip(all_ / top, 0, 1)))
    seen = np.stack([read(os.path.join(raw, f'puff-{f:03d}.exr')) for f in shown('puff')])
    cover = seen[..., 3] * edge(PUFF_TILE, PUFF_TILE)
    light = seen[..., :3].mean(-1) / np.maximum(seen[..., 3], 0.02)
    # (What is hardly there has the light of what is beside it: no dark rims.)
    mean = (seen[..., :3].mean(-1).sum((1, 2)) / np.maximum(seen[..., 3].sum((1, 2)), 1e-3))[:, None, None]
    k = np.clip(seen[..., 3] / 0.2, 0, 1)
    light = light * k + mean * (1 - k)
    lo, hi = np.percentile(light[seen[..., 3] > 0.2], [2, 98])
    print('puff light', lo, hi, 'cover', seen[..., 3].max((1, 2)).round(2))
    smoke = np.concatenate([cover, np.clip((light - lo) / (hi - lo), 0, 1)])
    sheet = lambda a: a.reshape(-1, ACROSS, *a.shape[1:]).swapaxes(1, 2).reshape(a.shape[0] // ACROSS * a.shape[1], ACROSS * a.shape[2])
    parts = [sheet(t) for t in tiles]
    p = np.zeros((parts[0].shape[0], PUFF_TILE * ACROSS), np.float32)
    q = sheet(smoke)
    p[:q.shape[0]] = q
    whole = np.concatenate([*parts, p], 1)
    told['w'], told['h'] = whole.shape[1], whole.shape[0]
    write(os.path.join(args.work, 'fire.png'), whole)
    with open(os.path.join(args.work, 'fireFrames.json'), 'w') as f:
        json.dump(told, f)


if bpy:
    sys.stdout = sys.stderr = open(os.path.join(args.work, 'blender.log'), 'a', buffering=1)
    try:
        import shutil
        for kind in kinds:
            if not {'sim', 'render'} & set(stages):
                break
            s, o = build(kind)
            t0 = time.time()
            if 'sim' in stages:
                shutil.rmtree(os.path.join(args.work, 'cache-' + kind), ignore_errors=True)
                with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
                    print(kind, bpy.ops.fluid.bake_all(), round(time.time() - t0), 's')
            t0 = time.time()
            if 'render' in stages:
                os.makedirs(os.path.join(args.work, 'raw'), exist_ok=True)
                for f in shown(kind)[::args.every]:
                    s.frame_set(f)
                    s.render.filepath = os.path.join(args.work, 'raw', f'{kind}-{f:03d}.exr')
                    bpy.ops.render.render(write_still=True)
                print(kind, 'rendered', round(time.time() - t0), 's')
        if 'pack' in stages:
            pack()
        if 'look' in stages:
            for kind in kinds:
                fs = shown(kind)[::args.every][:12]
                a = [read(os.path.join(args.work, 'raw', f'{kind}-{f:03d}.exr')) for f in fs]
                print(kind, 'max', [round(float(x[..., 0].max()), 2) for x in a], 'cover', [round(float(x[..., 3].max()), 2) for x in a])
                top = np.percentile(np.stack(a)[..., 0], 99.5)
                write(os.path.join(args.work, f'look-{kind}.png'), np.concatenate([np.sqrt(x[..., 0] / max(top, 1e-4)) for x in a], 1))
        print('DONE')
    except Exception:
        import traceback
        traceback.print_exc()
        print('FAILED')
    sys.stdout.flush()
    sys.exit()

# ── In WSL ──

run = lambda *c, **k: subprocess.run(c, capture_output=True, text=True, **k).stdout.strip()
win_home = run('cmd.exe', '/c', 'echo %USERPROFILE%', cwd='/mnt/c')
home = run('wslpath', '-u', win_home)
work = f'{home}/wintery-vfx-bake/weat-fire'
os.makedirs(work, exist_ok=True)
log = os.path.join(work, 'blender.log')
open(log, 'w').close()
blender = os.environ.get('BLENDER') or home + '/AppData/Local/Microsoft/WindowsApps/blender-launcher.exe'
passed = [x for k, v in vars(args).items() if k != 'work' for x in (f'--{k}', str(v))]
subprocess.Popen([blender, '-b', '--factory-startup', '--python', run('wslpath', '-w', os.path.abspath(__file__)), '--', *passed, '--work', f'{win_home}\\wintery-vfx-bake\\weat-fire'], cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
seen = 0
while True:
    time.sleep(0.5)
    text = open(log, errors='replace').read()
    for line in text[seen:].splitlines():
        if 'Deprecation' not in line and 'use_nodes' not in line:
            print(line, flush=True)
    seen = len(text)
    if 'FAILED' in text:
        sys.exit(1)
    if 'DONE' in text:
        break
if 'pack' in stages:
    to = os.path.abspath(os.path.join(HERE, '../../src/weat'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(work, 'fire.png'), '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', '-pix_fmt', 'yuv420p', os.path.join(to, 'fire.webp')], check=True)
    with open(os.path.join(work, 'fireFrames.json')) as a, open(os.path.join(to, 'fireFrames.json'), 'w') as b:
        b.write(a.read() + '\n')
    print('fire.webp', os.path.getsize(os.path.join(to, 'fire.webp')) // 1024, 'KiB')
