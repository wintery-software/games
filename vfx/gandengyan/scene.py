"""What the casts' scenes share (see curse.py for how a cast is filmed): a material made anew, the moment of the picture, the lamp."""
from ice import Nodes


def cleared(bpy):
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def material(bpy, name, *on):
    """A material on these things, nothing in it yet but its end."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    for o in on:
        o.data.materials.clear()
        o.data.materials.append(mat)
    n = Nodes(mat.node_tree, 'shader')
    return n, n.new('ShaderNodeOutputMaterial')


def told(n, name):
    """What a thing's corners have under this name."""
    return n.new('ShaderNodeAttribute', attribute_name=name).outputs['Fac']


def picture(n, last):
    """The number of the picture."""
    v = n.new('ShaderNodeValue')
    for f in (0, last):
        v.outputs[0].default_value = f
        v.outputs[0].keyframe_insert('default_value', frame=f)
    a = n.t.animation_data.action
    for c in a.layers[0].strips[0].channelbags[0].fcurves if hasattr(a, 'layers') and a.layers else a.fcurves:
        for k in c.keyframe_points:
            k.interpolation = 'LINEAR'
    return v.outputs[0]


def shone(n, out, much, colour=(1, 1, 1, 1)):
    """It gives off light, and hides nothing."""
    e, clear, both = n.new('ShaderNodeEmission'), n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeAddShader')
    e.inputs[0].default_value = colour
    n.put(much, e.inputs[1])
    n.t.links.new(e.outputs[0], both.inputs[0]), n.t.links.new(clear.outputs[0], both.inputs[1]), n.t.links.new(both.outputs[0], out.inputs[0])


def clear(n, out):
    n.t.links.new(n.new('ShaderNodeBsdfTransparent').outputs[0], out.inputs[0])


def lit(bpy, is_fire, watts=2600, air=0.25):
    """The lamp over the table, a little behind and to the left; none, for what a cast gives off itself."""
    from mathutils import Vector
    s = bpy.context.scene
    w = bpy.data.worlds.get('room') or bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.9, 0.95, 1, 1), 0.0 if is_fire else air
    if is_fire:
        return
    l = bpy.data.lights.new('lamp', 'AREA')
    l.size, l.energy, l.color = 1.6, watts, (1.0, 0.95, 0.88)
    o = bpy.data.objects.new('lamp', l)
    o.location = (-3.5, 5.0, 6.5)
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(o)


CAST = (('under', 'under', 1.0), ('under cover', 'under', 'a'), ('under glow', 'under fire', 4.0),
        ('over', 'over', 1.0), ('over cover', 'over', 'a'), ('over glow', 'over fire', 4.0))
