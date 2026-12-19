"""What the summons' scenes share (summon-<card>.py, filmed by film.py): a body (MakeHuman's, CC0) shaped by its targets and rigged
by its own bones, moved by turns of them that ease from one into the next; materials from Poly Haven's scans; lamps; noise.

The body, the materials and the noise are the card pictures' own (their scenes' kit), so that a minion is the one on its card."""
import json, math, os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ASSETS = ''


# The room.

def lamp(at, to, watts, size=0.5, colour=(1, 1, 1), kind='AREA', spread=None, in_air=True, name='lamp'):
    l = bpy.data.lights.new(name, kind)
    l.energy, l.color = watts, colour
    if kind == 'AREA':
        l.size = size
        if spread:
            l.spread = spread
    else:
        l.shadow_soft_size = size
    o = bpy.data.objects.new(name, l)
    o.location = at
    if to is not None:
        o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_volume_scatter = in_air
    bpy.context.scene.collection.objects.link(o)
    return o


def world(strength=0.0, colour=(0.5, 0.6, 0.8), hdri=None, turn=0.0):
    w = bpy.data.worlds.new('room')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = t.nodes.get('Background') or t.nodes.new('ShaderNodeBackground')
    bg.inputs[1].default_value = strength
    if hdri:
        env, co, m = t.nodes.new('ShaderNodeTexEnvironment'), t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeMapping')
        env.image = bpy.data.images.load(os.path.join(ASSETS, 'ph', 'hdri', hdri + '.hdr'), check_existing=True)
        m.inputs['Rotation'].default_value = (0, 0, turn)
        t.links.new(co.outputs['Generated'], m.inputs[0]), t.links.new(m.outputs[0], env.inputs[0]), t.links.new(env.outputs[0], bg.inputs[0])
    else:
        bg.inputs[0].default_value = (*colour, 1)
    return w


# Noise.

def _hash(i, j, k, seed):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 0xFFFFFF


def noise(p, seed=0):
    """Value noise in space, 0 to 1."""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                wt = (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
                out = out + wt * _hash(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, seed)
    return out


def fbm(p, seed=0, octaves=5):
    p = np.asarray(p, float)
    return sum(noise(p * 2 ** k + 17 * k, seed + k) * 0.5 ** k for k in range(octaves)) / sum(0.5 ** k for k in range(octaves))


# Things.

def mesh(name, verts, faces, mat=None, smooth=True, uv=None, **attrs):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(v) for v in np.asarray(verts, float)], [], [tuple(int(i) for i in f) for f in faces])
    m.update()
    if smooth:
        m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
    if uv is not None:
        l = m.uv_layers.new(name='UVMap')
        l.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    for k, v in attrs.items():
        at = m.attributes.new(k, 'FLOAT', 'POINT')
        at.data.foreach_set('value', np.asarray(v, np.float32))
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    if mat:
        m.materials.append(mat)
    return o


def finer(o, levels, simple=False):
    d = o.modifiers.new('finer', 'SUBSURF')
    d.levels = d.render_levels = levels
    d.subdivision_type = 'SIMPLE' if simple else 'CATMULL_CLARK'
    return d


def applied(o):
    """The thing with all it is put through, as a plain mesh."""
    g = bpy.context.evaluated_depsgraph_get()
    g.update()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(g))
    o.modifiers.clear()
    o.data = m
    return o


def points(o):
    n = len(o.data.vertices)
    co, no = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    o.data.vertices.foreach_get('co', co)
    o.data.vertex_normals.foreach_get('vector', no)
    return co.reshape(n, 3).astype(float), no.reshape(n, 3).astype(float)


def put(o, co):
    o.data.vertices.foreach_set('co', np.asarray(co, np.float32).ravel())
    o.data.update()


# Materials.

class Mat:
    """A material's nodes, with short hands."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')

    def new(self, kind, **set_):
        n = self.t.nodes.new(kind)
        for k, v in set_.items():
            setattr(n, k, v)
        return n

    def to(self, v, socket):
        if hasattr(v, 'is_output'):
            self.t.links.new(v, socket)
        elif v is not None:
            socket.default_value = v
        return socket

    def math(self, op, a, b=None, c=None):
        n = self.new('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.to(v, n.inputs[i])
        return n.outputs[0]

    def vec_scale(self, v, by):
        n = self.new('ShaderNodeVectorMath', operation='MULTIPLY')
        self.to(v, n.inputs[0]), self.to(by, n.inputs[1])
        return n.outputs[0]

    def ramp(self, v, a, b, lo=0.0, hi=1.0, kind='SMOOTHSTEP'):
        n = self.new('ShaderNodeMapRange', interpolation_type=kind)
        for name, x in (('Value', v), ('From Min', a), ('From Max', b), ('To Min', lo), ('To Max', hi)):
            self.to(x, n.inputs[name])
        return n.outputs[0]

    def mix(self, f, a, b, blend='MIX'):
        n = self.new('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        col = lambda c: (*c, 1) if isinstance(c, tuple) and len(c) == 3 else c
        self.to(f, n.inputs[0]), self.to(col(a), n.inputs[6]), self.to(col(b), n.inputs[7])
        return n.outputs[2]

    def at(self, kind='Object', scale=1.0):
        c = self.new('ShaderNodeTexCoord').outputs[kind]
        if scale == 1.0:
            return c
        m = self.new('ShaderNodeMapping')
        self.to(c, m.inputs[0])
        m.inputs['Scale'].default_value = scale if isinstance(scale, tuple) else (scale,) * 3
        return m.outputs[0]

    def noise(self, p, scale, detail=6, rough=0.55, warp=0.0):
        n = self.new('ShaderNodeTexNoise')
        self.to(p, n.inputs['Vector'])
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value, n.inputs['Distortion'].default_value = scale, detail, rough, warp
        return n.outputs[0]

    def crack(self, p, scale, rand=1.0):
        """How far from the nearest crack between cells."""
        n = self.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        self.to(p, n.inputs['Vector'])
        n.inputs['Scale'].default_value, n.inputs['Randomness'].default_value = scale, rand
        return n.outputs['Distance']

    def scan(self, name, part, p, blend=0.3):
        path = os.path.join(ASSETS, 'ph', 'tex', f'{name}_{part}.jpg')
        n = self.new('ShaderNodeTexImage', projection='BOX', projection_blend=blend)
        n.image = bpy.data.images.load(path, check_existing=True)
        if part not in ('diff',):
            n.image.colorspace_settings.name = 'Non-Color'
        self.to(p, n.inputs[0])
        return n.outputs[0]

    def attr(self, name, out='Fac'):
        return self.new('ShaderNodeAttribute', attribute_name=name).outputs[out]

    def stuff(self, colour=None, rough=None, metal=None, bump=None, depth=0.01, emit=None, strength=None, **more):
        b = self.new('ShaderNodeBsdfPrincipled')
        self.to((*colour, 1) if isinstance(colour, tuple) and len(colour) == 3 else colour, b.inputs['Base Color'])
        self.to(rough, b.inputs['Roughness']), self.to(metal, b.inputs['Metallic'])
        if bump is not None:
            n = self.new('ShaderNodeBump')
            n.inputs['Distance'].default_value = depth
            self.to(bump, n.inputs['Height']), self.to(n.outputs[0], b.inputs['Normal'])
        if emit is not None:
            self.to((*emit, 1) if isinstance(emit, tuple) and len(emit) == 3 else emit, b.inputs['Emission Color'])
            self.to(strength if strength is not None else 1.0, b.inputs['Emission Strength'])
        for k, v in more.items():
            self.to((*v, 1) if isinstance(v, tuple) and len(v) == 3 and 'Radius' not in k else v, b.inputs[k.replace('_', ' ')])
        self.t.links.new(b.outputs[0], self.out.inputs['Surface'])
        return b

    def raised(self, height, scale, mid=0.0):
        """The surface itself moved, not its light alone."""
        d = self.new('ShaderNodeDisplacement')
        self.to(height, d.inputs['Height'])
        d.inputs['Midlevel'].default_value, d.inputs['Scale'].default_value = mid, scale
        self.t.links.new(d.outputs[0], self.out.inputs['Displacement'])
        self.mat.displacement_method = 'BOTH'

    def air(self, density, colour=(0.8, 0.8, 0.8), forward=0.3, emit=None, strength=None):
        v = self.new('ShaderNodeVolumePrincipled')
        v.inputs['Density Attribute'].default_value = ''
        self.to((*colour, 1) if isinstance(colour, tuple) else colour, v.inputs['Color'])
        v.inputs['Anisotropy'].default_value = forward
        self.to(density, v.inputs['Density'])
        if emit is not None:
            self.to((*emit, 1) if isinstance(emit, tuple) else emit, v.inputs['Emission Color']), self.to(strength, v.inputs['Emission Strength'])
        self.t.links.new(v.outputs[0], self.out.inputs['Volume'])
        return v


def scanned(name, like, scale, dark=1.0, tint=None, depth=0.01, rough=1.0, metal=None, on='Object'):
    """A surface as Poly Haven scanned it, laid on from all six sides."""
    m = Mat(name)
    p = m.at(on, scale)
    c = m.scan(like, 'diff', p)
    if dark != 1.0 or tint:
        c = m.mix(1.0, c, tuple(dark * k for k in (tint or (1, 1, 1))), 'MULTIPLY')
    m.stuff(c, m.math('MULTIPLY', m.scan(like, 'rough', p), rough), metal, m.scan(like, 'disp', p), depth)
    return m.mat


# A body.

class Body:
    """MakeHuman's body, of these shapes (target: how much), posed by turning its bones. In metres, standing on z = 0, looking down -y."""

    def __init__(self, shapes):
        root = os.path.join(ASSETS, 'mh')
        v, vt, self.faces, self.uvs, group = [], [], {}, {}, ''
        for line in open(os.path.join(root, '3dobjs', 'base.obj')):
            k = line.split()
            if not k:
                continue
            if k[0] == 'v':
                v.append([float(x) for x in k[1:4]])
            elif k[0] == 'vt':
                vt.append([float(x) for x in k[1:3]])
            elif k[0] == 'g':
                group = k[1]
            elif k[0] == 'f':
                c = [x.split('/') for x in k[1:]]
                self.faces.setdefault(group, []).append([int(x[0]) - 1 for x in c])
                self.uvs.setdefault(group, []).append([vt[int(x[1]) - 1] for x in c])
        self.v = np.array(v)
        for name, much in shapes.items():
            for line in open(os.path.join(root, 'targets', *(name + '.target').split('/'))):
                if line[0] in '#\n':
                    continue
                i, x, y, z = line.split()
                self.v[int(i)] += much * np.array([float(x), float(y), float(z)])
        # (Decimetres, y up, looking down z.)
        self.v = np.stack([self.v[:, 0], -self.v[:, 2], self.v[:, 1]], 1) * 0.1
        body = np.unique(np.concatenate([np.ravel(f) for f in self.faces['body']]))
        self.v[:, 2] -= self.v[body, 2].min()
        skel = json.load(open(os.path.join(root, 'rigs', 'default.mhskel')))
        joint = {k: self.v[i].mean(0) for k, i in skel['joints'].items()}
        self.bones = {k: (b['parent'], joint[b['head']], joint[b['tail']]) for k, b in skel['bones'].items()}
        self.weights = {k: (np.array([int(i) for i, _ in w]), np.array([x for _, x in w])) for k, w in json.load(open(os.path.join(root, 'rigs', 'default_weights.mhw')))['weights'].items()}
        self.moves = {}

    def turn(self, bone, axis, deg):
        """Turned about its head: `axis` in the room, or 'along' itself."""
        _, head, tail = self.bones[bone]
        a = Vector(tail - head).normalized() if isinstance(axis, str) else Vector(axis)
        self.moves[bone] = Matrix.Rotation(math.radians(deg), 4, a) @ self.moves.get(bone, Matrix())

    def posed(self):
        full = {}

        def of(bone):
            if bone in full:
                return full[bone]
            parent, head, _ = self.bones[bone]
            up = of(parent) if parent else Matrix()
            h = Vector(head)
            full[bone] = up @ Matrix.Translation(h) @ self.moves.get(bone, Matrix()) @ Matrix.Translation(-h)
            return full[bone]
        out, total = np.zeros_like(self.v), np.zeros(len(self.v))
        hom = np.concatenate([self.v, np.ones((len(self.v), 1))], 1)
        for bone, (i, w) in self.weights.items():
            m = np.array(of(bone))
            out[i] += (hom[i] @ m.T)[:, :3] * w[:, None]
            total[i] += w
        ok = total > 1e-4
        out[ok] /= total[ok, None]
        out[~ok] = self.v[~ok]
        self.full = full
        return out

    def part(self, name, groups, mat=None, keep=None, at=None):
        """Some of it as a thing of its own (`keep`: which of its corners, by where they are unposed)."""
        co = self.posed() if at is None else at
        faces = [f for g in groups for f in self.faces[g]]
        uvs = [u for g in groups for u in self.uvs[g]]
        if keep is not None:
            ok = keep(self.v)
            pairs = [(f, u) for f, u in zip(faces, uvs) if all(ok[i] for i in f)]
            faces, uvs = [p[0] for p in pairs], [p[1] for p in pairs]
        used = np.unique(np.concatenate([np.ravel(f) for f in faces]))
        new = np.full(len(co), -1)
        new[used] = np.arange(len(used))
        o = mesh(name, co[used], [[new[i] for i in f] for f in faces], mat, uv=np.array([c for u in uvs for c in u]))
        self.used = used
        return o


def horn(name, path, radius, mat, rings=160, sides=40, ridge=0.05, waves=34, seed=0, flat=0.85):
    """A horn along a path (points), as thick as radius(u)."""
    path = [np.array(p, float) for p in path]
    n = len(path) - 1

    def spline(u):
        x = min(u * n, n - 1e-6)
        i = int(x)
        t = x - i
        p = [path[max(0, min(n, i + k))] for k in (-1, 0, 1, 2)]
        return 0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t ** 2 + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3)
    pts = np.array([spline(i / (rings - 1)) for i in range(rings)])
    tan = np.gradient(pts, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    side = np.cross(tan[0], [0.1, 0.2, 1.0])
    side /= np.linalg.norm(side)
    verts, along = [], []
    for i in range(rings):
        side = side - tan[i] * side.dot(tan[i])
        side /= np.linalg.norm(side)
        other = np.cross(tan[i], side)
        u = i / (rings - 1)
        a = np.arange(sides) / sides * 2 * math.pi
        rough = fbm(np.stack([np.cos(a) * 2 + seed, np.sin(a) * 2, np.full(sides, u * 9)], 1), seed, 4) - 0.5
        wave = abs(math.sin(u ** 0.8 * waves * math.pi / 2 + 0.0)) ** 0.6
        r = radius(u) * (1 + ridge * (wave - 0.5) * (1 - u) + 0.14 * rough)
        verts += list(pts[i] + (np.cos(a) * r)[:, None] * side + (np.sin(a) * r * flat)[:, None] * other)
        along += [u] * sides
    faces = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(rings - 1) for j in range(sides)]
    return mesh(name, verts, faces, mat, along=along)


def kept(name, make):
    """What took long to work out (points and faces), worked out once: kept in the bake folder till its name changes."""
    path = os.path.join(os.path.dirname(ASSETS), 'kept', name + '.npz')
    if not os.path.exists(path):
        o = applied(make())
        co, _ = points(o)
        f = np.empty(len(o.data.polygons) * 4, np.int32)
        o.data.polygons.foreach_get('vertices', f)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        np.savez_compressed(path, co=co.astype(np.float32), f=f.reshape(-1, 4))
        bpy.data.objects.remove(o)
    k = np.load(path)
    return k['co'].astype(float), k['f']


# A rig: the body's own bones, as Blender's.

def rig(b, pivot):
    """An armature of the body's bones, its origin at `pivot` (where it turns and rises about); its bones as the body rests."""
    pivot = np.asarray(pivot, float)
    data = bpy.data.armatures.new('rig')
    o = bpy.data.objects.new('rig', data)
    bpy.context.scene.collection.objects.link(o)
    o.location = pivot
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (_, head, tail) in b.bones.items():
        e = data.edit_bones.new(name)
        e.head = head - pivot
        e.tail = tail - pivot if np.linalg.norm(tail - head) > 1e-4 else head - pivot + [0, 0, 0.01]
    for name, (parent, _, _) in b.bones.items():
        if parent:
            data.edit_bones[name].parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in o.pose.bones:
        p.rotation_mode = 'QUATERNION'
    o.show_in_front = True
    return o


def skinned(o, b, arm):
    """A part of the body (Body.part, its points at rest) moved by the rig: its weights, the body's own."""
    used = b.used
    new = np.full(len(b.v), -1)
    new[used] = np.arange(len(used))
    for bone, (i, w) in b.weights.items():
        k = new[i]
        ok = k >= 0
        if not ok.any():
            continue
        g = o.vertex_groups.new(name=bone)
        for v, x in zip(k[ok], w[ok]):
            g.add([int(v)], float(x), 'REPLACE')
    put(o, points(o)[0] - np.array(arm.location))
    o.parent = arm
    m = o.modifiers.new('rig', 'ARMATURE')
    m.object = arm
    # (Moved first, then made finer.)
    bpy.ops.object.select_all(action='DESELECT')
    return o


def held(o, arm, bone):
    """A thing that goes with a bone, as it is where it is now (the rig at rest)."""
    bpy.context.view_layer.update()
    at = o.matrix_world.copy()
    o.parent, o.parent_type, o.parent_bone = arm, 'BONE', bone
    bpy.context.view_layer.update()
    o.matrix_world = at
    return o


# How it moves: turns of bones about the room's axes (as the body rests), each easing in and out of the next.

def ease(u, p=2.0, q=2.0):
    """From 0 to 1 as u goes from 0 to 1, as fast as u^p (1 - u)^q: (1, 3) is off at once and long to settle."""
    u = np.clip(np.asarray(u, float), 0, 1)
    x = np.linspace(0, 1, 2001)
    d = x ** p * (1 - x) ** q
    c = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2)])
    return np.interp(u, x, c / c[-1])


def track(t, base, moves):
    """A number at time t (pictures): `base`, and each move (from, to, by how much, p, q) so far gone. Moves that overlap hand their
    speed on to one another: none stops dead, none starts from nothing but the first."""
    v = base
    for m in moves:
        a, b, much = m[:3]
        p, q = (m[3], m[4]) if len(m) > 3 else (2.0, 2.0)
        v = v + much * ease((t - a) / (b - a), p, q)
    return v


def posed(arm, frame, turns):
    """The rig at a picture: `turns` {bone: [(axis in the room, degrees), ...]}, the later about the earlier; keyed."""
    for p in arm.pose.bones:
        if p.name not in turns:
            continue
        rest = p.bone.matrix_local.to_3x3()
        q = Matrix.Identity(3).to_quaternion()
        for axis, deg in turns.get(p.name, []):
            if abs(deg) < 1e-6:
                continue
            a = (rest.inverted() @ Vector(axis)).normalized()
            from mathutils import Quaternion
            q = Quaternion(a, math.radians(deg)) @ q
        p.rotation_quaternion = q
        p.keyframe_insert('rotation_quaternion', frame=frame)


def linear(*things):
    """Each picture's key as it is, nothing eased between them (they are a picture apart already)."""
    for o in things:
        a = o.animation_data and o.animation_data.action
        if not a:
            continue
        curves = [c for l in a.layers for s in l.strips for b in s.channelbags for c in b.fcurves] if getattr(a, 'layers', None) else a.fcurves
        for c in curves:
            for k in c.keyframe_points:
                k.interpolation = 'LINEAR'
