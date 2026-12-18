#!/usr/bin/env python3
"""The skill cards' pictures: scenes built and lit in Blender, rendered by Cycles.

    python3 vfx/gandengyan/art/art.py <card> [--samples 384] [--scale 100] [--only build,render,grade] [--out folder]

Run in WSL: it starts the Windows Blender. <card>.py is the scene: build(bpy, kit) makes all of it and its camera; LOOK says how it
is graded. The scene is saved as <card>.blend beside it, its materials' pictures left out (they are Poly Haven's and MakeHuman's,
CC0: see SOURCES.md), and the picture goes to C:\\Users\\<user>\\wintery-vfx-bake\\art\\<card>.png, or to --out.
"""
import argparse, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
try:
    import bpy
except ImportError:
    bpy = None

parser = argparse.ArgumentParser()
parser.add_argument('card')
parser.add_argument('--samples', type=int, default=384)
parser.add_argument('--scale', type=int, default=100)
parser.add_argument('--only', default='build,render,grade')
parser.add_argument('--out', default='')
parser.add_argument('--work', default='')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if bpy else None)
stages = args.only.split(',')
# The picture's box on the card is 55 by 48 mm (art.ts): 24 dots to a mm.
SIZE = (1320, 1152)

if bpy:
    sys.path.insert(0, HERE)
    sys.stdout = sys.stderr = open(os.path.join(args.work, args.card + '.log'), 'a', buffering=1)
    import importlib
    import kit
    scene = importlib.import_module(args.card)
    kit.ASSETS = os.path.join(args.work, 'assets')
    raw = os.path.join(args.work, args.card + '.exr')
    blend = os.path.join(HERE, args.card + '.blend')
    try:
        t0 = time.time()
        if 'build' in stages:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            scene.build(bpy, kit)
            bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True, relative_remap=False)
            print('built', round(time.time() - t0, 1), 's')
        elif 'render' in stages:
            bpy.ops.wm.open_mainfile(filepath=blend)
        s = bpy.context.scene
        if 'render' in stages:
            t0 = time.time()
            kit.render(s, raw, SIZE, args.samples, args.scale)
            print('rendered', round(time.time() - t0, 1), 's')
        if 'grade' in stages:
            kit.grade(raw, os.path.join(args.work, args.card + '.png'), **getattr(scene, 'LOOK', {}))
        print('DONE')
    except Exception:
        import traceback
        traceback.print_exc()
        print('FAILED')
    sys.stdout.flush()
    sys.exit()

run = lambda *c, **k: subprocess.run(c, capture_output=True, text=True, **k).stdout.strip()
win_home = run('cmd.exe', '/c', 'echo %USERPROFILE%', cwd='/mnt/c')
home = run('wslpath', '-u', win_home)
work = f'{home}/wintery-vfx-bake/art'
os.makedirs(work, exist_ok=True)
log = os.path.join(work, args.card + '.log')
open(log, 'w').close()
blender = os.environ.get('BLENDER') or home + '/AppData/Local/Microsoft/WindowsApps/blender-launcher.exe'
subprocess.Popen([blender, '-b', '--factory-startup', '--python', run('wslpath', '-w', os.path.abspath(__file__)), '--', args.card, '--samples', str(args.samples),
                  '--scale', str(args.scale), '--only', args.only, '--work', f'{win_home}\\wintery-vfx-bake\\art'], cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
if args.out:
    import shutil
    shutil.copy(os.path.join(work, args.card + '.png'), args.out)
