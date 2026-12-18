"""怨灵: a dead man come back as cold air, the chains he died in still on him, his eyes burning."""
import math

import numpy as np

LOOK = dict(exposure=0.1, bloom=0.08, saturation=0.95, vignette=0.6, look='AgX - High Contrast')
COLD = (0.42, 0.72, 1.0)

SHAPES = {
    'macrodetails/caucasian-male-old': 1.0, 'macrodetails/universal-male-old-minmuscle-minweight': 1.0,
    'macrodetails/proportions/male-old-minmuscle-minweight-uncommonproportions': 0.6,
    'cheek/l-cheek-volume-decr': 1.0, 'cheek/r-cheek-volume-decr': 1.0, 'cheek/l-cheek-bones-incr': 0.8, 'cheek/r-cheek-bones-incr': 0.8,
    'cheek/l-cheek-inner-decr': 1.0, 'cheek/r-cheek-inner-decr': 1.0,
    'expression/units/caucasian/mouth-open': 0.85, 'expression/units/caucasian/eyebrows-left-inner-up': 0.7, 'expression/units/caucasian/eyebrows-right-inner-up': 0.7,
    'expression/units/caucasian/mouth-depression': 0.5, 'expression/units/caucasian/neck-platysma': 0.8,
}


def build(bpy, kit):
    import lib_minions as lm
    rng = np.random.default_rng(3)
    kit.world(0.02, (0.30, 0.42, 0.62))

    b = kit.Body(SHAPES)
    print('L arm at', b.bones['upperarm01.L'][1], 'R arm at', b.bones['upperarm01.R'][1])
    # Reaching for whoever looks at it: the arms out and forward, hands open, as it comes.
    # Reaching for whoever looks at it, the one hand near; the other dragged down by its iron.
    lm.aim(b, 'spine03', (0, -0.22, 1))
    lm.limb(b, ['upperarm01.R', 'upperarm02.R'], (-0.30, -0.78, -0.55))
    lm.limb(b, ['lowerarm01.R', 'lowerarm02.R'], (-0.02, -0.78, 0.62))
    lm.aim(b, 'wrist.R', (0.0, -0.55, 0.83))
    lm.hand_curl(b, 'R', 0.45, 0.3, seed=9)
    lm.limb(b, ['upperarm01.L', 'upperarm02.L'], (0.50, -0.25, -0.83))
    lm.limb(b, ['lowerarm01.L', 'lowerarm02.L'], (0.30, -0.70, -0.62))
    lm.aim(b, 'wrist.L', (0.25, -0.55, -0.80))
    lm.hand_curl(b, 'L', 0.55, 0.4, seed=4)
    lm.aim(b, 'neck01', (0, -0.22, 1))
    lm.aim(b, 'head', (0.05, 0.02, 1))
    b.turn('head', (0, 1, 0), -9)
    posed = b.posed()
    el, er = lm.eyes(b, posed)
    mid = (el + er) / 2
    waist = lm.where(b, 'spine04')[2]
    mouth = (lm.group_mid(b, posed, 'helper-upper-teeth') + lm.group_mid(b, posed, 'helper-lower-teeth')) / 2
    print('eyes', mid, 'waist', waist, 'top', posed[:, 2].max())

    # Its skin: thin as breath, gone to nothing below the ribs; what it was still to be seen in its face.
    body = b.part('wraith', ['body'], at=posed)
    used = b.used
    rest = b.v[used]
    co, no = kit.points(body)
    re = (b.v[np.unique(np.concatenate([np.ravel(f) for f in b.faces['helper-l-eye']]))].mean(0) + b.v[np.unique(np.concatenate([np.ravel(f) for f in b.faces['helper-r-eye']]))].mean(0)) / 2
    fade = np.clip((co[:, 2] - (waist - 0.04)) / 0.34, 0, 1) ** 1.5
    head = np.clip((rest[:, 2] - (re[2] - 0.16)) / 0.06, 0, 1)
    sock = np.clip(sum(np.exp(-(((co - e - [0, 0.010, 0]) / [0.026, 0.03, 0.021]) ** 2).sum(1)) for e in (el, er)) * 1.5, 0, 1)
    mo = np.clip(np.exp(-(((co - mouth) / [0.022, 0.03, 0.026]) ** 2).sum(1)) * 1.4, 0, 1)
    sock = np.maximum(sock, mo)
    for k, v in (('fade', fade), ('socket', sock), ('head', head)):
        a = body.data.attributes.new(k, 'FLOAT', 'POINT')
        a.data.foreach_set('value', v.astype(np.float32))
    kit.put(body, co - no * (0.007 * sock)[:, None])
    scalp = (head > 0.99) & ((rest[:, 2] > re[2] + 0.035) | ((rest[:, 2] > re[2] - 0.07) & (rest[:, 1] > re[1] + 0.085))) & (np.abs(rest[:, 0]) < 0.085)
    kit.finer(body, 2)
    m = kit.Mat('wraith')
    p = m.at()
    fd, sk, hd = m.attr('fade'), m.attr('socket'), m.attr('head')
    facing = m.new('ShaderNodeLayerWeight').outputs['Facing']
    wisp = m.noise(m.at('Object', (1, 1, 0.3)), 9, 8, 0.62, 0.8)
    veins = m.ramp(m.crack(m.at('Object', (1, 1, 0.5)), 26), 0.0, 0.03)
    skin = m.mix(m.ramp(m.noise(p, 30, 8, 0.6), 0.3, 0.7), (0.30, 0.37, 0.44), (0.52, 0.60, 0.67))
    skin = m.mix(sk, skin, (0.003, 0.004, 0.006))
    rim = m.math('MULTIPLY', m.math('POWER', facing, 3.0), m.math('ADD', 0.3, wisp))
    bsdf = m.new('ShaderNodeBsdfPrincipled')
    m.to(skin, bsdf.inputs['Base Color']), m.to(0.38, bsdf.inputs['Roughness'])
    m.to((*COLD, 1), bsdf.inputs['Emission Color']), m.to(m.math('MULTIPLY', m.math('MULTIPLY', rim, m.ramp(hd, 0, 1, 1.3, 0.35)), m.math('SUBTRACT', 1.0, sk)), bsdf.inputs['Emission Strength'])
    bump = m.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = 0.002
    m.to(m.math('ADD', m.noise(p, 70, 6, 0.6), m.math('MULTIPLY', m.noise(m.at('Object', (1, 1, 3)), 40, 6, 0.6), 0.6)), bump.inputs['Height']), m.to(bump.outputs[0], bsdf.inputs['Normal'])
    clear = m.new('ShaderNodeBsdfTransparent')
    show = m.math('ADD', m.math('ADD', 0.05, m.math('MULTIPLY', hd, 0.45)), m.math('ADD', m.math('MULTIPLY', m.math('POWER', facing, 1.5), 0.7), sk))
    show = m.math('MULTIPLY', fd, m.math('MINIMUM', 1.0, show))
    show = m.math('MULTIPLY', show, m.ramp(wisp, 0.25, 0.5, 0.45, 1.0))
    mx = m.new('ShaderNodeMixShader')
    m.to(show, mx.inputs[0]), m.to(clear.outputs[0], mx.inputs[1]), m.to(bsdf.outputs[0], mx.inputs[2])
    m.t.links.new(mx.outputs[0], m.out.inputs['Surface'])
    body.data.materials.append(m.mat)
    # (Within: mist.)
    inner = b.part('wraith mist', ['body'], at=posed)
    lm.closed(inner, 0.008)
    lm.shell(inner, -0.006)
    ic, _ = kit.points(inner)
    a = inner.data.attributes.new('fade', 'FLOAT', 'POINT')
    a.data.foreach_set('value', (np.clip((ic[:, 2] - (waist - 0.04)) / 0.34, 0, 1) ** 1.5).astype(np.float32))
    v = kit.Mat('wraith mist')
    vw = v.noise(v.at('Object', (1, 1, 0.3)), 9, 8, 0.62, 0.8)
    mist = v.math('MULTIPLY', v.attr('fade'), v.ramp(vw, 0.35, 0.7, 0.15, 1.0))
    v.air(v.math('MULTIPLY', mist, 7.0), (0.55, 0.66, 0.76), 0.3, COLD, v.math('MULTIPLY', mist, 0.10))
    inner.data.materials.append(v.mat)
    # What it was buried in: a shroud over its shoulders, rotted to rags, as thin as it is.
    neck0 = lm.where(b, 'neck01')
    top = posed[(np.abs(np.abs(posed[:, 0]) - 0.15) < 0.02) & (posed[:, 2] > 1.2)][:, 2].max()

    def collider():
        o = b.part('under', ['body'], at=posed)
        lm.closed(o, 0.01)
        return lm.shell(o, 0.003)
    disc = lambda: lm.grid_disc(0.075, 0.62, 44, 220, (neck0[0], neck0[1] + 0.005, top + 0.03))[:2]
    _, _, outr = lm.grid_disc(0.075, 0.62, 44, 220, (0, 0, 0))
    rco, rf = lm.drape('wraith-rags-1', collider, disc, frames=70, pin=np.clip(1 - outr / 0.04, 0, 1), mass=0.2, stiff=12, bend=0.05)
    rags = kit.mesh('rags', rco, rf, out=outr, fade=np.clip((rco[:, 2] - (waist - 0.10)) / 0.40, 0, 1) ** 1.3)
    kit.finer(rags, 1)
    th = rags.modifiers.new('thick', 'SOLIDIFY')
    th.thickness = 0.002
    c = kit.Mat('rags')
    cp = c.at('Object', 1.0)
    tear = c.noise(c.at('Object', (1, 1, 0.3)), 14, 8, 0.62, 0.5)
    threads = c.scan('rough_linen', 'disp', c.at('Object', 7.0))
    cb = c.stuff(c.mix(c.ramp(tear, 0.35, 0.7), (0.20, 0.23, 0.26), (0.45, 0.50, 0.54)), 0.75, bump=c.mix(0.5, threads, tear), depth=0.004, Sheen_Weight=0.4, Sheen_Roughness=0.4,
                 Transmission_Weight=0.0, Emission_Color=COLD, Emission_Strength=0.0)
    gone = c.math('ADD', c.math('MULTIPLY', c.attr('out'), 0.55), c.math('MULTIPLY', tear, 0.7))
    keep = c.math('MULTIPLY', c.ramp(gone, 0.80, 0.74), c.attr('fade'))
    c.to(c.math('MULTIPLY', keep, c.ramp(c.noise(cp, 5, 4), 0.3, 0.7, 0.55, 0.85)), cb.inputs['Alpha'])
    rags.data.materials.append(c.mat)

    # Its eyes: burning in the dark of their holes, the fire going up off them.
    for k, e in (('helper-l-eye', el), ('helper-r-eye', er)):
        f = kit.Mat('eye')
        fc = f.new('ShaderNodeLayerWeight').outputs['Facing']
        f.stuff((0.01, 0.01, 0.015), 0.2, emit=f.mix(f.ramp(fc, 0.0, 0.25), (0.9, 0.97, 1.0), COLD), strength=f.ramp(fc, 0.32, 0.05, 0.0, 120.0))
        o = b.part(k, [k], f.mat, at=posed)
        kit.finer(o, 2)
        lm.flame('eye fire', e + [0, -0.024, -0.004], (0.032, 0.026, 0.12), (0.10, 0.35, 1.0), (0.75, 0.92, 1.0), strength=18.0, density=0.8, scale=30)
        kit.lamp(tuple(e + [0, -0.03, 0.0]), None, 0.35, 0.012, COLD, 'POINT', name='eye')

    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=tuple(mouth + [0, 0.012, 0]))
    throat = bpy.context.object
    throat.name, throat.scale = 'throat', (0.022, 0.02, 0.024)
    throat.data.materials.append(kit.Mat('throat').mat)
    throat.data.materials[0].node_tree.nodes.clear()
    tm = throat.data.materials[0]
    tn = tm.node_tree.nodes.new('ShaderNodeBsdfDiffuse')
    tn.inputs[0].default_value = (0.002, 0.002, 0.003, 1)
    tm.node_tree.links.new(tn.outputs[0], tm.node_tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])

    # The chains he died in: irons on his wrists and his neck, and the rest hanging.
    rust = lm.iron('irons', dark=0.035, rust=0.55, wear=0.35)
    from mathutils import Matrix, Vector
    for side, s in (('L', 1), ('R', -1)):
        w0, w1 = lm.where(b, 'lowerarm02.' + side), lm.where(b, 'lowerarm02.' + side, 'tail')
        d = (w1 - w0) / np.linalg.norm(w1 - w0)
        at = w1 - d * 0.045
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.052, depth=0.065)
        cuff = bpy.context.object
        cuff.name = 'shackle'
        sol = cuff.modifiers.new('hollow', 'SOLIDIFY')
        sol.thickness = 0.012
        bev = cuff.modifiers.new('round', 'BEVEL')
        bev.width, bev.segments = 0.004, 3
        cuff.data.materials.append(rust)
        bpy.ops.object.shade_smooth()
        cuff.matrix_world = Matrix.Translation(at) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
        under = at + np.array([0, 0, -0.055])
        sway = (s * 0.05, 0.10, 0)
        lm.chain('chain', lm.hang(under, 1.1, sway, curl=0.03 * s), rust, seed=1 if s > 0 else 2)
    neck, nk1 = lm.where(b, 'neck01'), lm.where(b, 'neck01', 'tail')
    ring = posed[(np.abs(posed[:, 2] - neck[2] - 0.02) < 0.01) & (np.abs(posed[:, 0]) < 0.12) & (np.abs(posed[:, 1] - neck[1]) < 0.12)]
    wide = np.median(np.hypot(ring[:, 0] - neck[0], ring[:, 1] - neck[1]))
    print('neck', wide)
    bpy.ops.mesh.primitive_torus_add(major_radius=wide + 0.022, minor_radius=0.014, major_segments=64, minor_segments=16)
    collar = bpy.context.object
    collar.name = 'collar'
    collar.matrix_world = Matrix.Translation(neck + [0, -0.004, 0.02]) @ Vector((0, 0, 1)).rotation_difference(Vector(nk1 - neck)).to_matrix().to_4x4() @ Matrix.Diagonal((1.05, 1.0, 1.25, 1))
    bpy.ops.object.shade_smooth()
    collar.data.materials.append(rust)
    lm.chain('chain', lm.hang(neck + [0, -wide - 0.03, -0.01], 1.2, (0.02, -0.12, 0), curl=0.02), rust, seed=5, r=0.014, wire=0.0048, stretch=0.008)

    # What trails below it: its own mist, drawn out and down.
    hip = lm.where(b, 'spine05')
    o, w, wp = lm.air_box('trail', (hip[0], hip[1], waist - 0.42), (0.9, 0.9, 0.9))
    sep = w.new('ShaderNodeSeparateXYZ')
    w.to(wp, sep.inputs[0])
    x, y, z = sep.outputs
    rad = w.math('SQRT', w.math('ADD', w.math('POWER', w.math('SUBTRACT', x, hip[0]), 2), w.math('POWER', w.math('SUBTRACT', y, hip[1] + 0.02), 2)))
    reach = w.ramp(z, waist + 0.05, waist - 0.85, 0.17, 0.0, 'LINEAR')
    st = w.new('ShaderNodeMapping')
    w.to(wp, st.inputs[0])
    st.inputs['Scale'].default_value = (1, 1, 0.22)
    streak = w.noise(st.outputs[0], 9.0, 10, 0.62, 1.2)
    wob = w.math('MULTIPLY', w.math('SUBTRACT', w.noise(st.outputs[0], 3.0, 4, 0.5), 0.5), 0.16)
    dens = w.math('MULTIPLY', w.ramp(w.math('ADD', w.math('SUBTRACT', rad, reach), wob), 0.05, -0.06), w.ramp(streak, 0.45, 0.75))
    dens = w.math('MULTIPLY', dens, w.ramp(z, waist + 0.10, waist - 0.06))
    w.air(w.math('MULTIPLY', dens, 7.0), (0.55, 0.66, 0.76), 0.3, COLD, w.math('MULTIPLY', dens, 0.12))

    for x, y, top, ln in ((-0.75, 0.9, 2.6, 1.6), (0.85, 1.4, 2.7, 1.9), (0.35, 2.2, 2.8, 1.5), (-0.30, 1.8, 2.8, 2.2), (0.62, -0.55, 2.4, 0.9)):
        lm.chain('hung', lm.hang((x, y, top), ln, (0.0, 0.0, 0)), rust, seed=int(x * 10) + 20, r=0.016, wire=0.0055, stretch=0.010)
    # The crypt it is in: cold air, a far light behind through it.
    lm.haze('air', (0, 1.2, 1.5), (6, 5, 4), 0.035, (0.62, 0.72, 0.85), scale=1.6, base=0.002)
    lm.motes('dust', 260, (-1.3, -0.7, 0.4), (1.3, 1.5, 2.6), (0.0006, 0.0022), colour=(0.7, 0.75, 0.8), seed=7)

    kit.lamp((0.3, 4.0, 1.9), (0, 0.3, 1.5), 500, 0.6, (0.50, 0.68, 1.0), name='far')
    kit.lamp((-1.5, 1.2, 2.3), (0, 0, 1.5), 140, 0.5, (0.62, 0.78, 1.0), name='rim left')
    kit.lamp((1.6, 1.0, 2.0), (0, 0, 1.45), 120, 0.5, (0.62, 0.78, 1.0), name='rim right')
    kit.lamp((-0.7, -1.6, 2.2), (0, -0.3, 1.5), 70, 0.6, (0.62, 0.74, 1.0), name='front', in_air=False)
    kit.camera((0.02, -1.62, mid[2] - 0.06), (-0.04, 0.0, mid[2] - 0.21), lens=42, fstop=2.2, focus=mid + [0, -0.04, 0])
