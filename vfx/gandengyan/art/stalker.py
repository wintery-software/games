"""传销组织: an empty stage, a microphone alone on its stand in the light, a stepped pyramid of gold rising behind it; playing cards
rain down through the beams over rows of empty chairs, near us and out of focus."""
import math

import numpy as np

import lib_spells as L

LOOK = dict(exposure=0.1, bloom=0.10, saturation=1.0, vignette=0.55, look='AgX - High Contrast')
WARM = (1.0, 0.78, 0.45)
GOLD = (1.0, 0.72, 0.30)
CHAIR_TURN = math.pi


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

    # Where the man stood: a microphone on its stand, alone at the front of the stage, in the light from above.
    steel = kit.Mat('mic stand')
    steel.stuff((0.02, 0.02, 0.022), 0.3, metal=1.0)
    base = Vector((0.0, 1.2, 0.55))
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.15, depth=0.025, location=tuple(base + Vector((0, 0, 0.012))))
    bpy.context.object.data.materials.append(steel.mat)
    L.tube('pole', [tuple(base), tuple(base + Vector((0, 0, 1.45)))], lambda u: 0.012, steel.mat, sides=16, rings=4)
    head_at = base + Vector((0, -0.16, 1.58))
    L.tube('boom', [tuple(base + Vector((0, 0, 1.43))), tuple(head_at)], lambda u: 0.008, steel.mat, sides=12, rings=4)
    grille = kit.Mat('grille')
    grille.stuff((0.08, 0.08, 0.085), 0.35, metal=1.0, bump=grille.noise(grille.at('Object', 400.0), 1, 2, 0.5), depth=0.0004)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03, location=tuple(head_at + Vector((0, -0.05, 0.02))))
    bpy.context.object.data.materials.append(grille.mat)
    L.tube('handle', [tuple(head_at), tuple(head_at + Vector((0, -0.05, 0.02)))], lambda u: 0.02 - 0.006 * u, steel.mat, sides=16, rings=4)

    # The hall: rows of plastic chairs before the stage, empty, near us and out of focus.
    def stand(objs, at, turn=0.0):
        pts = np.array([o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box])
        lo, hi = pts.min(0), pts.max(0)
        foot = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
        from mathutils import Matrix
        L.place(objs, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-foot))
    for row, y in enumerate((-2.3, -3.15)):
        for k in range(-4, 5):
            x = k * 0.62 + row * 0.31
            if abs(x) > 2.8:
                continue
            stand(L.model('plastic_monobloc_chair_01'), Vector((x, y, 0.0)), CHAIR_TURN + rng.uniform(-0.12, 0.12))

    # The cards, coming down through the light.
    faces = L.faces_()
    for i in range(46):
        c = L.card(faces[int(rng.integers(len(faces)))], rng.uniform(-0.06, 0.06), rng.uniform(-0.05, 0.05), size=1.4)
        at = Vector((rng.uniform(-3.4, 3.4), rng.uniform(-2.2, 1.8), rng.uniform(1.0, 4.6)))
        # (none over the microphone)
        if abs(at.x) < 0.95 and at.z < 3.1:
            at.x += math.copysign(1.1, at.x)
        L.aim(c, at, Vector((rng.normal(0, 1), rng.normal(-1.2, 1), rng.normal(0, 1))), spin=rng.uniform(0, 6.28))

    # The light: none from the front, one from high above the microphone, two crossing behind, the gold's own glow; haze for the beams.
    spot = kit.lamp((0.0, 3.2, 7.5), (0.0, 1.6, 0.55), 6000, 0.2, WARM, 'SPOT', name='top')
    spot.data.spot_size, spot.data.spot_blend = math.radians(22), 0.4
    for sx in (-1, 1):
        b = kit.lamp((sx * 4.0, 1.0, 6.0), (sx * -0.6, 0.2, 1.2), 7000, 0.2, (1.0, 0.85, 0.65), 'SPOT', name='back spot')
        b.data.spot_size, b.data.spot_blend = math.radians(14), 0.3
    L.unseen(kit.lamp((0, 0.6, 6.0), (0, 3.0, 2.5), 900, 3.0, WARM, name='gold light', in_air=False))
    L.unseen(kit.lamp((0, -6.0, 2.0), (0, -3.3, 1.5), 6, 4.0, (0.55, 0.6, 0.8), name='hall fill', in_air=False))
    L.haze((0, 0, 3), (14, 14, 7), 0.012, (0.9, 0.85, 0.8), 0.5, 0.02, 0.7)
    L.specks(60, (-3, -2, 0.8), (3, 2, 4.5), GOLD, 10, size=(0.0008, 0.002), seed=5)
    kit.camera((0.35, -6.2, 1.65), (0.0, 0.6, 2.0), lens=40, fstop=1.4, focus=(0, 1.2, 1.6))
