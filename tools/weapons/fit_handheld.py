# Fit a normalised handheld GLB to the game's existing slot: real length, muzzle on +Z (glTF), grip where the
# current model's grip is. Usage: blender python fit.py <new.glb> <old.glb> <out.glb>
import bpy, sys, bmesh
from mathutils import Vector, Matrix
new, old, out, Lwant = sys.argv[-4:]; Lwant = float(Lwant)
def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs: o.select_set(True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.parent = None if o.parent is None else o.parent
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o
def grip(o, ax, rear=False):   # centroid of the lowest 6% of vertices (Blender z up); rear: only the back half (+y)
    vs = [v.co for v in o.data.vertices]
    if rear: ys = sorted(v.y for v in vs); m = ys[len(ys) // 2]; vs = [v for v in vs if v.y > m]
    zs = sorted(v.z for v in vs); lo = zs[int(len(zs) * .06)]
    low = [v for v in vs if v.z <= lo]; return sum((v for v in low), Vector()) / len(low)
def ext(o):
    vs = [v.co for v in o.data.vertices]; return Vector([min(v[i] for v in vs) for i in range(3)]), Vector([max(v[i] for v in vs) for i in range(3)])
o = load(old); lo, hi = ext(o); g_old = grip(o, 1, True)
# old: glTF +Z forward = Blender -Y; long axis Y
L_old = hi.y - lo.y; print('old', [round(v, 3) for v in lo], [round(v, 3) for v in hi], 'grip', [round(v, 3) for v in g_old])
o = load(new); lo, hi = ext(o); g = grip(o, 0)
# new: long axis X. The grip hangs at the rear: muzzle is the far end from the grip
muzzle_pos_x = (hi.x + lo.x) / 2 > g.x
print('new', [round(v, 3) for v in lo], [round(v, 3) for v in hi], 'grip', [round(v, 3) for v in g], 'muzzle +x' if muzzle_pos_x else 'muzzle -x')
# rotate so the muzzle points along Blender -Y (glTF +Z)
ang = (-1.5708 if muzzle_pos_x else 1.5708)
o.data.transform(Matrix.Rotation(ang, 4, 'Z'))
lo, hi = ext(o); s = (Lwant or L_old) / (hi.y - lo.y); o.data.transform(Matrix.Scale(s, 4))
g = grip(o, 1, True); o.data.transform(Matrix.Translation(Vector((g_old.x - g.x, g_old.y - g.y, g_old.z - g.z))))
lo, hi = ext(o); print('fitted', [round(v, 3) for v in lo], [round(v, 3) for v in hi], 'scale', round(s, 4))
for x in list(bpy.data.objects):
    if x != o: bpy.data.objects.remove(x, do_unlink=True)
o.name = o.data.name = out.split('/')[-1][:-4]
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='AUTO')
