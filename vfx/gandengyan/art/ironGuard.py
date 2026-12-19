"""铁壁守卫: a castle's gate at night, nobody at it: a great kite shield left leaning on the wall, a spear beside it, a torch
burning on the wall over them."""
import math

import numpy as np

LOOK = dict(exposure=0.0, bloom=0.06, saturation=0.95, vignette=0.55, look='AgX - High Contrast')
FIRE = (1.0, 0.45, 0.14)

SHAPES = {
    'macrodetails/caucasian-male-young': 1.0, 'macrodetails/universal-male-young-maxmuscle-maxweight': 0.6,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.4,
    'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.8,
}


def steel(kit, name='steel', tone=0.58, dirt=0.5, polish=0.24):
    """Plate as it is kept: bright, hammered, scratched by use, a little rust and grime where it is not rubbed."""
    m = kit.Mat(name)
    p = m.at()
    scratch = m.noise(m.at('Object', (1, 18, 1)), 90, 6, 0.7)
    hammer = m.ramp(m.crack(m.at('Object', 1.0), 38, 1.0), 0.0, 0.18, -1.0, 0.0)
    grime = m.ramp(m.noise(p, 6, 8, 0.65), 0.52, 0.78)
    rust = m.ramp(m.noise(p, 18, 8, 0.7), 0.70, 0.80)
    col = m.mix(m.math('MULTIPLY', grime, dirt), (tone, tone * 0.985, tone * 0.97), (0.10, 0.09, 0.08))
    col = m.mix(m.math('MULTIPLY', rust, dirt), col, (0.22, 0.09, 0.035))
    rough = m.ramp(m.math('ADD', m.math('ADD', m.math('MULTIPLY', scratch, 0.45), m.math('MULTIPLY', grime, 0.6)), m.math('MULTIPLY', rust, 0.8)), 0.2, 1.4, polish, 0.75)
    m.stuff(col, rough, m.math('SUBTRACT', 1.0, m.math('MULTIPLY', rust, 0.8)),
            m.math('ADD', m.math('MULTIPLY', scratch, 0.10), m.math('MULTIPLY', hammer, 0.12)), 0.0008)
    return m.mat


def cap(name, at, up, r, lat_min, mat, squash=1.0, kit=None, lm=None, thick=0.005):
    """A shell of a sphere (a pauldron's plate), open below lat_min, its crown along `up`."""
    from mathutils import Vector
    rows, cols = 24, 64
    co = []
    for i in range(rows):
        la = math.radians(90 - (90 - lat_min) * i / (rows - 1))
        for j in range(cols):
            a = 2 * math.pi * j / cols
            co.append([math.cos(la) * math.cos(a) * r, math.cos(la) * math.sin(a) * r, math.sin(la) * r * squash])
    co = np.array(co)
    f = [[i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j] for i in range(rows - 1) for j in range(cols)]
    rot = np.array(Vector((0, 0, 1)).rotation_difference(Vector(up)).to_matrix())
    o = kit.mesh(name, co @ rot.T + at, f, mat)
    t = o.modifiers.new('thick', 'SOLIDIFY')
    t.thickness, t.offset = thick, -1
    bv = o.modifiers.new('round', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.0015, 3, 'ANGLE'
    kit.finer(o, 1)
    return o


# The armet, in the head's own frame (x his left, -y forward, z up), metres from the skull's middle.
A_X, A_Y, A_UP, A_DOWN = 0.118, 0.136, 0.150, 0.170
SLIT = (2.0, 7.5)
HEAD_TURN = 6


def helm_surface(d):
    """Where the helm's outside is, out along unit directions d."""
    d = np.asarray(d, float)
    cz = np.where(d[..., 2] > 0, A_UP, A_DOWN)
    r = 1 / np.sqrt((d[..., 0] / A_X) ** 2 + (d[..., 1] / A_Y) ** 2 + (d[..., 2] / cz) ** 2)
    P = d * r[..., None]
    el = np.degrees(np.arcsin(np.clip(d[..., 2], -1, 1)))
    th = np.degrees(np.arctan2(d[..., 0], -d[..., 1]))
    # The visor: in front, below the sight, standing proud of the skull and drawn out to a beak.
    vis = (el < SLIT[0]) & (np.abs(th) < 98)
    prow = 0.052 * np.exp(-((el + 14) / 26) ** 2) * np.clip(1 - np.abs(P[..., 0]) / 0.105, 0, 1) ** 1.25
    P = P + vis[..., None] * (d * 0.0055 + np.stack([np.zeros_like(prow), -prow, np.zeros_like(prow)], -1))
    # The comb, front to back over the crown.
    comb = 0.017 * np.exp(-(P[..., 0] / 0.0055) ** 2) * np.clip((P[..., 2] - 0.035) / 0.05, 0, 1)
    P = P + d * comb[..., None]
    # The bevor's foot flares out over the gorget.
    flare = np.clip((-el - 34) / 20, 0, 1) ** 2 * 0.012
    P = P + np.stack([d[..., 0], d[..., 1], np.zeros_like(flare)], -1) * flare[..., None]
    return P, el, th


def lower_edge(th):
    return -50 - 9 * np.cos(np.radians(th))


def helm_dir(th, el):
    th, el = np.radians(th), np.radians(el)
    return np.stack([np.cos(el) * np.sin(th), -np.cos(el) * np.cos(th), np.sin(el)], -1)


def build(bpy, kit):
    import lib_minions as lm
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(21)
    kit.world(0.12, hdri='approaching_storm', turn=2.2)

    st = steel(kit)
    dark = steel(kit, 'blackened', 0.08, 0.6, 0.4)

    # The shield: Poly Haven's kite shield, left leaning on the wall by the gate, its face to the front.
    parts = [o for o in lm.ph_model('kite_shield') if o.type == 'MESH']
    for o in parts:
        print('shield part', o.name, tuple(o.dimensions), [m_.name for m_ in o.data.materials])
        for m_ in o.data.materials:
            for n_ in m_.node_tree.nodes:
                if n_.type == 'TEX_IMAGE' and n_.image and '_ao' in n_.image.name.lower():
                    for l_ in list(n_.outputs[0].links):
                        m_.node_tree.links.remove(l_)
            # (Its paint older and duller than Poly Haven's: darker, the gloss gone.)
            bsdf = next(n_ for n_ in m_.node_tree.nodes if n_.type == 'BSDF_PRINCIPLED')
            for sock, k in (('Base Color', 0.5), ('Roughness', 1.15)):
                src = bsdf.inputs[sock].links[0].from_socket if bsdf.inputs[sock].links else None
                if src is None:
                    continue
                mul = m_.node_tree.nodes.new('ShaderNodeMath' if sock == 'Roughness' else 'ShaderNodeMix')
                if sock == 'Roughness':
                    mul.operation = 'MULTIPLY'
                    m_.node_tree.links.new(src, mul.inputs[0])
                    mul.inputs[1].default_value = k
                    m_.node_tree.links.new(mul.outputs[0], bsdf.inputs[sock])
                else:
                    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
                    mul.inputs[0].default_value = 1.0
                    m_.node_tree.links.new(src, mul.inputs[6])
                    mul.inputs[7].default_value = (k, k * 0.97, k * 0.93, 1)
                    m_.node_tree.links.new(mul.outputs[2], bsdf.inputs[sock])
    bpy.context.view_layer.update()
    allv = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in parts])
    lo3, hi3 = allv.min(0), allv.max(0)
    print('shield bounds', lo3, hi3)
    sh_rig = bpy.data.objects.new('shield', None)
    bpy.context.scene.collection.objects.link(sh_rig)
    for o in parts:
        o.parent = sh_rig
        o.matrix_parent_inverse = Matrix.Translation(-Vector(((lo3[0] + hi3[0]) / 2, hi3[1], lo3[2] + (hi3[2] - lo3[2]) * 0.76)))
    h_ = hi3[2] - lo3[2]
    lean = 0.22
    yb = 2.93 - math.sin(lean) * h_
    sh_rig.matrix_world = Matrix.Translation((0.0, yb + math.sin(lean) * h_ * 0.76, math.cos(lean) * h_ * 0.76)) @ Matrix.Rotation(-lean, 4, 'X') @ Matrix.Rotation(math.radians(-8), 4, 'Z')

    # The spear, leaning on the wall beside it.
    up_ = np.array([0.08, 0.38, 1.0])
    up_ /= np.linalg.norm(up_)
    foot = np.array([0.62, 2.95 - up_[1] / up_[2] * 2.1, 0.0])
    shaft = kit.Mat('ash')
    sp = shaft.at('Object', (0.2, 0.2, 4.0))
    shaft.stuff(shaft.mix(shaft.ramp(shaft.noise(sp, 9, 8, 0.6, 0.4), 0.3, 0.7), (0.05, 0.03, 0.015), (0.11, 0.065, 0.032)), 0.75,
                bump=shaft.noise(sp, 40, 6), depth=0.0006, Specular_IOR_Level=0.3)
    L_ = 1.72
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.016, depth=L_)
    o = bpy.context.object
    o.name = 'spear shaft'
    o.data.materials.append(shaft.mat)
    rot = Vector((0, 0, 1)).rotation_difference(Vector(up_)).to_matrix().to_4x4()
    o.matrix_world = Matrix.Translation(Vector(foot + up_ * L_ / 2)) @ rot
    bpy.ops.object.shade_smooth()
    tip0 = foot + up_ * L_
    # (A leaf of steel: lens-shaped across, a ridge down each face; a socket.)
    n_, m_ = 48, 24
    v_, f_ = [], []
    for i in range(n_):
        u = i / (n_ - 1)
        half = 0.034 * math.sin(math.pi * min(1, u * 1.4) ** 0.8) * (1 - u) ** 0.35 + 0.0005
        for j in range(m_):
            a = 2 * math.pi * j / m_
            x = math.cos(a) * half
            y = math.sin(a) * (0.007 * (1 - abs(math.cos(a)) ** 0.6) + 0.0015) * (1 - u * 0.6)
            v_.append((x, y, 0.07 + u * 0.30))
    for i in range(n_ - 1):
        for j in range(m_):
            f_.append((i * m_ + j, i * m_ + (j + 1) % m_, (i + 1) * m_ + (j + 1) % m_, (i + 1) * m_ + j))
    head_ = kit.mesh('spear head', v_, f_, st)
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.019, radius2=0.012, depth=0.09, location=(0, 0, 0.045))
    sock = bpy.context.object
    sock.data.materials.append(st)
    bpy.ops.object.shade_smooth()
    for q in (head_, sock):
        q.matrix_world = Matrix.Translation(Vector(tip0)) @ rot @ Matrix.Rotation(math.radians(30), 4, 'Z') @ q.matrix_world

    # The gate: a castle's wall, a torch burning on it, a stone floor; rain-cold sky light over all.
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 3.0, 2.0))
    wall = bpy.context.object
    wall.scale, wall.rotation_euler = (9, 5, 1), (math.radians(90), 0, 0)
    wall.data.materials.append(kit.scanned('wall', 'rock_wall_08', 0.45, dark=0.24, depth=0.03, rough=1.0))
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 1, 0))
    g = bpy.context.object
    g.data.materials.append(kit.scanned('floor', 'monastery_stone_floor', 0.8, dark=0.5, depth=0.02, rough=0.9))
    torch = np.array([-1.45, 2.85, 1.95])
    lm.flame('torch', torch, (0.2, 0.2, 0.5), (1.0, 0.25, 0.03), (1.0, 0.7, 0.3), strength=60, density=2.0, scale=8)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.025, depth=0.32, location=tuple(torch - [0, 0, 0.15]))
    bpy.context.object.data.materials.append(dark)
    kit.lamp(tuple(torch + [0, -0.1, 0.18]), None, 220, 0.12, FIRE, 'POINT', name='torch light')
    lm.haze('air', (0, 0.6, 1.6), (7, 3.0, 3.6), 0.012, (0.6, 0.62, 0.66), scale=1.4, base=0.004)
    lm.motes('ember', 40, torch + [-0.4, -0.5, 0.2], torch + [0.6, 0.2, 1.4], (0.0008, 0.002), emit=(1, 0.35, 0.06), strength=40, seed=5, stretch=3)
    kit.lamp((-2.6, -2.4, 3.4), (0, 2.5, 0.8), 160, 3.0, (0.82, 0.88, 1.0), name='key', in_air=False)
    kit.lamp((2.4, -1.6, 2.2), (0, 2.5, 0.8), 15, 1.6, (0.75, 0.82, 1.0), name='fill', in_air=False)
    kit.lamp((1.4, 1.2, 2.9), (0, 0, 1.6), 420, 0.6, (0.85, 0.9, 1.0), name='rim', in_air=False)
    kit.lamp((-1.3, 1.0, 2.4), (0, 0, 1.6), 140, 0.4, FIRE, name='rim fire', in_air=False)
    kit.camera((0.75, 0.15, 0.95), (-0.45, 2.8, 1.05), lens=30, fstop=3.2, focus=(0.0, 2.6, 0.75))
