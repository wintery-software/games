"""The trap's banner: a steel jaw trap, set, in a piece of rough ground, and 陷阱！ shouted over it, as a picture with nothing behind it.

    blender -b --factory-startup --python vfx/gandengyan/trap.py -- <out.png> <log> [samples] [scale]

1 unit is about 15 cm. The jaws lie open in a ring, their teeth up; a leaf spring at either end, held down by them; the pan in
the middle, and the dog over one jaw that holds it set; a chain. All its light is Cycles' own. The words are solid letters in the
same room, leaning over whoever looks: their tops nearer, so larger. Their face: Reggae One (fonts/, SIL Open Font License).
"""
import math, os, random, sys

import bpy
from mathutils import Matrix, Vector, noise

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


# What grows about it. No two blades are the same, and none is laid out: each has its own root, sown where a patchy ground
# lets it grow, and its own length, width, bend, twist, age and colour.

def patches(x, y, size, seed):
    """How kindly the ground is there (0 to 1), in patches about `size` across and smaller ones within them."""
    v = noise.fractal(Vector((x / size, y / size, seed * 7.3)), 0.9, 2.1, 4)
    return min(1.0, max(0.0, 0.5 + 0.62 * v))


def edge_of(x, y):
    """How far inside the piece of ground shown a place is: 0 at its ragged rim, and more inward."""
    r = math.hypot((x - FIELD[0]) / FIELD[2], (y - FIELD[1]) / FIELD[3])
    return 1 - r + 0.2 * noise.fractal(Vector((x * 1.1, y * 1.1, 3.1)), 1.0, 2.0, 4)


# The middle of the ground shown, and half of its width and depth: all of it in the picture.
FIELD = (-0.2, 0.3, 2.34, 1.42)


def under_steel(x, y, room=0.0):
    """Whether steel lies there: its bars, its springs, its ring and the pan."""
    r = math.hypot(x, y)
    return abs(y) < 0.11 + room and abs(x) < 2.06 or abs(x) < 0.09 + room and abs(y) < 1.16 or abs(r - 1) < 0.075 + room or r < 0.32 + room


def petal(name, grain=0.0):
    """A leaf's stuff: its colour its own (`colour`), light coming through it, and a sheen on it."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    own = nt.nodes.new('ShaderNodeAttribute')
    own.attribute_name = 'colour'
    at = nt.nodes.new('ShaderNodeTexCoord')
    fine = node(nt, 'ShaderNodeTexNoise', Scale=38.0, Detail=6.0, Roughness=0.7)
    nt.links.new(at.outputs['Object'], fine.inputs['Vector'])
    k = nt.nodes.new('ShaderNodeMapRange')
    k.inputs['To Min'].default_value, k.inputs['To Max'].default_value = 1 - 0.3 - grain, 1 + 0.3 + grain
    nt.links.new(fine.outputs['Fac'], k.inputs['Value'])
    tone = nt.nodes.new('ShaderNodeVectorMath')
    tone.operation = 'SCALE'
    nt.links.new(own.outputs['Color'], tone.inputs[0])
    nt.links.new(k.outputs[0], tone.inputs['Scale'])
    nt.links.new(tone.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.46 + grain
    b.inputs['Specular IOR Level'].default_value = 0.35
    through = nt.nodes.new('ShaderNodeBsdfTranslucent')
    nt.links.new(tone.outputs[0], through.inputs['Color'])
    both = nt.nodes.new('ShaderNodeMixShader')
    both.inputs[0].default_value = 0.42
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    nt.links.new(b.outputs[0], both.inputs[1])
    nt.links.new(through.outputs[0], both.inputs[2])
    nt.links.new(both.outputs[0], out.inputs['Surface'])
    return mat


class Growth:
    """Many blades and leaves as one mesh, each corner with its own colour."""
    def __init__(self):
        self.verts, self.faces, self.colours = [], [], []

    def strip(self, path, wide, colour, side, fold=0.4):
        """A blade along a path: `wide` and `colour` by how far along it, `side` the way across it there, folded along its middle."""
        base, n = len(self.verts), len(path)
        for i, p in enumerate(path):
            t = i / (n - 1)
            way = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
            s = side(t)
            s = (s - way * s.dot(way)).normalized()
            up, w = s.cross(way), wide(t)
            self.verts += [p - s * w, p - up * w * fold, p + s * w]
            self.colours += [(*colour(t), 1)] * 3
        for i in range(n - 1):
            k = base + 3 * i
            self.faces += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]

    def made(self, name, mat):
        o = mesh(name, self.verts, self.faces, mat, smooth=True)
        o.data.attributes.new('colour', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', [c for v in self.colours for c in v])
        return o


blend = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))
# Greens from deep to yellow, and what they dry to (light given back, linear).
GREENS = ((0.02, 0.062, 0.008), (0.034, 0.1, 0.011), (0.05, 0.13, 0.014), (0.085, 0.165, 0.018), (0.135, 0.19, 0.022), (0.04, 0.095, 0.028))
DRY = ((0.32, 0.235, 0.085), (0.24, 0.155, 0.05), (0.42, 0.34, 0.16), (0.15, 0.085, 0.03))


def blade(g, rng, root, tall, way, lean, curl, wide, green, age):
    """One blade from its root: leaning off upright (rad) and bending on over (rad) `way`; age: how much of it has dried, from its tip."""
    n = 9
    dry = rng.choice(DRY)
    turn, twist = rng.uniform(-0.5, 0.5), rng.gauss(0, 0.9)
    side_turn = rng.gauss(0, 0.35)
    # (Here and there one bent sharply, trodden on.)
    broken = rng.uniform(0.3, 0.7) if rng.random() < 0.09 else 2
    p, path = Vector(root), [Vector(root)]
    for i in range(1, n):
        t = i / (n - 1)
        a = lean + curl * t ** 1.6 + (1.2 if t > broken else 0)
        d = way + side_turn * t
        p = p + Vector((math.cos(d) * math.sin(a), math.sin(d) * math.sin(a), math.cos(a))) * (tall / (n - 1))
        p.z = max(p.z, 0.012 + 0.01 * t)
        path.append(p)
    face = way + math.pi / 2 + turn
    pale = rng.uniform(0.75, 1.3)
    foot = blend(tuple(c * 0.55 for c in green), dry, 0.15 + 0.6 * age * rng.random())

    def colour(t):
        c = blend(foot, green, min(1, t * 3.2))
        c = blend(c, tuple(min(1, x * 1.5) for x in green), max(0, t - 0.4) * 0.8)
        c = blend(c, dry, min(1, max(0, (t - (1 - age * 1.25)) * 3.5)))
        return tuple(x * pale for x in c)
    g.strip(path, lambda t: wide * (0.55 + 1.6 * t * (1 - t)) * (1 - t ** 3.2) + 0.0004, colour, lambda t: Vector((math.cos(face + twist * t), math.sin(face + twist * t), 0)), rng.uniform(0.15, 0.6))


def grow():
    """The ground about the trap and what is on it: earth, grass in patches, a few weeds, dry stalks, and fallen leaves."""
    rng = random.Random(41)
    g = Growth()
    wind = math.radians(20)
    # How far up the picture the words are: little grows there, so that they are read.
    behind_words = lambda x, y: x < 0.55 and y > 0.5
    crowns = 0
    for _ in range(60000):
        if crowns > 2100:
            break
        x, y = rng.uniform(-3.0, 3.1), rng.uniform(-1.9, 2.1)
        inside, r = edge_of(x, y), math.hypot(x, y)
        kind_ = patches(x, y, 0.75, 1) * 0.75 + patches(x, y, 0.22, 2) * 0.5
        much = max(0, kind_ - 0.36) * 1.9 * min(1, max(0, inside - 0.03) * 4.5)
        if r < 1.0:
            much *= 0.16
        elif r < 1.25:
            much *= 0.55
        if rng.random() > much or under_steel(x, y, 0.02):
            continue
        crowns += 1
        # What one root sends up is alike, and no two roots are.
        near = min(1, max(0, (r - 1.0) / 0.55))
        far_back = min(1, max(0, (y + 0.9) / 2.2))
        top = (0.13 + 0.5 * far_back * (0.35 + 0.65 * near) + 0.1 * near) * rng.uniform(0.55, 1.25) * (0.5 + 0.7 * kind_)
        if behind_words(x, y):
            top = min(top, 0.27)
        if r < 1.0:
            top = min(top, 0.15)
        fine = rng.random() < 0.6
        green = blend(rng.choice(GREENS), rng.choice(GREENS), rng.random())
        old = min(1, max(0, rng.gauss(0.2, 0.24) + 0.3 * (patches(x, y, 0.5, 5) - 0.45)))
        out = math.atan2(y, x)
        for _ in range(max(1, int(rng.gauss(7 if fine else 4, 2.6)))):
            px, py = x + rng.gauss(0, 0.022), y + rng.gauss(0, 0.022)
            if under_steel(px, py):
                continue
            way = wind + rng.gauss(0, 1.5)
            lean, curl = abs(rng.gauss(0.16, 0.2)), abs(rng.gauss(0.75, 0.5))
            # Pressed down and outward where the trap was set.
            pressed = max(0, 1 - abs(r - 1.12) / 0.3) if r > 1 else 0
            if rng.random() < pressed * 0.8:
                way, lean, curl = out + rng.gauss(0, 0.5), rng.uniform(0.9, 1.35), rng.uniform(0, 0.5)
            tall = top * max(0.25, rng.gauss(0.85, 0.28))
            wide = (rng.uniform(0.0035, 0.0075) if fine else rng.uniform(0.008, 0.0165)) * (0.7 + 0.6 * min(1, tall / 0.5))
            a = 1.0 if rng.random() < 0.07 else min(1, max(0, old + rng.gauss(0, 0.16)))
            # (None through the jaws: what would lean in over them stands.)
            if r < 1.5 and math.cos(way - out) < 0 and tall * math.sin(min(1.5, lean + curl * 0.6)) > r - 1.04 > 0:
                way = out + rng.gauss(0, 0.7)
            blade(g, rng, (px, py, -0.01), tall, way, lean, curl, wide, green, a)
    stuff = petal('grass')
    g.made('grass', stuff)

    # Dry stalks gone to seed, and some lying broken.
    g = Growth()
    for x, y, tall in ((1.32, 1.02, 0.86), (1.74, 0.62, 0.7), (1.02, 1.3, 0.74), (1.8, 0.16, 0.5), (1.5, 1.0, 0.95), (1.62, -0.3, 0.34), (-1.8, 0.42, 0.3)):
        straw, way = blend(rng.choice(DRY), (0.5, 0.4, 0.2), rng.random() * 0.6), wind + rng.gauss(0, 0.7)
        lean, curl, n = rng.uniform(0.02, 0.2), rng.uniform(0.25, 0.8), 12
        p, path = Vector((x, y, 0)), []
        for i in range(n):
            path.append(p.copy())
            a = lean + curl * (i / n) ** 2
            p = p + Vector((math.cos(way) * math.sin(a), math.sin(way) * math.sin(a), math.cos(a))) * tall / n
        g.strip(path, lambda t: 0.004 * (1 - 0.6 * t), lambda t: straw, lambda t: Vector((-math.sin(way), math.cos(way), 0)), 0.9)
        for i in range(34):
            t = 0.62 + 0.38 * i / 33
            q = path[min(n - 1, int(t * (n - 1)))].lerp(path[min(n - 1, int(t * (n - 1)) + 1)], t * (n - 1) % 1)
            blade(g, rng, q, rng.uniform(0.03, 0.06), rng.uniform(0, 6.28), rng.uniform(0.3, 0.9), 0.3, 0.0042, straw, 1)
    for _ in range(46):
        x, y = rng.uniform(-2.5, 2.6), rng.uniform(-1.5, 1.6)
        if edge_of(x, y) > 0.12 and not under_steel(x, y, 0.05):
            blade(g, rng, (x, y, 0.02), rng.uniform(0.14, 0.42), rng.uniform(0, 6.28), rng.uniform(1.35, 1.52), rng.uniform(-0.1, 0.12), rng.uniform(0.003, 0.007), rng.choice(DRY), 1)
    g.made('straw', stuff)

    # Weeds: broad leaves flat about a root, and some clover.
    g = Growth()

    def broad(root, way, long, wide, lean, green, age=0.0):
        n, p, path = 10, Vector(root), []
        droop, wave = rng.uniform(0.5, 1.1), rng.uniform(0, 6)
        for i in range(n):
            path.append(p.copy())
            a = lean + droop * (i / n) ** 1.5
            p = p + Vector((math.cos(way) * math.sin(a), math.sin(way) * math.sin(a), math.cos(a))) * long / n
            p.z = max(p.z, 0.015)
        c = rng.choice(DRY)
        side = Vector((-math.sin(way), math.cos(way), rng.uniform(-0.3, 0.3)))
        g.strip(path, lambda t: wide * max(0.08, math.sin(math.pi * min(1, max(0, t - 0.22) / 0.78) ** 0.8)) * (1 + 0.1 * math.sin(t * 23 + wave)) if t < 0.995 else 0.001, lambda t: blend(tuple(x * (0.8 + 0.5 * t) for x in green), c, min(1, max(0, t - 1 + age) * 3)), lambda t: side, 0.3)
    for x, y, k in ((-1.5, -0.35, 1.0), (1.24, -0.55, 0.85), (1.7, 0.82, 1.2), (-0.75, -0.86, 0.6), (0.55, 0.45, 0.4)):
        spin = rng.uniform(0, 6.28)
        for i in range(rng.randint(6, 10)):
            broad((x, y, 0.01), spin + i * 2.4 + rng.gauss(0, 0.25), k * rng.uniform(0.15, 0.3), k * rng.uniform(0.024, 0.046), rng.uniform(0.6, 1.25), blend(GREENS[0], GREENS[3], rng.random() * 0.8), rng.random() * 0.35)
    for cx, cy, n in ((-1.0, -0.82, 18), (1.5, -0.42, 20), (-1.75, -0.12, 12), (0.62, -0.9, 9)):
        for _ in range(n):
            x, y = cx + rng.gauss(0, 0.12), cy + rng.gauss(0, 0.09)
            if under_steel(x, y, 0.03) or edge_of(x, y) < 0.12:
                continue
            h, spin, k = rng.uniform(0.05, 0.13), rng.uniform(0, 6.28), rng.uniform(0.7, 1.25)
            green = blend(GREENS[1], GREENS[2], rng.random())
            lean = Vector((rng.gauss(0, 0.03), rng.gauss(0, 0.03), h))
            g.strip([Vector((x, y, 0)) + lean * i / 4 for i in range(5)], lambda t: 0.0022, lambda t: green, lambda t: Vector((1, 0, 0)), 0.9)
            for i in range(3):
                d = spin + i * 2.094
                o = Vector((x, y, 0)) + lean
                flat = Vector((math.cos(d), math.sin(d), rng.uniform(-0.15, 0.3)))
                g.strip([o + flat * 0.045 * k * j / 6 for j in range(7)], lambda t: 0.021 * k * math.sin(math.pi * (0.06 + 0.82 * t)) ** 0.7, lambda t: tuple(c * (1.5 if 0.45 < t < 0.65 else 1) for c in green), lambda t: Vector((-math.sin(d), math.cos(d), 0)), 0.25)
    g.made('weeds', stuff)

    # Leaves fallen from some tree, dry and curled.
    g = Growth()
    for x, y, long in ((-1.36, -0.62, 0.25), (0.34, -0.92, 0.2), (1.62, -0.24, 0.2), (1.86, 0.4, 0.22), (-0.5, 0.36, 0.2), (0.46, -0.52, 0.17), (-1.4, 0.4, 0.22), (1.0, -0.78, 0.22), (1.3, 0.42, 0.19)):
        way, curl, cup = rng.uniform(0, 6.28), rng.uniform(0.3, 1.5), rng.uniform(-0.5, 0.9)
        dead = blend(rng.choice(((0.3, 0.1, 0.025), (0.36, 0.19, 0.035), (0.2, 0.075, 0.03), (0.42, 0.28, 0.06))), rng.choice(DRY), rng.random() * 0.5)
        p, path, n = Vector((x, y, 0.035)), [], 16
        tilt = rng.uniform(-0.35, 0.1)
        for i in range(n):
            path.append(p.copy())
            a = tilt + curl * (i / n - 0.35)
            p = p + Vector((math.cos(way) * math.cos(a), math.sin(way) * math.cos(a), math.sin(a))) * long / n
            p.z = max(p.z, 0.02)
        roll = rng.uniform(-0.4, 0.4)
        side = Vector((-math.sin(way), math.cos(way), roll))
        g.strip(path, lambda t: 0.003 if t < 0.16 else long * 0.31 * math.sin(math.pi * min(1, (t - 0.12) / 0.88) ** 0.75) * (1 + 0.16 * math.sin(t * 52)) + 0.0008, lambda t: tuple(c * (0.8 + 0.4 * math.sin(t * 9) ** 2) for c in dead), lambda t: side, cup)
    g.made('fallen leaves', petal('dead leaf', 0.25))

    # The earth: lumps and crumbs, worn thin to nothing at its rim.
    nx, ny = 330, 220
    verts, faces, solid = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = -3.1 + 6.3 * i / nx, -2.0 + 4.2 * j / ny
            r = math.hypot(x, y)
            z = 0.05 * noise.fractal(Vector((x * 2.2, y * 2.2, 9)), 1.0, 2.0, 5) + 0.02 * noise.fractal(Vector((x * 14, y * 14, 4)), 0.7, 2.1, 4)
            # (Dug out a little for the trap, the crumbs thrown up round it.)
            z += -0.05 * max(0, 1 - (r / 1.06) ** 4) + 0.035 * math.exp(-((r - 1.2) / 0.1) ** 2) * patches(x, y, 0.3, 8)
            verts.append((x, y, min(z, 0.045) - 0.01))
            solid.append(min(1.0, max(0.0, edge_of(x, y) * 3.4 - 0.2 + 0.5 * (patches(x, y, 0.16, 6) - 0.5))))
    for j in range(ny):
        for i in range(nx):
            k = j * (nx + 1) + i
            if max(solid[k], solid[k + 1], solid[k + nx + 1], solid[k + nx + 2]) > 0:
                faces.append((k, k + 1, k + nx + 2, k + nx + 1))
    mat = bpy.data.materials.new('earth')
    mat.use_nodes = True
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    at = nt.nodes.new('ShaderNodeTexCoord')
    big, fine = node(nt, 'ShaderNodeTexNoise', Scale=4.0, Detail=10.0, Roughness=0.7), node(nt, 'ShaderNodeTexNoise', Scale=60.0, Detail=8.0, Roughness=0.75)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.32, (0.018, 0.011, 0.006, 1)
    e[1].position, e[1].color = 0.72, (0.1, 0.064, 0.036, 1)
    both = nt.nodes.new('ShaderNodeMix')
    both.inputs[0].default_value = 0.45
    for n in (big, fine):
        nt.links.new(at.outputs['Object'], n.inputs['Vector'])
    nt.links.new(big.outputs['Fac'], both.inputs[2])
    nt.links.new(fine.outputs['Fac'], both.inputs[3])
    nt.links.new(both.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.95
    bump = node(nt, 'ShaderNodeBump', Strength=0.7, Distance=0.03)
    nt.links.new(fine.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs[0], b.inputs['Normal'])
    own = nt.nodes.new('ShaderNodeAttribute')
    own.attribute_name = 'solid'
    nt.links.new(own.outputs['Fac'], b.inputs['Alpha'])
    o = mesh('earth', verts, faces, mat, smooth=True)
    o.data.attributes.new('solid', 'FLOAT', 'POINT').data.foreach_set('value', solid)
    # Crumbs and small stones.
    verts, faces = [], []
    for _ in range(700):
        x, y = rng.uniform(-2.7, 2.8), rng.uniform(-1.7, 1.8)
        if rng.random() > edge_of(x, y) * 3 - 0.2:
            continue
        k = 0.006 + 0.022 * rng.random() ** 3.5
        base = len(verts)
        for px, py, pz in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            verts.append((x + px * k * rng.uniform(0.6, 1.3), y + py * k * rng.uniform(0.6, 1.3), k * 0.4 + pz * k * rng.uniform(0.5, 1)))
        faces += [tuple(base + i for i in f) for f in ((0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5))]
    crumbs = bpy.data.materials.new('crumbs')
    crumbs.use_nodes = True
    c = next(n for n in crumbs.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c.inputs['Base Color'].default_value, c.inputs['Roughness'].default_value = (0.085, 0.06, 0.04, 1), 0.95
    o = mesh('crumbs', verts, faces, crumbs, smooth=True)
    d = o.modifiers.new('round', 'SUBSURF')
    d.render_levels = d.levels = 1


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
    grow()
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
