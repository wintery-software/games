"""A rock out of the sky, burning: black stone, tumbling, hot at its front and in its cracks, in the fire it tears off the air; behind
it what streams off anything that flies burning (trail.py). Off to the right, seen from the side, and round and round: it turns
once in all of the film.

1 unit is as wide as the fire at its head; the rock's middle at 0.
"""
import math

try:
    import numpy as np
except ImportError:
    np = None

import trail
from ice import mesh_of
from scene import material
from trail import AIM, FAR, FRAMES, LAYERS, ACROSS, SPAN, VIEWS, sim

TILE = (1000, 400)
R = 0.37
# (The fire all about the rock, not only behind it.)
trail.WIDE = (0.12, 0.56)


def build(bpy, work):
    from mathutils import Vector, noise
    trail.build(bpy, work)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=7, radius=1)
    o = bpy.context.object
    o.name = 'rock'
    for v in o.data.vertices:
        d = v.co.normalized()
        # Lumps, broken faces, pits.
        big = noise.noise(d * 1.1 + Vector((7, 1, 3))) * 0.42
        faces = noise.cell(d * 2.3 + Vector((2, 5, 8))) * 0.05
        near = noise.voronoi(d * 2.6 + Vector((4, 4, 1)))[0]
        pits = -0.16 * max(0.0, 1 - near[0] / 0.42) ** 2
        ridge = 0.12 * (near[1] - near[0])
        fine = noise.fractal(d * 6.0, 0.9, 2.1, 6) * 0.045
        v.co = d * R * (1 + big + faces + pits + ridge + fine)
    bpy.ops.object.shade_smooth()
    axis = Vector((0.35, 0.8, 0.5)).normalized()
    o.rotation_mode = 'AXIS_ANGLE'
    for f in (0, FRAMES):
        o.rotation_axis_angle = (2 * math.pi * f / FRAMES, *axis)
        o.keyframe_insert('rotation_axis_angle', frame=f)
    act = o.animation_data.action
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for c in bag.fcurves:
                    for k in c.keyframe_points:
                        k.interpolation = 'LINEAR'
                    c.extrapolation = 'LINEAR'


def dress(bpy, film, of):
    trail.dress(bpy, film, of)
    n, out = material(bpy, 'rock', bpy.data.objects['rock'])
    at = n.new('ShaderNodeTexCoord').outputs['Object']
    world = n.new('ShaderNodeSeparateXYZ')
    n.put(n.new('ShaderNodeNewGeometry').outputs['Position'], world.inputs[0])

    def noise(scale, detail=6.0):
        v = n.new('ShaderNodeTexNoise')
        n.put(at, v.inputs['Vector'])
        v.inputs['Scale'].default_value, v.inputs['Detail'].default_value, v.inputs['Roughness'].default_value = scale, detail, 0.65
        return v
    bent = n.new('ShaderNodeVectorMath', operation='SCALE')
    n.put(noise(5.0).outputs['Color'], bent.inputs[0])
    bent.inputs['Scale'].default_value = 0.16
    cracks = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    n.put(n.vec('ADD', at, bent.outputs[0]), cracks.inputs['Vector'])
    cracks.inputs['Scale'].default_value = 5.2
    # (Here wide, there closed.)
    split = n.maths('MULTIPLY', n.ramp(cracks.outputs['Distance'], 0.045, 0.0), n.ramp(noise(2.4, 3.0).outputs[0], 0.40, 0.62))
    # Hot where the air strikes it.
    front = n.ramp(n.maths('ADD', world.outputs[0], n.maths('MULTIPLY', n.maths('SUBTRACT', noise(4.0).outputs[0], 0.5), 0.5)), 0.10, -0.36)
    b = n.new('ShaderNodeBsdfPrincipled')
    tint = n.new('ShaderNodeMix', data_type='RGBA')
    tint.inputs[6].default_value, tint.inputs[7].default_value = (0.006, 0.005, 0.005, 1), (0.040, 0.032, 0.028, 1)
    n.put(n.ramp(noise(9.0).outputs[0], 0.3, 0.7), tint.inputs[0])
    n.put(tint.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.82
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.03
    n.put(n.maths('SUBTRACT', noise(16.0, 8.0).outputs[0], n.maths('MULTIPLY', split, 0.8)), bump.inputs['Height'])
    n.put(bump.outputs[0], b.inputs['Normal'])
    if of == 'fire':
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('ADD', n.maths('MULTIPLY', split, n.maths('ADD', 0.9, n.maths('MULTIPLY', front, 2.6))), n.maths('MULTIPLY', n.maths('POWER', front, 2.5), 0.6)), b.inputs['Emission Strength'])
    n.t.links.new(b.outputs[0], out.inputs[0])
