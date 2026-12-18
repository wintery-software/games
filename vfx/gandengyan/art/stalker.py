"""传销组织: a man on a stage, arms flung open, only his outline against the light of a stepped pyramid of gold rising behind
him; playing cards rain down through the beams, and the heads of the crowd, dark and out of focus, look up at him."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.10, saturation=1.0, vignette=0.55, look='AgX - High Contrast')
WARM = (1.0, 0.78, 0.45)
GOLD = (1.0, 0.72, 0.30)


def build(bpy, kit):
    from mathutils import Vector
    rng = np.random.default_rng(23)
    kit.world(0.01, (0.4, 0.35, 0.3))

    # The stage: dark boards, its front edge lit by a strip of small lamps.
    st = kit.Mat('stage')
    sp = st.at('Object', 0.6)
    st.stuff(st.mix(1.0, st.scan('wood_planks_grey', 'diff', sp), (0.10, 0.07, 0.05), 'MULTIPLY'), st.math('MULTIPLY', st.scan('wood_planks_grey', 'rough', sp), 0.55),
             bump=st.scan('wood_planks_grey', 'disp', sp), depth=0.004, Coat_Weight=0.4, Coat_Roughness=0.15)
    stage = L.cuboid('stage', (-4.5, -1.2, 0.0), (4.5, 4.0, 0.55), st.mat, bevel=0.01)
    bulb = L.glow('footlight', WARM, 18.0)
    for k in range(23):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.025, location=(-4.2 + k * 0.38, -1.22, 0.45))
        bpy.context.object.data.materials.append(bulb)
    floor = kit.Mat('floor')
    floor.stuff((0.02, 0.02, 0.022), 0.6)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, -6, 0))
    bpy.context.object.data.materials.append(floor.mat)

    # The pyramid: tiers of gold stepped up behind him, each with a line of light along its front.
    gold = kit.Mat('gold')
    gold.stuff(GOLD, gold.ramp(gold.noise(gold.at('Object', 3.0), 6, 5), 0.3, 0.7, 0.18, 0.32), metal=1.0)
    edge = L.glow('tier light', WARM, 5.0)
    tiers = 6
    for i in range(tiers):
        w = 6.0 - i * 0.95
        z0, z1 = 0.55 + i * 0.62, 0.55 + (i + 1) * 0.62
        y0 = 2.0 + i * 0.30
        L.cuboid('tier', (-w / 2, y0, z0), (w / 2, 4.0, z1), gold.mat, bevel=0.02)
        L.cuboid('tier edge', (-w / 2 + 0.05, y0 - 0.012, z1 - 0.05), (w / 2 - 0.05, y0, z1 - 0.025), edge)
    # (one man at the top of it, small and in gold, as on the charts they show)
    top = L.cuboid('peak', (-0.35, 2.0 + tiers * 0.30, 0.55 + tiers * 0.62), (0.35, 4.0, 0.55 + tiers * 0.62 + 0.12), L.glow('peak', GOLD, 25.0))

    # The man: a sharp suit, arms flung up and open, all in shadow but his outline.
    dark = kit.Mat('in shadow')
    dark.stuff((0.004, 0.004, 0.004), 0.75)
    unlit = lambda clothes: {k: dark.mat for k in list(clothes) + ['hair', 'eyebrows', 'eyelashes', 'eyes', 'skin']}
    m = L.Person(L.MAN, skin='middleage_caucasian_male', clothes=('male_elegantsuit01', 'shoes02'), hair='short02')
    m.limb('L', (0.8, -0.2, 0.75), (0.7, -0.15, 0.9))
    m.limb('R', (-0.8, -0.2, 0.75), (-0.7, -0.15, 0.9))
    m.spread('L', 1.6), m.spread('R', 1.6)
    m.limb('L', (0.06, 0, -1), None, 'leg')
    m.limb('R', (-0.06, 0, -1), None, 'leg')
    m.look(down=14)
    m.make('speaker', at=(0, 1.2, 0.55), mats=unlit(m.clothes))
    face = Vector(m.mid_eyes())

    # The crowd: the backs of their heads and shoulders, near us, looking up at him.
    crowd = [(-1.15, -3.3, -0.05, 'male_casualsuit01', 'young_caucasian_male', 'short01'), (0.05, -3.55, 0.0, 'female_casualsuit01', 'young_asian_female', 'ponytail01'),
             (1.2, -3.2, -0.08, 'male_worksuit01', 'middleage_african_male', 'short03'), (-2.3, -2.6, 0.0, 'male_casualsuit05', 'young_african_male', 'short02'),
             (2.4, -2.7, 0.0, 'female_elegantsuit01', 'young_caucasian_female', 'bob02')]
    for x, y, dz, suit, skin, hair in crowd:
        p = L.Person(L.WOMAN if 'female' in suit else L.MAN, skin=skin, clothes=(suit, 'shoes02'), hair=hair)
        p.limb('L', (0.18, 0.05, -1), (0.1, -0.2, -1))
        p.limb('R', (-0.18, 0.05, -1), (-0.1, -0.2, -1))
        p.look(down=-22)
        p.make('crowd', at=(x, y, dz), turn=math.pi + rng.uniform(-0.15, 0.15), sub=1, mats=unlit(p.clothes))

    # The cards, coming down through the light.
    faces = L.faces_()
    for i in range(46):
        c = L.card(faces[int(rng.integers(len(faces)))], rng.uniform(-0.06, 0.06), rng.uniform(-0.05, 0.05), size=1.4)
        at = Vector((rng.uniform(-3.4, 3.4), rng.uniform(-2.2, 1.8), rng.uniform(1.0, 4.6)))
        # (none over him)
        if abs(at.x) < 0.95 and at.z < 3.1:
            at.x += math.copysign(1.1, at.x)
        L.aim(c, at, Vector((rng.normal(0, 1), rng.normal(-1.2, 1), rng.normal(0, 1))), spin=rng.uniform(0, 6.28))

    # The light: none on him from the front, one from high behind him, two crossing behind, the gold's own glow; haze for the beams.
    spot = kit.lamp((0.0, 3.2, 7.5), (0.0, 1.6, 0.55), 6000, 0.2, WARM, 'SPOT', name='top')
    spot.data.spot_size, spot.data.spot_blend = math.radians(22), 0.4
    for sx in (-1, 1):
        b = kit.lamp((sx * 4.0, 1.0, 6.0), (sx * -0.6, 0.2, 1.2), 7000, 0.2, (1.0, 0.85, 0.65), 'SPOT', name='back spot')
        b.data.spot_size, b.data.spot_blend = math.radians(14), 0.3
    L.unseen(kit.lamp((0, 0.6, 6.0), (0, 3.0, 2.5), 900, 3.0, WARM, name='gold light', in_air=False))
    L.unseen(kit.lamp((0, -6.0, 2.0), (0, -3.3, 1.5), 6, 4.0, (0.55, 0.6, 0.8), name='crowd fill', in_air=False))
    L.haze((0, 0, 3), (14, 14, 7), 0.012, (0.9, 0.85, 0.8), 0.5, 0.02, 0.7)
    L.specks(60, (-3, -2, 0.8), (3, 2, 4.5), GOLD, 10, size=(0.0008, 0.002), seed=5)
    kit.camera((0.35, -6.2, 1.65), (0.0, 0.6, 2.0), lens=40, fstop=1.4, focus=(0, 1.2, 1.6))
