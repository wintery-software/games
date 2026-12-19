"""What the curse and trap cards' scenes share: burning numbers, flames, mist, ash, dead hands, the game's own playing cards,
Poly Haven's models, and a body in a hooded cloak (Blender's cloth, kept)."""
import glob, math, os

import bpy
import numpy as np
from mathutils import Matrix, Vector


def font(path=None):
    # (Liberation Serif, SIL Open Font License: kit.ASSETS/fonts.)
    for p in ([path] if path else []) + [os.path.join(__import__('kit').ASSETS, 'fonts', 'LiberationSerif-Bold.ttf')]:
        if p and os.path.exists(p):
            return bpy.data.fonts.load(p, check_existing=True)
    return None


def burning(kit, lo, hi, glow=8.0, base=0.22, name='number'):
    """Iron, red hot and more, burning away: the colour of the curse from `lo` (cooler) to `hi` (hottest)."""
    f = kit.Mat(name)
    fp = f.at()
    coal = f.noise(fp, 16, 9, 0.65, 0.4)
    heat = f.ramp(coal, 0.42, 0.66)
    f.stuff((0.012, 0.012, 0.008), 0.7, bump=coal, depth=0.02, emit=f.mix(f.ramp(heat, 0.2, 1.0), lo, hi),
            strength=f.math('ADD', base, f.math('MULTIPLY', f.math('POWER', heat, 1.6), glow)))
    return f.mat


def text(ch, at, rot, size, mat, extrude=0.018, bevel=0.006, fnt=None):
    cu = bpy.data.curves.new(ch, 'FONT')
    cu.body, cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.align_x, cu.align_y = ch, size, extrude, bevel, 3, 'CENTER', 'CENTER'
    cu.font = fnt or font()
    o = bpy.data.objects.new(ch, cu)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = at, rot
    if mat:
        cu.materials.append(mat)
    return o


def flame(kit, at, size, lo, hi, strength=7.0, depth=0.26, tall=1.9, smoke=(0.05, 0.06, 0.04)):
    """What burns off a thing, going up: a box of fire as wide as `size`."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(at[0], at[1], at[2] + 0.10 * size / 0.44))
    a = bpy.context.object
    a.name, a.scale = 'flame', (size * 1.25, depth, size * tall)
    q = kit.Mat('flame')
    op = q.new('ShaderNodeTexCoord').outputs['Object']
    wp = q.new('ShaderNodeNewGeometry').outputs['Position']
    sh = q.new('ShaderNodeMapping')
    q.to(wp, sh.inputs[0])
    sh.inputs['Scale'].default_value = (1, 1, 0.36)
    sep = q.new('ShaderNodeSeparateXYZ')
    q.to(op, sep.inputs[0])
    out = q.math('SQRT', q.math('ADD', q.math('POWER', q.math('MULTIPLY', sep.outputs[0], 2.0), 2), q.math('POWER', q.math('MULTIPLY', sep.outputs[1], 2.0), 2)))
    up = q.ramp(sep.outputs[2], -0.32, 0.5, 0.0, 1.0, 'LINEAR')
    shape = q.math('SUBTRACT', q.ramp(out, 1.0, 0.1, 0.0, 0.62), q.math('MULTIPLY', up, 0.46))
    body = q.math('MULTIPLY', q.ramp(q.math('ADD', q.noise(sh.outputs[0], 15 * 0.44 / size, 8, 0.6, 1.4), shape), 0.80, 1.08), q.ramp(sep.outputs[2], -0.46, -0.28))
    q.air(q.math('MULTIPLY', body, 0.6 * 0.44 / size), smoke, 0.2, q.mix(body, lo, hi), q.math('MULTIPLY', q.math('POWER', body, 1.4), strength))
    a.data.materials.append(q.mat)
    return a


def mist(kit, at, scale, colour=(0.72, 0.80, 0.78), low=0.75, thick=0.75, base=0.012, high=0.055, size=1.7, forward=0.5, floor=0.0):
    """Mist along the ground (below `low` over `floor`), and higher and thinner."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    air = bpy.context.object
    air.name, air.scale = 'mist', scale
    v = kit.Mat('mist')
    vp = v.new('ShaderNodeNewGeometry').outputs['Position']
    sp = v.new('ShaderNodeSeparateXYZ')
    v.to(vp, sp.inputs[0])
    lo = v.ramp(sp.outputs[2], floor + low, floor)
    curl = v.ramp(v.noise(vp, size, 9, 0.6, 0.9), 0.42, 0.72)
    v.air(v.math('ADD', base, v.math('ADD', v.math('MULTIPLY', v.math('MULTIPLY', lo, curl), thick), v.math('MULTIPLY', curl, high))), colour, forward)
    air.data.materials.append(v.mat)
    return air


def motes(kit, rng, n, box, colour, power=60.0, size=(0.0013, 0.004), name='ash', stretch=(1, 3)):
    """Ash or embers in the air, some of them alight."""
    e = kit.Mat(name)
    e.stuff((0.02, 0.02, 0.02), 1.0, emit=colour, strength=e.math('MULTIPLY', e.math('POWER', e.new('ShaderNodeObjectInfo').outputs['Random'], 3), power))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(e.mat)
    one.hide_render = True
    (x0, x1), (y0, y1), (z0, z1) = box
    for i in range(n):
        o = bpy.data.objects.new(name, one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = (rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(z0, z1))
        s = size[0] + size[1] * rng.random() ** 4
        o.scale = (s, s * 0.4, s * rng.uniform(*stretch))
        o.rotation_euler = rng.normal(0, 1, 3)


def grid(kit, name, x, y, n, height, mat, finer=1):
    """Ground over x by y (ranges), n by n points, raised by height(points) -> z."""
    gx, gy = np.meshgrid(np.linspace(*x, n), np.linspace(*y, n))
    pts = np.stack([gx, gy, np.zeros_like(gx)], -1).reshape(-1, 3)
    pts[:, 2] = height(pts)
    i = np.arange(n * n).reshape(n, n)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    g = kit.mesh(name, pts, faces, mat)
    if finer:
        kit.finer(g, finer, True)
    return g


def mud(kit, dark=(0.22, 0.18, 0.15), scale=0.9, raise_=0.045, rough=(0.62, 0.10)):
    """Black mud, cracked and wet, as in 奇数诅咒."""
    g = kit.Mat('ground')
    gp = g.at('Object', scale)
    disp = g.mix(0.5, g.scan('mud_cracked_dry_03', 'disp', gp), g.scan('brown_mud_03', 'disp', gp))
    wet = g.ramp(g.noise(g.at(), 2.6, 6), 0.46, 0.60)
    g.stuff(g.mix(1.0, g.scan('brown_mud_03', 'diff', gp), dark, 'MULTIPLY'), g.mix(wet, (rough[0],) * 3, (rough[1],) * 3), bump=disp, depth=0.03, Specular_IOR_Level=0.6)
    g.raised(disp, raise_, 0.5)
    return g.mat


def dead_skin(kit, name='dead', tint=None):
    """Dead skin, dried on the bone, with the mud it came out of."""
    m = kit.Mat(name)
    p = m.at()
    folds, pores = m.noise(p, 30, 9, 0.62, 0.8), m.noise(p, 190, 6, 0.6)
    sinew = m.noise(m.at('Object', (1, 1, 0.16)), 120, 5, 0.6)
    mud_ = m.ramp(m.noise(p, 16, 7, 0.65), 0.44, 0.60)
    skin = m.mix(m.ramp(folds, 0.3, 0.7), (0.050, 0.040, 0.030), tint or (0.27, 0.235, 0.165))
    skin = m.mix(m.ramp(m.noise(p, 9, 4), 0.5, 0.75), skin, (0.060, 0.045, 0.050))
    skin = m.mix(mud_, skin, (0.018, 0.013, 0.010))
    m.stuff(skin, m.mix(mud_, (0.50,) * 3, (0.20,) * 3), Subsurface_Weight=0.12, Subsurface_Scale=0.004)
    m.raised(m.math('ADD', m.math('MULTIPLY', folds, 1.0), m.math('ADD', m.math('MULTIPLY', sinew, 0.8), m.math('ADD', m.math('MULTIPLY', pores, 0.25), m.math('MULTIPLY', mud_, 0.5)))), 0.0034, 1.25)
    return m.mat


DEAD = {
    'macrodetails/caucasian-male-old': 1.0, 'macrodetails/universal-male-old-minmuscle-minweight': 1.0,
    'macrodetails/proportions/male-old-minmuscle-minweight-uncommonproportions': 0.5,
}


def dead_hand(kit, mat, at, turn, tilt, lean, size, curl, seed, side='L'):
    """A forearm and its hand, up out of the ground at `at` (as in 奇数诅咒)."""
    r = np.random.default_rng(seed)
    b = kit.Body(DEAD)
    s = 1 if side == 'L' else -1
    w, i, l = (b.bones[k + '.' + side][1] for k in ('wrist', 'finger2-1', 'finger5-1'))
    across = (l - i) / np.linalg.norm(l - i)
    along = (i + l) / 2 - w
    along /= np.linalg.norm(along)
    palm = np.cross(along, across)
    for f in range(1, 6):
        for k in (1, 2, 3):
            bone = f'finger{f}-{k}.{side}'
            if f == 1:
                b.turn(bone, tuple(np.cross(palm, along) * -0.4 + along * 0.6), s * r.uniform(-6, 16) * curl)
            else:
                b.turn(bone, tuple(across), -s * curl * (8, 34, 26)[k - 1] * r.uniform(0.6, 1.35))
        if f > 1:
            b.turn(f'finger{f}-1.{side}', tuple(palm), s * (f - 3.4) * 7 + r.uniform(-4, 4))
    b.turn('wrist.' + side, tuple(across), s * r.uniform(8, 34))
    posed = b.posed()
    elbow = b.bones['lowerarm01.' + side][1]
    ok = lambda v: ((v - elbow) @ along > 0.035) & (s * v[:, 0] > 0.3)
    o = b.part('hand', ['body'], mat, keep=ok, at=posed)
    co, _ = kit.points(o)
    axes = np.stack([np.cross(along, palm), -palm, along])
    co = (co - elbow) @ axes.T
    kit.put(o, co)
    kit.finer(o, 4)
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(lean, 4, 'Y') @ Matrix.Scale(size, 4) @ Matrix.Translation((0, 0, -0.12))
    return o


# The game's own playing cards.

CARD = (0.063, 0.088)
_prints = {}


def print_(kit, name, rough=0.34):
    if name in _prints:
        return _prints[name]
    c = kit.Mat('print ' + name)
    n = c.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(os.path.join(kit.ASSETS, 'prints', name + '.png'), check_existing=True)
    n.extension = 'EXTEND'
    c.to(c.new('ShaderNodeTexCoord').outputs['UV'], n.inputs[0])
    b = c.stuff(n.outputs[0], rough, bump=c.noise(c.at('UV', (40, 56, 1)), 9, 4), depth=0.0003, Coat_Weight=0.3, Coat_Roughness=0.2)
    c.to(n.outputs[1], b.inputs['Alpha'])
    _prints[name] = c.mat
    return c.mat


def card(kit, face, size=CARD, bend=0.0, cup=0.0, grid_=(14, 20), shape=None, keep=None, back='back', thick=0.0004, name='card'):
    """A card lying in xy, its face up (+z), its top to +y; `shape(u, v, co)` may move its points; `keep(u, v)` which of its faces stay."""
    w, h = size
    u, v = np.meshgrid(np.linspace(0, 1, grid_[0]), np.linspace(0, 1, grid_[1]))
    cx, cy = (u - 0.5) * w, (v - 0.5) * h
    cz = bend * ((cy / h) ** 2) * h + cup * (cx / w) * (cy / h) * h
    co = np.stack([cx, cy, cz], -1).reshape(-1, 3)
    if shape is not None:
        co = shape(u.ravel(), v.ravel(), co)
    i = np.arange(grid_[0] * grid_[1]).reshape(grid_[1], grid_[0])
    f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    uv = np.stack([u, v], -1).reshape(-1, 2)
    if keep is not None:
        mid = uv[f].mean(1)
        f = f[keep(mid[:, 0], mid[:, 1])]
    n = len(co)
    # (Its back, a hair behind: the other way round, its print too.)
    nz = np.array([0, 0, 1.0])
    both = np.concatenate([co, co - nz * thick])
    ff = np.concatenate([f, f[:, ::-1] + n])
    uvb = np.concatenate([uv, np.stack([1 - uv[:, 0], uv[:, 1]], 1)])
    o = kit.mesh(name, both, ff, print_(kit, face), uv=uvb[ff].reshape(-1, 2))
    o.data.materials.append(print_(kit, back))
    at = np.zeros(len(ff), np.int32)
    at[len(f):] = 1
    o.data.polygons.foreach_set('material_index', at)
    return o


# Poly Haven's models.

def model(kit, name):
    """All of a Poly Haven model's things, put in the scene; returns them (meshes only, parented as they come)."""
    path = os.path.join(kit.ASSETS, 'ph', 'model', name, name + '.blend')
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = list(src.objects)
    out = []
    for o in dst.objects:
        if o is None or o.type not in ('MESH', 'EMPTY'):
            continue
        bpy.context.scene.collection.objects.link(o)
        out.append(o)
    folder = os.path.dirname(path)
    for im in bpy.data.images:
        if im.source == 'FILE' and not im.packed_file:
            p = im.filepath.replace('//', '')
            if not os.path.isabs(p) or not os.path.exists(p):
                cand = os.path.join(folder, 'textures', os.path.basename(p))
                if os.path.exists(cand):
                    im.filepath = cand
                    im.reload()
    return out


def holder(objs, name='holder'):
    """An empty that all of these hang from, so they move as one."""
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    for o in objs:
        if o.parent is None:
            o.parent = e
    return e


def bounds(objs):
    bpy.context.view_layer.update()
    pts = []
    for o in objs:
        if o.type == 'MESH':
            m = np.array(o.matrix_world)
            for c in o.bound_box:
                pts.append((m @ np.array([*c, 1]))[:3])
    pts = np.array(pts)
    return pts.min(0), pts.max(0)


# Skin and eyes.

def skin(kit, tone=(0.62, 0.42, 0.34), pale=0.0, name='skin'):
    m = kit.Mat(name)
    p = m.at()
    pores = m.noise(p, 420, 4, 0.5)
    blot = m.noise(p, 22, 5, 0.6)
    veins = m.ramp(m.noise(p, 9, 8, 0.65, 0.9), 0.48, 0.52)
    c = m.mix(m.ramp(blot, 0.35, 0.7), tone, tuple(k * 0.82 for k in tone))
    c = m.mix(pale, c, (0.55, 0.52, 0.52))
    c = m.mix(m.math('MULTIPLY', veins, 0.12 * (0.3 + pale)), c, (0.25, 0.20, 0.32))
    m.stuff(c, m.ramp(blot, 0.3, 0.7, 0.38, 0.55), bump=m.math('ADD', m.math('MULTIPLY', pores, 0.6), blot), depth=0.0006,
            Subsurface_Weight=0.35, Subsurface_Radius=(0.010, 0.004, 0.0025), Subsurface_Scale=0.6, Specular_IOR_Level=0.55, Coat_Weight=0.08, Coat_Roughness=0.35)
    return m.mat


def glow_eye(kit, colour, power=60.0):
    e = kit.Mat('eye')
    facing = e.new('ShaderNodeLayerWeight').outputs['Facing']
    e.stuff((0.02, 0.004, 0.002), 0.15, emit=colour, strength=e.ramp(facing, 0.75, 0.0, power * 0.05, power))
    return e.mat


# A body in a hooded cloak, let fall over it (Blender's cloth) and kept.

def cloaked(kit, key, shapes, pose, radius=1.5, res=190, face_cut=True, hole=(0.075, 0.12), drop=0.03, frames=110, front=0.0, down=0.60, widen=3.0):
    """The body (posed by pose(body)) and its cloak, the cloak cut open over the face; returns (body, cloak points, faces)."""
    b = kit.Body(shapes)
    pose(b)
    posed = b.posed()
    eyes = {k: posed[np.unique(np.concatenate([np.ravel(f) for f in b.faces[k]]))].mean(0) for k in ('helper-l-eye', 'helper-r-eye')}
    mid = (eyes['helper-l-eye'] + eyes['helper-r-eye']) / 2

    def fallen():
        under = b.part('under', ['body'])
        whole = under.modifiers.new('whole', 'REMESH')
        whole.mode, whole.voxel_size = 'VOXEL', 0.012
        kit.applied(under)
        co, no = kit.points(under)
        kit.put(under, co + no * 0.010)
        top = kit.points(under)[0][:, 2].max()
        under.modifiers.new('hit', 'COLLISION')
        under.collision.thickness_outer, under.collision.cloth_friction = 0.012, 25
        k = res
        cx, cy = np.meshgrid(np.linspace(-radius, radius, k), np.linspace(-radius, radius, k))
        round_ = np.hypot(cx, cy) < radius * 0.995
        cv = np.stack([cx + mid[0], cy + mid[1] + 0.02 + front, np.full_like(cx, top + drop) + 0.004 * np.sin(cx * 9) * np.cos(cy * 7)], -1).reshape(-1, 3)
        ci = np.arange(k * k).reshape(k, k)
        cf = np.stack([ci[:-1, :-1], ci[:-1, 1:], ci[1:, 1:], ci[1:, :-1]], -1).reshape(-1, 4)
        cf = cf[round_.ravel()[cf].all(1)]
        used = np.unique(cf)
        new = np.zeros(k * k, int)
        new[used] = np.arange(len(used))
        cloak = kit.mesh('cloak', cv[used], new[cf])
        cl = cloak.modifiers.new('cloth', 'CLOTH')
        cl.settings.quality, cl.settings.mass, cl.settings.air_damping = 12, 0.30, 2.5
        cl.settings.tension_stiffness = cl.settings.compression_stiffness = 22
        cl.settings.shear_stiffness, cl.settings.bending_stiffness = 8, 0.3
        cl.collision_settings.collision_quality, cl.collision_settings.use_self_collision, cl.collision_settings.distance_min, cl.collision_settings.self_distance_min = 6, True, 0.010, 0.006
        cl.point_cache.frame_end = frames
        bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0.0))
        floor = bpy.context.object
        floor.modifiers.new('hit', 'COLLISION')
        sc = bpy.context.scene
        sc.frame_end = frames
        for f in range(1, frames + 1):
            sc.frame_set(f)
        cloak = kit.applied(cloak)
        for o in (under, floor):
            bpy.data.objects.remove(o)
        sc.frame_set(1)
        return cloak
    co, f = kit.kept(key, fallen)
    if face_cut:
        # (Open in front of the face, from the brow down to the chest: a hood.)
        d = co - mid
        out = (d[:, 1] < 0.02) & (np.abs(d[:, 0]) < hole[0] * (1 + np.clip(-d[:, 2], 0, 1) * widen)) & (d[:, 2] < hole[1]) & (d[:, 2] > -down)
        f = f[~out[f].any(1)]
    return b, posed, mid, co, f


def cloth_mat(kit, colour=(0.012, 0.011, 0.012), lit=(0.05, 0.046, 0.042), sheen=0.35, name='cloak'):
    c = kit.Mat(name)
    tear = c.noise(c.at(), 26, 7, 0.6)
    threads = c.scan('rough_linen', 'disp', c.at('Object', 5.0))
    cloth = c.mix(c.ramp(tear, 0.4, 0.65), colour, lit)
    c.stuff(cloth, c.ramp(tear, 0.3, 0.7, 0.45, 0.8), bump=c.mix(0.5, threads, tear), depth=0.006, Sheen_Weight=sheen, Sheen_Roughness=0.4)
    return c.mat


# Iron: chains, a padlock.

def iron(kit, rust=0.6, scale=6.0, name='iron', dark=0.8, bare=(0.10, 0.42), shine=(0.25, 0.5)):
    """Old iron, rust in its hollows, worn bright where it rubs."""
    m = kit.Mat(name)
    p = m.at('Object', scale)
    d = m.scan('rusty_metal_02', 'diff', p)
    rough = m.scan('rusty_metal_02', 'rough', p)
    wear = m.noise(m.at(), 90, 6, 0.6)
    patch = m.ramp(m.noise(m.at(), 14, 6, 0.6), 0.62 - 0.25 * rust, 0.70 - 0.25 * rust)
    bare_ = m.mix(m.ramp(wear, 0.4, 0.7), (bare[0],) * 3, (bare[1], bare[1] * 0.95, bare[1] * 0.9))
    col = m.mix(patch, bare_, m.mix(1.0, d, (dark,) * 3, 'MULTIPLY'))
    m.stuff(col, m.mix(patch, m.ramp(wear, 0.3, 0.7, *shine), rough), m.ramp(patch, 0.0, 1.0, 0.95, 0.05), bump=m.math('ADD', m.math('MULTIPLY', patch, 0.6), m.math('MULTIPLY', wear, 0.4)), depth=0.0015)
    return m.mat


def link_mesh(kit, length, width, wire, mat, ring=28, sides=12):
    """One link: a stadium of wire, its long axis along x."""
    a = width / 2 - wire
    straight = max(0.0, length / 2 - wire - a)
    pts, tans = [], []
    per = 2 * math.pi * a + 4 * straight
    for k in range(ring * 2):
        s = k / (ring * 2) * per
        # Round the stadium: right half-circle, top straight, left half-circle, bottom straight.
        seg = [math.pi * a, 2 * straight, math.pi * a, 2 * straight]
        if s < seg[0]:
            t = s / a - math.pi / 2
            pts.append((straight + a * math.cos(t), a * math.sin(t))), tans.append((-math.sin(t), math.cos(t)))
        elif s < seg[0] + seg[1]:
            u = s - seg[0]
            pts.append((straight - u, a)), tans.append((-1, 0))
        elif s < seg[0] + seg[1] + seg[2]:
            t = (s - seg[0] - seg[1]) / a + math.pi / 2
            pts.append((-straight + a * math.cos(t), a * math.sin(t))), tans.append((-math.sin(t), math.cos(t)))
        else:
            u = s - seg[0] - seg[1] - seg[2]
            pts.append((-straight + u, -a)), tans.append((1, 0))
    n = len(pts)
    verts, faces = [], []
    for (x, y), (tx, ty) in zip(pts, tans):
        nx, ny = ty, -tx
        for j in range(sides):
            b = 2 * math.pi * j / sides
            verts.append((x + nx * wire * math.cos(b), y + ny * wire * math.cos(b), wire * math.sin(b)))
    for i in range(n):
        for j in range(sides):
            faces.append((i * sides + j, i * sides + (j + 1) % sides, ((i + 1) % n) * sides + (j + 1) % sides, ((i + 1) % n) * sides + j))
    o = kit.mesh('link', verts, faces, mat)
    o.hide_render = True
    return o.data


def chain(kit, path, mat, length=0.024, width=0.016, wire=0.0028, up=(0, 0, 1), twist=0.0, seed=0, data=None):
    """Links along a path (points), each turned a quarter to the last."""
    rng = np.random.default_rng(seed)
    data = data or link_mesh(kit, length, width, wire, mat)
    path = np.asarray(path, float)
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    step = length - 2 * wire * 1.15
    out = []
    for i, s in enumerate(np.arange(step / 2, cum[-1], step)):
        k = min(np.searchsorted(cum, s) - 1, len(seg) - 1)
        k = max(k, 0)
        u = (s - cum[k]) / max(seg[k], 1e-9)
        at = path[k] * (1 - u) + path[k + 1] * u
        t = path[k + 1] - path[k]
        t /= np.linalg.norm(t)
        side = np.cross(t, up)
        if np.linalg.norm(side) < 1e-6:
            side = np.cross(t, (1, 0, 0))
        side /= np.linalg.norm(side)
        upv = np.cross(side, t)
        ang = (math.pi / 2) * (i % 2) + twist + rng.normal(0, 0.12)
        s2 = side * math.cos(ang) + upv * math.sin(ang)
        n2 = np.cross(t, s2)
        o = bpy.data.objects.new('link', data)
        bpy.context.scene.collection.objects.link(o)
        o.matrix_world = Matrix(((t[0], s2[0], n2[0], at[0]), (t[1], s2[1], n2[1], at[1]), (t[2], s2[2], n2[2], at[2]), (0, 0, 0, 1)))
        out.append(o)
    return out


def padlock(kit, at, size, mat, glow=None, turn=(0, 0, 0)):
    """A heavy padlock, its face to -y; `glow`: a colour burning in its keyhole."""
    w, d, h = size * 1.0, size * 0.42, size * 0.85
    bpy.ops.mesh.primitive_cube_add(size=1)
    b = bpy.context.object
    b.name = 'padlock'
    b.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True)
    bv = b.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments = size * 0.12, 6
    kit.applied(b)
    kit.finer(b, 2)
    b.data.materials.append(mat)
    parts = [b]
    # The shackle.
    r = w * 0.32
    path = [(-r, 0, h * 0.30), (-r, 0, h * 0.62)] + [(-r * math.cos(t), 0, h * 0.62 + r * math.sin(t)) for t in np.linspace(0.15, math.pi - 0.15, 9)] + [(r, 0, h * 0.62), (r, 0, h * 0.30)]
    parts.append(kit.horn('shackle', path, lambda u: size * 0.085, mat, rings=120, sides=24, ridge=0.0, waves=1))
    # The keyhole.
    k = kit.Mat('keyhole')
    if glow:
        k.stuff((0, 0, 0), 1.0, emit=glow, strength=14.0)
    else:
        k.stuff((0.0, 0.0, 0.0), 1.0)
    n = 40
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    kr = size * 0.085
    hole = [(kr * math.cos(t), -d / 2 - 0.0004, h * 0.02 + kr * math.sin(t)) for t in a] + [(0, -d / 2 - 0.0004, h * 0.02)]
    kit_hole = kit.mesh('keyhole', hole, [(j, (j + 1) % n, n) for j in range(n)], k.mat)
    slot = kit.mesh('keyslot', [(-kr * 0.45, -d / 2 - 0.0004, h * 0.02), (kr * 0.45, -d / 2 - 0.0004, h * 0.02), (kr * 0.8, -d / 2 - 0.0004, -h * 0.24), (-kr * 0.8, -d / 2 - 0.0004, -h * 0.24)], [(3, 2, 1, 0)], k.mat)
    parts += [kit_hole, slot]
    e = holder(parts, 'padlock')
    e.location, e.rotation_euler = at, turn
    if glow:
        lamp = bpy.data.lights.new('keyhole', 'POINT')
        lamp.energy, lamp.color, lamp.shadow_soft_size = 0.04, glow, 0.003
        lo = bpy.data.objects.new('keyhole', lamp)
        bpy.context.scene.collection.objects.link(lo)
        lo.parent = e
        lo.location = (0, -d / 2 - 0.006, h * 0.0)
    return e


def charred(kit, face, ember=(1.0, 0.25, 0.03), reach=0.07, seed=0.0, glow=6.0):
    """A card's print, burnt in from its edges: black, and alight where the burning is."""
    import os as _os
    c = kit.Mat('charred ' + face)
    n = c.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(_os.path.join(kit.ASSETS, 'prints', face + '.png'), check_existing=True)
    n.extension = 'EXTEND'
    uv = c.new('ShaderNodeTexCoord').outputs['UV']
    c.to(uv, n.inputs[0])
    sp = c.new('ShaderNodeSeparateXYZ')
    c.to(uv, sp.inputs[0])
    u, v = sp.outputs[0], sp.outputs[1]
    # (Less from the top and the left, where the card says what it is.)
    edge = c.math('MINIMUM', c.math('MINIMUM', c.math('MULTIPLY', u, 1.8), c.math('SUBTRACT', 1.0, u)), c.math('MINIMUM', c.math('MULTIPLY', v, 1.0), c.math('MULTIPLY', c.math('SUBTRACT', 1.0, v), 2.2)))
    mv = c.new('ShaderNodeMapping')
    c.to(uv, mv.inputs[0])
    mv.inputs['Location'].default_value = (seed, seed * 1.7, 0)
    ragged = c.noise(mv.outputs[0], 7, 8, 0.6, 0.3)
    front = c.math('ADD', edge, c.math('MULTIPLY', c.math('SUBTRACT', ragged, 0.5), reach * 2.6))
    gone = c.ramp(front, reach * 0.35, reach * 0.38)
    char = c.ramp(front, reach * 0.4, reach * 1.5)
    burn = c.math('MULTIPLY', c.ramp(front, reach * 0.36, reach * 0.42), c.ramp(front, reach * 0.55, reach * 0.42))
    col = c.mix(char, (0.008, 0.006, 0.005), n.outputs[0])
    col = c.mix(c.math('MULTIPLY', c.ramp(front, reach * 1.0, reach * 1.8, 1.0, 0.0), 0.5), col, (0.20, 0.12, 0.06), 'MULTIPLY')
    flick = c.ramp(c.noise(mv.outputs[0], 23, 4, 0.6), 0.35, 0.7, 0.05, 1.0)
    b = c.stuff(col, c.mix(char, (0.9,) * 3, (0.34,) * 3), bump=c.noise(c.at('UV', (40, 56, 1)), 9, 4), depth=0.0003, emit=ember, strength=c.math('MULTIPLY', c.math('MULTIPLY', burn, flick), glow))
    c.to(c.math('MULTIPLY', gone, n.outputs[1]), b.inputs['Alpha'])
    return c.mat


# The hooded man of 致命狙击 and 防爆装甲: the same body, the same cloak.

MAN = {
    'macrodetails/caucasian-male-young': 0.7, 'macrodetails/caucasian-male-old': 0.3,
    'macrodetails/universal-male-young-averagemuscle-averageweight': 1.0,
    'head/head-rectangular': 0.4, 'chin/chin-prominent-incr': 0.4, 'cheek/l-cheek-bones-incr': 0.5, 'cheek/r-cheek-bones-incr': 0.5,
    'eyebrows/eyebrows-trans-down': 0.5, 'expression/units/caucasian/eyebrows-left-down': 0.4, 'expression/units/caucasian/eyebrows-right-down': 0.4,
}


def hooded_man(kit, eyes_glow=None, skin_tone=(0.55, 0.40, 0.33), name='man'):
    """The hooded man: his face and his clothes under the cloak, and the cloak; returns (body, posed, mid, cloak)."""
    def pose(b):
        for side, s in (('L', 1), ('R', -1)):
            b.turn('upperarm01.' + side, (0, 1, 0), 30 * s)
        b.turn('neck01', (1, 0, 0), 6)
        b.turn('head', (1, 0, 0), 4)
    b, posed, mid, co, f = cloaked(kit, 'hooded-man-1', MAN, pose, radius=1.3, res=140, hole=(0.07, 0.06), front=0.03)
    cloak = kit.mesh('cloak', co, f)
    kit.finer(cloak, 1)
    cm = kit.Mat('cloak')
    tear = cm.noise(cm.at(), 26, 7, 0.6)
    threads = cm.scan('rough_linen', 'disp', cm.at('Object', 5.0))
    high = cm.new('ShaderNodeSeparateXYZ')
    cm.to(cm.new('ShaderNodeNewGeometry').outputs['Position'], high.inputs[0])
    bc = cm.stuff(cm.mix(cm.ramp(tear, 0.4, 0.65), (0.010, 0.010, 0.011), (0.034, 0.032, 0.030)), cm.ramp(tear, 0.3, 0.7, 0.5, 0.8), bump=cm.mix(0.5, threads, tear), depth=0.006, Sheen_Weight=0.35, Sheen_Roughness=0.4)
    rot = cm.math('ADD', cm.noise(cm.at('Object', (1, 1, 0.22)), 17, 7, 0.62), cm.math('MULTIPLY', cm.ramp(high.outputs[2], 0.40, 0.0), 0.30))
    cm.to(cm.ramp(rot, 0.74, 0.725), bc.inputs['Alpha'])
    cloak.data.materials.append(cm.mat)
    th = cloak.modifiers.new('thick', 'SOLIDIFY')
    th.thickness = 0.004
    face = b.part(name + ' face', ['body'], skin(kit, skin_tone, pale=0.2), keep=lambda v: v[:, 2] > mid[2] - 0.16, at=posed)
    kit.finer(face, 2)
    under = b.part(name + ' clothes', ['body'], cloth_mat(kit, (0.012, 0.012, 0.013), (0.04, 0.04, 0.042)), keep=lambda v: v[:, 2] <= mid[2] - 0.16, at=posed)
    kit.finer(under, 1)
    for k in ('helper-l-eye', 'helper-r-eye'):
        if eyes_glow:
            m = glow_eye(kit, eyes_glow, 40.0)
        else:
            m = kit.Mat('eye')
            m.stuff((0.03, 0.025, 0.02), 0.05, Coat_Weight=1.0, Coat_Roughness=0.02)
            m = m.mat
        e = b.part(k, [k], m, at=posed)
        kit.finer(e, 2)
    return b, posed, mid, cloak


def unseen_lamps():
    """Small lamps are light, not things: the camera does not see their bulbs (reflections still do)."""
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and o.data.type in ('POINT', 'SPOT'):
            o.visible_camera = False
