"""Convert a Microsoft Rocketbox avatar (MIT) to a Sunreach Bay character GLB.
- relinks the colour and normal textures, drops specular maps
- adds idle, walk and run clips (Rocketbox motion capture, root motion already extracted) as named animations
- renames the main Biped bones to the Mixamo names js/characters.js looks for (Hips, LeftArm, RightHand, ...)
Run: python3 convert_rocketbox.py <avatar.fbx> <textures dir> <m|f> <anim dir> <out.glb>
"""
import sys, os, bpy

fbx, texdir, sex, animdir, out = sys.argv[-5:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = [o for o in bpy.data.objects if o.type == 'MESH']
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o, do_unlink=True)

# textures
files = {f.lower(): os.path.join(texdir, f) for f in os.listdir(texdir)}
for m in bpy.data.materials:
    if not m.node_tree: continue
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != 'TEX_IMAGE' or not n.image: continue
        base = os.path.basename(n.image.filepath.replace('\\', '/')).lower()
        if 'specular' in base or base not in files:
            nt.nodes.remove(n); continue
        n.image = bpy.data.images.load(files[base], check_existing=True)
        if 'normal' in base: n.image.colorspace_settings.name = 'Non-Color'
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf:
        for l in list(bsdf.inputs['Alpha'].links): nt.links.remove(l)
        bsdf.inputs['Alpha'].default_value = 1
        bsdf.inputs['Metallic'].default_value = 0
        bsdf.inputs['Roughness'].default_value = .7
        for name in ('Specular IOR Level',):
            if name in bsdf.inputs:
                for l in list(bsdf.inputs[name].links): nt.links.remove(l)
    m.surface_render_method = 'DITHERED'

# animations: retarget each clip by world-space bone rotations (the clip files carry their own rest pose),
# then bake the result into an action on the avatar and keep it as a named NLA strip
ad = arm.animation_data or arm.animation_data_create()
for name, clip in (('idle', 'idle_neutral_01'), ('walk', 'walk_neutral_01'), ('run', 'run_neutral_01')):
    before = set(bpy.data.objects); acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=f'{animdir}/{sex}_{clip}.fbx')
    new_objs = [o for o in bpy.data.objects if o not in before]
    src = next(o for o in new_objs if o.type == 'ARMATURE')
    f0, f1 = (int(v) for v in src.animation_data.action.frame_range)
    for pb in arm.pose.bones:
        if pb.name not in src.pose.bones: continue
        c = pb.constraints.new('COPY_ROTATION'); c.target = src; c.subtarget = pb.name
        c.target_space = c.owner_space = 'WORLD'
        if pb.name == 'Bip01 Pelvis':
            l = pb.constraints.new('COPY_LOCATION'); l.target = src; l.subtarget = pb.name; l.target_space = l.owner_space = 'WORLD'
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.nla.bake(frame_start=f0, frame_end=f1, only_selected=False, visual_keying=True, clear_constraints=True, use_current_action=False, bake_types={'POSE'})
    bpy.ops.object.mode_set(mode='OBJECT')
    act = ad.action; act.name = name
    track = ad.nla_tracks.new(); track.name = name
    strip = track.strips.new(name, f0, act)
    if hasattr(strip, 'action_slot') and act.slots: strip.action_slot = act.slots[0]
    ad.action = None
    for o in new_objs: bpy.data.objects.remove(o, do_unlink=True)
    for a in set(bpy.data.actions) - acts_before - {act}: bpy.data.actions.remove(a)
    for pb in arm.pose.bones: pb.matrix_basis.identity()
# Biped -> Mixamo names for the bones the game turns or follows
MAP = {'Pelvis': 'Hips', 'Spine': 'Spine', 'Spine1': 'Spine1', 'Spine2': 'Spine2', 'Neck': 'Neck', 'Head': 'Head',
       'L Clavicle': 'LeftShoulder', 'L UpperArm': 'LeftArm', 'L Forearm': 'LeftForeArm', 'L Hand': 'LeftHand',
       'R Clavicle': 'RightShoulder', 'R UpperArm': 'RightArm', 'R Forearm': 'RightForeArm', 'R Hand': 'RightHand',
       'L Thigh': 'LeftUpLeg', 'L Calf': 'LeftLeg', 'L Foot': 'LeftFoot', 'L Toe0': 'LeftToeBase',
       'R Thigh': 'RightUpLeg', 'R Calf': 'RightLeg', 'R Foot': 'RightFoot', 'R Toe0': 'RightToeBase'}
for b in arm.data.bones:
    k = b.name[6:] if b.name.startswith('Bip01 ') else None
    if k in MAP: b.name = MAP[k]

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
                          export_skins=True, export_morph=False, export_image_format='AUTO', export_cameras=False, export_lights=False)
tris = sum(len(o.data.polygons) for o in body)
print('EXPORTED', out, 'polys', tris, 'materials', len(bpy.data.materials))
