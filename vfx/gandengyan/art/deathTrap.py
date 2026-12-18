"""绝命追击: a man running for his life down a wet alley at night, only his outline against the light, looking back over his
shoulder, his last card in his hand; behind him the headlights of what hunts him through the haze, red and blue on the walls, and two cards flying after him."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.05, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
HEAD = (1.0, 0.92, 0.80)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    rng = np.random.default_rng(37)
    kit.world(0.006, (0.4, 0.5, 0.8))
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, 2
    sc.render.use_motion_blur, sc.render.motion_blur_shutter = True, 0.5

    # The man: mid-stride toward us, leaning into it, his head turned back to what is behind.
    p = L.Person(L.MAN, skin='young_african_male', clothes=('male_casualsuit03', 'shoes02'), hair='short04')
    p.limb('L', (0.06, -0.62, -0.78), (0.0, 0.25, -1), 'leg')
    p.limb('R', (-0.05, 0.42, -0.9), (0.0, 0.92, -0.38), 'leg')
    p.limb('L', (0.18, 0.45, -0.87), (0.05, -0.55, -0.55))
    p.limb('R', (-0.15, -0.55, -0.8), (-0.12, -0.65, 0.55))
    p.bend(forward=18, turn=-22)
    p.look(turn=80, down=-4)
    p.fist('L', 0.6)
    p.fist('R', 0.85)
    dark = kit.Mat('in shadow')
    dark.stuff((0.006, 0.006, 0.007), 0.6)
    objs = p.make('runner', at=(0, 0, 0), lean=Matrix.Rotation(0.28, 4, 'X'),
                  mats={k: dark.mat for k in ('male_casualsuit03', 'shoes02', 'skin', 'hair', 'eyes', 'eyebrows', 'eyelashes')})
    dz = -float(p.posed_at[:, 2].min()) 
    for o in objs.values():
        for fr in (0, 2):
            o.location = (0, (fr - 1) * -0.10, dz)
            o.keyframe_insert('location', frame=fr)
    # (his last card, held in his left hand as he runs)
    w = Vector(p.where('wrist.L', 'tail')) + Vector((0, 0, dz))
    c = L.card('s1', 0.02, 0.0, size=0.40)
    L.aim(c, w + Vector((0.01, -0.03, -0.02)), Vector((0.6, -1, 0.1)), spin=1.2)
    for fr in (0, 2):
        c.location.y = w.y - 0.03 + (fr - 1) * -0.10
        c.keyframe_insert('location', frame=fr)
    # Two cards flying after him, in the light.
    for i, (face, at) in enumerate((('h2', (0.50, 1.1, 1.55)), ('d2', (-0.62, 1.5, 1.85)))):
        k = L.card(face, 0.03, 0.0, size=0.62)
        k.rotation_mode = 'XYZ'
        for fr in (0, 2):
            k.location = (at[0], at[1] + (fr - 1) * -0.14, at[2] + (fr - 1) * 0.01)
            k.rotation_euler = (rng.uniform(0.8, 1.6) + (fr - 1) * 0.5, rng.uniform(-0.4, 0.4), rng.uniform(-1, 1) + (fr - 1) * 0.3)
            k.keyframe_insert('location', frame=fr)
            k.keyframe_insert('rotation_euler', frame=fr)
    sc.frame_set(1)

    # The alley: brick walls close either side, wet asphalt with puddles.
    brick = kit.scanned('brick', 'castle_brick_07', 1.2, dark=0.3, depth=0.02, rough=0.8)
    for s in (-1, 1):
        b = L.box('wall', (s * 1.55, 6, 3), (0.2, 24, 6))
        b.data.materials.append(brick)
    g = kit.Mat('wet street')
    gp = g.at('Object', 0.5)
    pud = g.ramp(g.noise(g.at('Object', 0.6), 1.5, 4, 0.5), 0.60, 0.63)
    g.stuff(g.mix(pud, g.mix(1.0, g.scan('asphalt_02', 'diff', gp), (0.22, 0.22, 0.24), 'MULTIPLY'), (0.01, 0.01, 0.012)),
            g.math('ADD', 0.02, g.math('MULTIPLY', g.math('MULTIPLY', g.scan('asphalt_02', 'rough', gp), 0.8), g.math('SUBTRACT', 1.0, pud))), bump=g.math('MULTIPLY', g.scan('asphalt_02', 'disp', gp), g.math('SUBTRACT', 1.0, pud)), depth=0.006)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 6, 0))
    bpy.context.object.scale = (3.2, 30, 1)
    bpy.context.object.data.materials.append(g.mat)
    # (pipes and a fire escape's shadow on the walls: a few bars)
    metal = kit.Mat('pipe')
    metal.stuff((0.05, 0.05, 0.05), 0.5, metal=0.8)
    for x, y in ((-1.42, 1.5), (1.42, 4.0), (-1.42, 6.5)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.04, depth=6, location=(x, y, 3))
        bpy.context.object.data.materials.append(metal.mat)

    # What hunts him: two headlights far down the alley, beams through the haze; red and blue thrown on the walls.
    for x in (-0.55, 0.55):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.09, depth=0.02, location=(x, 9.0, 0.75), rotation=(math.pi / 2, 0, 0))
        bpy.context.object.data.materials.append(L.glow('headlight', HEAD, 30.0))
        l = bpy.data.lights.new('headlight', 'SPOT')
        l.energy, l.spot_size, l.spot_blend, l.color, l.shadow_soft_size = 1400, math.radians(38), 0.5, HEAD, 0.08
        lo = bpy.data.objects.new('headlight', l)
        lo.location = (x, 8.9, 0.75)
        lo.rotation_euler = (Vector((x * 0.3, 0, 0.9)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo)
    body = L.box('car', (0, 9.6, 0.75), (1.9, 1.2, 0.9))
    black = kit.Mat('car')
    black.stuff((0.01, 0.01, 0.012), 0.2, metal=0.6)
    body.data.materials.append(black.mat)
    L.unseen(kit.lamp((-1.1, 10.0, 2.2), (-1.4, 4, 1.5), 900, 0.3, (1.0, 0.05, 0.05), 'POINT', name='red'))
    L.unseen(kit.lamp((1.1, 10.0, 2.2), (1.4, 4, 1.5), 900, 0.3, (0.1, 0.25, 1.0), 'POINT', name='blue'))
    L.haze((0, 5, 2.5), (3.2, 14, 5), 0.008, (0.8, 0.85, 0.95), 0.75, 0.01, 0.7)
    # (nothing lights him from before: he is only his outline against them)
    L.unseen(kit.lamp((0.3, -2.2, 3.2), (0, 0, 0.0), 12, 0.4, (0.55, 0.68, 1.0), name='street light', in_air=False))
    L.specks(160, (-1.3, -1.0, 0.1), (1.3, 8.0, 3.0), (0.8, 0.85, 0.95), 2, size=(0.0006, 0.0014), seed=4, stretch=(6, 14))
    kit.camera((0.55, -3.3, 0.55), (0.05, 0.4, 1.05), lens=32, fstop=2.8, focus=(0, -0.1, 1.2))
