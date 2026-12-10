// Downloads the Sunreach Bay set of CC0 Poly Haven models as glTF with 2K textures: the .gltf, its .bin and every
// texture (plus the plants' separate alpha maps), in Poly Haven's own folder layout, into Sunreach_Bay_3D_Assets/<group>/<model id>/.
// Uses https://api.polyhaven.com/files/<id> (a User-Agent header is required, or the API answers 403).
// Skips files already downloaded with the right size; checks each file's MD5; retries; ends with a report.
// Needs Node 18+ and no packages. Run: node tools/polyhaven/fetch.mjs [outdir] [res]   (defaults: Sunreach_Bay_3D_Assets 2k)
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';

const OUT = path.resolve(process.argv[2] || 'Sunreach_Bay_3D_Assets'), RES = process.argv[3] || '2k';
const UA = { 'User-Agent': 'SunreachBay-asset-fetch/1.0 (game asset pipeline)' };
const GROUPS = {
  '01_Coastline_Rocks': ['coastal_cliff_02', 'coastal_cliff_04', 'coast_land_rocks_03', 'coast_land_rocks_04', 'coast_rocks_05', 'coast_line_01', 'sand_rocks_small_01', 'boulder_01'],
  '02_Vegetation': ['island_tree_01', 'island_tree_02', 'island_tree_03', 'pachira_aquatica_01', 'fern_02', 'grass_bermuda_01', 'shrub_sorrel_01', 'anthurium_botany_01', 'calathea_orbifolia_01'],
  '03_Harbor_Structures': ['modular_wooden_pier', 'modular_fort_01', 'street_lamp_01'],
  '04_Boats_Ships': ['ship_pinnace', 'dutch_ship_medium', 'dutch_ship_large_01'],
  '05_Harbor_Props': ['wooden_crate_01', 'wooden_crate_02', 'wooden_barrels_01', 'Barrel_01', 'wooden_bucket_01', 'wooden_bucket_02', 'wooden_lantern_01', 'Lantern_01', 'treasure_chest', 'cannon_01', 'ocean_buoy', 'lateral_sea_marker', 'lifebuoy', 'life_jacket', 'fishermans_hat', 'seadogs_compass', 'wooden_ladder'],
  '06_Beach_Life': ['lambis_shell', 'wooden_picnic_table', 'outdoor_table_chair_set_01', 'painted_wooden_bench', 'bronze_whale_statue'],
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error('HTTP ' + r.status); return r; }
    catch (e) { if (i >= tries) throw new Error(url + ': ' + e.message); await sleep(1000 * 2 ** i); }
  }
}
async function file(url, dest, size, md5) {
  if (fs.existsSync(dest) && (!size || fs.statSync(dest).size === size)) return 0;
  const buf = Buffer.from(await (await get(url)).arrayBuffer());
  if (md5 && crypto.createHash('md5').update(buf).digest('hex') !== md5) throw new Error(dest + ': MD5 mismatch');
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf); return buf.length;
}
// one model: the .gltf at the model folder's root, its includes (.bin, textures/...) at their own relative paths
async function model(group, id) {
  const files = await (await get('https://api.polyhaven.com/files/' + encodeURIComponent(id))).json();
  const g = files.gltf?.[RES]?.gltf; if (!g) throw new Error(`${id}: no ${RES} glTF (has: ${Object.keys(files.gltf || {}).join(', ') || 'no glTF at all'})`);
  const dir = path.join(OUT, group, id), jobs = [[g.url, path.join(dir, path.basename(new URL(g.url).pathname)), g.size, g.md5]];
  for (const [rel, f] of Object.entries(g.include || {})) jobs.push([f.url, path.join(dir, rel), f.size, f.md5]);
  // plants: the glTF's colour maps carry no alpha, so also fetch the separate alpha maps (Alpha, leaves_alpha) for cutout
  if (group === '02_Vegetation') for (const [k, m] of Object.entries(files)) {
    const f = /alpha$/i.test(k) && m[RES]?.jpg; if (f) jobs.push([f.url, path.join(dir, 'textures', path.basename(new URL(f.url).pathname)), f.size, f.md5]);
  }
  let bytes = 0; for (const j of jobs) bytes += await file(...j);
  return { files: jobs.length, bytes, total: jobs.reduce((s, j) => s + (j[2] || 0), 0) };
}

const list = Object.entries(GROUPS).flatMap(([g, ids]) => ids.map(id => [g, id])), report = [], failed = [];
let next = 0;
await Promise.all([0, 1, 2, 3].map(async () => {
  while (next < list.length) {
    const [g, id] = list[next++];
    try { const r = await model(g, id); report.push([g, id, r]); console.log(`ok   ${g}/${id}  ${r.files} files, ${(r.total / 1048576).toFixed(1)} MB${r.bytes ? '' : ' (already here)'}`); }
    catch (e) { failed.push([g, id, e.message]); console.log(`FAIL ${g}/${id}  ${e.message}`); }
  }
}));
const mb = report.reduce((s, [, , r]) => s + r.total, 0) / 1048576;
console.log(`\n${report.length} of ${list.length} models in ${OUT} (${mb.toFixed(0)} MB)`);
if (failed.length) { console.log('Failed:'); for (const [g, id, m] of failed) console.log(`  ${g}/${id}: ${m}`); process.exitCode = 1; }
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'CREDITS.txt'), 'All models: Poly Haven (https://polyhaven.com), CC0 1.0 Universal (public domain). No attribution required; credited with thanks.\n\n'
  + report.map(([g, id]) => `${g}/${id}  https://polyhaven.com/a/${id}`).sort().join('\n') + '\n');
