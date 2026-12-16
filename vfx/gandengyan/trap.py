"""The trap's banner: a steel jaw trap, set, in tufts of grass, and 陷阱！ shouted over it, as a picture with nothing behind it.

    blender -b --factory-startup --python vfx/gandengyan/trap.py -- <out.png> <log> [samples] [scale]

1 unit is about 15 cm. The jaws lie open in a ring, their teeth up; a leaf spring at either end, held down by them; the pan in
the middle, and the dog over one jaw that holds it set; a chain. All its light is Cycles' own. The words are solid letters in the
same room, leaning over whoever looks: their tops nearer, so larger. Their face: Reggae One (fonts/, SIL Open Font License).
"""
import math, os, random, sys

import bpy
from mathutils import Matrix, Vector

OUT, LOG, *more = sys.argv[sys.argv.index('--') + 1:]
SAMPLES = int(more[0]) if more else 64
SCALE = int(more[1]) if len(more) > 1 else 50
HERE = os.path.dirname(os.path.abspath(__file__))
sys.stdout = sys.stderr = open(LOG, 'w', buffering=1)
rnd = random.Random(5)


def mesh(name, verts, faces, mat, bevel=0.0, smooth=False):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    m.materials.append(mat)
    for p in m.polygons:
        p.use_smooth = smooth
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, 3, 'ANGLE'
        b.harden_normals = False
    return o


def bar(name, path, wide, thick, mat, up=Vector((0, 0, 1)), bevel=0.012, taper=None):
    """A flat bar bent along a path."""
    path = [Vector(p) for p in path]
    verts, faces = [], []
    for i, p in enumerate(path):
        way = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = way.cross(up).normalized()
        top = side.cross(way).normalized()
        w = wide * (taper(i / (len(path) - 1)) if taper else 1)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append(p + side * a * w / 2 + top * b * thick / 2)
    for i in range(len(path) - 1):
        for k in range(4):
            faces.append((4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k))
    faces += [(3, 2, 1, 0), tuple(4 * (len(path) - 1) + k for k in range(4))]
    return mesh(name, verts, faces, mat, bevel)


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k.replace('_', ' ')].default_value = v
    return n


def steel(name, rust, dark=0.0):
    """Worn steel: forged grey, scratched, rust in its pores and corners, its edges rubbed bright."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    at = nt.nodes.new('ShaderNodeTexCoord')
    big = node(nt, 'ShaderNodeTexNoise', Scale=5.5, Detail=12.0, Roughness=0.72)
    fine = node(nt, 'ShaderNodeTexNoise', Scale=46.0, Detail=8.0, Roughness=0.7)
    for n in (big, fine):
        nt.links.new(at.outputs['Object'], n.inputs['Vector'])
    # Corners hold rust; edges are rubbed.
    ao = node(nt, 'ShaderNodeAmbientOcclusion', Distance=0.16)
    geo = nt.nodes.new('ShaderNodeNewGeometry')

    def maths(op, a, c, clamp=False):
        m = nt.nodes.new('ShaderNodeMath')
        m.operation, m.use_clamp = op, clamp
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                nt.links.new(v, m.inputs[i])
        return m.outputs[0]

    def ramp(v, lo, hi):
        m = nt.nodes.new('ShaderNodeMapRange')
        m.interpolation_type = 'SMOOTHSTEP'
        m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = lo, hi
        nt.links.new(v, m.inputs['Value'])
        return m.outputs[0]

    hid = maths('SUBTRACT', 1.0, ao.outputs['AO'])
    much = maths('ADD', maths('ADD', big.outputs['Fac'], maths('MULTIPLY', fine.outputs['Fac'], 0.35)), maths('MULTIPLY', hid, 0.35))
    worn = ramp(geo.outputs['Pointiness'], 0.52, 0.6)
    rusty = maths('SUBTRACT', ramp(much, 0.98 - rust, 1.16 - rust), maths('MULTIPLY', worn, 0.7), True)

    def mix(f, a, c):
        m = nt.nodes.new('ShaderNodeMix')
        m.data_type = 'RGBA'
        nt.links.new(f, m.inputs['Factor'])
        for sock, v in ((m.inputs[6], a), (m.inputs[7], c)):
            if isinstance(v, tuple):
                sock.default_value = v
            else:
                nt.links.new(v, sock)
        return m.outputs[2]

    k = 1 - dark
    iron = mix(fine.outputs['Fac'], (0.2 * k, 0.205 * k, 0.215 * k, 1), (0.5 * k, 0.5 * k, 0.51 * k, 1))
    iron = mix(worn, iron, (0.78, 0.77, 0.75, 1))
    rusts = mix(fine.outputs['Fac'], (0.07, 0.022, 0.008, 1), (0.34, 0.12, 0.035, 1))
    nt.links.new(mix(rusty, iron, rusts), b.inputs['Base Color'])
    nt.links.new(maths('SUBTRACT', 1.0, maths('MULTIPLY', rusty, 0.92)), b.inputs['Metallic'])
    nt.links.new(maths('ADD', maths('ADD', 0.24, maths('MULTIPLY', fine.outputs['Fac'], 0.26)), maths('MULTIPLY', rusty, 0.4), True), b.inputs['Roughness'])
    bump = node(nt, 'ShaderNodeBump', Strength=0.35, Distance=0.02)
    nt.links.new(maths('ADD', maths('MULTIPLY', big.outputs['Fac'], 0.6), maths('MULTIPLY', fine.outputs['Fac'], 0.5)), bump.inputs['Height'])
    nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return mat


def leaf(name, a, c):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    info = nt.nodes.new('ShaderNodeAttribute')
    info.attribute_name = 'along'
    m = nt.nodes.new('ShaderNodeMix')
    m.data_type = 'RGBA'
    nt.links.new(info.outputs['Fac'], m.inputs['Factor'])
    m.inputs[6].default_value, m.inputs[7].default_value = a, c
    nt.links.new(m.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    through = nt.nodes.new('ShaderNodeBsdfTranslucent')
    nt.links.new(m.outputs[2], through.inputs['Color'])
    both = nt.nodes.new('ShaderNodeMixShader')
    both.inputs[0].default_value = 0.35
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    nt.links.new(b.outputs[0], both.inputs[1])
    nt.links.new(through.outputs[0], both.inputs[2])
    nt.links.new(both.outputs[0], out.inputs['Surface'])
    return mat


def tuft(at, n, tall, mats, spread=0.13):
    for mat in mats:
        verts, faces, along = [], [], []
        for _ in range(n // len(mats)):
            a, far = rnd.uniform(0, 6.283), spread * math.sqrt(rnd.random())
            root = Vector(at) + Vector((math.cos(a) * far, math.sin(a) * far, -0.02))
            lean = a + rnd.uniform(-0.8, 0.8)
            out, h = Vector((math.cos(lean), math.sin(lean), 0)), tall * rnd.uniform(0.45, 1.1)
            bend, wide = h * rnd.uniform(0.15, 0.75), rnd.uniform(0.013, 0.024)
            side = Vector((-out.y, out.x, 0))
            base = len(verts)
            for i in range(8):
                t = i / 7
                p = root + out * bend * t ** 2.1 + Vector((0, 0, h * (t - 0.22 * t ** 3 * bend / h)))
                w = wide * (1 - t ** 1.8) + 0.0006
                # (Folded along its middle.)
                verts += [p - side * w, p + out * w * 0.5 - Vector((0, 0, w * 0.2)), p + side * w]
                along += [t] * 3
            for i in range(7):
                k = base + 3 * i
                faces += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
        o = mesh('grass', verts, faces, mat, smooth=True)
        o.data.attributes.new('along', 'FLOAT', 'POINT').data.foreach_set('value', along)


def glyph(font, text, keep=None):
    """A letter as a curve, its foot at 0 and its middle across at 0; `keep`: only its outlines for which this holds."""
    c = bpy.data.curves.new(text, 'FONT')
    c.body, c.font, c.size = text, font, 1
    o = bpy.data.objects.new(text, c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    for other in bpy.context.selected_objects:
        other.select_set(False)
    o.select_set(True)
    bpy.ops.object.convert(target='CURVE')
    o = bpy.context.object
    if keep:
        for line in [l for l in o.data.splines if not keep([p.co.x for p in l.bezier_points])]:
            o.data.splines.remove(line)
    return o


def points(o):
    return [p for l in o.data.splines for p in l.bezier_points]


def move(o, sx=1.0, sy=1.0, dx=0.0, dy=0.0):
    for p in points(o):
        for k in ('co', 'handle_left', 'handle_right'):
            v = getattr(p, k).copy()
            setattr(p, k, (v.x * sx + dx, v.y * sy + dy, 0))


def words(cam):
    """陷阱！ in the camera's own space, its upper left: letters of a comic's shout, each larger than the last."""
    font = bpy.data.fonts.load(os.path.join(HERE, 'fonts', 'ReggaeOne-Regular.ttf'))

    def flat(name, colour):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out, glow = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeEmission')
        glow.inputs[0].default_value = (*colour, 1)
        glow.inputs[1].default_value = 14
        nt.links.new(glow.outputs[0], out.inputs['Surface'])
        return mat
    white, black = flat('white', (1, 1, 1)), flat('black', (0, 0, 0))

    xian = glyph(font, '陷')
    # (The font has no 阱: 防's left side, and 井.)
    side = glyph(font, '防', lambda xs: max(xs) < 0.4)
    well = glyph(font, '井')
    edge = max(p.co.x for p in points(side))
    lo, hi = min(p.co.x for p in points(well)), max(p.co.x for p in points(well))
    k = 0.52 / (hi - lo)
    move(well, sx=k, sy=1.0, dx=edge + 0.02 - lo * k)
    bang = glyph(font, '！')
    lean, far, tall = math.radians(WORDS['lean']), WORDS['far'], WORDS['tall']
    whole = bpy.data.objects.new('words', None)
    bpy.context.scene.collection.objects.link(whole)
    whole.parent = cam
    whole.location = (WORDS['x'], WORDS['y'], -far)
    # (As tall as it would be upright: what its lean takes is given back.)
    # (And turned to whoever looks, or they would lean off to the side.)
    whole.rotation_euler = (lean, -math.atan(WORDS['x'] / far), 0)
    whole.scale = (tall, tall / math.cos(lean), tall)
    at = 0.0
    for parts, size, turn, rise in WORDS['letters']({'陷': [xian], '阱': [side, well], '！': [bang]}):
        xs = [p.co.x for o in parts for p in points(o)]
        ys = [p.co.y for o in parts for p in points(o)]
        mx, my, wide = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (max(xs) - min(xs)) * size
        a = math.radians(turn)
        for o in parts:
            for p in points(o):
                for key in ('handle_left', 'co', 'handle_right'):
                    v = getattr(p, key).copy()
                    x, y = (v.x - mx) * size, (v.y - my) * size
                    setattr(p, key, (at + wide / 2 + x * math.cos(a) - y * math.sin(a), rise + x * math.sin(a) + y * math.cos(a), 0))
            ink = o.copy()
            ink.data = o.data.copy()
            bpy.context.scene.collection.objects.link(ink)
            for which, mat, thick, deep, z in ((o, white, 0.004, 0.0, 0.03), (ink, black, 0.12, 0.0, 0.0)):
                c = which.data
                c.materials.clear()
                c.materials.append(mat)
                c.dimensions, c.fill_mode, c.resolution_u = '2D', 'BOTH', 24
                c.bevel_depth, c.bevel_resolution, c.extrude = thick, 6, deep
                which.parent = whole
                which.location = (0, 0, z)
                which.scale = (1, 1, 0.1)
                which.rotation_euler = (0, 0, 0)
        at += wide + WORDS['gap']


WORDS = {
    'x': -0.91, 'y': 0.285, 'far': 4.0, 'tall': 0.47, 'lean': 68, 'gap': 0.07,
    # Each letter, how large, turned how far (degrees), and how high its middle is.
    'letters': lambda g: ((g['陷'], 1.0, 4, -0.02), (g['阱'], 1.14, -3, 0.05), (g['！'], 1.34, -7, 0.09)),
}


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    jawed, sprung, plain = steel('jaws', 0.2), steel('springs', 0.26, 0.15), steel('base', 0.34, 0.25)
    R, LOW = 1.0, 0.16
    # The jaws, open: each half a ring, lying a little up from flat, its teeth up out of it.
    for half in (1, -1):
        tip = math.radians(9)
        lift = lambda x, y: Vector((x, y * math.cos(tip), LOW + abs(y) * math.sin(tip)))
        arc = [lift(R * math.cos(a), half * R * math.sin(a)) for a in (math.pi * i / 60 for i in range(61))]
        bar('jaw', arc, 0.1, 0.085, jawed, bevel=0.016)
        for i in range(9):
            a = math.pi * (i + 0.8 + (0.2 if half < 0 else 0)) / 10
            p = lift(R * math.cos(a), half * R * math.sin(a))
            round_ = Vector((-math.sin(a), half * math.cos(a), 0))
            out = Vector((math.cos(a), half * math.sin(a), 0))
            # A tooth: a wedge, forged with the jaw, its point leaning in.
            w, d, h = 0.085, 0.036, 0.27 * rnd.uniform(0.93, 1.06)
            foot = [p + round_ * x * w + out * y * d + Vector((0, 0, 0.02)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            mid = [p + round_ * x * w * 0.52 + out * (y * d * 0.8 - 0.015) + Vector((0, 0, h * 0.55)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            top = [p + round_ * x * 0.006 + out * (y * 0.006 - 0.04) + Vector((0, 0, h)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            q = lambda o: [tuple(o + k for k in (j, (j + 1) % 4, (j + 1) % 4 + 4, j + 4)) for j in range(4)]
            mesh('tooth', foot + mid + top, q(0) + q(4) + [(8, 9, 10, 11), (3, 2, 1, 0)], jawed, 0.008)
    # The base: a bar from end to end, and one across.
    bar('base', [(x, 0, 0.04) for x in (-1.16, -0.4, 0.4, 1.16)], 0.17, 0.05, plain)
    bar('cross', [(0, y, 0.085) for y in (-1.1, -0.4, 0.4, 1.1)], 0.14, 0.04, plain)
    for y in (-1.1, 1.1):
        bar('cross end', [(0, y, 0.07), (0, y * 1.005, 0.15)], 0.14, 0.035, plain, up=Vector((0, 1, 0)))
    for x in (-1, 1):
        # The posts the jaws turn in, and the pin through them.
        for y in (-0.1, 0.1):
            bar('post', [(x * 1.09, y, 0.03), (x * 1.09, y, 0.33)], 0.11, 0.04, plain, up=Vector((0, 1, 0)))
        bpy.ops.mesh.primitive_cylinder_add(radius=0.034, depth=0.34, location=(x * 1.09, 0, 0.24), rotation=(math.pi / 2, 0, 0), vertices=40)
        pin = bpy.context.object
        pin.data.materials.append(jawed)
        for sy in (-1, 1):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.056, location=(x * 1.09, sy * 0.16, 0.24), segments=32, ring_count=16)
            rivet = bpy.context.object
            rivet.scale = (1, 0.55, 1)
            rivet.data.materials.append(jawed)
            bpy.ops.object.shade_smooth()
        # The spring: one long leaf bent back over itself, its eye over the jaws' ends.
        far, n = 1.95, 14
        low = [(x * (1.0 + (far - 1.0) * i / n), 0, 0.05 - 0.01 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        turn = [(x * (far + 0.085 * math.sin(a)), 0, 0.05 + 0.085 * (1 - math.cos(a))) for a in (math.pi * i / 12 for i in range(1, 12))]
        over = [(x * (far - (far - 1.22) * i / n), 0, 0.22 + 0.115 * math.sin(math.pi * 0.5 * i / n) + 0.05 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        path = low + turn + over
        # (Upright to the bar all the way round its bend.)
        v, f = [], []
        for i, p in enumerate(path):
            a, b = Vector(path[max(i - 1, 0)]), Vector(path[min(i + 1, len(path) - 1)])
            way = (b - a).normalized()
            out = way.cross(Vector((0, 1, 0))).normalized()
            t = max(0, (i - len(low) - len(turn)) / n)
            w = 0.2 * (1 - 0.15 * t)
            for sy, so in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v.append(Vector(p) + Vector((0, sy * w / 2, 0)) + out * so * 0.02)
        for i in range(len(path) - 1):
            for k in range(4):
                f.append((4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k))
        f += [(3, 2, 1, 0), tuple(4 * (len(path) - 1) + k for k in range(4))]
        mesh('spring', v, f, sprung, 0.01)
        # Its eye.
        eye = [(x * 1.06 + 0.19 * math.cos(a), 0.2 * math.sin(a), 0.335) for a in (2 * math.pi * i / 48 for i in range(49))]
        bar('eye', eye, 0.07, 0.045, sprung, bevel=0.01)
    # The pan, dished, on its stalk; the dog that holds a jaw down, caught in the pan's notch.
    bpy.ops.mesh.primitive_cylinder_add(radius=0.3, depth=0.03, location=(0, 0, 0.2), vertices=96)
    pan = bpy.context.object
    pan.data.materials.append(jawed)
    b = pan.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments = 0.012, 3
    rim = [(0.285 * math.cos(a), 0.285 * math.sin(a), 0.222) for a in (2 * math.pi * i / 72 for i in range(73))]
    bar('rim', rim, 0.03, 0.03, jawed, bevel=0.008)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=(0, 0, 0.212), segments=32, ring_count=16)
    bpy.context.object.scale = (1, 1, 0.5)
    bpy.context.object.data.materials.append(jawed)
    bar('stalk', [(0, 0, 0.1), (0, 0, 0.2)], 0.08, 0.08, plain, up=Vector((0, 1, 0)))
    bar('dog', [(0, -0.27, 0.235), (0, -0.6, 0.3), (0, -0.95, 0.385), (0, -1.1, 0.375), (0, -1.14, 0.27), (0, -1.12, 0.14)], 0.075, 0.03, jawed, bevel=0.008, up=Vector((0.0, 0.3, 1)))
    # The chain off one spring's end, lying on the ground.
    ring = lambda at, turn_: (bpy.ops.mesh.primitive_torus_add(major_radius=0.085, minor_radius=0.021, location=at, major_segments=48, minor_segments=14), bpy.context.object)[1]
    p, a = Vector((-2.1, -0.02, 0.1)), math.radians(195)
    for i in range(9):
        o = ring(p, 0)
        o.scale = (1.35, 0.85, 1)
        o.rotation_euler = (math.radians(rnd.uniform(62, 84) if i % 2 else rnd.uniform(4, 16)), math.radians(rnd.uniform(-6, 6)), a)
        o.data.materials.append(sprung)
        bpy.ops.object.shade_smooth()
        a += math.radians(21 if i < 6 else -16)
        p += Vector((math.cos(a), math.sin(a), 0)) * 0.165
        p.z = 0.065
    metal = [o for o in bpy.data.objects]
    # Grass about it, none over the jaws' ring.
    fresh = leaf('fresh', (0.035, 0.1, 0.012, 1), (0.16, 0.36, 0.04, 1))
    old = leaf('dry', (0.06, 0.09, 0.015, 1), (0.36, 0.38, 0.1, 1))
    for x, y, n, tall in ((-1.35, 0.62, 70, 0.62), (-0.75, 1.22, 80, 0.7), (0.1, 1.42, 64, 0.56), (0.92, 1.12, 90, 0.78), (1.5, 0.62, 70, 0.66), (1.55, -0.5, 56, 0.4), (0.9, -0.98, 60, 0.32), (-0.6, -1.2, 50, 0.28), (-1.25, -0.7, 60, 0.38), (2.1, 0.3, 48, 0.46)):
        tuft((x, y, 0), n, tall, (fresh, fresh, old))
    whole = bpy.data.objects.new('trap', None)
    s.collection.objects.link(whole)
    for o in bpy.data.objects:
        if o is not whole:
            o.parent = whole
    whole.rotation_euler[2] = math.radians(-14)

    # The light: a low warm sun-like lamp off to the left, a wide cool sky, and dark ground to be mirrored.
    def area(at, size, watts, colour):
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = size, watts, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = at
        o.rotation_euler = (Vector((0, 0, 0.2)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    area((-3.6, 2.4, 4.2), 1.1, 900, (1.0, 0.93, 0.84))
    area((4.2, 3.2, 2.6), 2.4, 420, (0.72, 0.85, 1.0))
    area((0.5, -4.5, 3.2), 3.2, 220, (0.9, 0.95, 1.0))
    w = bpy.data.worlds.new('sky')
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground')
    at = nt.nodes.new('ShaderNodeTexCoord')
    part = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    to = nt.nodes.new('ShaderNodeMapRange')
    to.inputs['From Min'].default_value = -1
    nt.links.new(at.outputs['Generated'], part.inputs[0])
    nt.links.new(part.outputs['Z'], to.inputs['Value'])
    nt.links.new(to.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.46, (0.02, 0.025, 0.015, 1)
    e[1].position, e[1].color = 1.0, (0.35, 0.45, 0.6, 1)
    mid = e.new(0.53)
    mid.color = (0.62, 0.66, 0.7, 1)
    nt.links.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 0.55

    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = 70
    aim, steep, far = Vector((0, 0, 0.18)), math.radians(38), 10.2
    cam.location = aim + Vector((0, -math.cos(steep), math.sin(steep))) * far
    cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler()
    # (The trap in the lower right of the picture: the words go over its upper left.)
    cam.data.shift_x, cam.data.shift_y = -0.02, 0.085
    bpy.context.view_layer.update()
    words(cam)


try:
    build()
    s = bpy.context.scene
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    s.render.engine = 'CYCLES'
    s.cycles.device = 'GPU'
    s.cycles.samples = SAMPLES
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 1600, 900, SCALE
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'AgX'
    s.render.filepath = OUT
    if SCALE == 100:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'trap.blend'), compress=True, relative_remap=False)
    bpy.ops.render.render(write_still=True)
    print('DONE')
except Exception:
    import traceback
    traceback.print_exc()
    print('FAILED')
sys.stdout.flush()
sys.exit()
