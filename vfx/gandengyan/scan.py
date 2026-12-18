"""核磁共振: a scanner's ring stands up over the table, white and smooth, its inner face lit cyan; a line of light runs down
through it and back up, and again; then it sinks and is gone.

1 unit is 100 mm on the table. The ring hangs in the air leaning back, its opening turned up toward the player; the line is a bar of light cut to the ring's
opening at each height, so it never shows outside it. What is under it is its shadow on the cloth, and its light on it. Filmed
as a curse is (curse.py).
"""
import math

from scene import CAST, cleared, lit, material, picture, shone, clear

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (880, 800)
AIM = (0, 0, 0.35)
FAR = 26.0
SPAN = 3.8
UP, GO, FRAMES = 22, 90, 122
LAYERS, ACROSS = CAST, 3
R, HIGH = 0.78, 0.80
# The ring's opening, and how thick its body is about its middle line.
HOLE, BODY = R * 1.0, 0.17
# How far it leans back (rad): its opening faces between the two cameras.
LEAN = -0.8
# The line's runs: from (picture), to (picture), from height to height (of the opening, 1 its top).
RUNS = ((22, 46, 0.92, -0.92), (46, 66, -0.92, 0.92), (66, 86, 0.92, -0.92))


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def line_at(f):
    """The line's height in the opening (-1 to 1) and how bright it is (0 to 1)."""
    for a, b, h0, h1 in RUNS:
        if f < b or (a, b) == RUNS[-1][:2]:
            k = ease((f - a) / (b - a))
            on = ease((f - 18) / 6) * (1 - ease((f - 86) / 5))
            return h0 + (h1 - h0) * k, on
    return 0.0, 0.0


def build(bpy, work):
    scene = bpy.context.scene
    middle = bpy.data.objects.new('middle', None)
    scene.collection.objects.link(middle)
    # The ring: a torus stood on its edge, its axis toward the player (-y).
    bpy.ops.mesh.primitive_torus_add(major_radius=HOLE + BODY, minor_radius=BODY, major_segments=192, minor_segments=40, rotation=(math.pi / 2, 0, 0))
    ring = bpy.context.object
    ring.name, ring.parent = 'ring', middle
    bpy.ops.object.transform_apply(rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    # The line: a thin bar of light across the opening, its width the opening's at its height.
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1, depth=1, rotation=(0, math.pi / 2, 0))
    bar = bpy.context.object
    bar.name, bar.parent = 'line', middle
    bpy.ops.object.transform_apply(rotation=True)
    bpy.ops.object.shade_smooth()
    for f in range(FRAMES + 1):
        t = f / 60
        come, go = ease(f / 20), ease((f - GO - 10) / 20)
        big = max(1e-3, (come * (1 + 0.08 * math.sin(math.pi * come))) * (1 - go))
        middle.scale = (big,) * 3
        middle.location = (0, 0, HIGH * (0.30 + 0.70 * come) * (1 - 0.6 * go) + 0.015 * math.sin(2.0 * t))
        middle.rotation_euler = (LEAN + 0.05 * math.sin(1.4 * t), 0, 0.7 * (1 - come) - 0.6 * go + 0.05 * math.sin(1.1 * t))
        h, on = line_at(f)
        y = h * HOLE
        half = math.sqrt(max(HOLE * HOLE - y * y, 0.0)) * 0.98
        thick = 0.012 * max(on, 1e-3)
        bar.location = (0, 0, y)
        bar.scale = (max(half * 2, 1e-3), thick, thick)
        for o in (middle, bar):
            for path in ('location', 'rotation_euler', 'scale'):
                o.keyframe_insert(path, frame=f)
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
    bpy.context.object.name = 'cloth'


def sim(bpy, work):
    pass


def dress(bpy, film, of):
    from mathutils import Vector
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    cleared(bpy)
    s.cycles.max_bounces, s.cycles.glossy_bounces, s.cycles.transparent_max_bounces = 6, 4, 8
    ring, bar = (bpy.data.objects[k] for k in ('ring', 'line'))
    cloth = bpy.data.objects['cloth']
    cloth.hide_render = not is_under
    cloth.is_shadow_catcher = is_under and not is_fire
    for o in (ring, bar):
        o.visible_camera = not is_under

    # The ring: white, smooth, coated; its inner face a band of cyan that gives off light while the line runs.
    n, out = material(bpy, 'ring', ring)
    f = picture(n, FRAMES)
    at = n.new('ShaderNodeTexCoord').outputs['Object']
    out_from = n.vec('LENGTH', n.vec('MULTIPLY', at, (1, 0, 1)))
    inner = n.ramp(out_from, HOLE + BODY * 0.30, HOLE + BODY * 0.05)
    b = n.new('ShaderNodeBsdfPrincipled')
    tint = n.new('ShaderNodeMix', data_type='RGBA')
    tint.inputs[6].default_value, tint.inputs[7].default_value = (0.82, 0.84, 0.86, 1), (0.03, 0.10, 0.13, 1)
    n.put(inner, tint.inputs[0])
    n.put(tint.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = 0.28, 1.0, 0.05
    if is_fire:
        b.inputs['Emission Color'].default_value = (0.25, 0.85, 1.0, 1)
        n.put(n.maths('MULTIPLY', inner, n.maths('MULTIPLY', n.ramp(f, 10, 22), n.maths('SUBTRACT', 1.6, n.maths('MULTIPLY', n.ramp(f, 86, 100), 1.6)))), b.inputs['Emission Strength'])
    n.t.links.new(b.outputs[0], out.inputs[0])

    # The line: only light.
    n, out = material(bpy, 'line', bar)
    if is_fire:
        shone(n, out, 14.0, (0.35, 0.9, 1.0, 1))
    else:
        clear(n, out)

    if is_under and is_fire:
        n, out = material(bpy, 'cloth', cloth)
        b = n.new('ShaderNodeBsdfDiffuse')
        b.inputs[0].default_value = (0.5, 0.5, 0.5, 1)
        n.t.links.new(b.outputs[0], out.inputs[0])
    lit(bpy, is_fire, 1500, 0.35)
    if not is_fire:
        for where, size, watts in (((4.5, 2.5, 4.0), 3.0, 420), ((-1.0, -5.5, 5.0), 4.0, 380)):
            l = bpy.data.lights.new('lamp', 'AREA')
            l.size, l.energy = size, watts
            o = bpy.data.objects.new('lamp', l)
            o.location = where
            o.rotation_euler = (-Vector(where)).to_track_quat('-Z', 'Y').to_euler()
            o.visible_diffuse = False
            s.collection.objects.link(o)
