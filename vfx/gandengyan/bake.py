#!/usr/bin/env python3
"""Bakes an effect of gan deng yan: a real fluid, simulated and rendered by Blender (Mantaflow, Cycles), as a flipbook.

    python3 vfx/gandengyan/bake.py tornado [--res 224] [--samples 48] [--only build,sim,render,speed,pack] [--every 1] [--view tall,low]

Run in WSL: it starts the Windows Blender for the three stages that need it, then packs the pictures itself.

- build:  <kind>.py makes the scene; saved beside it as <kind>.blend, to be opened in Blender.
- sim:    Mantaflow's cache, under C:\\Users\\<user>\\wintery-vfx-bake\\<kind>\\cache.
- render: each picture twice, the half of the fluid behind the middle and the half before it (so that the cards can
          go between), from each VIEW; beside the cache.
- speed:  again, small, with how fast the fluid goes there in place of its light (for the game to go smoothly from one
          picture to the next: src/cards/gandengyan/flipbook.ts).
- pack:   the sheets the game plays, src/cards/gandengyan/flipbooks/<kind>-<view>-<plane>.webp.
"""
import argparse, json, math, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
# How steeply the game's camera looks down on the table (degrees): upright, and held sideways or on a computer.
VIEWS = {'tall': 69.0, 'low': 48.0}
try:
    import bpy
except ImportError:
    bpy = None

parser = argparse.ArgumentParser()
parser.add_argument('kind')
parser.add_argument('--res', type=int, default=224)
parser.add_argument('--samples', type=int, default=48)
parser.add_argument('--size', type=int, default=512)
parser.add_argument('--every', type=int, default=1)
parser.add_argument('--only', default='build,sim,render,speed,pack')
parser.add_argument('--view', default=','.join(VIEWS))
parser.add_argument('--work', default='')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if bpy else None)
stages = args.only.split(',')

if bpy:
    work = args.work
    log = open(os.path.join(work, 'blender.log'), 'a', buffering=1)
    sys.stdout = sys.stderr = log
    sys.path.insert(0, HERE)
    import importlib
    kind = importlib.import_module(args.kind)
    blend = os.path.join(HERE, args.kind + '.blend')
    cache = os.path.join(work, 'cache')

    def gpu():
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'OPTIX'
        p.get_devices()
        for d in p.devices:
            d.use = d.type == 'OPTIX'
        bpy.context.scene.cycles.device = 'GPU'

    import contextlib

    def only(mat, half, view):
        """Only this half of the fluid seen from this view: the plane between them goes through its middle, across the view."""
        a = math.radians(VIEWS[view])
        to = 1 if half == 'front' else -1
        way = (0, -math.cos(a) * to, math.sin(a) * to)
        for i in range(3):
            mat.node_tree.nodes['half way'].inputs[i].default_value = way[i]
        mat.node_tree.nodes['half far'].outputs[0].default_value = sum(w * v for w, v in zip(way, kind.AIM))

    @contextlib.contextmanager
    def speed(domain, kind, a):
        """The fluid giving off, in place of its light, how fast it goes: red across the picture, green up it (±SPEED: 0 to 1)."""
        # Mantaflow counts in its own cells and its own time: a tenth of a cell to a frame of 25 a second.
        d = domain.modifiers['fluid'].domain_settings
        full = kind.SPEED / (2.5 * max(domain.scale) / d.resolution_max)
        was = domain.data.materials[0]
        mat = was.copy()
        nt = mat.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        vol = next(n for n in nt.nodes if n.type == 'PRINCIPLED_VOLUME')
        much = vol.inputs['Density'].links[0].from_socket
        v = nt.nodes.new('ShaderNodeAttribute')
        v.attribute_name = 'velocity'
        rgb = nt.nodes.new('ShaderNodeCombineXYZ')
        for i, way in enumerate(((1, 0, 0), (0, math.sin(a), math.cos(a)))):
            dot = nt.nodes.new('ShaderNodeVectorMath')
            dot.operation = 'DOT_PRODUCT'
            dot.inputs[1].default_value = way
            nt.links.new(v.outputs['Vector'], dot.inputs[0])
            to = nt.nodes.new('ShaderNodeMapRange')
            to.inputs['From Min'].default_value, to.inputs['From Max'].default_value = -full, full
            nt.links.new(dot.outputs['Value'], to.inputs['Value'])
            nt.links.new(to.outputs[0], rgb.inputs[i])
        glow = nt.nodes.new('ShaderNodeEmission')
        soak = nt.nodes.new('ShaderNodeVolumeAbsorption')
        soak.inputs['Color'].default_value = (0, 0, 0, 1)
        both = nt.nodes.new('ShaderNodeAddShader')
        nt.links.new(rgb.outputs[0], glow.inputs['Color'])
        nt.links.new(much, glow.inputs['Strength'])
        nt.links.new(much, soak.inputs['Density'])
        nt.links.new(glow.outputs[0], both.inputs[0])
        nt.links.new(soak.outputs[0], both.inputs[1])
        nt.links.new(both.outputs[0], out.inputs['Volume'])
        domain.data.materials[0] = mat
        yield
        domain.data.materials[0] = was

    def pack():
        import numpy as np
        import pack as p
        importlib.reload(p)
        p.pack(bpy, np, args.kind, kind, work, args.view.split(','), args.size)

    try:
        t0 = time.time()
        if 'build' in stages:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            kind.build(bpy, args.res, cache)
            s = bpy.context.scene
            s.render.engine = 'CYCLES'
            s.cycles.samples = args.samples
            s.cycles.use_denoising = True
            s.cycles.denoiser = 'OPENIMAGEDENOISE'
            s.cycles.volume_bounces = 4
            s.cycles.max_bounces = 6
            s.render.film_transparent = True
            s.render.resolution_x = s.render.resolution_y = args.size
            s.render.image_settings.file_format = 'PNG'
            s.render.image_settings.color_mode = 'RGBA'
            s.render.image_settings.color_depth = '16'
            # What the pictures hold is light, not looks: the game has its own tone mapping.
            s.view_settings.view_transform = 'Standard'
            aim = bpy.data.objects.new('aim', None)
            aim.location = kind.AIM
            s.collection.objects.link(aim)
            for name, deg in VIEWS.items():
                cam = bpy.data.objects.new('camera ' + name, bpy.data.cameras.new('camera ' + name))
                far = kind.FAR
                a = math.radians(deg)
                cam.location = (kind.AIM[0], kind.AIM[1] - far * math.cos(a), kind.AIM[2] + far * math.sin(a))
                cam.rotation_euler = (math.pi / 2 - a, 0, 0)
                cam.data.sensor_width = 36
                cam.data.lens = 36 / (kind.SPAN / far)
                s.collection.objects.link(cam)
                s.camera = cam
            bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=False)
            print('built', blend, round(time.time() - t0, 1))
        else:
            bpy.ops.wm.open_mainfile(filepath=blend)
        s = bpy.context.scene
        gpu()
        domain = bpy.data.objects['domain']
        if 'sim' in stages:
            import shutil
            shutil.rmtree(cache, ignore_errors=True)
            t0 = time.time()
            with bpy.context.temp_override(object=domain, active_object=domain, selected_objects=[domain]):
                print('sim', bpy.ops.fluid.bake_all(), round(time.time() - t0, 1), 's')
            bpy.ops.wm.save_mainfile()
        if 'render' in stages:
            kind.look(bpy, domain)
            for cam in bpy.data.cameras:
                cam.lens = 36 * kind.FAR / kind.SPAN
            s.cycles.samples = args.samples
            s.render.resolution_x = s.render.resolution_y = args.size
            for view in args.view.split(','):
                cam = bpy.data.objects['camera ' + view]
                s.camera = cam
                for f in range(kind.FIRST, kind.LAST + 1, args.every):
                    s.frame_set(f)
                    t0 = time.time()
                    for half in ('front', 'back'):
                        only(domain.data.materials[0], half, view)
                        s.render.filepath = os.path.join(work, 'frames', f'{view}-{half}-{f:03d}.png')
                        bpy.ops.render.render(write_still=True)
                    print('render', view, f, round(time.time() - t0, 2), 's')
            bpy.ops.wm.save_mainfile()
        if 'speed' in stages:
            # How fast it goes, across the picture and up it, the mean of what is seen there.
            kind.look(bpy, domain)
            s.view_settings.view_transform = 'Raw'
            s.cycles.samples = 48
            s.render.resolution_x = s.render.resolution_y = args.size // 4
            for cam in bpy.data.cameras:
                cam.lens = 36 * kind.FAR / kind.SPAN
            for view in args.view.split(','):
                s.camera = bpy.data.objects['camera ' + view]
                with speed(domain, kind, math.radians(VIEWS[view])):
                    for f in range(kind.FIRST, kind.LAST + 1, args.every):
                        s.frame_set(f)
                        for half in ('front', 'back'):
                            only(domain.data.materials[0], half, view)
                            s.render.filepath = os.path.join(work, 'frames', f'{view}-{half}-speed-{f:03d}.png')
                            bpy.ops.render.render(write_still=True)
                print('speeds', view)
        if 'pack' in stages:
            pack()
        print('DONE')
    except Exception:
        import traceback
        traceback.print_exc()
        print('FAILED')
    log.flush()
    sys.exit()

# In WSL.
win_home = subprocess.run(['cmd.exe', '/c', 'echo %USERPROFILE%'], capture_output=True, text=True, cwd='/mnt/c').stdout.strip()
to_wsl = lambda p: subprocess.run(['wslpath', '-u', p], capture_output=True, text=True).stdout.strip()
to_win = lambda p: subprocess.run(['wslpath', '-w', p], capture_output=True, text=True).stdout.strip()
work_win = args.work or f'{win_home}\\wintery-vfx-bake\\{args.kind}'
work = to_wsl(win_home) + f'/wintery-vfx-bake/{args.kind}' if not args.work else to_wsl(args.work)
os.makedirs(work, exist_ok=True)
in_blender = stages
if in_blender:
    log = os.path.join(work, 'blender.log')
    open(log, 'w').close()
    # The Store's Blender is started by its alias alone; what it says goes to the log.
    blender = os.environ.get('BLENDER') or to_wsl(win_home) + '/AppData/Local/Microsoft/WindowsApps/blender-launcher.exe'
    subprocess.Popen([blender, '-b', '--factory-startup', '--python', to_win(os.path.abspath(__file__)), '--', args.kind, '--res', str(args.res), '--samples', str(args.samples), '--size', str(args.size), '--every', str(args.every), '--only', ','.join(in_blender), '--view', args.view, '--work', work_win], cwd=work)
    seen = 0
    while True:
        time.sleep(1)
        text = open(log, errors='replace').read()
        if len(text) > seen:
            print(text[seen:], end='', flush=True)
            seen = len(text)
        if 'FAILED' in text:
            sys.exit(1)
        if 'DONE' in text:
            break
if 'pack' in stages:
    out = os.path.abspath(os.path.join(HERE, '../../src/cards/gandengyan/flipbooks'))
    os.makedirs(out, exist_ok=True)
    sheets = os.path.join(work, 'sheets')
    for f in sorted(os.listdir(sheets)):
        if f.endswith('.png'):
            to = os.path.join(out, f[:-4] + '.webp')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(sheets, f), '-c:v', 'libwebp', '-quality', '96' if 'speed' in f else '88', '-compression_level', '6', to], check=True)
            print(to, os.path.getsize(to) // 1024, 'KiB')
