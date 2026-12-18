"""The bolt that goes from one place on the table to another: a forked arc from the picture's left to its right, always from the same
point to the same, another every few hundredths of a second, going round and round (its last picture runs into its first). Light alone,
in no colour. The game turns the picture to lie along the bolt's way.

1 unit is the bolt's whole length.
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

from arc import Wires, forked, glowing, jagged, seconds
from ice import Nodes

VIEWS = {'flat': 90.0}
TILE = (1280, 400)
AIM = (0, 0, 0)
FAR = 10.0
SPAN = 1.12
FRAMES = 72
FPS = 60
LAYERS = (('glow', 'fire', 4.0),)
ACROSS = 1


def build(bpy, work):
    rng = np.random.default_rng(4)
    w = Wires()
    all_ = FRAMES / FPS
    t = 0.0
    while t < all_ - 0.01:
        life = rng.uniform(0.07, 0.14)
        for strand in range(1 + int(rng.random() < 0.6)):
            p = jagged(rng, (-0.5, 0, 0), (0.5, 0, 0), 0.115 if strand == 0 else 0.15, 8, 0.2)
            for q, wide, k in forked(rng, p, 0.0030 if strand == 0 else 0.0016, 0.13, 7 if strand == 0 else 2, 0.22, 0.2):
                k = k * (1 if strand == 0 else 0.4)
                w.add(q, wide, t, life, k)
                # (What is still there at the end is there at the start.)
                if t + life > all_:
                    w.add(q, wide, t - all_, life, k)
        t += rng.uniform(0.035, 0.07)
    w.made(bpy, 'arcs')


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    o = bpy.data.objects['arcs']
    mat = bpy.data.materials.new('arcs')
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    o.data.materials.clear()
    o.data.materials.append(mat)
    n = Nodes(mat.node_tree, 'shader')
    out, e = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission')
    n.put(n.maths('MULTIPLY', glowing(n, seconds(n, FRAMES), 1.4), 16.0), e.inputs[1])
    n.t.links.new(e.outputs[0], out.inputs[0])
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[1].default_value = 0.0
