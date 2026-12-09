# Cut one window frame out of Poly Haven's modular_urban_apartments_facade (CC0): drop its glass, decimate, centre
# it on the wall plane, export a small glb. Game axes: x across the wall, y up, +z out of the wall.
import bpy, sys
from mathutils import Vector
src, out, name, ratio = sys.argv[-4], sys.argv[-3], sys.argv[-2], float(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = bpy.data.objects[name]
for x in list(bpy.data.objects):
    if x != o: bpy.data.objects.remove(x, do_unlink=True)
o.parent = None
bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
# remove the glass faces: the game's facade texture shows (and lights) the glass behind the frame
gi = [i for i, m in enumerate(o.data.materials) if m and m.name.endswith('_glass')]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
for p in o.data.polygons: p.select = p.material_index in gi
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')
for i in sorted(gi, reverse=True): o.data.materials.pop(index=i)
d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='dec')
# origin: centre of the frame across and up, on the kit's wall plane (local y = 0; -y is out of the wall)
vs = [v.co for v in o.data.vertices]
lo = Vector([min(v[i] for v in vs) for i in range(3)]); hi = Vector([max(v[i] for v in vs) for i in range(3)])
print('local bounds', [round(v, 3) for v in lo], [round(v, 3) for v in hi])
off = Vector(((lo.x + hi.x) / 2, 0, (lo.z + hi.z) / 2))
o.data.transform(__import__('mathutils').Matrix.Translation(-off)); o.matrix_world = __import__('mathutils').Matrix.Identity(4)
o.name = o.data.name = 'window_frame'
print('tris', sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_yup=True, export_image_format='AUTO')
