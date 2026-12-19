"""镜像反射: an old mirror hangs in the air of a dark hall; a beam shot at it is turned back the way it came."""
import math

import numpy as np

LOOK = dict(exposure=0.0, bloom=0.10, saturation=1.0, vignette=0.6, look='AgX - High Contrast')
BEAM = (0.62, 0.30, 1.0)


def build(bpy, kit):
    from mathutils import Matrix, Vector
    import lib_curses as L
    rng = np.random.default_rng(17)
    kit.world(0.008, (0.4, 0.5, 0.8))

    # The mirror: Poly Haven's, its glass to the camera's left, a little up.
    mir = L.model(kit, 'ornate_mirror_01')
    hold = L.holder(mir, 'mirror')
    centre = Vector((0.0, 0.0, 1.45))
    hold.matrix_world = Matrix.Translation(centre) @ Matrix.Rotation(-0.55, 4, 'Z') @ Matrix.Rotation(0.05, 4, 'X') @ Matrix.Scale(1.25, 4)
    bpy.context.view_layer.update()
    lo, hi = L.bounds(mir)
    print('mirror', lo, hi)
    normal = (hold.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
    hit = centre + (hold.matrix_world.to_3x3() @ Vector((0, -0.006, -0.03)))

    # The beam: in from the left, out of the dark; and back again, a hair apart.
    inc = Vector((-1.0, -0.42, -0.10)).normalized()
    ret = (inc + Vector((0.0, -0.06, 0.07))).normalized()
    core = kit.Mat('beam core')
    core.stuff((0, 0, 0), 1.0, emit=(0.70, 0.45, 1.0), strength=14.0)
    glow = kit.Mat('beam glow')
    gp = glow.new('ShaderNodeTexCoord').outputs['Object']
    sep = glow.new('ShaderNodeSeparateXYZ')
    glow.to(gp, sep.inputs[0])
    rad = glow.math('SQRT', glow.math('ADD', glow.math('MULTIPLY', sep.outputs[0], sep.outputs[0]), glow.math('MULTIPLY', sep.outputs[1], sep.outputs[1])))
    halo = glow.math('POWER', glow.ramp(rad, 1.0, 0.0, 0.0, 1.0, 'LINEAR'), 3.0)
    twist = glow.ramp(glow.noise(glow.at('Object', (4, 4, 0.25)), 6, 6, 0.6, 1.0), 0.35, 0.75, 0.4, 1.0)
    glow.air(0.0, (0.5, 0.5, 0.5), 0.0, BEAM, glow.math('MULTIPLY', glow.math('MULTIPLY', halo, twist), 20.0))

    def beam(start, end, wide, core_r):
        d = end - start
        length = d.length
        rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        mid = (start + end) / 2
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1, depth=1)
        g = bpy.context.object
        g.matrix_world = Matrix.Translation(mid) @ rot @ Matrix.Diagonal((wide, wide, length, 1))
        g.data.materials.append(glow.mat)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1, depth=1)
        c = bpy.context.object
        c.matrix_world = Matrix.Translation(mid) @ rot @ Matrix.Diagonal((core_r, core_r, length, 1))
        c.data.materials.append(core.mat)
        c.visible_shadow = False
        # (Its light, all along it.)
        for k in range(6):
            p = start + d * ((k + 0.5) / 6)
            kit.lamp(tuple(p), None, 6.0, 0.02, BEAM, 'POINT', name='beam light')
    far = 4.0
    beam(hit + inc * far, hit, 0.05, 0.0045)
    beam(hit, hit + ret * far, 0.045, 0.0040)

    # Where it strikes: a flash, and sparks off the glass.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.05, location=tuple(hit + normal * 0.01))
    f = bpy.context.object
    fm = kit.Mat('flash')
    fp = fm.new('ShaderNodeTexCoord').outputs['Object']
    fr = fm.new('ShaderNodeVectorMath', operation='LENGTH')
    fm.to(fp, fr.inputs[0])
    fm.air(0.0, (0.5, 0.5, 0.5), 0.0, (0.85, 0.75, 1.0), fm.math('MULTIPLY', fm.math('POWER', fm.ramp(fr.outputs['Value'], 1.0, 0.0, 0.0, 1.0, 'LINEAR'), 2.5), 120.0))
    f.data.materials.append(fm.mat)
    kit.lamp(tuple(hit + normal * 0.03), None, 30.0, 0.02, (0.85, 0.75, 1.0), 'POINT', name='flash')
    sp = kit.Mat('spark')
    sp.stuff((0, 0, 0), 1.0, emit=(0.9, 0.8, 1.0), strength=sp.math('MULTIPLY', sp.new('ShaderNodeObjectInfo').outputs['Random'], 80.0))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    one = bpy.context.object
    one.data.materials.append(sp.mat)
    one.hide_render = True
    for i in range(40):
        d = Vector(rng.normal(0, 1, 3)).normalized()
        if d.dot(normal) < 0:
            d = d - normal * 2 * d.dot(normal)
        dist = 0.04 + 0.35 * rng.random() ** 2
        o = bpy.data.objects.new('spark', one.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = hit + d * dist
        k = 0.0012 + 0.002 * rng.random()
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = d.to_track_quat('Z', 'Y')
        o.scale = (k, k, k * rng.uniform(4, 14))

    # The hall: a stone floor far below, wet; smoke in the air the beam is seen by.
    stone = kit.scanned('stone', 'monastery_stone_floor', 0.6, dark=0.3, depth=0.01, rough=0.35)
    L.grid(kit, 'floor', (-6, 6), (-4, 8), 60, lambda p: 0 * p[:, 0], stone, finer=0)
    L.mist(kit, (0, 1.0, 1.5), (8.0, 8.0, 3.2), (0.72, 0.72, 0.8), low=0.6, thick=0.3, base=0.010, high=0.05, size=1.4, forward=0.5, floor=0.0)
    L.motes(kit, rng, 120, ((-1.2, 1.2), (-0.8, 1.2), (0.6, 2.4)), (0.8, 0.7, 1.0), power=6.0, size=(0.0008, 0.002), name='dust')
    # Pillars far back in the dark.
    pill = kit.scanned('pillar', 'rock_face_03', 1.0, dark=0.4, depth=0.01)
    for x, y in ((-2.2, 3.4), (2.0, 3.0), (-0.4, 5.5), (3.4, 5.0)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.32, depth=6, location=(x, y, 3))
        bpy.context.object.data.materials.append(pill)

    # A cold light from high behind; a little on the mirror's frame from the front.
    kit.lamp((1.6, 3.6, 3.8), (0, 0, 1.2), 450, 1.2, (0.55, 0.66, 1.0), name='behind')
    kit.lamp((0.9, -1.6, 2.2), (0, 0, 1.45), 30, 0.6, (1.0, 0.85, 0.7), name='front', in_air=False)
    kit.camera((0.35, -2.4, 1.35), (0.0, 0.0, 1.45), lens=50, fstop=2.8, focus=tuple(centre))
    L.unseen_lamps()
