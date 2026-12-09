"""Sunreach Bay traffic sedan and police cruiser: an original four-door body built from
parametric sections in Blender, fitted with the CC BY 4.0 wheel assemblies of CarConcept.

Game axes: x = left, y = up, z = forward. Blender axes: (x, -z, y), so the glTF export
comes out with +Z forward and +Y up, the convention js/cars.js uses.
Run: python3 build_sedan.py <CarConcept.glb> <out_dir> <tex_dir>
"""
import sys, math
import numpy as np
from scipy.interpolate import PchipInterpolator as P
import bpy, bmesh
from mathutils import Vector, Matrix

concept, out_dir, tex_dir = sys.argv[-4:-1]
KINDS = sys.argv[-1].split(',')

# ---------------------------------------------------------------- shape, per vehicle
CFG = {
  'suv': dict(ZF=2.40, ZR=-2.40, AXF=1.45, AXR=-1.42, WR=.37, HW=.96, ARCH=.445, TF=(1.75, 3.2), TR=(-1.95, 6.5),
    bottom=([-2.40, -2.1, -1.7, 1.75, 2.1, 2.40], [.44, .36, .33, .33, .36, .40]),
    top=([-2.40, -2.36, -2.2, -1.5, 0, .95, 1.5, 2.05, 2.3, 2.40], [1.0, 1.06, 1.1, 1.1, 1.08, 1.07, 1.035, .98, .92, .84]),
    roof=([-2.30, -2.22, -2.0, -1.2, 0, .45, .78, 1.0], [0, .52, .68, .72, .72, .70, .40, 0]), cab=(-2.30, 1.0),
    win=dict(a_foot=.88, b=(-.2, -.1), c=(-1.25, -1.15), c_pillar=-2.0, wind=.45, rear=-2.08, side_top=.86), wt=.80, wb=.88,
    seams_v=[.97, -.15, -1.2], seams_t=[2.08], handles=(.35, -.8), mirror=.86, dash=.66, seat=.1, rear_seat=-.95, track=.82, prof='sedan'),
  # a compact five-door hatchback: short nose, upright tail, low roof
  'hatch': dict(ZF=2.00, ZR=-1.98, AXF=1.27, AXR=-1.27, WR=.33, HW=.88, ARCH=.40, TF=(1.45, 3.2), TR=(-1.62, 6.5),
    bottom=([-1.98, -1.7, -1.4, 1.4, 1.75, 2.0], [.40, .33, .30, .30, .33, .38]),
    top=([-1.98, -1.95, -1.8, -1.2, 0, .6, 1.1, 1.6, 1.85, 2.0], [.92, .96, .98, .98, .96, .95, .92, .86, .80, .72]),
    roof=([-1.90, -1.84, -1.65, -1.0, 0, .3, .6, .8], [0, .42, .52, .56, .56, .54, .30, 0]), cab=(-1.90, .8),
    win=dict(a_foot=.78, b=(-.25, -.15), c=(-1.25, -1.15), c_pillar=-1.62, wind=.4, rear=-1.68, side_top=.78), wt=.74, wb=.84,
    seams_v=[.82, -.2, -1.2], seams_t=[1.75], handles=(.3, -.85), mirror=.8, dash=.6, seat=.05, rear_seat=-.85, track=.78, prof='sedan'),
  'pickup': dict(ZF=2.65, ZR=-2.65, AXF=1.66, AXR=-1.62, WR=.385, HW=.97, ARCH=.46, TF=(1.95, 3.0), TR=(-2.45, 9.0),
    bottom=([-2.65, -2.3, -1.9, 2.0, 2.3, 2.65], [.48, .45, .40, .40, .42, .44]),
    top=([-2.65, -2.55, -.64, -.58, -.3, 1.0, 1.6, 2.2, 2.5, 2.65], [.64, .66, .66, 1.10, 1.12, 1.11, 1.08, 1.02, .94, .84]),
    roof=([-.56, -.50, -.3, .4, .76, 1.0], [0, .58, .66, .66, .38, 0]), cab=(-.56, 1.0),
    win=dict(a_foot=.9, b=(9, 9), c=(9, 9), c_pillar=-.42, wind=.45, rear=-.44, side_top=.86), wt=.80, wb=.90,
    seams_v=[.96, -.42], seams_t=[2.3], handles=(-.2,), mirror=.9, dash=.68, seat=.08, rear_seat=None, track=.84, prof='sedan',
    bed=(-2.62, -.60, .66, 1.12)),
  'van': dict(ZF=2.70, ZR=-2.70, AXF=1.88, AXR=-1.58, WR=.36, HW=1.0, ARCH=.43, TF=(2.0, 3.0), TR=(-2.58, 12.0),
    bottom=([-2.70, -2.4, -2.0, 2.1, 2.4, 2.70], [.36, .33, .32, .32, .34, .36]),
    top=([-2.70, -2.62, 1.3, 1.8, 2.3, 2.55, 2.70], [1.02, 1.1, 1.1, 1.04, .95, .86, .74]),
    roof=([-2.68, -2.63, -2.52, .7, 1.05, 1.3, 1.42], [0, 1.0, 1.13, 1.14, 1.05, .55, 0]), cab=(-2.68, 1.42),
    win=dict(a_foot=1.36, b=(9, 9), c=(9, 9), c_pillar=.62, wind=1.1, rear=-99, side_top=.62), wt=.94, wb=.995,
    seams_v=[1.33, .6, .55, -.6], seams_t=[2.42], handles=(.75, -.05), mirror=1.3, dash=1.05, seat=.55, rear_seat=None, track=.86, prof='box',
    livery=(-2.35, .35)),
}
def configure(kind):
    global ZF, ZR, AXF, AXR, WR, HW, ARCH, C, bottom, top, ROOF, SEAMS_V, SEAMS_T, zs
    C = CFG[kind]; ZF, ZR, AXF, AXR, WR, HW, ARCH = (C[k] for k in ('ZF', 'ZR', 'AXF', 'AXR', 'WR', 'HW', 'ARCH'))
    bottom = P(*C['bottom']); top = P(*C['top']); ROOF = P(*C['roof'])
    SEAMS_V, SEAMS_T = C['seams_v'], C['seams_t']
    z = list(np.linspace(ZR, ZF, 170))
    for q in SEAMS_V + SEAMS_T: z += [q - .011, q - .004, q, q + .004, q + .011]
    z += list(np.linspace(ZF - .12, ZF, 10)) + list(np.linspace(ZR, ZR + .12, 10))
    if 'bed' in C: z += [C['bed'][1] - .02, C['bed'][1], C['bed'][1] + .02]
    zs = np.array(sorted(set(np.round(z, 4))))

def halfwidth(z):
    (f0, pf), (r0, pr) = C['TF'], C['TR']
    if z > f0: t = min(1, (z - f0) / (ZF - f0)); return HW * (1 - t ** pf) ** (1 / pf)
    if z < r0: t = min(1, (r0 - z) / (r0 - ZR)); return HW * (1 - t ** pr) ** (1 / pr)
    return HW
# half cross-section, top centre round to bottom centre, as fractions of half width and height
SEC = np.array([(0, 1.03), (.45, 1.02), (.72, .995), (.87, .965), (.94, .92), (.972, .86), (.985, .80),
                (.998, .74), (1.0, .60), (.996, .45), (.985, .30), (.965, .17), (.93, .08), (.85, .025), (.6, .0), (0, -.004)])
def resample(pts, n):
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    q = np.linspace(0, seg[-1], n)
    return np.c_[np.interp(q, seg, pts[:, 0]), np.interp(q, seg, pts[:, 1])], q / seg[-1]
half, sparam = resample(SEC, 44)

def groove(z, sx, sy, x, y):
    """Depth of the pressed shut lines at a body point (metres, inward)."""
    d = 0.0
    side = sx > .93 and .14 < sy < .93
    for s in SEAMS_V:
        if side and abs(z - s) < .006:
            d = max(d, .0045)
    topband = sy > .93
    for s in SEAMS_T:
        if topband and abs(z - s) < .006: d = max(d, .0045)
    # hood and boot shut lines run along the top edge
    if (z > C['cab'][1] - .01 and z < SEAMS_T[0]) and abs(sy - .965) < .012 and abs(sx - .87) < .03: d = max(d, .004)
    return d

def body_point(z, sx, sy):
    w, yb, yt = halfwidth(z), float(bottom(z)), float(top(z))
    return sx * w, yb + sy * (yt - yb)

# ---------------------------------------------------------------- materials
MAT = ['Paint', 'Glass', 'Trim', 'Chrome', 'Headlight', 'Taillight', 'Grille', 'Underbody', 'Interior',
       'Plate', 'Indicator', 'PaintSecondary', 'SirenRed', 'SirenBlue', 'Decal', 'Seat', 'Reflector']
def new_mat(name, color, rough, metal=0., **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if 'coat' in kw: b.inputs['Coat Weight'].default_value = kw['coat']; b.inputs['Coat Roughness'].default_value = .05
    if 'emit' in kw: b.inputs['Emission Color'].default_value = (*kw['emit'], 1); b.inputs['Emission Strength'].default_value = kw.get('es', 1)
    if 'alpha' in kw: b.inputs['Alpha'].default_value = kw['alpha']; m.surface_render_method = 'BLENDED'
    if 'tex' in kw:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(kw['tex'])
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if kw.get('texalpha'): m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
    if 'normal' in kw:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(kw['normal']); t.image.colorspace_settings.name = 'Non-Color'
        nm = m.node_tree.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = kw.get('ns', 1)
        m.node_tree.links.new(t.outputs['Color'], nm.inputs['Color']); m.node_tree.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

def make_materials(police):
    s = lambda c: tuple((v / 255) ** 2.2 for v in c)
    return [
        new_mat('Paint', s((200, 200, 200)), .35, .45, coat=1),
        new_mat('Glass', s((18, 24, 30)), .05, .0, alpha=.45),
        new_mat('Trim', s((14, 14, 16)), .35),
        new_mat('Chrome', s((230, 232, 236)), .12, 1.),
        new_mat('Headlight', s((235, 238, 240)), .08, .6, emit=s((255, 246, 225)), es=.15),
        new_mat('Taillight', s((150, 10, 12)), .18, .0, emit=s((255, 30, 25)), es=.5),
        new_mat('Grille', s((16, 17, 19)), .5, .3, normal=tex_dir + '/grille_n.png', ns=1.0),
        new_mat('Underbody', s((10, 10, 11)), .9),
        new_mat('Interior', s((38, 36, 34)), .8),
        new_mat('Plate', (1, 1, 1), .5, tex=tex_dir + ('/plate_police.png' if police else '/plate.png')),
        new_mat('Indicator', s((255, 140, 20)), .2, emit=s((255, 120, 10)), es=.25),
        new_mat('PaintSecondary', s((14, 15, 17)), .3, .35, coat=1),
        new_mat('SirenRed', s((120, 0, 0)), .2, emit=s((255, 16, 16)), es=0),
        new_mat('SirenBlue', s((0, 0, 110)), .2, emit=s((32, 96, 255)), es=0),
        new_mat('Decal', (1, 1, 1), .4, tex=tex_dir + ('/police_door.png' if police else '/courier_livery.png'), texalpha=True),
        new_mat('Seat', s((52, 50, 48)), .85),
        new_mat('Reflector', s((160, 20, 15)), .3),
    ]
M = {n: i for i, n in enumerate(MAT)}

def body_material(z, sx, sy, x, y, police):
    ax = abs(x)
    if sy < .02: return M['Underbody']
    if z > ZF - .47:                                # front fascia
        if z > ZF - .33 and .70 < sy < .92 and .34 < ax < .84: return M['Headlight']
        if .48 < sy < .70 and ax < .46: return M['Grille']
        if .05 < sy < .24 and ax < .6: return M['Grille']
        if .30 < sy < .40 and .60 < ax < .80 and z > ZF - .24: return M['Indicator']
        if sy < .3: return M['Trim']
    if z < ZR + .39:                                # rear fascia
        if C['prof'] == 'box' and z < ZR + .29 and .25 < sy < .95 and ax > .84 * HW: return M['Taillight']
        if C['prof'] != 'box' and 'bed' not in C and z < ZR + .29 and .58 < sy < .86 and ax > .44 * HW: return M['Taillight']
        if .30 < sy < .36 and ax > .62: return M['Reflector']
        if sy < .22: return M['Trim']
    if sy < .12 and C['prof'] != 'box': return M['Trim']           # rocker trim
    if police and (z > 1.0 or z < -1.0): return M['PaintSecondary']
    return M['Paint']

# ---------------------------------------------------------------- mesh builder
class Builder:
    def __init__(self, name):
        self.bm = bmesh.new(); self.name = name; self.uv = self.bm.loops.layers.uv.new()
    def v(self, x, y, z): return self.bm.verts.new((x, -z, y))
    def face(self, vs, mat, uvs=None):
        try: f = self.bm.faces.new(vs)
        except ValueError: return None
        f.material_index = mat
        if uvs:
            for l, uv in zip(f.loops, uvs): l[self.uv].uv = uv
        return f
    def finish(self, mats, smooth_angle=48):
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free()
        ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob)
        for m in mats: me.materials.append(m)
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle)); ob.select_set(False)
        return ob

def in_arch(x, y, z):
    if abs(x) < .5: return False
    for ax in (AXF, AXR):
        if math.hypot(z - ax, y - WR) < ARCH: return True
    return False

def build_body(mats, police):
    B = Builder('Body'); n = len(half)
    sec = np.r_[half, half[::-1][1:-1] * [-1, 1]]          # full ring: right side mirrored
    sp = np.r_[sparam, sparam[::-1][1:-1]]
    ring_n = len(sec)
    grid = []
    for z in zs:
        ring = []
        for k in range(ring_n):
            sx, sy = sec[k]; x, y = body_point(z, sx, sy); asx = abs(sx)
            d = groove(z, asx, sy, x, y)
            # wheel-arch flare: push the fender out around each arch
            for ax in (AXF, AXR):
                r = math.hypot(z - ax, y - WR)
                if asx > .9 and ARCH < r < ARCH + .09 and y > .2: x += math.copysign(.022 * (1 - (r - ARCH) / .09), x)
            if d and asx > .3:
                if sy > .93: y -= d
                else: x -= math.copysign(d, x)
            ring.append(Vector((x, y, z)))
        grid.append(ring)
    # snap vertices near an arch onto the arch circle so the cut edge is clean
    verts = [[None] * ring_n for _ in zs]
    for i, z in enumerate(zs):
        for k in range(ring_n):
            p = grid[i][k]
            if abs(p.x) > .5:
                for ax in (AXF, AXR):
                    dz, dy = p.z - ax, p.y - WR; r = math.hypot(dz, dy)
                    if ARCH - .035 < r < ARCH + .02 and dy > -.12:
                        p.z = ax + dz / r * ARCH; p.y = WR + dy / r * ARCH
            verts[i][k] = B.v(p.x, p.y, p.z)
    for i in range(len(zs) - 1):
        for k in range(ring_n):
            k2 = (k + 1) % ring_n
            q = [grid[i][k], grid[i + 1][k], grid[i + 1][k2], grid[i][k2]]
            c = sum(q, Vector()) / 4
            if in_arch(c.x, c.y, c.z) and c.y > .12: continue
            sx = (abs(sec[k][0]) + abs(sec[k2][0])) / 2; sy = (sec[k][1] + sec[k2][1]) / 2
            mat = body_material(c.z, sx, sy, c.x, c.y, police)
            uvs = [((p.x + 1) / 2, (p.y) / 1.2) for p in q] if c.z > 0 else [((p.z + 2.7) / 5.4, p.y / 1.2) for p in q]
            B.face([verts[i][k], verts[i + 1][k], verts[i + 1][k2], verts[i][k2]][::-1], mat, uvs)
    return B.finish(mats, 40)

# glasshouse: windscreen, side glass, rear screen, roof and pillars
def build_cabin(mats, police):
    B = Builder('Cabin')
    W_ = C['win']; c0, c1 = C['cab']
    marks = [W_['a_foot'], W_['c_pillar'], *W_['b'], *W_['c']]
    gz = np.array(sorted(set(np.round(list(np.linspace(c0, c1, 110)) + [m + d for m in marks for d in (-.005, .005)], 4))))
    gz = gz[(gz >= c0) & (gz <= c1)]
    prof = np.array([(1.0, 0), (.99, .06), (.97, .25), (.94, .55), (.91, .82), (.88, .93), (.84, .985), (.76, 1.0), (.5, 1.02), (0, 1.03)]) if C['prof'] == 'sedan' else \
           np.array([(1.0, 0), (1.0, .06), (.995, .4), (.99, .8), (.97, .93), (.93, .985), (.85, 1.0), (.5, 1.01), (0, 1.012)])
    pr, pp = resample(prof, 22)
    ring = np.r_[pr, pr[::-1][1:] * [-1, 1]]; ps = np.r_[pp, pp[::-1][1:]]
    grid = []
    for z in gz:
        base = float(top(z)) - .012; h = max(0., float(ROOF(z))); wb = halfwidth(z) * C['wb']; wt = min(C['wt'], wb)
        row = []
        for sx, sy in ring:
            w = wb + (wt - wb) * min(1, sy / .9); y = base + sy * h
            row.append(B.v(math.copysign(abs(sx) * w, sx), y, z))
        grid.append(row)
    n = len(ring)
    for i in range(len(gz) - 1):
        zc = (gz[i] + gz[i + 1]) / 2
        for k in range(n - 1):
            s = (ps[k] + ps[k + 1]) / 2; sy = (ring[k][1] + ring[k + 1][1]) / 2
            if sy < .05: mat = M['Chrome'] if C['prof'] == 'sedan' else M['Trim']   # waist trim
            elif sy < W_['side_top']:                                          # side
                if W_['b'][0] < zc < W_['b'][1] or W_['c'][0] < zc < W_['c'][1]: mat = M['Trim']   # B and C pillars
                elif zc < W_['c_pillar'] or zc > W_['a_foot']: mat = M['Paint']                    # rear quarter / A-pillar foot
                else: mat = M['Glass']
                if mat == M['Glass'] and sy > W_['side_top'] - .06: mat = M['Trim']                # window frame rubber
            elif sy < .99: mat = M['Paint']                                    # roof rails and A/C pillars
            else:
                mat = M['Glass'] if (zc > W_['wind'] or zc < W_['rear']) else M['Paint']
                if mat == M['Glass'] and abs(ring[k][0]) > .70: mat = M['Paint']
            B.face([grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k + 1]][::-1], mat)
    return B.finish(mats, 35)

# ---------------------------------------------------------------- parts
def box(name, size, loc, mat, bevel=.01, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object; o.name = name; o.scale = (size[0], size[2], size[1])
    o.location = (loc[0], -loc[2], loc[1])
    if rot: o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 3; m.limit_method = 'ANGLE'
    o.data.materials.append(mat); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35)); return o

def cyl(name, r, depth, loc, axis, mat, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts)
    o = bpy.context.active_object; o.name = name; o.location = (loc[0], -loc[2], loc[1])
    o.rotation_euler = {'x': (0, math.pi / 2, 0), 'z': (math.pi / 2, 0, 0), 'y': (0, 0, 0)}[axis]
    o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o

def plate(name, z, y, mat, front):
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.active_object; o.name = name
    o.scale = (.52, .12, 1); o.rotation_euler = (math.pi / 2, 0, 0 if front else math.pi)
    o.location = (0, -z, y); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.data.materials.append(mat); return o

def arch_liners(mat):
    parts = []
    for ax in (AXF, AXR):
        for sgn in (1, -1):
            bpy.ops.mesh.primitive_cylinder_add(radius=ARCH + .005, depth=.36, vertices=40, end_fill_type='NOTHING')
            o = bpy.context.active_object; o.location = (sgn * (HW - .18), -ax, WR); o.rotation_euler = (0, math.pi / 2, 0)
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if o.location.z + v.co.z < float(bottom(ax)) + .03], context='VERTS')
            bm.to_mesh(o.data); bm.free()
            # inner wall
            bpy.ops.mesh.primitive_circle_add(radius=ARCH, vertices=40, fill_type='NGON', location=(sgn * (HW - .35), -ax, WR), rotation=(0, math.pi / 2, 0))
            w = bpy.context.active_object; bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
            bm = bmesh.new(); bm.from_mesh(w.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, float(bottom(ax)) + .03 - WR), plane_no=(0, 0, 1), clear_inner=True); bm.to_mesh(w.data); bm.free()
            for q in (o, w): q.data.materials.append(mat); parts.append(q)
    return parts

def mirrors(mats):
    out = []; z = C['mirror']; y = float(top(z)) + .07; big = C['prof'] == 'box'
    hs = (.12, .30, .10) if big else (.20, .11, .085)
    for sgn in (1, -1):
        out.append(box('MirrorHousing', hs, (sgn * (HW + .1), y + (.12 if big else 0), z), mats[M['Paint'] if not big else M['Trim']], .03))
        out.append(box('MirrorArm', (.12, .04, .05), (sgn * (HW + .0), y - .03, z), mats[M['Trim']], .01))
        out.append(box('MirrorGlass', (hs[0] - .03, hs[1] - .025, .01), (sgn * (HW + .1), y + (.12 if big else 0), z - hs[2] / 2 - .004), mats[M['Chrome']], .003))
    return out

def interior(mats):
    out = []; d, st = C['dash'], C['seat']; fy = float(bottom(0)) + .14; sy = fy + .22
    for x in (.40, -.40):
        out.append(box('SeatF', (.50, .14, .50), (x, sy, st), mats[M['Seat']], .05))
        out.append(box('SeatFBack', (.50, .62, .13), (x, sy + .34, st - .3), mats[M['Seat']], .05, rot=(-.22, 0, 0)))
        out.append(box('Headrest', (.26, .16, .10), (x, sy + .72, st - .38), mats[M['Seat']], .04))
    if C['rear_seat'] is not None:
        rz = C['rear_seat']
        out.append(box('SeatR', (1.2, .14, .48), (0, sy - .02, rz), mats[M['Seat']], .05))
        out.append(box('SeatRBack', (1.2, .5, .13), (0, sy + .26, rz - .27), mats[M['Seat']], .05, rot=(-.2, 0, 0)))
    dy = float(top(d)) - .1
    out.append(box('Dash', (1.42 * HW / .915, .2, .36), (0, dy, d), mats[M['Interior']], .06))
    out.append(box('Console', (.24, .26, .9), (0, sy + .04, st + .2), mats[M['Interior']], .04))
    out.append(box('Floor', (2 * HW - .2, .04, 2.4), (0, fy, st - .3), mats[M['Interior']], 0))
    bpy.ops.mesh.primitive_torus_add(major_radius=.19, minor_radius=.022, location=(.40, -(d - .2), dy + .14), rotation=(math.radians(62), 0, 0))
    o = bpy.context.active_object; o.name = 'SteeringWheel'; o.data.materials.append(mats[M['Trim']]); bpy.ops.object.shade_smooth(); out.append(o)
    if C['prof'] == 'box':   # bulkhead behind the cab, so the empty cargo bay does not show through the windows
        out.append(box('Bulkhead', (2 * HW - .08, 1.9, .04), (0, 1.15, C['win']['c_pillar'] - .05), mats[M['Interior']], 0))
    return out

def bed(mats):
    """Pickup load bed: liner, inner walls, rails and tailgate."""
    z0, z1, fl, rail = C['bed']; L = z1 - z0; w = HW - .035; out = []
    out.append(box('BedFloor', (2 * w - .1, .04, L), (0, fl + .02, (z0 + z1) / 2), mats[M['Underbody']], .005))
    for sgn in (1, -1):
        out.append(box('BedWall', (.07, rail - fl, L), (sgn * w, (fl + rail) / 2, (z0 + z1) / 2), mats[M['Paint']], .015))
        out.append(box('BedLinerSide', (.02, rail - fl - .04, L - .06), (sgn * (w - .05), (fl + rail) / 2, (z0 + z1) / 2), mats[M['Underbody']], 0))
        out.append(box('BedRail', (.1, .035, L + .02), (sgn * w, rail + .015, (z0 + z1) / 2), mats[M['Trim']], .008))
        out.append(box('TailLamp', (.05, .32, .1), (sgn * (w - .01), rail - .22, z0 - .02), mats[M['Taillight']], .01))
    out.append(box('BedFront', (2 * w, rail - fl, .07), (0, (fl + rail) / 2, z1 - .02), mats[M['Paint']], .015))
    out.append(box('Tailgate', (2 * w - .16, rail - fl - .02, .07), (0, (fl + rail) / 2, z0 + .01), mats[M['Paint']], .015))
    out.append(box('TailgateHandle', (.22, .05, .02), (0, rail - .1, z0 - .03), mats[M['Trim']], .005))
    out.append(box('RearBumper', (2 * HW - .1, .16, .18), (0, float(bottom(ZR)) + .05, ZR + .02), mats[M['Chrome']], .02))
    return out

def livery(mats):
    """Courier graphics on the van's cargo sides."""
    B = Builder('Livery'); z0, z1 = C['livery']; y0, y1 = float(top(0)) + .12, float(top(0)) + .95
    zz = np.linspace(z0, z1, 30); yy = np.linspace(y0, y1, 8)
    for sgn in (1, -1):
        g = [[None] * len(yy) for _ in zz]
        for i, z in enumerate(zz):
            base = float(top(z)) - .012; h = float(ROOF(z)); wb = halfwidth(z) * C['wb']; wt = min(C['wt'], wb)
            for j, y in enumerate(yy):
                q = (y - base) / h; w = wb + (wt - wb) * min(1, q / .9)
                g[i][j] = B.v(sgn * (w + .006), y, z)
        for i in range(len(zz) - 1):
            for j in range(len(yy) - 1):
                u0, u1 = (zz[i] - z0) / (z1 - z0), (zz[i + 1] - z0) / (z1 - z0)
                if sgn > 0: u0, u1 = 1 - u0, 1 - u1
                v0, v1 = j / (len(yy) - 1), (j + 1) / (len(yy) - 1)
                vs = [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]; uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                if sgn > 0: vs, uv = vs[::-1], uv[::-1]
                B.face(vs, M['Decal'], uv)
    return B.finish(mats, 60)

def details(mats, police):
    out = []
    for sgn in (1, -1):
        x = sgn * (HW + .006)
        hy = float(bottom(0)) + .62 * (float(top(0)) - float(bottom(0)))
        for z in C['handles']: out.append(box('Handle', (.014, .032, .15), (x, hy, z), mats[M['Chrome']], .006))
        mz = ZF - .45; out.append(box('SideMarker', (.008, .03, .07), (sgn * (halfwidth(mz) + .002), float(bottom(mz)) + .3, mz), mats[M['Indicator']], .003))
    yb, yt = float(bottom(ZF)), float(top(ZF)); out.append(plate('PlateFront', ZF + .012, yb + .3 * (yt - yb), mats[M['Plate']], True))
    if 'bed' in C: out.append(plate('PlateRear', C['bed'][0] - .06, float(bottom(ZR)) + .22, mats[M['Plate']], False))
    else: yb, yt = float(bottom(ZR)), float(top(ZR)); out.append(plate('PlateRear', ZR - .012, yb + .42 * (yt - yb), mats[M['Plate']], False))
    out.append(cyl('Exhaust', .04, .12, (-.55, float(bottom(ZR)) + .02, ZR + .03), 'z', mats[M['Chrome']]))
    if 'bed' not in C:
        rz = C['cab'][0] + (.06 if C['prof'] == 'box' else .25); ry = float(top(rz)) + float(ROOF(rz)) - .03
        out.append(box('ThirdBrake', (.32, .03, .04), (0, ry, rz - .02), mats[M['Taillight']], .008))
    if C['prof'] == 'box':   # boxy van: big wraparound headlamps, roof marker lights, step
        for sgn in (1, -1): out.append(box('RoofMarker', (.08, .03, .05), (sgn * .5, float(top(1.0)) + float(ROOF(1.0)) + .01, 1.0), mats[M['Indicator']], .01))
        out.append(box('RearStep', (1.2, .05, .22), (0, float(bottom(ZR)) - .02, ZR - .05), mats[M['Trim']], .01))
    if police:
        out.append(box('LightbarBase', (1.15, .06, .30), (0, 1.47, -.28), mats[M['Trim']], .02))
        for sgn, m in ((1, 'SirenRed'), (-1, 'SirenBlue')):
            out.append(box('Siren' + m[5:], (.50, .085, .25), (sgn * .28, 1.535, -.28), mats[M[m]], .03))
        out.append(box('LightbarMid', (.08, .09, .26), (0, 1.535, -.28), mats[M['Chrome']], .02))
        # push bar
        for sgn in (1, -1): out.append(box('PushBarUpright', (.05, .42, .05), (sgn * .32, .48, ZF + .08), mats[M['Trim']], .01))
        out.append(box('PushBarTop', (.78, .05, .05), (0, .68, ZF + .08), mats[M['Trim']], .01))
        out.append(box('PushBarLow', (.78, .05, .05), (0, .34, ZF + .08), mats[M['Trim']], .01))
        out.append(box('PushBarPlate', (.62, .16, .02), (0, .5, ZF + .085), mats[M['Trim']], .006))
        # spotlight on the driver's A pillar and an antenna
        out.append(cyl('Spotlight', .055, .14, (1.0, 1.12, .70), 'z', mats[M['Chrome']]))
        out.append(cyl('Antenna', .006, .55, (0, 1.70, -1.15), 'y', mats[M['Trim']], 8))
        out.append(door_decals(mats))
    return out

def door_decals(mats):
    """POLICE door livery, a thin shell lifted off the door skins."""
    B = Builder('Livery')
    z0, z1 = -.90, .93
    zz = np.linspace(z0, z1, 40); yy = np.linspace(.40, .80, 10)
    for sgn in (1, -1):
        g = []
        for z in zz:
            row = []
            for y in yy:
                yb, yt = float(bottom(z)), float(top(z)); sy = (y - yb) / (yt - yb)
                side = SEC[6:12]; sx = np.interp(sy, side[::-1, 1], side[::-1, 0])
                x = halfwidth(z) * sx + .005
                row.append(B.v(sgn * x, y, z))
            g.append(row)
        for i in range(len(zz) - 1):
            for j in range(len(yy) - 1):
                u0, u1 = (zz[i] - z0) / (z1 - z0), (zz[i + 1] - z0) / (z1 - z0)
                if sgn > 0: u0, u1 = 1 - u0, 1 - u1
                v0, v1 = j / (len(yy) - 1), (j + 1) / (len(yy) - 1)
                vs = [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]; uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                if sgn > 0: vs, uv = vs[::-1], uv[::-1]
                B.face(vs, M['Decal'], uv)
    return B.finish(mats, 60)

# ---------------------------------------------------------------- wheels from CarConcept
def import_wheels(mats_kind):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=concept)
    new = [o for o in bpy.data.objects if o not in before]
    keep = {}
    for corner in ('FrontL', 'FrontR', 'RearL', 'RearR'):
        emp = bpy.data.objects['Wheel' + corner]
        parts = [c for c in emp.children]
        tire = [c for c in parts if 'Rim' not in c.name and 'Brake' not in c.name][0]
        ctr = sum((tire.matrix_world @ Vector(c) for c in tire.bound_box), Vector()) / 8
        piv = bpy.data.objects.new('Wheel' + corner, None); bpy.context.collection.objects.link(piv)
        front, left = corner.startswith('Front'), corner.endswith('L')
        target = Vector(((C['track'] if left else -C['track']), -(AXF if front else AXR), WR))
        piv.location = target
        for c in parts:
            mw = c.matrix_world.copy()
            c.parent = None; c.matrix_world = mw
            # move about the old hub centre: scale to the sedan tyre size, then re-seat on the new hub
            c.matrix_world = Matrix.Translation(target) @ Matrix.Scale(WR / .384, 4) @ Matrix.Translation(-ctr) @ mw
            bpy.context.view_layer.objects.active = c; c.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); c.select_set(False)
            nm = 'Tire' if c is tire else 'Rim' if 'Rim' in c.name else 'BrakeDisc' if 'Disc' in c.name else 'BrakePad'
            c.name = 'Wheel' + corner + nm
            c.parent = piv; c.matrix_parent_inverse = piv.matrix_world.inverted()
            keep[c.name] = c
        keep[piv.name + '_'] = piv
    for o in new:
        if o.name not in keep and o.name in bpy.data.objects: bpy.data.objects.remove(o, do_unlink=True)
    # rims: painted silver alloy on the sedan, dark steel on the cruiser
    for mname in ('Rim1', 'Rim2'):
        m = bpy.data.materials.get(mname)
        if not m: continue
        b = m.node_tree.nodes.get('Principled BSDF')
        if not b: continue
        col = (.55, .56, .58, 1) if mats_kind == 'sedan' else (.06, .06, .065, 1)
        for l in list(b.inputs['Base Color'].links): m.node_tree.links.remove(l)
        b.inputs['Base Color'].default_value = col; b.inputs['Metallic'].default_value = .9 if mats_kind == 'sedan' else .5
        b.inputs['Roughness'].default_value = .28 if mats_kind == 'sedan' else .45
        if 'Emission Strength' in b.inputs: b.inputs['Emission Strength'].default_value = 0
    for m in bpy.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
        if b and m.name in ('Hardware', 'Mirror', 'Brake'):
            b.inputs['Emission Strength'].default_value = 0

# ---------------------------------------------------------------- assemble and export
def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    configure(kind); police = False
    mats = make_materials(police)
    root = bpy.data.objects.new('Sunreach' + kind.title(), None); bpy.context.collection.objects.link(root)
    parts = [build_body(mats, police), build_cabin(mats, police)] + arch_liners(mats[M['Underbody']]) + mirrors(mats) + interior(mats) + details(mats, police)
    if 'bed' in C: parts += bed(mats)
    if 'livery' in C: parts.append(livery(mats))
    for p in parts:
        bpy.context.view_layer.objects.active = p
        for m in list(p.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    body = bpy.context.active_object; body.name = 'Body'; body.parent = root
    import_wheels('sedan' if kind != 'pickup' else 'police')
    for o in bpy.data.objects:
        if o.name.startswith('Wheel') and o.type == 'EMPTY': o.parent = root
    for m in list(bpy.data.materials):
        if m.users == 0: bpy.data.materials.remove(m)
    out = f'{out_dir}/{kind}_raw.glb'
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=True,
                              export_image_format='AUTO', export_extras=False, export_cameras=False, export_lights=False)
    print('EXPORTED', out)

for k in KINDS: build(k)
