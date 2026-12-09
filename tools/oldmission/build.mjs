// Builds the Old Mission showcase block's assets (assets/oldmission/) from the Sunreach Bay bulk asset pack:
// a subset of Poly Haven's Modular Urban Apartments Facade, Shrub 02, Metal Trash Can and Ocean Buoy (CC0), and
// Vinish's Executive Sedan (CC BY 4.0). Pieces keep their names; positions are reset so each sits at the origin.
// Heavy props are simplified (meshoptimizer) and textures capped at 1024 px (sharp).
// Needs: npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp
// Run: node tools/oldmission/build.mjs <Sunreach-Bay-Assets folder>
import path from 'path'; import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const SRC = process.argv[2], OUT = path.resolve('assets/oldmission'); fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function pack(file, keep, out, { ratio = 1, error = .001, tex = 1024, ratio2 = 1, error2 = .01 } = {}) {
  const doc = await io.read(path.join(SRC, file)), root = doc.getRoot(), scene = root.listScenes()[0];
  const want = n => keep === '*' || keep.some(k => n === k);
  for (const n of root.listNodes()) {
    if (n.getParentNode()) continue;
    if (!want(n.getName())) { n.dispose(); continue; }
    if (keep !== '*') n.setTranslation([0, 0, 0]);
  }
  await MeshoptSimplifier.ready;
  const steps = [dedup(), weld()];
  if (ratio < 1) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error }));
  // a second, coarser pass: the pieces are seen from the street, 10 m and more away (halves the wall panels)
  if (ratio2 < 1) steps.push(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: ratio2, error: error2 }));
  // colour and roughness as JPEG q82, normal maps as JPEG q90 (PNG normals were 1-2 MB each); geometry quantized
  steps.push(prune(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [tex, tex], quality: 82, slots: /^(?!normalTexture).*/ }), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [tex, tex], quality: 90, slots: /normalTexture/ }), quantize());
  await doc.transform(...steps);
  let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  await io.write(path.join(OUT, out), doc);
  console.log(out, root.listNodes().filter(n => !n.getParentNode()).map(n => n.getName()).join(' '), Math.round(tris), 'tris', (fs.statSync(path.join(OUT, out)).size >> 10) + ' KB');
}
await pack('Buildings-and-Surfaces/modular_urban_apartments_facade.glb', ['wall_window_centered_small_01', 'window_centered_small_01', 'wall_window_centered_double_01', 'window_centered_double_01',
  'wall_door_centered_small_01', 'door_centered_small_01', 'wall_door_window_small_01', 'door_window_small_01', 'wall_standard_standard_01', 'base_standard_01', 'crown_standard_standard_01', 'dado_standard_standard_01'],
  'facade-kit.glb', { ratio: .45, error: .002, ratio2: .4, error2: .01 });
await pack('Street-and-Coast/shrub_02.glb', ['shrub_02_a', 'shrub_02_b', 'shrub_02_d'], 'shrubs.glb', { ratio: .3, error: .01, tex: 512, ratio2: .5, error2: .03 });
await pack('Street-and-Coast/metal_trash_can.glb', ['metal_trash_can_rust', 'metal_trash_can_rust_lid', 'metal_trash_can_rust_handle_left', 'metal_trash_can_rust_handle_right'], 'trash-can.glb', { ratio: .35, error: .005, tex: 512 });
await pack('Street-and-Coast/ocean_buoy.glb', ['ocean_buoy'], 'buoy.glb', { ratio: .25, error: .01, tex: 512 });
await pack('Vehicles/Showcase/executive-sedan.glb', '*', 'showcase-sedan.glb', { ratio: 1, tex: 1024 });
