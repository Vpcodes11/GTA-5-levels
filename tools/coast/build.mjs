// Builds the coast set (assets/coast/) from the Sunreach Bay download of CC0 Poly Haven models (tools/polyhaven/fetch.mjs).
// One GLB per group; each model is one top-level node named by its Poly Haven id (the pier and fort keep their kit pieces
// as separate top-level nodes). Every top-level node has translation 0 and its geometry moved so that the bounding box's
// bottom centre sits at the origin; rotation and scale are kept. Geometry is welded and simplified (meshoptimizer) to a
// triangle budget per node, then quantized (KHR_mesh_quantization only: no meshopt or Draco compression, the game's
// loader has no decoders). Textures are re-encoded with sharp: JPEG (normal maps q90, the rest q82), PNG only for leaf
// and grass colour maps that need alpha cutout. Writes manifest.json and README.md next to the GLBs.
// Needs: npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp
// Run: node tools/coast/build.mjs <Sunreach_Bay_3D_Assets folder>
import path from 'path'; import fs from 'fs';
import { NodeIO, Document, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, quantize, mergeDocuments, compactPrimitive, transformMesh } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = path.resolve(process.argv[2] || 'Sunreach_Bay_3D_Assets'), OUT = path.resolve('assets/coast');
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// [model id, source folder, triangle budget per top-level node, texture size, kit (pieces stay separate top-level nodes)]
const R = '01_Coastline_Rocks', V = '02_Vegetation', H = '03_Harbor_Structures', S = '04_Boats_Ships', P = '05_Harbor_Props', B = '06_Beach_Life';
const FILES = {
  'rocks.glb': [['coastal_cliff_02', R, 6000, 1024], ['coastal_cliff_04', R, 6000, 1024], ['coast_land_rocks_03', R, 6000, 512], ['coast_land_rocks_04', R, 6000, 512],
    ['coast_rocks_05', R, 6000, 512], ['coast_line_01', R, 6000, 512], ['sand_rocks_small_01', R, 6000, 512], ['boulder_01', R, 6000, 512]],
  'plants.glb': [['island_tree_01', V, 8000, 512], ['island_tree_02', V, 8000, 512], ['island_tree_03', V, 8000, 512], ['pachira_aquatica_01', V, 8000, 512],
    ['fern_02', V, 2000, 512], ['grass_bermuda_01', V, 2000, 512], ['shrub_sorrel_01', V, 2000, 512], ['anthurium_botany_01', V, 2000, 512], ['calathea_orbifolia_01', V, 2000, 512]],
  'pier.glb': [['modular_wooden_pier', H, 3000, 1024, true]],
  'fort.glb': [['modular_fort_01', H, 3000, 1024, true]],
  'lamp.glb': [['street_lamp_01', H, 3000, 512]],
  'ship_pinnace.glb': [['ship_pinnace', S, 15000, 1024]],
  'dutch_ship_medium.glb': [['dutch_ship_medium', S, 30000, 1024]],
  'dutch_ship_large_01.glb': [['dutch_ship_large_01', S, 45000, 1024]],
  'props.glb': ['wooden_crate_01', 'wooden_crate_02', 'wooden_barrels_01', 'Barrel_01', 'wooden_bucket_01', 'wooden_bucket_02', 'wooden_lantern_01', 'Lantern_01', 'treasure_chest',
    'cannon_01', 'ocean_buoy', 'lateral_sea_marker', 'lifebuoy', 'life_jacket', 'fishermans_hat', 'seadogs_compass', 'wooden_ladder'].map(id => [id, P, 1500, 512]),
  'beach.glb': ['lambis_shell', 'wooden_picnic_table', 'outdoor_table_chair_set_01', 'painted_wooden_bench', 'bronze_whale_statue'].map(id => [id, B, 1500, 512]),
};
const CUTOUT = new Set([V]);   // only leaf and grass textures keep alpha (PNG, alphaMode MASK)

const primTris = p => (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
function nodeTris(node) { let t = 0; node.traverse(n => { for (const p of n.getMesh()?.listPrimitives() || []) t += primTris(p); }); return t; }
const usesAlpha = node => { let a = false; node.traverse(n => { for (const p of n.getMesh()?.listPrimitives() || []) if (p.getMaterial()?.getAlphaMode() !== 'OPAQUE') a = true; }); return a; };

// simplify every primitive under `node` by the same ratio so that the node fits `budget`: meshoptimizer with UVs as
// attributes and growing error, Permissive (collapses across UV seams, which otherwise lock scanned rocks) and Prune
// (drops small disconnected pieces such as far leaf cards) unless that removes too much; sloppy as the last resort
function simplifyPrim(p, ratio) {
  const idx = p.getIndices(), pos = p.getAttribute('POSITION'), uvA = p.getAttribute('TEXCOORD_0');
  if (!idx || p.getMode() !== 4) return;
  const indices = new Uint32Array(idx.getArray()), positions = new Float32Array(pos.getArray());
  const uv = uvA ? new Float32Array(uvA.getArray()) : new Float32Array(pos.getCount() * 2);
  const target = Math.max(3, Math.floor(indices.length / 3 * ratio) * 3);
  if (indices.length <= target) return;
  let out = null;
  for (const err of [.002, .01, .03, .08, .2, .5]) {
    for (const flags of [['Permissive', 'Prune'], ['Permissive']]) {
      const r = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, uv, 2, [.5, .5], null, target, err, flags)[0];
      if (r.length >= target * .5 && r.length <= target * 1.05) { out = r; break; }
    }
    if (out) break;
  }
  out ??= MeshoptSimplifier.simplifySloppy(indices, positions, 3, null, target, 1)[0];
  if (out.length < 3) return;
  p.setIndices(idx.clone().setArray(pos.getCount() > 65535 ? out : new Uint16Array(out)));
  compactPrimitive(p);
}
function simplifyNode(node, budget) {
  const prims = new Set(); node.traverse(n => { for (const p of n.getMesh()?.listPrimitives() || []) prims.add(p); });
  for (let pass = 0; pass < 4 && nodeTris(node) > budget; pass++) { const ratio = budget / nodeTris(node) * .97; for (const p of prims) simplifyPrim(p, ratio); }
  if (nodeTris(node) > budget) throw new Error(`${node.getName()}: ${nodeTris(node)} triangles, budget ${budget}`);
}

// translation to 0; geometry moved so the node's world bounds have their bottom centre at the origin
function ground(doc, node) {
  node.setTranslation([0, 0, 0]);
  const { min, max } = getBounds(node), d = [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2];
  if (node.getMesh() && !node.listChildren().length) {
    // into the node's local frame: inverse(rotation) then 1/scale
    const [x, y, z, w] = node.getRotation(), s = node.getScale(), [vx, vy, vz] = d;
    const ix = -x, iy = -y, iz = -z, tx = 2 * (iy * vz - iz * vy), ty = 2 * (iz * vx - ix * vz), tz = 2 * (ix * vy - iy * vx);
    const l = [vx + w * tx + (iy * tz - iz * ty), vy + w * ty + (iz * tx - ix * tz), vz + w * tz + (ix * ty - iy * tx)].map((v, i) => v / s[i]);
    let mesh = node.getMesh();
    if (mesh.listParents().filter(p => p.propertyType === 'Node').length > 1) node.setMesh(mesh = mesh.clone());
    transformMesh(mesh, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, l[0], l[1], l[2], 1]);
  } else {
    // a group node: its children move instead (the node's rotation and scale are identity for groups made here)
    for (const c of node.listChildren()) { const t = c.getTranslation(); c.setTranslation([t[0] + d[0], t[1] + d[1], t[2] + d[2]]); }
    if (node.getMesh()) throw new Error(node.getName() + ': node with both a mesh and children');
  }
  const b = getBounds(node);
  if (Math.abs(b.min[1]) > 1e-4 || Math.abs(b.min[0] + b.max[0]) > 1e-4 || Math.abs(b.min[2] + b.max[2]) > 1e-4) throw new Error(node.getName() + ': not grounded');
}

// leaf and grass colour maps: the download's JPEGs have no alpha, Poly Haven's separate alpha map (fetched next to them,
// <name>_alpha_2k.jpg for <name>_diff_2k.jpg) becomes the PNG's alpha and the material an alpha cutout (MASK)
async function textures(doc, id, folder, dir, size) {
  const root = doc.getRoot(), alphaOf = new Map();
  for (const t of root.listTextures()) {
    const a = CUTOUT.has(folder) && t.getURI().includes('_diff_') && path.join(dir, t.getURI().replace('_diff_', '_alpha_'));
    if (a && fs.existsSync(a)) alphaOf.set(t, a);
  }
  for (const m of root.listMaterials()) {
    const t = m.getBaseColorTexture();
    if (t && alphaOf.has(t)) m.setAlphaMode('MASK').setAlphaCutoff(.5);
    else if (m.getAlphaMode() !== 'OPAQUE' && t) m.setAlphaMode('OPAQUE');   // glass and sails: their JPEG colour maps had no alpha either
  }
  for (const t of root.listTextures()) {
    const slots = t.listParents().filter(p => p.propertyType === 'Material').flatMap(m => [
      m.getBaseColorTexture() === t && 'baseColor', m.getNormalTexture() === t && 'normal', m.getMetallicRoughnessTexture() === t && 'arm', m.getOcclusionTexture() === t && 'arm', m.getEmissiveTexture() === t && 'emissive',
    ].filter(Boolean));
    const alpha = alphaOf.get(t);
    const normal = slots.includes('normal'), img = sharp(Buffer.from(t.getImage())).resize(size, size, { fit: 'inside', withoutEnlargement: true });
    const buf = alpha ? await img.removeAlpha().joinChannel(await sharp(alpha).resize(size, size, { fit: 'inside', withoutEnlargement: true }).extractChannel(0).toBuffer()).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer() : await img.flatten().jpeg({ quality: normal ? 90 : 82, mozjpeg: true }).toBuffer();
    const name = `${id}_${path.basename(t.getURI() || t.getName() || 'tex').replace(/\.\w+$/, '').replace(/_\dk$/, '').replace(new RegExp('^' + id + '_?', 'i'), '') || 'tex'}`;
    t.setImage(new Uint8Array(buf)).setMimeType(alpha ? 'image/png' : 'image/jpeg').setURI(name + (alpha ? '.png' : '.jpg')).setName(name);
  }
}

async function model([id, folder, budget, size, kit]) {
  const dir = path.join(SRC, folder, id), file = fs.readdirSync(dir).find(f => f.endsWith('.gltf'));
  const doc = await io.read(path.join(dir, file)), root = doc.getRoot(), scene = root.listScenes()[0];
  // static props: no animation; skinned parts (the cannon) are unskinned in their rest pose and the rig dropped
  for (const a of root.listAnimations()) a.dispose();
  for (const n of root.listNodes()) if (n.getSkin()) { n.setSkin(null); for (const p of n.getMesh().listPrimitives()) for (const s of ['JOINTS_0', 'WEIGHTS_0']) p.setAttribute(s, null); }
  for (const s of root.listSkins()) s.dispose();
  const hasMesh = n => { let m = false; n.traverse(c => { if (c.getMesh()) m = true; }); return m; };
  for (const n of scene.listChildren()) if (!hasMesh(n)) n.dispose();
  let tops = scene.listChildren();
  if (!kit) {
    if (tops.length === 1 && tops[0].getMesh() && !tops[0].listChildren().length) tops[0].setName(id);
    else { const g = doc.createNode(id); for (const n of tops) { scene.removeChild(n); g.addChild(n); if (n.getName() === id) n.setName(id + '_mesh'); } scene.addChild(g); }
    tops = scene.listChildren();
  }
  await doc.transform(dedup(), weld());
  for (const n of tops) { simplifyNode(n, budget); ground(doc, n); }
  await doc.transform(prune());
  await textures(doc, id, folder, dir, size);
  return doc;
}

await MeshoptSimplifier.ready;
const manifest = { source: 'Poly Haven (polyhaven.com), CC0 1.0', units: 'metres', files: {} }, credits = [];
for (const [out, list] of Object.entries(FILES)) {
  const doc = new Document(), scene = doc.createScene('Scene'), buffer = doc.createBuffer();
  doc.getRoot().setDefaultScene(scene);
  for (const entry of list) {
    const src = await model(entry);
    mergeDocuments(doc, src);
    credits.push([entry[0], out]);
  }
  for (const s of doc.getRoot().listScenes()) if (s !== scene) { for (const n of s.listChildren()) { s.removeChild(n); scene.addChild(n); } s.dispose(); }
  for (const a of doc.getRoot().listAccessors()) a.setBuffer(buffer);
  for (const b of doc.getRoot().listBuffers()) if (b !== buffer) b.dispose();
  for (const ext of doc.getRoot().listExtensionsUsed()) if (/meshopt|draco/i.test(ext.extensionName)) ext.dispose();
  await doc.transform(prune({ keepLeaves: false }), dedup(), quantize());
  const glb = await io.writeBinary(doc); fs.writeFileSync(path.join(OUT, out), glb);
  const nodes = scene.listChildren().map(n => {
    const b = getBounds(n);
    return { node: n.getName(), triangles: nodeTris(n), size: [0, 1, 2].map(i => +(b.max[i] - b.min[i]).toFixed(3)), alpha: usesAlpha(n),
      check: { bottom: +b.min[1].toFixed(4), centre: [+((b.min[0] + b.max[0]) / 2).toFixed(4), +((b.min[2] + b.max[2]) / 2).toFixed(4)] } };
  });
  manifest.files[out] = { bytes: glb.byteLength, nodes };
  console.log(`${out}  ${(glb.byteLength / 1048576).toFixed(2)} MB`);
  for (const n of nodes) console.log(`  ${n.node.padEnd(44)} ${String(n.triangles).padStart(6)} tris  ${n.size.join(' x ')} m${n.alpha ? '  alpha' : ''}  bottom ${n.check.bottom} centre ${n.check.centre}`);
}
// the check fields were for the build log only
for (const f of Object.values(manifest.files)) for (const n of f.nodes) delete n.check;
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
const total = Object.values(manifest.files).reduce((s, f) => s + f.bytes, 0);
console.log(`total ${(total / 1048576).toFixed(2)} MB`);
fs.writeFileSync(path.join(OUT, 'README.md'), `# Coast set (Sunreach Bay)

Built by \`tools/coast/build.mjs\` from the Poly Haven download made by \`tools/polyhaven/fetch.mjs\`.
Every model is by [Poly Haven](https://polyhaven.com) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain).
No attribution is required; credited here with thanks.

Each model is one top-level node named by its Poly Haven id (the pier and the fort keep their kit pieces as separate
top-level nodes, named as in the source). Every top-level node sits with its bounding box's bottom centre at the origin.
Triangle counts, sizes in metres and alpha use are in \`manifest.json\`. Meshes are quantized (KHR_mesh_quantization),
with no meshopt or Draco compression.

| Model | File | Source |
|---|---|---|
${credits.map(([id, f]) => `| ${id} | ${f} | https://polyhaven.com/a/${id} |`).join('\n')}
`);
