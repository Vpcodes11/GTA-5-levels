"""Sunreach Bay handhelds: an original polymer-frame pistol and compact SMG, modelled at real size.
Game axes: x = right, y = up, z = forward (muzzle). Origin sits where the firing hand grips.
Run: python3 build_handhelds.py <out_dir> <tex_dir>
"""
import sys, math
import bpy, bmesh
from mathutils import Vector

out_dir, tex_dir = sys.argv[-2:]
s = lambda c: tuple((v / 255) ** 2.2 for v in c)

def mat(name, color, rough, metal=0., normal=None, ns=1., emit=None, es=1., alpha=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = es
    if alpha is not None: b.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
    if normal:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(normal); t.image.colorspace_settings.name = 'Non-Color'
        nm = m.node_tree.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = ns
        m.node_tree.links.new(t.outputs['Color'], nm.inputs['Color']); m.node_tree.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

def to_b(x, y, z): return (x, -z, y)

def profile(name, pts, x0, x1, m, bevel=.0015, seg=2):
    """Extrude a side profile, given as (z, y) points, across x0..x1."""
    bm = bmesh.new()
    a = [bm.verts.new(to_b(x0, y, z)) for z, y in pts]
    f = bm.faces.new(a)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.x = x1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(m)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40)
    return o

def box(name, size, loc, m, bevel=.0008, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.active_object; o.name = name
    o.scale = (size[0], size[2], size[1]); o.location = to_b(*loc); o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2
    return o

def cyl(name, r, length, loc, m, verts=24, bevel=.0006, axis='z'):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=length, vertices=verts); o = bpy.context.active_object; o.name = name
    o.location = to_b(*loc); o.rotation_euler = {'z': (math.pi / 2, 0, 0), 'y': (0, 0, 0), 'x': (0, math.pi / 2, 0)}[axis]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); return o

def cut(target, cutters):
    """Boolean the cutters out of target, then remove them."""
    bpy.ops.object.select_all(action='DESELECT')
    for c in cutters: c.select_set(True)
    bpy.context.view_layer.objects.active = cutters[0]
    for c in cutters:
        for mo in list(c.modifiers): bpy.context.view_layer.objects.active = c; bpy.ops.object.modifier_apply(modifier=mo.name)
    bpy.context.view_layer.objects.active = cutters[0]
    if len(cutters) > 1: bpy.ops.object.join()
    k = bpy.context.active_object
    mo = target.modifiers.new('cut', 'BOOLEAN'); mo.operation = 'DIFFERENCE'; mo.object = k; mo.solver = 'EXACT'
    # boolean before the bevel so the cut edges are softened too
    target.modifiers.move(len(target.modifiers) - 1, 0)
    bpy.context.view_layer.objects.active = target
    for mo in list(target.modifiers): bpy.ops.object.modifier_apply(modifier=mo.name)
    bpy.data.objects.remove(k, do_unlink=True)

def uv_box(o, size=.04):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=size); bpy.ops.object.mode_set(mode='OBJECT')

def finish(name, parts):
    for p in parts:
        bpy.context.view_layer.objects.active = p
        for mo in list(p.modifiers): bpy.ops.object.modifier_apply(modifier=mo.name)
        p.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(28))
        wn = p.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; bpy.ops.object.modifier_apply(modifier='wn'); p.select_set(False)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name
    bpy.ops.export_scene.gltf(filepath=f'{out_dir}/{name}.glb', export_format='GLB', export_yup=True, export_image_format='AUTO')
    print('EXPORTED', name, len(o.data.polygons))

def mats():
    return dict(
        slide=mat('SlideSteel', s((44, 45, 48)), .34, .85),
        poly=mat('Polymer', s((24, 25, 27)), .55),
        grip=mat('PolymerTexture', s((24, 25, 27)), .75, normal=tex_dir + '/stipple_n.png', ns=1.2),
        barrel=mat('BarrelSteel', s((120, 118, 112)), .26, 1.),
        dark=mat('Bore', s((4, 4, 4)), .8),
        dot=mat('SightDot', s((240, 240, 230)), .4, emit=s((210, 255, 170)), es=.6),
        anod=mat('Anodized', s((30, 31, 33)), .42, .6),
        lens=mat('OpticLens', s((40, 60, 70)), .05, .3, alpha=.55),
        reddot=mat('RedDot', s((255, 30, 20)), .3, emit=s((255, 20, 10)), es=3),
        rubber=mat('Rubber', s((18, 18, 19)), .85),
    )

# ---------------------------------------------------------------- pistol
def pistol():
    bpy.ops.wm.read_factory_settings(use_empty=True); M = mats(); P = []
    W = .0125
    slide = profile('Slide', [(-.058, .036), (-.058, .064), (-.053, .071), (.126, .071), (.133, .065), (.133, .036)], -W, W, M['slide'], .0018)
    cutters = []
    for i in range(8):                                      # rear and front serrations, both sides
        z = -.050 + i * .0036
        for sx in (-1, 1): cutters.append(box('c', (.004, .03, .0014), (sx * (W + .0012), .055, z), M['slide'], 0, rot=(math.radians(-8), 0, 0)))
    for i in range(5):
        z = .097 + i * .0036
        for sx in (-1, 1): cutters.append(box('c', (.004, .026, .0014), (sx * (W + .0012), .056, z), M['slide'], 0, rot=(math.radians(-8), 0, 0)))
    cutters.append(box('port', (.016, .02, .036), (.007, .069, .043), M['slide'], 0))       # ejection port
    cut(slide, cutters); P.append(slide)
    P.append(box('Hood', (.013, .01, .034), (.0035, .063, .043), M['barrel'], .0006))      # barrel hood in the port
    P.append(cyl('Muzzle', .0062, .006, (0, .053, .132), M['barrel']))
    P.append(cyl('Bore', .0045, .004, (0, .053, .1345), M['dark'], 16, 0))
    # sights with three white dots
    P.append(box('RearSight', (.021, .0075, .008), (0, .0755, -.046), M['poly'], .0007))
    P.append(box('FrontSight', (.0045, .0072, .0055), (0, .075, .121), M['poly'], .0005))
    P.append(cyl('FrontDot', .0012, .002, (0, .077, .1239), M['dot'], 10, 0))
    for x in (-.0055, .0055): P.append(cyl('RearDot', .0011, .002, (x, .0765, -.0418), M['dot'], 10, 0))
    # frame with dust cover, trigger guard and an 18-degree grip
    F = .0135
    frame = profile('Frame', [(.124, .036), (.124, .024), (.112, .018), (.047, .018), (.044, .008), (.041, -.010), (.034, -.022),
                              (.020, -.027), (-.004, -.027), (-.010, -.020), (-.014, -.034), (-.034, -.097), (-.036, -.101),
                              (-.068, -.101), (-.070, -.096), (-.052, -.010), (-.054, .014), (-.068, .030), (-.064, .036)], -F, F, M['grip'], .0022, 3)
    guard = profile('g', [(.035, .011), (.033, -.009), (.028, -.017), (.018, -.019), (.004, -.019), (-.002, -.014), (-.004, .011)], -.02, .02, M['poly'], 0)
    rails = [box('r', (.03, .0016, .004), (sx * F, .028, z), M['poly'], 0) for z in (.064, .084) for sx in (-1, 1)]
    cut(frame, [guard] + rails); uv_box(frame, .03); P.append(frame)
    P.append(profile('Trigger', [(.024, .012), (.026, .0), (.024, -.010), (.019, -.015), (.017, -.013), (.020, -.004), (.019, .012)], -.003, .003, M['poly'], .0008))
    P.append(profile('MagBase', [(-.031, -.099), (-.030, -.106), (-.071, -.106), (-.072, -.099)], -.0145, .0145, M['poly'], .0015))
    P.append(box('SlideStop', (.002, .004, .018), (-F - .001, .029, .004), M['slide'], .0005))
    P.append(box('Takedown', (.0015, .003, .008), (-F - .0008, .025, .037), M['slide'], .0004))
    finish('sunreach-pistol', P)

# ---------------------------------------------------------------- compact SMG
def smg():
    bpy.ops.wm.read_factory_settings(use_empty=True); M = mats(); P = []
    R = .022
    rec = profile('Receiver', [(-.118, .040), (-.118, .100), (-.110, .106), (.188, .106), (.196, .098), (.196, .040), (.150, .032), (-.090, .032)], -R, R, M['anod'], .0025, 3)
    cutters = [box('port', (.012, .022, .05), (.02, .086, .06), M['anod'], 0)]
    for z in (.10, .125, .15, .175): cutters += [box('s', (.004, .012, .016), (sx * R, .068, z), M['anod'], 0) for sx in (-1, 1)]
    cut(rec, cutters); P.append(rec)
    # top rail with cross slots
    rail = box('Rail', (.022, .008, .29), (0, .110, .04), M['anod'], .0006)
    cut(rail, [box('s', (.03, .006, .0035), (0, .114, -.10 + i * .0105), M['anod'], 0) for i in range(27)]); P.append(rail)
    # handguard, barrel and flash hider
    hg = cyl('Handguard', .027, .11, (0, .066, .245), M['anod'], 8, .002)
    cut(hg, [box('m', (.07, .009, .024), (0, .066, z), M['anod'], 0, rot=(0, 0, 0)) for z in (.225, .262)]); P.append(hg)
    P.append(cyl('Barrel', .0085, .05, (0, .066, .32), M['slide']))
    fh = cyl('FlashHider', .011, .036, (0, .066, .355), M['slide'], 24, .0008)
    cut(fh, [box('f', (.03, .003, .018), (0, .066, .36), M['slide'], 0, rot=(0, math.radians(a), 0)) for a in (0, 60, 120)]); P.append(fh)
    P.append(cyl('Bore', .0055, .004, (0, .066, .3735), M['dark'], 16, 0))
    # grip, trigger guard, trigger, magazine and foregrip
    P.append(profile('Grip', [(.010, .036), (.004, .010), (-.006, -.020), (-.026, -.095), (-.030, -.101), (-.060, -.101), (-.062, -.094),
                              (-.040, -.010), (-.044, .036)], -.0155, .0155, M['grip'], .0024, 3))
    uv_box(P[-1], .03)
    tg = profile('TriggerGuard', [(.078, .034), (.074, .006), (.066, -.006), (.020, -.006), (.012, .010), (.012, .034)], -.009, .009, M['poly'], .0015)
    cut(tg, [profile('g', [(.068, .033), (.064, .010), (.058, .002), (.024, .002), (.019, .012), (.019, .033)], -.02, .02, M['poly'], 0)]); P.append(tg)
    P.append(profile('Trigger', [(.040, .030), (.042, .018), (.039, .008), (.033, .004), (.032, .007), (.035, .016), (.034, .030)], -.003, .003, M['slide'], .0007))
    mag = profile('Magazine', [(.120, .034), (.121, -.040), (.126, -.110), (.130, -.150), (.092, -.153), (.087, -.110), (.083, -.040), (.084, .034)], -.012, .012, M['poly'], .0018)
    cut(mag, [box('rib', (.03, .0018, .03), (sx * .012, y, .105), M['poly'], 0) for y in (-.03, -.06, -.09) for sx in (-1, 1)]); P.append(mag)
    P.append(profile('MagBase', [(.133, -.148), (.134, -.160), (.088, -.162), (.088, -.150)], -.0135, .0135, M['poly'], .0015))
    P.append(cyl('Foregrip', .0145, .07, (0, .006, .265), M['grip'], 20, .002, axis='y')); uv_box(P[-1], .03)
    P.append(cyl('ForegripCap', .016, .006, (0, -.03, .265), M['poly'], 20, .001, axis='y'))
    # charging handle, selector, rear cap with sling loop
    P.append(cyl('ChargingHandle', .005, .02, (-.031, .090, .165), M['slide'], 12, .0008, axis='x'))
    P.append(box('Selector', (.003, .006, .016), (-R - .0015, .052, -.012), M['slide'], .0005))
    P.append(box('EndCap', (.05, .07, .014), (0, .072, -.124), M['rubber'], .004))
    sling = bpy.ops.mesh.primitive_torus_add(major_radius=.009, minor_radius=.0022, location=to_b(.0, .045, -.13), rotation=(0, 0, 0))
    o = bpy.context.active_object; o.data.materials.append(M['slide']); P.append(o)
    # red dot optic on the rail
    P.append(box('OpticMount', (.026, .012, .03), (0, .119, .0), M['anod'], .0012))
    body = cyl('OpticBody', .019, .052, (0, .142, .0), M['anod'], 28, .0015)
    cut(body, [cyl('hole', .0155, .07, (0, .142, .0), M['anod'], 28, 0)]); P.append(body)
    P.append(cyl('OpticLens', .0156, .002, (0, .142, .018), M['lens'], 28, 0))
    P.append(cyl('RedDotEmitter', .0016, .002, (0, .142, .016), M['reddot'], 10, 0))
    P.append(box('OpticTurret', (.012, .012, .014), (0, .165, .0), M['anod'], .0015))
    P.append(cyl('OpticKnob', .0055, .01, (.022, .142, .0), M['anod'], 16, .0008, axis='x'))
    finish('sunreach-smg', P)

pistol(); smg()
