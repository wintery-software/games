"""The bits of light round the black hole: fine motes going round and round it, blown a little by gusts (Blender's noise), each
one's way round baked.

    blender -b --factory-startup --python vfx/anycube/motes.py -- <out.bin> <log> [out.blend]

1 unit is a cell (100 mm); the black hole, a cube, at the origin, y up. Each mote goes round the cube on a loop of its own, at its
own distance, height and tilt, clear of the cube's corners, the nearer the faster. The gusts are one air's: motes near each
other are blown alike. Kept of each: one time round, SAMPLES places, as far apart in time from one to the next.
Out: half floats, a row a mote, (x, y up, z, and one thing about the mote: where on its way it is at first, how many times round
it goes a loop of motes.ts's clock (whole), how big it is, its tint (0-1), then nothing).
"""
import sys

import bpy
import numpy as np
from mathutils import Vector, noise

OUT, LOG, *more = sys.argv[sys.argv.index('--') + 1:]
sys.stdout = sys.stderr = open(LOG, 'w', buffering=1)

MOTES, SAMPLES = 1536, 32
"""How far from the hole's middle they go round (cells: the cube's corners are 0.68 off), more of them near than far."""
NEAR, FAR = 0.78, 1.65
"""How high or low a loop lies (cells), how much it is tilted (radians), and how much longer than wide it is."""
HIGH, TILT, LONG = 0.24, 0.24, 0.08
"""How often a mote goes round a loop of the clock (12 s), the nearest."""
TURNS = 7.5
"""How far the gusts carry it (cells), and how big they are: the wide ones, and the small ones in them."""
GUSTS = ((0.14, 0.8), (0.05, 2.4))

rnd = np.random.default_rng(5)
t = np.arange(SAMPLES) / SAMPLES * 2 * np.pi
out = np.zeros((MOTES, SAMPLES, 4), np.float32)
for i in range(MOTES):
    far = NEAR + (FAR - NEAR) * rnd.random() ** 1.6
    r = far * (1 + rnd.uniform(0, LONG) * np.cos(t - rnd.uniform(0, 2 * np.pi)))
    high = rnd.uniform(-HIGH, HIGH) + r * np.tan(rnd.normal(0, TILT / 2)) * np.cos(t - rnd.uniform(0, 2 * np.pi))
    way = np.stack([np.cos(t) * r, high, np.sin(t) * r], 1)
    for k in range(SAMPLES):
        p = Vector(way[k])
        way[k] += np.array(sum((noise.noise_vector(p * size + Vector((9.1 * j, 3.7, 5.3))) * carry for j, (carry, size) in enumerate(GUSTS)), Vector()))
    # (Never blown into the cube.)
    off = np.hypot(way[:, 0], way[:, 2])
    way[:, ::2] *= (np.maximum(off, 0.74) / off)[:, None]
    out[i, :, :3] = way
    out[i, 0, 3] = rnd.random()
    out[i, 1, 3] = max(1, round(TURNS * (NEAR / far) ** 1.1 + rnd.uniform(-0.5, 0.5)))
    out[i, 2, 3] = 0.6 + rnd.random() ** 3 * 1.4
    out[i, 3, 3] = rnd.random()
out.astype(np.float16).tofile(OUT)
print('times round', np.unique(out[:, 1, 3], return_counts=True))

if more:
    # The ways themselves, to be looked at in Blender.
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    ways = bpy.data.curves.new('ways', 'CURVE')
    ways.dimensions = '3D'
    ways.bevel_depth = 0.003
    for i in range(0, MOTES, 4):
        line = ways.splines.new('POLY')
        line.use_cyclic_u = True
        line.points.add(SAMPLES - 1)
        line.points.foreach_set('co', np.stack([out[i, :, 0], -out[i, :, 2], out[i, :, 1], np.ones(SAMPLES)], 1).ravel())
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('ways', ways))
    bpy.ops.mesh.primitive_cube_add(size=0.96)
    bpy.context.object.name = 'hole'
    bpy.context.object.display_type = 'WIRE'
    bpy.ops.wm.save_as_mainfile(filepath=more[0], compress=True)
print('DONE', out.shape)
bpy.ops.wm.quit_blender()
