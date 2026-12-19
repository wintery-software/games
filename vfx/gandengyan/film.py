#!/usr/bin/env python3
"""Films an effect of gan deng yan: simulated and rendered by Blender (Cycles), as a short film the game plays in the room.

    python3 vfx/gandengyan/film.py dust [--only build,sim,mix,dress,render,pack] [--samples 64] [--view tall,low] [--frames 0-95] [--every 1]

Run in WSL: it starts the Windows Blender for all but the last of it, then makes the film with ffmpeg.

<kind>.py says what there is:
- VIEWS: each camera's name and how steeply it looks down (degrees); TILE: a picture's size; FRAMES: how many, 60 a second.
- build(bpy, work): the scene, saved as <kind>.blend.  sim(bpy, work): what moves, into `work`.
- mix(bpy, work, wanted): what was simulated made into what is rendered, for these pictures, where that is of any use.
- LAYERS: what each picture is made of, side by side, so many to a row (ACROSS): (name, of what, up to how bright). Of what: 'light' of
  a pass, in colour, its square root (finer in the dark); or 'cover', how much it hides. (For up to how bright, 'r', 'g' or 'b':
  that part of the pass as it is, about 0.5; 'a': how much the pass hides.)
- dress(bpy, film, of): the scene made ready for a pass.  seen_from(bpy, view): and for a camera, where that is of any matter.  FILMS: more than one film of a scene (a plain one, a rich one).

The pictures and what was simulated stay in C:\\Users\\<user>\\wintery-vfx-bake\\<kind>; the films go to
src/cards/gandengyan/films/<film>[-<view>].h264: H.264 as it is, each picture a unit of its own, for the game's decoder (film.ts).
"""
import argparse, math, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
try:
    import bpy
except ImportError:
    bpy = None

parser = argparse.ArgumentParser()
parser.add_argument('kind')
parser.add_argument('--only', default='build,sim,mix,render,pack')
parser.add_argument('--samples', type=int, default=64)
parser.add_argument('--view', default='')
parser.add_argument('--film', default='')
parser.add_argument('--frames', default='')
parser.add_argument('--every', type=int, default=1)
parser.add_argument('--scale', type=int, default=100)
parser.add_argument('--crf', type=int, default=17)
parser.add_argument('--res', type=int, default=0)
parser.add_argument('--work', default='')
# Goes on where a render was stopped: the pictures made since the scene was saved are kept.
parser.add_argument('--on', type=int, default=0)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if bpy else None)
stages = args.only.split(',')
sys.path.insert(0, HERE)
import importlib
kind = importlib.import_module(args.kind)
if args.res:
    # (Coarser, for a first look.)
    kind.RES = args.res
views = args.view.split(',') if args.view else list(kind.VIEWS)
films = args.film.split(',') if args.film else list(getattr(kind, 'FILMS', [args.kind]))
first, last = (int(v) for v in args.frames.split('-')) if args.frames else (0, kind.FRAMES - 1)
wanted = range(first, last + 1, args.every)
name_of = lambda film, view: film + (f'-{view}' if len(kind.VIEWS) > 1 else '')

if bpy:
    import numpy as np
    work = args.work
    sys.stdout = sys.stderr = open(os.path.join(work, 'blender.log'), 'a', buffering=1)
    blend = os.path.join(HERE, args.kind + '.blend')

    def read(path):
        im = bpy.data.images.load(path, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        w, h = im.size
        px = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(px)
        bpy.data.images.remove(im)
        return px.reshape(h, w, 4)[::-1]

    def write(path, a):
        h, w = a.shape[:2]
        im = bpy.data.images.new('picture', w, h, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'Non-Color'
        out = np.ones((h, w, 4), dtype=np.float32)
        out[..., :3] = a
        im.pixels.foreach_set(np.clip(out[::-1], 0, 1).ravel())
        im.filepath_raw, im.file_format = path, 'PNG'
        im.save()
        bpy.data.images.remove(im)

    def save():
        bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=False)
        # (The pictures beside it found wherever the folder is.)
        beside = [im for im in bpy.data.images if im.filepath and os.path.exists(os.path.join(HERE, os.path.basename(im.filepath.replace('\\', '/'))))]
        for im in beside:
            im.filepath = '//' + os.path.basename(im.filepath.replace('\\', '/'))
        if beside:
            bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=False)

    try:
        if 'build' in stages:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            s = bpy.context.scene
            s.render.fps = 60
            kind.build(bpy, work)
            for name, deg in kind.VIEWS.items():
                cam = bpy.data.objects.new('camera ' + name, bpy.data.cameras.new('camera ' + name))
                a = math.radians(deg)
                x, y, z = kind.AIM
                cam.location = (x, y - kind.FAR * math.cos(a), z + kind.FAR * math.sin(a))
                cam.rotation_euler = (math.pi / 2 - a, 0, 0)
                cam.data.sensor_fit, cam.data.sensor_width = 'HORIZONTAL', 36
                cam.data.lens = 36 * kind.FAR / kind.SPAN
                s.collection.objects.link(cam)
                s.camera = cam
            s.render.engine = 'CYCLES'
            s.render.resolution_x, s.render.resolution_y = kind.TILE
            s.frame_start, s.frame_end = 0, kind.FRAMES - 1
            save()
            print('built', blend)
        else:
            bpy.ops.wm.open_mainfile(filepath=blend)
        s = bpy.context.scene
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'OPTIX'
        p.get_devices()
        for d in p.devices:
            d.use = d.type == 'OPTIX'
        if 'sim' in stages:
            t0 = time.time()
            # (Of more than one film, those asked for.)
            kind.WANTED = films
            kind.sim(bpy, work)
            print('simulated', round(time.time() - t0, 1), 's')
        if 'mix' in stages and hasattr(kind, 'mix'):
            t0 = time.time()
            kind.mix(bpy, work, wanted)
            print('mixed', round(time.time() - t0, 1), 's')
        if 'sim' in stages or 'mix' in stages or 'dress' in stages:
            # (Opened, it is as it is rendered.)
            kind.dress(bpy, films[-1], 'light')
            save()
        passes = list(dict.fromkeys(of for _, of, _ in kind.LAYERS if of != 'cover'))
        raw = os.path.join(work, 'raw')
        os.makedirs(raw, exist_ok=True)
        if 'render' in stages:
            saved = os.path.getmtime(blend)
            s.cycles.device = 'GPU'
            s.cycles.samples = args.samples
            s.cycles.use_denoising = True
            s.cycles.denoiser = 'OPENIMAGEDENOISE'
            s.cycles.denoising_use_gpu = True
            # (A grid that changes from picture to picture is not always read again with it.)
            s.render.use_persistent_data = not hasattr(kind, 'mix')
            s.render.film_transparent = True
            s.render.resolution_x, s.render.resolution_y = kind.TILE
            s.render.resolution_percentage = args.scale
            s.render.use_motion_blur = True
            s.render.motion_blur_shutter = 0.5
            s.view_settings.view_transform = 'Standard'
            o = s.render.image_settings
            o.file_format, o.color_mode, o.color_depth, o.exr_codec = 'OPEN_EXR', 'RGBA', '16', 'ZIP'
            for film in films:
                for of in passes:
                    kind.dress(bpy, film, of)
                    for view in views:
                        s.camera = bpy.data.objects['camera ' + view]
                        if hasattr(kind, 'seen_from'):
                            kind.seen_from(bpy, view)
                        t0 = time.time()
                        for f in wanted:
                            s.render.filepath = os.path.join(raw, f'{name_of(film, view)}-{of}-{f:03d}.exr')
                            if args.on and os.path.exists(s.render.filepath) and os.path.getmtime(s.render.filepath) > saved:
                                continue
                            s.frame_set(f)
                            bpy.ops.render.render(write_still=True)
                        print('rendered', film, of, view, len(wanted), 'in', round(time.time() - t0, 1), 's')
        if 'pack' in stages:
            for film in films:
                for view in views:
                    name = name_of(film, view)
                    out = os.path.join(work, 'pictures', name)
                    os.makedirs(out, exist_ok=True)
                    for old in os.listdir(out):
                        os.remove(os.path.join(out, old))
                    bright = []
                    for n, f in enumerate(wanted):
                        seen = {of: read(os.path.join(raw, f'{name}-{of}-{f:03d}.exr')) for of in passes}
                        h, w = seen[passes[0]].shape[:2]
                        # (Nothing at a picture's own edge, or it would show there.)
                        e = lambda k: np.clip(np.minimum(np.arange(k), np.arange(k)[::-1]) / (k * 0.03), 0, 1)
                        fade = (e(w)[None, :] * e(h)[:, None])[..., None]
                        rows = math.ceil(len(kind.LAYERS) / kind.ACROSS)
                        sheet = np.zeros((rows * h, kind.ACROSS * w, 3), dtype=np.float32)
                        for i, (_, of, top) in enumerate(kind.LAYERS):
                            if of == 'cover':
                                a = seen[passes[0]][..., 3:4] * fade * np.ones(3)
                            elif top == 'a':
                                a = seen[of][..., 3:4] * fade * np.ones(3)
                            elif isinstance(top, str):
                                one = seen[of][..., 'rgb'.index(top):][..., :1]
                                a = (0.5 + (one - 0.5 * seen[of][..., 3:4]) * fade) * np.ones(3)
                            else:
                                a = np.sqrt(np.maximum(seen[of][..., :3] * fade, 0) / top)
                            y, x = i // kind.ACROSS, i % kind.ACROSS
                            sheet[y * h:(y + 1) * h, x * w:(x + 1) * w] = a
                        bright.append([float(seen[of][..., :3].mean()) for of in passes])
                        write(os.path.join(out, f'{n:03d}.png'), sheet)
                    print('brightest', name, dict(zip(passes, np.round(np.max([[np.percentile(read(os.path.join(raw, f'{name}-{of}-{f:03d}.exr'))[..., :3], 99.9) for of in passes] for f in list(wanted)[:: max(1, len(wanted) // 8)]], axis=0), 2))))
                    print('light', name, [[round(v, 4) for v in b] for b in bright][:: max(1, len(bright) // 24)])
        print('DONE')
    except Exception:
        import traceback
        traceback.print_exc()
        print('FAILED')
    sys.stdout.flush()
    sys.exit()

# In WSL.
run = lambda *c, **k: subprocess.run(c, capture_output=True, text=True, **k).stdout.strip()
win_home = run('cmd.exe', '/c', 'echo %USERPROFILE%', cwd='/mnt/c')
home = run('wslpath', '-u', win_home)
work = f'{home}/wintery-vfx-bake/{args.kind}'
os.makedirs(work, exist_ok=True)
log = os.path.join(work, 'blender.log')
open(log, 'w').close()
blender = os.environ.get('BLENDER') or home + '/AppData/Local/Microsoft/WindowsApps/blender-launcher.exe'
passed = [x for k, v in vars(args).items() if k not in ('kind', 'work') and v not in ('', 0) for x in (f'--{k}', str(v))]
subprocess.Popen([blender, '-b', '--factory-startup', '--python', run('wslpath', '-w', os.path.abspath(__file__)), '--', args.kind, *passed, '--work', f'{win_home}\\wintery-vfx-bake\\{args.kind}'], cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
    out = os.path.abspath(os.path.join(HERE, '../../src/cards/gandengyan/films'))
    os.makedirs(out, exist_ok=True)
    for film in films:
        for view in views:
            name = name_of(film, view)
            to = os.path.join(out, name + '.h264')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '60', '-i', os.path.join(work, 'pictures', name, '%03d.png'),
                            '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=out_color_matrix=bt709:out_range=full:flags=accurate_rnd+full_chroma_int,format=yuv420p',
                            '-color_range', 'pc', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
                            '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'veryslow', '-tune', 'animation', '-crf', str(args.crf), '-bf', '0', '-g', '30',
                            '-x264-params', 'aud=1:repeat-headers=1', '-f', 'h264', to], check=True)
            print(to, os.path.getsize(to) // 1024, 'KiB')
