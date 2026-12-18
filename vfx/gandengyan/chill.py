"""Chill (冰霜): the cold that comes off a frozen hand for as long as it is frozen: mist that rolls down over the ice, thin, and drifts off its foot.

As large as ice.py's picture, and as it is over the same hand. It goes round and round: its end goes over into its start.
"""
import math

import ice
from ice import FAR, FPS, HALF, LOW, SPAN, TOP, VIEWS, Nodes

TILE = (720, 316)
AIM = ice.AIM
FRAMES = 240
LAYERS = (('light', 'light', 1.0), ('cover', 'cover', 1.0))
ACROSS = 1


def build(bpy, work):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, (LOW + TOP) / 2, 0.26))
    o = bpy.context.active_object
    o.name = 'mist'
    o.scale = (SPAN, TOP - LOW, 0.4)


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    s = bpy.context.scene
    from mathutils import Vector
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    s.cycles.volume_bounces, s.cycles.max_bounces = 2, 6
    s.cycles.volume_step_rate = 0.5
    mat = bpy.data.materials.new('mist')
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    n = Nodes(mat.node_tree, 'shader')
    out, vol = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (0.86, 0.94, 1.0, 1)
    vol.inputs['Anisotropy'].default_value = 0.3
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    time = n.new('ShaderNodeValue')
    time.outputs[0].driver_add('default_value').driver.expression = f'(frame%{FRAMES})/{FRAMES}'
    t = time.outputs[0]
    whole = FRAMES / FPS

    def mist(phase, seed):
        """The mist `phase` (0 to 1) through its life: it goes down, faster the farther down, and changes as it goes."""
        move = n.new('ShaderNodeCombineXYZ')
        n.put(n.maths('MULTIPLY', phase, 0.12 * whole), move.inputs[0])
        n.put(n.maths('MULTIPLY', phase, 0.20 * whole), move.inputs[1])
        move.inputs[2].default_value = seed
        p = n.vec('MULTIPLY', n.vec('ADD', at, move.outputs[0]), (1.0, 1.35, 1.6))
        noise = n.new('ShaderNodeTexNoise', noise_dimensions='4D')
        noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value, noise.inputs['Roughness'].default_value, noise.inputs['Distortion'].default_value = 2.1, 5, 0.56, 0.5
        n.put(p, noise.inputs['Vector'])
        n.put(n.maths('MULTIPLY', phase, 0.9), noise.inputs['W'])
        return n.ramp(noise.outputs[0], 0.50, 0.80)
    # Two of them, half a life apart, each there only in the middle of its own: so the end is the start.
    other = n.maths('FRACT', n.maths('ADD', t, 0.5))
    much = lambda phase: n.maths('POWER', n.maths('SINE', n.maths('MULTIPLY', phase, math.pi)), 2.0)
    both = n.maths('ADD', n.maths('MULTIPLY', mist(t, 0.0), much(t)), n.maths('MULTIPLY', mist(other, 7.3), much(other)))
    part = n.new('ShaderNodeSeparateXYZ')
    n.put(at, part.inputs[0])
    x, y, z = part.outputs
    aside = n.ramp(n.maths('ABSOLUTE', x), HALF + 0.18, HALF - 0.1)
    # (Most at the foot, and hanging off it; close to the ice.)
    down = n.maths('MULTIPLY', n.ramp(y, LOW + 0.08, -0.05), n.maths('ADD', 0.35, n.maths('MULTIPLY', n.ramp(y, 0.9, 0.0), 0.65)))
    down = n.maths('MULTIPLY', down, n.ramp(y, 1.16, 0.9))
    near = n.ramp(z, 0.44, 0.1)
    n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', both, aside), n.maths('MULTIPLY', n.maths('MULTIPLY', down, near), 5.5)), vol.inputs['Density'])
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])
    o = bpy.data.objects['mist']
    o.data.materials.clear()
    o.data.materials.append(mat)

    def lamp(where, to, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = where
        o.rotation_euler = (Vector(to) - Vector(where)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    lamp((0.6, 5.5, 5.0), (0, 0.4, 0), 3.2, 900, (0.94, 0.97, 1.0))
    lamp((-6.5, 1.5, 2.4), (0, 0.5, 0), 1.6, 300, (0.72, 0.87, 1.0))
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.62, 0.85, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
