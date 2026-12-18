"""Something going off on the table (a bomb, a blast, a rock out of the sky): a ball of fire bursts up out of a point, rolls over into
black smoke and is gone; sparks fly out of it in arcs, dust runs out along the baize, and where it was the baize is left glowing, and cools.

1 unit is 100 mm on the table; it goes off at 0, at picture 0. The fire, the smoke and the dust are worked out where they are seen, from
noise in noise carried along as such a ball goes; the sparks go their own way, step by step, as the dust's sand does (dust.py). Filmed as a curse is (curse.py): two layers, by the lamp and by its own light.
"""
import math, os

try:
    import numpy as np
except ImportError:
    np = None

from ice import Nodes, mesh_of

VIEWS = {'tall': 69.0, 'low': 48.0}
TILE = (640, 704)
AIM = (0, 0, 0.9)
FAR = 26.0
SPAN = 5.2
FRAMES = 132
LAYERS = (('under', 'under', 1.0), ('under cover', 'under', 'a'), ('under glow', 'under fire', 4.0),
          ('over', 'over', 1.0), ('over cover', 'over', 'a'), ('over glow', 'over fire', 4.0))
ACROSS = 3
BOX = (5.6, 5.6, 4.2)
SPARKS = 260
G = 16.0


def build(bpy, work):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, BOX[2] / 2 - 0.002))
    air = bpy.context.object
    air.name, air.scale = 'air', BOX
    bpy.ops.mesh.primitive_plane_add(size=3.6, location=(0, 0, 0.001))
    bpy.context.object.name = 'burnt'


def sparks():
    """Each one's way, 120 steps a second: thrown, slowed by the air, falling, bouncing."""
    rng = np.random.default_rng(11)
    n = SPARKS
    a, up = rng.uniform(0, 2 * np.pi, n), np.radians(np.clip(np.abs(rng.normal(38, 24, n)), 4, 88))
    size = 0.0035 + 0.009 * rng.random(n) ** 4
    v = np.stack([np.cos(a) * np.cos(up), np.sin(a) * np.cos(up), np.sin(up)], 1) * (3 + 13 * rng.random(n) ** 1.6)[:, None]
    p = v * 0.015 + np.array([0, 0, 0.12])
    drag, life, late = rng.uniform(1.2, 3.2, n), 0.18 + 1.0 * rng.random(n) ** 2, np.abs(rng.normal(0, 0.025, n))
    step, out, big, go = 1 / 480, [], [], []
    for k in range(FRAMES * 8 + 9):
        t = k * step
        if k % 4 == 0:
            out.append(p.copy())
            go.append(v.copy())
            big.append(size * np.clip(1 - ((t - late) / life) ** 3, 0, 1) * (t >= late))
        on = t >= late
        v[on] += (-v[on] * drag[on, None] + np.array([0, 0, -G])) * step
        # (Fluttering as they slow.)
        v[on] += rng.normal(0, 0.10, (on.sum(), 3))
        p[on] += v[on] * step
        hit = p[:, 2] < size
        p[hit, 2] = size[hit]
        v[hit & (v[:, 2] < 0), 2] *= -0.35
        v[hit, :2] *= 0.985
    return np.array(out), np.array(big), np.array(go)


def sim(bpy, work):
    import struct
    for o in [o for o in bpy.data.objects if o.name.startswith('sparks')]:
        bpy.data.objects.remove(o)
    way, big, go = sparks()
    n = way.shape[1]
    rng = np.random.default_rng(2)
    own = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)])[None] * rng.uniform(0.6, 1.3, (n, 6, 3))
    path = os.path.join(work, 'sparks.pc2')

    def at(k):
        # (Drawn out along their way as far as they go in a picture and a half.)
        fast = np.linalg.norm(go[k], axis=1, keepdims=True) + 1e-9
        along = np.einsum('nij,nj->ni', own, go[k] / fast)[..., None] * (go[k] * 0.0125)[:, None] * np.minimum(big[k] / 0.003, 1)[:, None, None]
        return (own * big[k][:, None, None] + along + way[k][:, None]).reshape(-1, 3)
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, n * 6, 0.0, 0.5, len(way)))
        for k in range(len(way)):
            f.write(at(k).astype('<f4').tobytes())
    tri = np.array(((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)))
    o = mesh_of(bpy, 'sparks', at(0), (tri[None] + np.arange(n)[:, None, None] * 6).reshape(-1, 3), False)
    c = o.modifiers.new('way', 'MESH_CACHE')
    c.cache_format, c.filepath, c.frame_start, c.frame_scale, c.interpolation = 'PC2', path, 0, 2, 'LINEAR'
    c.forward_axis, c.up_axis = 'POS_Y', 'POS_Z'


def dress(bpy, film, of):
    from mathutils import Vector
    s = bpy.context.scene
    is_fire, is_under = of.endswith('fire'), of.startswith('under')
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    s.cycles.max_bounces, s.cycles.volume_bounces, s.cycles.transparent_max_bounces = 4, 1, 16
    s.cycles.volume_step_rate, s.cycles.volume_max_steps = 0.35, 512
    air, burnt, bits = (bpy.data.objects[k] for k in ('air', 'burnt', 'sparks'))
    air.visible_camera = bits.visible_camera = not is_under
    burnt.visible_camera = is_under

    def new(name, o):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.clear()
        o.data.materials.clear()
        o.data.materials.append(mat)
        n = Nodes(mat.node_tree, 'shader')
        return n, n.new('ShaderNodeOutputMaterial')

    def picture(n):
        v = n.new('ShaderNodeValue')
        for f in (0, FRAMES):
            v.outputs[0].default_value = f
            v.outputs[0].keyframe_insert('default_value', frame=f)
        a = n.t.animation_data.action
        for c in a.layers[0].strips[0].channelbags[0].fcurves if hasattr(a, 'layers') and a.layers else a.fcurves:
            for k in c.keyframe_points:
                k.interpolation = 'LINEAR'
        return v.outputs[0]

    # Where it was: scorched in rays, glowing, going cold from its edges in, and gone.
    n, out = new('burnt', burnt)
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    f = picture(n)

    def noise(scale, detail=4.0, w=None, rough=0.6, of_=None):
        x = n.new('ShaderNodeTexNoise', noise_dimensions='4D' if w is not None else '3D')
        n.put(of_ or at, x.inputs['Vector'])
        x.inputs['Scale'].default_value, x.inputs['Detail'].default_value, x.inputs['Roughness'].default_value = scale, detail, rough
        if w is not None:
            n.put(w, x.inputs['W'])
        return x.outputs[0]
    r = n.vec('LENGTH', at)
    ray = n.vec('NORMALIZE', at)
    rays = noise(5.5, 5, of_=ray)
    ragged = noise(11, 7, rough=0.7)
    edge = n.maths('ADD', 0.32, n.maths('ADD', n.maths('MULTIPLY', n.maths('SUBTRACT', rays, 0.4), 0.45), n.maths('MULTIPLY', n.maths('SUBTRACT', ragged, 0.5), 0.45)))
    inside = n.maths('SUBTRACT', edge, r)
    ebb = n.maths('MULTIPLY', n.ramp(f, 62, FRAMES - 6), 1.5)
    crust = n.maths('MULTIPLY', n.ramp(n.maths('SUBTRACT', inside, ebb), 0.0, 0.14), n.ramp(f, 0, 5))
    cracks = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    n.put(at, cracks.inputs['Vector'])
    cracks.inputs['Scale'].default_value = 15
    crack = n.ramp(cracks.outputs[0], 0.12, 0.0)
    patches = noise(5, 3)
    cool = n.maths('SUBTRACT', 1.0, n.ramp(f, n.maths('MULTIPLY', patches, 40), n.maths('ADD', 40, n.maths('MULTIPLY', patches, 90))))
    heat = n.maths('MULTIPLY', n.maths('MULTIPLY', n.maths('ADD', 0.25, crack), n.maths('POWER', n.ramp(noise(7, 8, n.maths('MULTIPLY', f, 0.02), 0.72), 0.46, 0.72), 1.6)), n.ramp(inside, 0.02, 0.4))
    heat = n.maths('MULTIPLY', n.maths('MULTIPLY', heat, cool), n.maths('ADD', 1.0, n.maths('MULTIPLY', n.ramp(f, 22, 0), 3.0)))
    body, clear, mix = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader')
    body.inputs['Base Color'].default_value, body.inputs['Roughness'].default_value = (0.02, 0.018, 0.016, 1), 0.9
    bump = n.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.04
    n.put(ragged, bump.inputs['Height']), n.put(bump.outputs[0], body.inputs['Normal'])
    if is_fire:
        body.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        n.put(n.maths('MULTIPLY', heat, 1.7), body.inputs['Emission Strength'])
    n.put(n.maths('MULTIPLY', crust, 0.92), mix.inputs[0])
    n.t.links.new(clear.outputs[0], mix.inputs[1]), n.t.links.new(body.outputs[0], mix.inputs[2]), n.t.links.new(mix.outputs[0], out.inputs[0])

    # The ball of fire: lobes in lobes, growing out of one another, going out fast and then slower and slower, and up; dark
    # with soot where it is cold, outermost first, the fire seen in between; then it thins, from its edges and through holes.
    n, out = new('air', air)
    f = picture(n)
    t = n.maths('DIVIDE', n.maths('ADD', f, 1.0), 60.0)
    falls = lambda rate: n.maths('POWER', math.e, n.maths('MULTIPLY', t, -rate))
    at = n.new('ShaderNodeNewGeometry').outputs['Position']
    local = n.new('ShaderNodeSeparateXYZ')
    n.put(at, local.inputs[0])
    x, y, z = local.outputs
    big = n.maths('ADD', 0.10, n.maths('ADD', n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(11.0)), 1.22), n.maths('MULTIPLY', t, 0.36)))
    high = n.maths('ADD', 0.12, n.maths('ADD', n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(9.0)), 0.45), n.maths('MULTIPLY', t, 0.36)))
    own = n.new('ShaderNodeCombineXYZ')
    n.put(n.maths('DIVIDE', x, big), own.inputs[0]), n.put(n.maths('DIVIDE', y, big), own.inputs[1]), n.put(n.maths('DIVIDE', n.maths('SUBTRACT', z, high), n.maths('MULTIPLY', big, 0.92)), own.inputs[2])
    q = own.outputs[0]
    far = n.vec('LENGTH', q)
    # (It rolls: up through its middle, down its outside.)
    part = n.new('ShaderNodeSeparateXYZ')
    n.put(q, part.inputs[0])
    turn = n.new('ShaderNodeCombineXYZ')
    n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(2.2)), 1.5), n.maths('SUBTRACT', n.maths('MULTIPLY', far, 1.5), 1.0)), turn.inputs[2])
    rolled = n.vec('ADD', q, turn.outputs[0])
    slow = n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(3.0)), 0.9)

    def billows(scale, w, detail, kind='RIDGED_MULTIFRACTAL'):
        v = n.new('ShaderNodeTexNoise', noise_dimensions='4D', noise_type=kind)
        n.put(rolled, v.inputs['Vector']), n.put(w, v.inputs['W'])
        v.inputs['Scale'].default_value, v.inputs['Detail'].default_value, v.inputs['Roughness'].default_value, v.inputs['Lacunarity'].default_value = scale, detail, 0.5, 2.1
        if kind == 'RIDGED_MULTIFRACTAL':
            v.inputs['Offset'].default_value, v.inputs['Gain'].default_value = 1.0, 1.6
        return v.outputs[0]
    # (A ridge is where two lobes meet.)
    crease = billows(1.35, slow, 4.0)
    fine = billows(3.9, n.maths('ADD', n.maths('MULTIPLY', slow, 1.6), 7.0), 3.0)
    torn = billows(2.1, n.maths('ADD', slow, 3.0), 7.0, 'FBM')
    lobes = n.maths('SUBTRACT', 1.0, n.maths('ADD', n.maths('MULTIPLY', crease, 0.42), n.maths('MULTIPLY', fine, 0.16)))
    deep = n.maths('ADD', n.maths('SUBTRACT', 0.86, far), n.maths('MULTIPLY', n.maths('SUBTRACT', lobes, 0.45), 0.62))
    worn = n.maths('MULTIPLY', n.maths('POWER', n.ramp(f, 20, FRAMES + 4), 0.8), 1.45)
    deep = n.maths('SUBTRACT', deep, n.maths('MULTIPLY', worn, n.maths('ADD', 0.25, n.maths('MULTIPLY', torn, 1.15))))
    soot = n.maths('MULTIPLY', n.ramp(deep, 0.0, n.maths('ADD', 0.05, n.maths('MULTIPLY', worn, 0.35))), n.maths('ADD', 2.0, n.maths('MULTIPLY', 30.0, falls(2.0))))
    # What it blows out along the table: a ring of dust, low, rolling.
    flat = n.maths('SQRT', n.maths('ADD', n.maths('MULTIPLY', x, x), n.maths('MULTIPLY', y, y)))
    ring = n.maths('ADD', 0.3, n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(5.0)), 1.75))
    wide = n.maths('ADD', 0.10, n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(3.0)), 0.42))
    off = n.maths('DIVIDE', n.maths('SUBTRACT', flat, ring), wide)
    tall = n.maths('DIVIDE', z, n.maths('MULTIPLY', wide, 0.75))
    puffs = n.new('ShaderNodeTexNoise', noise_dimensions='4D')
    out_ = n.new('ShaderNodeVectorMath', operation='SCALE')
    n.put(at, out_.inputs[0]), n.put(n.maths('DIVIDE', 1.0, ring), out_.inputs['Scale'])
    n.put(out_.outputs[0], puffs.inputs['Vector']), n.put(slow, puffs.inputs['W'])
    puffs.inputs['Scale'].default_value, puffs.inputs['Detail'].default_value, puffs.inputs['Roughness'].default_value = 3.6, 7.0, 0.6
    skirt = n.maths('SUBTRACT', 1.0, n.maths('ADD', n.maths('MULTIPLY', off, off), n.maths('MULTIPLY', tall, tall)))
    skirt = n.maths('ADD', skirt, n.maths('MULTIPLY', n.maths('SUBTRACT', puffs.outputs[0], 0.62), 4.5))
    dust = n.maths('MULTIPLY', n.maths('MULTIPLY', n.ramp(skirt, 0.0, 0.9), n.ramp(tall, 1.6, 0.4)), n.maths('MULTIPLY', n.ramp(f, 0, 4), n.maths('MULTIPLY', n.maths('POWER', n.ramp(f, 70, 4), 1.5), 5.0)))
    inside = n.maths('MULTIPLY', n.ramp(flat, 2.75, 2.2), n.ramp(z, BOX[2] - 0.05, BOX[2] - 0.8))
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density Attribute'].default_value = ''
    vol.inputs['Color'].default_value = (0.12, 0.108, 0.10, 1)
    vol.inputs['Anisotropy'].default_value = 0.2
    last = n.ramp(f, FRAMES - 2, FRAMES - 26)
    n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', n.maths('ADD', soot, dust), inside), last), vol.inputs['Density'])
    if is_fire:
        # (As hot as it is deep, and in the creases; the cold comes in from outside.)
        cold = n.maths('SUBTRACT', n.maths('MULTIPLY', n.maths('SUBTRACT', 1.0, falls(2.3)), 1.45), 0.52)
        heat = n.maths('SUBTRACT', n.maths('ADD', n.maths('MULTIPLY', deep, 0.85), n.maths('ADD', n.maths('MULTIPLY', crease, 0.22), n.maths('MULTIPLY', torn, 0.35))), cold)
        glow = n.maths('POWER', n.ramp(heat, 0.02, 1.0), 2.2)
        n.put(n.maths('MULTIPLY', n.maths('MULTIPLY', glow, n.ramp(deep, 0.0, 0.05)), n.maths('MULTIPLY', inside, n.maths('ADD', 42.0, n.maths('MULTIPLY', falls(9.0), 190.0)))), vol.inputs['Emission Strength'])
        vol.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    n.t.links.new(vol.outputs[0], out.inputs['Volume'])

    n, out = new('sparks', bits)
    e = n.new('ShaderNodeEmission')
    e.inputs[1].default_value = 10.0 if is_fire else 0.0
    n.t.links.new(e.outputs[0], out.inputs[0])

    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.9, 0.95, 1, 1), 0.0 if is_fire else 0.25
    if not is_fire:
        l = bpy.data.lights.new('lamp', 'AREA')
        l.size, l.energy, l.color = 1.6, 2800, (1.0, 0.95, 0.88)
        o = bpy.data.objects.new('lamp', l)
        o.location = (-3.5, 5.0, 6.5)
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
