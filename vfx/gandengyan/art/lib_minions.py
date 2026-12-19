"""What the minions' scenes share, beside kit: a body posed by pointing its bones, chains, a model of Poly Haven's, the game's own
cards, air in a box, motes in the air."""
import glob, math, os

import bpy
import numpy as np
from mathutils import Matrix, Vector

import kit


# A body, posed by where its bones point.

def frames(b):
    """Each bone's whole turn, from the root out, as kit.Body.posed has it (but no skin moved)."""
    full = {}

    def of(bone):
        if bone in full:
            return full[bone]
        parent, head, _ = b.bones[bone]
        up = of(parent) if parent else Matrix()
        h = Vector(head)
        full[bone] = up @ Matrix.Translation(h) @ b.moves.get(bone, Matrix()) @ Matrix.Translation(-h)
        return full[bone]
    for k in b.bones:
        of(k)
    return full


def where(b, bone, end='head'):
    """Where a bone's head (or tail) is now."""
    f = frames(b)[bone]
    return np.array(f @ Vector(b.bones[bone][1 if end == 'head' else 2]))


def aim(b, bone, to, much=1.0):
    """Turn a bone so it points along `to` in the room (its children go with it)."""
    f = frames(b)
    parent, h, t = b.bones[bone]
    now = (f[bone].to_3x3() @ Vector(t - h)).normalized()
    q = now.rotation_difference(Vector(to).normalized())
    axis, angle = q.to_axis_angle()
    if angle < 1e-5:
        return
    up = f[parent].to_3x3() if parent else Matrix.Identity(3)
    b.turn(bone, tuple(up.inverted() @ axis), math.degrees(angle) * much)


def limb(b, bones, to):
    """Every bone of a limb's part (upperarm01, upperarm02) along one way."""
    for k in bones:
        aim(b, k, to)


def twist(b, bone, deg):
    """About itself: before it is aimed."""
    b.turn(bone, 'along', deg)


def group_mid(b, posed, g):
    return posed[np.unique(np.concatenate([np.ravel(f) for f in b.faces[g]]))].mean(0)


def eyes(b, posed):
    return group_mid(b, posed, 'helper-l-eye'), group_mid(b, posed, 'helper-r-eye')


def hand_curl(b, side, much=1.0, thumb=0.5, seed=0):
    """Fingers closed (much 1: a fist round a grip)."""
    r = np.random.default_rng(seed)
    s = 1 if side == 'L' else -1
    w, i, l = (b.bones[k + '.' + side][1] for k in ('wrist', 'finger2-1', 'finger5-1'))
    across = (l - i) / np.linalg.norm(l - i)
    for f in range(2, 6):
        for k, deg in zip((1, 2, 3), (55, 80, 50)):
            b.turn(f'finger{f}-{k}.{side}', tuple(across), -s * much * deg * r.uniform(0.9, 1.1))
    for k in (2, 3):
        b.turn(f'finger1-{k}.{side}', tuple(across), -s * thumb * 30)


def shell(o, d):
    """Its skin moved out along its normals."""
    co, no = kit.points(o)
    kit.put(o, co + no * np.asarray(d, float).reshape(-1, 1) if np.ndim(d) else co + no * d)
    return o


def closed(o, voxel):
    """Remeshed into one closed skin."""
    r = o.modifiers.new('whole', 'REMESH')
    r.mode, r.voxel_size = 'VOXEL', voxel
    return kit.applied(o)


def smooth(o, times=5, factor=0.5):
    m = o.modifiers.new('smooth', 'SMOOTH')
    m.iterations, m.factor = times, factor
    return kit.applied(o)


def into(name, objs):
    """Put things in a collection of their own (a character, whole)."""
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    for o in objs:
        for u in list(o.users_collection):
            u.objects.unlink(o)
        c.objects.link(o)
    return c


# Chains.

def link_mesh(r, wire, stretch, sides=20, rings=10):
    """One oval link, long along x: (points, faces)."""
    v, f = [], []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        cx, cy = math.cos(a) * r, math.sin(a) * r
        cx += stretch * (1 if cx > 1e-9 else -1 if cx < -1e-9 else 0)
        out = np.array([math.cos(a), math.sin(a), 0])
        for j in range(rings):
            b = 2 * math.pi * j / rings
            v.append(np.array([cx, cy, 0]) + out * math.cos(b) * wire + np.array([0, 0, math.sin(b) * wire]))
    for i in range(sides):
        for j in range(rings):
            a, b = i * rings + j, i * rings + (j + 1) % rings
            c, d = ((i + 1) % sides) * rings + (j + 1) % rings, ((i + 1) % sides) * rings + j
            f.append((a, b, c, d))
    return np.array(v), np.array(f)


def resample(pts, step):
    pts = np.asarray(pts, float)
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    at = np.arange(0, s[-1], step)
    return np.stack([np.interp(at, s, pts[:, k]) for k in range(3)], 1)


def chain(name, path, mat, r=0.012, wire=0.0042, stretch=0.007, seed=0, spin=0.0):
    """Links, one through the next, along a path (points)."""
    lv, lf = link_mesh(r, wire, stretch)
    pitch = 2 * (r + stretch - wire) * 0.98
    p = resample(path, pitch)
    rng = np.random.default_rng(seed)
    verts, faces = [], []
    ref = Vector((0.3, 0.2, 1.0))
    for i in range(len(p) - 1):
        t = Vector(p[i + 1] - p[i]).normalized()
        side = t.cross(ref).normalized()
        up = t.cross(side)
        m = Matrix((t, side, up)).transposed() @ Matrix.Rotation(math.pi / 2 * (i % 2) + spin + rng.normal(0, 0.12), 3, 'X')
        verts.append(lv @ np.array(m).T + (p[i] + p[i + 1]) / 2)
        faces.append(lf + i * len(lv))
    o = kit.mesh(name, np.concatenate(verts), np.concatenate(faces), mat)
    return o


def hang(top, length, sway=(0, 0, 0), n=30, curl=0.0):
    """A path hanging down from top, swung a little."""
    u = np.linspace(0, 1, n)[:, None]
    return np.array(top) + u * np.array([0, 0, -length]) + (u ** 1.6) * np.array(sway) + curl * np.sin(u * math.pi) * np.array([1, 0, 0])


def sag(a, b, drop, n=40):
    """A path slung between two points, sagging so far at its middle."""
    a, b = np.array(a, float), np.array(b, float)
    u = np.linspace(0, 1, n)[:, None]
    return a + (b - a) * u - np.array([0, 0, drop]) * 4 * u * (1 - u)


def iron(name='iron', dark=0.05, rust=0.4, wear=0.5):
    """Old black iron, rusted in its hollows and rubbed bright where it is held."""
    m = kit.Mat(name)
    p = m.at('Object', 1.0)
    n = m.noise(p, 60, 8, 0.6)
    r = m.ramp(m.noise(p, 14, 6, 0.6), 0.55 - 0.15 * rust, 0.75)
    bright = m.ramp(m.noise(p, 22, 6), 0.62 - 0.1 * wear, 0.72)
    col = m.mix(r, (dark, dark * 0.95, dark * 0.9), (0.20, 0.07, 0.025))
    col = m.mix(bright, col, (0.42, 0.40, 0.38))
    m.stuff(col, m.mix(r, m.mix(bright, (0.42,) * 3, (0.24,) * 3), (0.85,) * 3), m.mix(r, (1,) * 3, (0.1,) * 3), n, 0.0015)
    return m.mat


# Poly Haven's models.

def ph_model(id):
    folder = os.path.join(kit.ASSETS, 'ph', 'model', id)
    before = set(bpy.data.images)
    with bpy.data.libraries.load(os.path.join(folder, id + '.blend'), link=False) as (src, dst):
        dst.objects = list(src.objects)
    out = []
    for o in dst.objects:
        if o is not None:
            bpy.context.scene.collection.objects.link(o)
            out.append(o)
    for im in set(bpy.data.images) - before:
        if not os.path.exists(bpy.path.abspath(im.filepath)):
            for cand in glob.glob(os.path.join(folder, 'textures', os.path.basename(im.filepath.replace('\\', '/')))):
                im.filepath = cand
        im.reload()
    return out


# The game's cards.

def prints():
    folder = os.path.join(kit.ASSETS, 'prints')
    faces = sorted(os.path.basename(f)[:-4] for f in glob.glob(os.path.join(folder, '*.png')) if 'back' not in f)

    def ink(name):
        c = kit.Mat('print ' + name)
        n = c.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(os.path.join(folder, name + '.png'), check_existing=True)
        n.extension = 'EXTEND'
        c.to(c.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
        grime = c.ramp(c.noise(c.at('UV', (3, 4, 1)), 4, 5), 0.45, 0.8, 0.0, 0.35)
        b = c.stuff(c.mix(grime, n.outputs[0], (0.30, 0.25, 0.18), 'MULTIPLY'), 0.38, bump=c.noise(c.at('UV', (40, 56, 1)), 9, 4), depth=0.0003, Coat_Weight=0.25, Coat_Roughness=0.25)
        c.to(n.outputs[1], b.inputs['Alpha'])
        return c.mat
    return faces, ink('back'), {f: ink(f) for f in faces}


def card(face_mat, back_mat, bend=0.0, cup=0.0, w=0.063, h=0.088, grid=(10, 14), name='card'):
    """A playing card, its face up (+z), bent a little."""
    u, v = np.meshgrid(np.linspace(0, 1, grid[0]), np.linspace(0, 1, grid[1]))
    cx, cy = (u - 0.5) * w, (v - 0.5) * h
    cz = bend * ((cy / h) ** 2) * h + cup * (cx / w) * (cy / h) * h
    i = np.arange(grid[0] * grid[1]).reshape(grid[1], grid[0])
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([u, v], -1).reshape(-1, 2)
    co = np.stack([cx, cy, cz], -1).reshape(-1, 3)
    n = len(co)
    both = np.concatenate([co, co - [0, 0, 0.0004]])
    ff = np.concatenate([f, f[:, ::-1] + n])
    uvb = np.concatenate([uv, np.stack([1 - uv[:, 0], uv[:, 1]], 1)])
    o = kit.mesh(name, both, ff, face_mat, uv=uvb[ff].reshape(-1, 2))
    o.data.materials.append(back_mat)
    at = np.zeros(len(ff), np.int32)
    at[len(f):] = 1
    o.data.polygons.foreach_set('material_index', at)
    return o


# Air and what floats in it.

def air_box(name, at, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    o.name, o.scale = name, size
    m = kit.Mat(name)
    o.data.materials.append(m.mat)
    p = m.new('ShaderNodeNewGeometry').outputs['Position']
    return o, m, p


def haze(name, at, size, density, colour=(0.7, 0.72, 0.75), scale=2.4, lo=0.45, hi=0.8, base=0.0015, forward=0.4):
    o, m, p = air_box(name, at, size)
    m.air(m.math('ADD', base, m.math('MULTIPLY', m.ramp(m.noise(p, scale, 8, 0.6, 0.6), lo, hi), density)), colour, forward)
    return o


def motes(name, n, lo, hi, size, emit=None, strength=0.0, colour=(0.6, 0.6, 0.6), seed=0, stretch=1.0):
    """Specks in the air (dust; or alight, if they emit)."""
    rng = np.random.default_rng(seed)
    e = kit.Mat(name)
    if emit:
        e.stuff((0.02, 0.02, 0.02), 1.0, emit=emit, strength=e.math('MULTIPLY', e.math('POWER', e.new('ShaderNodeObjectInfo').outputs['Random'], 2), strength))
    else:
        e.stuff(colour, 0.8, Sheen_Weight=0.5)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    one = bpy.context.object
    one.name = name
    one.data.materials.append(e.mat)
    one.hide_render = True
    for i in range(n):
        o = bpy.data.objects.new(name, one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = rng.uniform(lo, hi)
        k = size[0] + (size[1] - size[0]) * rng.random() ** 4
        o.scale = (k, k * rng.uniform(0.5, 1), k * rng.uniform(1, stretch))
        o.rotation_euler = rng.normal(0, 1, 3)


def flame(name, at, size, lo, hi, strength=7.0, density=0.6, scale=15, smoke=(0.05, 0.06, 0.07)):
    """A tongue of fire (as glowing air), its foot at `at`, going up."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(at[0], at[1], at[2] + size[2] * 0.42))
    a = bpy.context.object
    a.name, a.scale = name, size
    q = kit.Mat(name)
    op = q.new('ShaderNodeTexCoord').outputs['Object']
    wp = q.new('ShaderNodeNewGeometry').outputs['Position']
    sh = q.new('ShaderNodeMapping')
    q.to(wp, sh.inputs[0])
    sh.inputs['Scale'].default_value = (1, 1, 0.36)
    sep = q.new('ShaderNodeSeparateXYZ')
    q.to(op, sep.inputs[0])
    out = q.math('SQRT', q.math('ADD', q.math('POWER', q.math('MULTIPLY', sep.outputs[0], 2.0), 2), q.math('POWER', q.math('MULTIPLY', sep.outputs[1], 2.0), 2)))
    up = q.ramp(sep.outputs[2], -0.42, 0.5, 0.0, 1.0, 'LINEAR')
    shape = q.math('SUBTRACT', q.ramp(out, 1.0, 0.1, 0.0, 0.62), q.math('MULTIPLY', up, 0.5))
    body = q.math('MULTIPLY', q.ramp(q.math('ADD', q.noise(sh.outputs[0], scale, 8, 0.6, 1.4), shape), 0.80, 1.08), q.ramp(sep.outputs[2], -0.5, -0.38))
    q.air(q.math('MULTIPLY', body, density), smoke, 0.2, q.mix(body, lo, hi), q.math('MULTIPLY', q.math('POWER', body, 1.4), strength))
    a.data.materials.append(q.mat)
    return a


def hair(name, roots, normals, length, mat, seg=16, drift=(0, 0.3, 0.9), wave=0.05, radius=0.00025, seed=0, out=0.25):
    """Strands from roots, out along normals and then drifting away (as hair is in water, or in no air at all)."""
    rng = np.random.default_rng(seed)
    n = len(roots)
    u = np.linspace(0, 1, seg)[None, :, None]
    ln = (length * rng.uniform(0.6, 1.2, n))[:, None, None]
    d = np.asarray(drift, float)
    nm = normals / np.linalg.norm(normals, axis=1)[:, None]
    pos = roots[:, None, :] + nm[:, None, :] * ln * out * np.sqrt(u) + d[None, None, :] * ln * u ** 1.4
    w = kit.fbm(pos * 6 + rng.normal(0, 0.15, (n, 1, 3)), seed, 3) - 0.5
    w2 = kit.fbm(pos * 6 + 31 + rng.normal(0, 0.15, (n, 1, 3)), seed + 1, 3) - 0.5
    pos = pos + np.stack([w, w2, w * 0.5], -1) * wave * 2 * u
    c = bpy.data.hair_curves.new(name)
    c.add_curves([seg] * n)
    c.attributes['position'].data.foreach_set('vector', pos.reshape(-1, 3).astype(np.float32).ravel())
    r = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT')
    r.data.foreach_set('value', np.tile(np.linspace(radius, radius * 0.3, seg), n).astype(np.float32))
    c.materials.append(mat)
    o = bpy.data.objects.new(name, c)
    bpy.context.scene.collection.objects.link(o)
    return o


def grid_disc(r0, r1, nr, na, at):
    """A flat ring of cloth (polar grid) round `at`: (points, faces, how far out each point is, 0 to 1)."""
    rr, aa = np.meshgrid(np.linspace(r0, r1, nr), np.linspace(0, 2 * math.pi, na, endpoint=False))
    co = np.stack([at[0] + rr * np.cos(aa), at[1] + rr * np.sin(aa), np.full_like(rr, at[2])], -1).reshape(-1, 3)
    i = np.arange(na * nr).reshape(na, nr)
    j = np.roll(i, -1, 0)
    f = np.stack([i[:, :-1], i[:, 1:], j[:, 1:], j[:, :-1]], -1).reshape(-1, 4)
    return co, f, ((rr - r0) / (r1 - r0)).ravel()


def drape(key, collider, cloth, frames=80, pin=None, mass=0.25, stiff=15, bend=0.1, quality=10, thick=0.008, friction=8, fall=None):
    """Cloth let fall onto a thing and settled (Blender's cloth), worked out once and kept: (points, faces).
    collider(): the thing (it is removed after); cloth(): (points, faces); pin: weights 0..1 of points held where they are;
    fall: a function frame -> nothing, to move things between frames."""
    def make():
        under = collider()
        under.modifiers.new('hit', 'COLLISION')
        under.collision.thickness_outer, under.collision.cloth_friction = thick, friction
        co, f = cloth()
        o = kit.mesh('cloth', co, f)
        cl = o.modifiers.new('cloth', 'CLOTH')
        s = cl.settings
        s.quality, s.mass, s.air_damping = quality, mass, 2.0
        s.tension_stiffness = s.compression_stiffness = stiff
        s.shear_stiffness, s.bending_stiffness = stiff * 0.4, bend
        c = cl.collision_settings
        c.collision_quality, c.use_self_collision, c.distance_min, c.self_distance_min = 5, True, 0.006, 0.004
        cl.point_cache.frame_end = frames
        if pin is not None:
            g = o.vertex_groups.new(name='pin')
            for i, w in enumerate(pin):
                if w > 0:
                    g.add([i], float(w), 'REPLACE')
            s.vertex_group_mass = 'pin'
        sc = bpy.context.scene
        sc.frame_start, sc.frame_end = 1, frames
        for fr in range(1, frames + 1):
            if fall:
                fall(fr)
            sc.frame_set(fr)
        o = kit.applied(o)
        bpy.data.objects.remove(under)
        return o
    return kit.kept(key, make)


# Seams.

def ring(b, posed, bone, t, reach, thin=0.004):
    """The skin round a bone at t along it (picked unposed, where the limbs are apart): its points, posed, in order round."""
    _, h, tl = b.bones[bone]
    ax = (tl - h) / np.linalg.norm(tl - h)
    c = h + (tl - h) * t
    d = b.v - c
    along = d @ ax
    flat = d - along[:, None] * ax
    pick = np.flatnonzero((np.abs(along) < thin) & (np.linalg.norm(flat, axis=1) < reach))
    body = set(np.unique(np.concatenate([np.ravel(f) for f in b.faces['body']])).tolist())
    pick = np.array([i for i in pick if i in body])
    e1 = np.cross(ax, [0.3, 0.5, 0.8])
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(ax, e1)
    ang = np.arctan2(flat[pick] @ e2, flat[pick] @ e1)
    pick = pick[np.argsort(ang)]
    return posed[pick]


def stitches(name, lines, mat, half=0.0045, step=0.0065, lift=0.0016, wide=0.0006, closed_=True, cross=False):
    """Thread over seams: each line (points on the skin, in order) sewn across, stitch by stitch."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', wide, 2
    for pts in lines:
        pts = np.asarray(pts, float)
        if closed_ and len(pts) > 2:
            pts = np.concatenate([pts, pts[:1]])
        p = resample(pts, step)
        if len(p) < 3:
            continue
        mid = p.mean(0)
        for i in range(1, len(p) - 1):
            t = p[i + 1] - p[i - 1]
            t /= np.linalg.norm(t)
            n = p[i] - mid
            n -= t * (n @ t)
            if np.linalg.norm(n) < 1e-6:
                continue
            n /= np.linalg.norm(n)
            u = np.cross(t, n)
            for k in ((-1, 1) if cross else (0,)):
                a, z = p[i] - u * half - t * half * 0.6 * k, p[i] + u * half + t * half * 0.6 * k
                sp = cu.splines.new('POLY')
                sp.points.add(2)
                for j, q in enumerate((a + n * lift * 0.2, p[i] + n * lift, z + n * lift * 0.2)):
                    sp.points[j].co = (*q, 1)
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat)
    return o


def string(name, a, b_, mat, wide=0.0007):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', wide, 2
    sp = cu.splines.new('POLY')
    sp.points.add(1)
    sp.points[0].co, sp.points[1].co = (*a, 1), (*b_, 1)
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat)
    return o


def streams(name, at, size, lines, density, colour, forward=0.2, emit=None, strength=0.0, warp=0.12, scale=6.0, lo=0.45, hi=0.68, stretch=(1, 1, 1)):
    """Air in a box, thick only near some lines (a, b, radius at a, radius at b), broken up by noise: smoke drawn out along them."""
    o, m, p = air_box(name, at, size)
    # (Where it is, pushed about a little by noise, so the lines curl.)
    nz = m.new('ShaderNodeTexNoise')
    m.to(p, nz.inputs['Vector'])
    nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = 1.8, 3
    off = m.new('ShaderNodeVectorMath', operation='SUBTRACT')
    m.to(nz.outputs['Color'], off.inputs[0])
    off.inputs[1].default_value = (0.5, 0.5, 0.5)
    sc = m.new('ShaderNodeVectorMath', operation='SCALE')
    m.to(off.outputs[0], sc.inputs[0])
    sc.inputs['Scale'].default_value = warp
    q = m.new('ShaderNodeVectorMath', operation='ADD')
    m.to(p, q.inputs[0]), m.to(sc.outputs[0], q.inputs[1])
    q = q.outputs[0]
    near = None
    for a, b_, r0, r1 in lines:
        a, b_ = np.array(a, float), np.array(b_, float)
        ab = b_ - a
        pa = m.new('ShaderNodeVectorMath', operation='SUBTRACT')
        m.to(q, pa.inputs[0])
        pa.inputs[1].default_value = tuple(a)
        t = m.new('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        m.to(pa.outputs[0], t.inputs[0])
        t.inputs[1].default_value = tuple(ab / (ab @ ab))
        tc = m.math('MINIMUM', m.math('MAXIMUM', t.outputs['Value'], 0.0), 1.0)
        foot = m.new('ShaderNodeVectorMath', operation='SCALE')
        foot.inputs[0].default_value = tuple(ab)
        m.to(tc, foot.inputs['Scale'])
        d = m.new('ShaderNodeVectorMath', operation='DISTANCE')
        m.to(pa.outputs[0], d.inputs[0]), m.to(foot.outputs[0], d.inputs[1])
        r = m.math('ADD', r0, m.math('MULTIPLY', tc, r1 - r0))
        f = m.math('MULTIPLY', m.ramp(m.math('DIVIDE', d.outputs['Value'], r), 1.0, 0.25), m.ramp(t.outputs['Value'], 1.0, 0.55))
        near = f if near is None else m.math('MAXIMUM', near, f)
    st = m.new('ShaderNodeMapping')
    m.to(q, st.inputs[0])
    st.inputs['Scale'].default_value = stretch
    wisp = m.ramp(m.noise(st.outputs[0], scale, 10, 0.64, 0.8), lo, hi)
    dens = m.math('MULTIPLY', near, wisp)
    m.air(m.math('MULTIPLY', dens, density), colour, forward, emit, m.math('MULTIPLY', dens, strength) if emit else None)
    return o


# Clothes let fall on a body (kept once worked out).

def collider_with_ground(b, posed, voxel=0.012, out=0.008, ground=0.0):
    """The body closed up and a little fat, with the ground under it, for cloth to fall on."""
    o = shell(closed(b.part('under', ['body'], at=posed), voxel), out)
    co, _ = kit.points(o)
    f = [list(p.vertices) for p in o.data.polygons]
    n = len(co)
    g = np.array([[-3, -3, ground - 0.002], [3, -3, ground - 0.002], [3, 3, ground - 0.002], [-3, 3, ground - 0.002]])
    bpy.data.objects.remove(o)
    return kit.mesh('collider', np.concatenate([co, g]), f + [[n, n + 1, n + 2, n + 3]], smooth=False)


def back_cape(key, b, posed, neck, top, radius=1.0, frames=110, front=-0.04, mass=0.35, collider=None):
    """A cloak over the shoulders and down the back (no front: the arms are free)."""
    def make():
        co, f, out = grid_disc(0.085, radius, 50, 240, (neck[0], neck[1] + 0.02, top + 0.05))
        keep = co[:, 1] > neck[1] + front
        f = f[keep[f].all(1)]
        used = np.unique(f)
        new = np.full(len(co), -1)
        new[used] = np.arange(len(used))
        return co[used], new[f], out[used]
    out = make()[2]
    return drape(key, collider or (lambda: collider_with_ground(b, posed)), lambda: make()[:2], frames=frames, pin=np.clip(1 - out / 0.03, 0, 1), mass=mass, stiff=12, bend=0.05)


def hood(key, centre, turn, collider, r=0.16, flare=0.07, open_deg=52, low=-40, frames=45):
    """A hood: a cap round the head, open over the face, let settle (centre: the skull's middle; turn: the head's 3x3)."""
    def make():
        rows, cols = 30, 72
        span = 88 - low
        out = []
        for i in range(rows):
            el = math.radians(88 - span * i / (rows - 1))
            rr = r + flare * max(0, -el / math.radians(-low)) ** 1.5 if low < 0 else r
            for j in range(cols):
                az = 2 * math.pi * j / cols
                local = np.array([math.cos(el) * math.sin(az), -math.cos(el) * math.cos(az), math.sin(el)]) * rr
                out.append(centre + turn @ local + [0, 0, 0.02])
        out = np.array(out)
        f = []
        for i in range(rows - 1):
            for j in range(cols):
                az = 2 * math.pi * (j + 0.5) / cols
                el = math.radians(88 - span * (i + 0.5) / (rows - 1))
                if abs((az + math.pi) % (2 * math.pi) - math.pi) < math.radians(open_deg) and el < math.radians(28):
                    continue
                f.append([i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j])
        f = np.array(f)
        used = np.unique(f)
        new = np.full(len(out), -1)
        new[used] = np.arange(len(used))
        return out[used], new[f]
    return drape(key, collider, make, frames=frames, mass=0.15, stiff=20, bend=0.4)
