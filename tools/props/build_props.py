"""Sunreach Bay street props: original models, one object per material so the game can instance each part.
Game axes: x, y = up, z = forward (the side facing the road). Each prop stands on its origin.
Run: python3 build_props.py <out.glb> <tex_dir>
"""
import sys, math, random
import bpy, bmesh
from mathutils import Vector, Matrix

out, tex = sys.argv[-2:]
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
B = lambda x, y, z: (x, -z, y)
lin = lambda c: tuple((v / 255) ** 2.2 for v in c)

def mat(name, color, rough=.6, metal=0., image=None, alpha=False, emit=None, es=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{tex}/{image}')
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha: m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.surface_render_method = 'DITHERED'
    if emit: b.inputs['Emission Color'].default_value = (*lin(emit), 1); b.inputs['Emission Strength'].default_value = es
    return m

MAT = dict(
    bark=mat('PalmBark', (255, 255, 255), .9, image='palm_bark.png'),
    frond=mat('PalmFrond', (255, 255, 255), .7, image='palm_frond.png', alpha=True),
    nut=mat('Coconut', (92, 70, 38), .8),
    tbark=mat('TreeBark', (255, 255, 255), .95, image='tree_bark.png'),
    leaves=mat('TreeLeaves', (255, 255, 255), .75, image='leaves.png', alpha=True),
    pole=mat('LampPole', (62, 66, 70), .45, .7),
    lens=mat('LampLens', (255, 242, 200), .3, emit=(255, 216, 144), es=.2),
    sig=mat('SignalBody', (34, 34, 30), .5, .3),
    yellow=mat('SignalYellow', (226, 178, 24), .45, .2),
    red=mat('SignalRed', (90, 6, 4), .2, emit=(255, 30, 20), es=2.5),
    amber=mat('SignalAmber', (70, 40, 4), .2),
    green=mat('SignalGreen', (6, 40, 14), .2),
    hydrant=mat('HydrantRed', (178, 28, 22), .45, .2),
    chrome=mat('BrushedSteel', (190, 192, 196), .3, 1.),
    wood=mat('BenchWood', (138, 92, 52), .7),
    iron=mat('CastIron', (28, 32, 30), .5, .6),
    bin=mat('BinGreen', (34, 62, 46), .5, .4),
    glass=mat('ShelterGlass', (170, 200, 210), .05, 0.),
    ad=mat('ShelterAd', (255, 255, 255), .4, image='shelter_ad.png', emit=(255, 255, 255), es=.15),
    concrete=mat('Concrete', (150, 148, 142), .9),
    dgreen=mat('DumpsterGreen', (30, 72, 48), .55, .5),
    blackplastic=mat('BlackPlastic', (18, 18, 20), .45),
    meter=mat('MeterGrey', (96, 102, 108), .4, .7),
    meterglass=mat('MeterGlass', (40, 60, 70), .05, .2),
    news=mat('NewsBox', (255, 255, 255), .45, .2, image='newsbox.png'),
    bag=mat('TrashBag', (14, 14, 16), .25),
    kiosk=mat('KioskSteel', (150, 154, 158), .35, .8),
    scooter=mat('ScooterPaint', (196, 40, 36), .3, .3),
    rubber=mat('Tyre', (16, 16, 17), .85),
)
MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .25; MAT['glass'].surface_render_method = 'BLENDED'
parts = {}

def put(name, objs, m):
    """Join objects into one mesh named name with material m, smooth shaded."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        for mo in list(o.modifiers): bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=mo.name)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name; o.data.name = name; o.data.materials.clear(); o.data.materials.append(m)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); o.select_set(False); parts[name] = o; return o

def cyl(r1, r2, h, loc, verts=12, rot=None, cap=True):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=h, vertices=verts, end_fill_type='NGON' if cap else 'NOTHING')
    o = bpy.context.active_object; o.location = B(*loc)
    if rot: o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); return o

def box(sx, sy, sz, loc, bevel=0., rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.active_object; o.scale = (sx, sz, sy); o.location = B(*loc)
    if rot: o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel: m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2
    return o

def mesh_from(verts, faces, uvs=None):
    me = bpy.data.meshes.new('m'); me.from_pydata([B(*v) for v in verts], [], faces); me.update()
    if uvs:
        ul = me.uv_layers.new()
        for poly in me.polygons:
            for li in poly.loop_indices: ul.data[li].uv = uvs[me.loops[li].vertex_index]
    o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); return o

# ---------------- palm: curved ringed trunk, drooping fronds
def palm():
    H, segs, sides = 9.0, 22, 12; lean = .9
    verts, faces, uvs = [], [], []
    for i in range(segs + 1):
        t = i / segs; y = t * H; off = lean * t * t; r = .26 - .1 * t + (.05 if i == 0 else 0)
        for k in range(sides):
            a = k / sides * 2 * math.pi; verts.append((off + r * math.cos(a), y, r * math.sin(a))); uvs.append((k / sides, t * 8))
    for i in range(segs):
        for k in range(sides):
            a, b2 = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b2, b2 + sides, a + sides))
    put('palm_trunk', [mesh_from(verts, faces, uvs)], MAT['bark'])
    top = Vector((lean, H, 0))
    fronds = []
    for f in range(15):
        az = f / 15 * 2 * math.pi + random.uniform(-.15, .15); up = random.uniform(.15, .6) if f % 3 else random.uniform(.6, .9)
        L = random.uniform(3.4, 4.3); n = 9; v, fc, uv = [], [], []
        for i in range(n + 1):
            t = i / n; s = t * L; w = .85 * math.sin(math.pi * min(1, t * 1.1 + .05)) + .05
            el = up - t * t * 1.9                                 # rises, then droops under its weight
            px = math.cos(el) * s; py = math.sin(el) * s * .9 + (.0 if i else 0)
            dirx, dirz = math.cos(az), math.sin(az); sidex, sidez = -dirz, dirx
            c = top + Vector((dirx * px, py, dirz * px)); fold = .18 * w   # leaflets fold up into a shallow V
            v += [tuple(c + Vector((sidex * w, -fold, sidez * w))), tuple(c + Vector((0, 0, 0))), tuple(c + Vector((-sidex * w, -fold, -sidez * w)))]
            uv += [(0, 1 - t), (.5, 1 - t), (1, 1 - t)]
        for i in range(n):
            a = i * 3; fc += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
        fronds.append(mesh_from(v, fc, uv))
    o = put('palm_fronds', fronds, MAT['frond'])
    nuts = []
    for k in range(5):
        a = k / 5 * 6.28; bpy.ops.mesh.primitive_uv_sphere_add(radius=.12, segments=10, ring_count=6, location=B(lean + .2 * math.cos(a), H - .25, .2 * math.sin(a))); nuts.append(bpy.context.active_object)
    put('palm_nuts', nuts, MAT['nut'])

# ---------------- broadleaf tree: forked trunk and leaf-card clusters
def tree():
    tr = [cyl(.2, .14, 2.6, (0, 1.3, 0), 10)]
    for a, tilt in ((0, .55), (2.1, .6), (4.2, .5)):
        o = cyl(.11, .05, 2.0, (0, 0, 0), 8); o.rotation_euler = (0, 0, 0)
        o.matrix_world = Matrix.Translation(B(math.cos(a) * .45, 3.2, math.sin(a) * .45)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
        tr.append(o)
    put('tree_trunk', tr, MAT['tbark'])
    cards = []
    centers = [(0, 4.6, 0, 1.9), (1.1, 4.0, .4, 1.4), (-1.0, 4.1, .5, 1.4), (.2, 4.2, -1.1, 1.4), (.0, 5.4, .1, 1.3), (-.6, 3.6, -.6, 1.2), (.8, 3.5, -.5, 1.2)]
    for cx, cy, cz, r in centers:
        for k in range(7):
            bpy.ops.mesh.primitive_plane_add(size=r * 1.6); o = bpy.context.active_object
            o.rotation_euler = (random.uniform(0, 3.14), random.uniform(0, 3.14), random.uniform(0, 3.14))
            o.location = B(cx + random.uniform(-.4, .4) * r, cy + random.uniform(-.3, .3) * r, cz + random.uniform(-.4, .4) * r)
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); cards.append(o)
    put('tree_leaves', cards, MAT['leaves'])

# ---------------- cobra-head street lamp; arm reaches +z over the road
def lamp():
    p = [cyl(.16, .14, .5, (0, .25, 0), 8), cyl(.11, .065, 7.4, (0, 4.1, 0), 8)]
    pts = [Vector((0, 7.6, 0)), Vector((0, 8.1, .5)), Vector((0, 8.25, 1.4)), Vector((0, 8.2, 2.1))]
    for a, b2 in zip(pts, pts[1:]):
        d = b2 - a; o = cyl(.05, .045, d.length, tuple((a + b2) / 2), 8)
        dd = Vector(B(*d)).normalized(); o.rotation_euler = Vector((0, 0, 1)).rotation_difference(dd).to_euler(); bpy.ops.object.transform_apply(rotation=True)
        p.append(o)
    head = box(.36, .16, .78, (0, 8.15, 2.45), .05); p.append(head)
    put('lamp_pole', p, MAT['pole'])
    put('lamp_lens', [box(.28, .03, .62, (0, 8.06, 2.47), .01)], MAT['lens'])

# ---------------- traffic signal: pole, mast arm over the road (+z), heads facing +x traffic
def signal():
    p = [cyl(.14, .12, .4, (0, .2, 0), 10), cyl(.1, .085, 6.3, (0, 3.35, 0), 10), cyl(.07, .05, 5.2, (0, 6.2, 2.6), 10, rot=(math.pi / 2, 0, 0))]
    put('signal_pole', p, MAT['yellow'])
    bodies, reds, ambers, greens = [], [], [], []
    for z, y in ((2.6, 5.55), (4.6, 5.55), (0.0, 2.8)):
        bodies.append(box(.34, 1.0, .3, (0, y, z), .03))
        for i, (lst, dy) in enumerate(((reds, .3), (ambers, 0), (greens, -.3))):
            bodies.append(box(.04, .06, .3, (.19, y + dy + .13, z), 0))      # visor
            lst.append(cyl(.11, .11, .03, (.17, y + dy, z), 16, rot=(0, math.pi / 2, 0)))
    put('signal_body', bodies, MAT['sig']); put('signal_red', reds, MAT['red']); put('signal_amber', ambers, MAT['amber']); put('signal_green', greens, MAT['green'])

# ---------------- fire hydrant
def hydrant():
    h = [cyl(.17, .17, .08, (0, .04, 0), 16), cyl(.13, .12, .5, (0, .33, 0), 16), cyl(.15, .15, .06, (0, .6, 0), 16), cyl(.13, .06, .14, (0, .69, 0), 16)]
    for a in (0, math.pi):
        h.append(cyl(.055, .055, .14, (math.cos(a) * .17, .4, math.sin(a) * .17), 12, rot=(0, math.pi / 2, 0)))
    h.append(cyl(.075, .075, .1, (0, .38, .17), 12, rot=(math.pi / 2, 0, 0)))
    put('hydrant', h, MAT['hydrant'])
    put('hydrant_caps', [cyl(.025, .025, .04, (0, .78, 0), 6)], MAT['chrome'])

# ---------------- bench, back to the buildings (-z), facing the road (+z)
def bench():
    slats = [box(1.8, .04, .1, (0, .46, z), .008) for z in (-.17, -.05, .07, .19)]
    slats += [box(1.8, .1, .04, (0, y, -.27), .008, rot=(math.radians(-12), 0, 0)) for y in (.62, .76, .9)]
    put('bench_wood', slats, MAT['wood'])
    legs = []
    for x in (-.78, .78):
        legs += [box(.05, .46, .05, (x, .23, .17), .01), box(.05, .9, .05, (x, .45, -.25), .01, rot=(math.radians(-12), 0, 0)), box(.05, .05, .5, (x, .43, -.02), .01), box(.05, .05, .4, (x, .66, .02), .01)]
    put('bench_iron', legs, MAT['iron'])

# ---------------- litter bin
def litter():
    b = cyl(.27, .25, .9, (0, .45, 0), 18, cap=False); m = b.modifiers.new('s', 'SOLIDIFY'); m.thickness = .02
    put('bin_body', [b, cyl(.3, .3, .06, (0, .93, 0), 18), cyl(.26, .26, .02, (0, .02, 0), 18)], MAT['bin'])
    put('bin_trim', [cyl(.28, .28, .03, (0, .8, 0), 18, cap=False), cyl(.28, .28, .03, (0, .15, 0), 18, cap=False)], MAT['chrome'])

# ---------------- bus shelter, open to the road (+z)
def shelter():
    f = [box(.07, 2.3, .07, (x, 1.15, z), .01) for x in (-1.7, 1.7) for z in (-.6, .6)]
    f += [box(3.6, .1, 1.5, (0, 2.35, 0), .02), box(3.4, .05, .06, (0, .45, -.55), 0)]
    f += [box(3.3, .05, .38, (0, .48, -.38), .01)]          # seat
    put('shelter_frame', f, MAT['chrome'])
    put('shelter_glass', [box(3.3, 1.9, .02, (0, 1.3, -.62)), box(.02, 1.9, 1.1, (-1.7, 1.3, -.05))], MAT['glass'])
    put('shelter_ad', [box(.04, 1.6, 1.0, (1.7, 1.25, -.05))], MAT['ad'])
    put('shelter_base', [box(3.8, .06, 1.7, (0, .03, 0))], MAT['concrete'])


# ---------------- dumpster, lids toward the street side (+z)
def dumpster():
    body = [box(1.9, 1.05, 1.1, (0, .62, 0), .04)]
    body += [box(.06, .3, 1.1, (x, .55, 0), .01) for x in (-.97, .97)]          # side ribs
    body += [box(1.9, .08, .06, (0, .3, z), .01) for z in (-.56, .56)]
    put('dumpster_body', body, MAT['dgreen'])
    lids = [box(.93, .05, 1.16, (x, 1.18, -.03), .02, rot=(math.radians(-6), 0, 0)) for x in (-.48, .48)]
    for x in (-.8, .8):
        for z in (-.42, .42): lids.append(cyl(.08, .08, .06, (x, .08, z), 12, rot=(0, math.pi / 2, 0)))
    put('dumpster_lids', lids, MAT['blackplastic'])

# ---------------- parking meter
def meter():
    put('meter_post', [cyl(.035, .035, 1.15, (0, .575, 0), 10), box(.18, .32, .14, (0, 1.32, 0), .03), cyl(.09, .09, .14, (0, 1.5, 0), 16, rot=(math.pi / 2, 0, 0))], MAT['meter'])
    put('meter_glass', [box(.12, .1, .01, (0, 1.42, .071), .005), cyl(.07, .07, .01, (0, 1.5, .072), 16, rot=(math.pi / 2, 0, 0))], MAT['meterglass'])

# ---------------- newspaper box (front faces +z)
def newsbox():
    b = box(.48, 1.0, .42, (0, .55, 0), .03)
    me = b.data
    put('news_box', [b, box(.44, .05, .38, (0, 1.07, 0), .015), box(.08, .05, .08, (-.18, .03, -.15)), box(.08, .05, .08, (.18, .03, -.15)), box(.08, .05, .08, (-.18, .03, .15)), box(.08, .05, .08, (.18, .03, .15))], MAT['blackplastic'])
    bpy.ops.mesh.primitive_plane_add(size=1); f = bpy.context.active_object; f.scale = (.44, .92, 1); f.rotation_euler = (math.pi / 2, 0, 0); f.location = B(0, .56, .212)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    put('news_front', [f], MAT['news'])

# ---------------- concrete planter with a shrub
def planter():
    p = box(1.2, .5, 1.2, (0, .25, 0), .04)
    put('planter_box', [p, box(1.28, .06, 1.28, (0, .51, 0), .02)], MAT['concrete'])
    cards = []
    for k in range(16):
        bpy.ops.mesh.primitive_plane_add(size=random.uniform(.7, 1.0)); o = bpy.context.active_object
        o.rotation_euler = (random.uniform(0, 3.14), random.uniform(0, 3.14), random.uniform(0, 3.14))
        o.location = B(random.uniform(-.25, .25), random.uniform(.85, 1.25), random.uniform(-.25, .25))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); cards.append(o)
    put('planter_shrub', cards, MAT['leaves'])

# ---------------- phone kiosk (generic, faces +z)
def kiosk():
    put('kiosk_frame', [cyl(.06, .06, 2.2, (0, 1.1, -.25), 10), box(.75, .08, .6, (0, 2.24, -.02), .02), box(.7, 1.0, .05, (0, 1.4, -.25), .01),
                        box(.32, .46, .14, (0, 1.38, -.17), .03)], MAT['kiosk'])
    put('kiosk_panel', [box(.66, .16, .02, (0, 2.08, .27), .005), box(.2, .26, .02, (0, 1.4, -.095), .005)], MAT['meterglass'])

# ---------------- a pile of trash bags
def bags():
    out = []
    for x, z, r in ((0, 0, .32), (.42, .12, .28), (-.36, .15, .27), (.1, -.36, .26), (.2, .1, .22)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=B(x, r * .8, z)); o = bpy.context.active_object
        for v in o.data.vertices: v.co *= random.uniform(.85, 1.12)
        o.scale = (1, 1, .82); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); out.append(o)
        out.append(cyl(.03, .07, .12, (x, r * 1.55, z), 8))
    put('trash_bags', out, MAT['bag'])

# ---------------- parked moped, nose toward +z
def moped():
    shell = [box(.3, .62, .14, (0, .62, .7), .05, rot=(math.radians(14), 0, 0)),     # front apron and leg shield
             box(.34, .3, .66, (0, .56, -.3), .08),                                       # rear body over the engine
             box(.26, .07, .62, (0, .3, .12), .03),                                       # floorboard
             box(.22, .2, .3, (0, .95, .84), .06, rot=(math.radians(-10), 0, 0)),        # headlight nose
             box(.12, .16, .14, (0, .32, .74), .03)]                                      # front mudguard
    for o in shell:
        sd = o.modifiers.new('s', 'SUBSURF'); sd.levels = 2
    put('moped_body', shell, MAT['scooter'])
    trim = [box(.27, .1, .56, (0, .76, -.25), .04), cyl(.016, .016, .62, (0, 1.06, .74), 8, rot=(0, math.pi / 2, 0)), cyl(.022, .022, .5, (0, .82, .74), 8, rot=(math.radians(-18), 0, 0))]
    put('moped_trim', trim, MAT['blackplastic'])
    tyres = [cyl(.2, .2, .1, (0, .2, z), 18, rot=(0, math.pi / 2, 0)) for z in (.68, -.52)]
    put('moped_tyres', tyres, MAT['rubber'])
    put('moped_chrome', [cyl(.11, .11, .11, (0, .2, z), 12, rot=(0, math.pi / 2, 0)) for z in (.68, -.52)] + [cyl(.05, .05, .07, (0, 1.0, .9), 10, rot=(math.pi / 2, 0, 0))], MAT['chrome'])

palm(); tree(); lamp(); signal(); hydrant(); bench(); litter(); shelter()
dumpster(); meter(); newsbox(); planter(); kiosk(); bags(); moped()
for o in list(bpy.data.objects):
    if o.name not in parts: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True, export_image_format='AUTO')
print('EXPORTED', out, {k: len(v.data.polygons) for k, v in parts.items()})
