// Builds assets/props/facade-pieces.glb from Poly Haven's "modular_urban_apartments_facade" (CC0).
// Needs network access to api.polyhaven.com and dl.polyhaven.org, and: npm i @gltf-transform/core @gltf-transform/functions
// Run from the repo root:  node tools/facade-pieces/build.mjs            (lists the kit's meshes and their size)
//                          node tools/facade-pieces/build.mjs --write    (writes the game file)
// The game wants one mesh per role, named by role (js/facadePieces.js): balcony, frame, ac, door. Edit PICK
// below to map the kit's mesh names to roles after looking at the list (pick small, simple pieces).
import fs from 'fs'; import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, weld, quantize } from '@gltf-transform/functions';
const ID = 'modular_urban_apartments_facade', RES = '1k', TMP = path.resolve('tools/facade-pieces/.cache');
const PICK = { balcony: /balcony/i, frame: /window.*(frame|trim)|frame/i, ac: /(^|_)ac(_|$)|air.?con/i, door: /door/i };
fs.mkdirSync(TMP, { recursive: true });
const files = await (await fetch(`https://api.polyhaven.com/files/${ID}`)).json();
const g = files.gltf?.[RES]?.gltf; if (!g) throw new Error('no ' + RES + ' glTF in ' + Object.keys(files.gltf || {}));
const get = async (url, rel) => { const f = path.join(TMP, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(url)).arrayBuffer())); return f; };
const main = await get(g.url, path.basename(new URL(g.url).pathname));
for (const [rel, inc] of Object.entries(g.include || {})) await get(inc.url, rel);
const io = new NodeIO(), doc = await io.read(main), root = doc.getRoot();
const tris = m => m.listPrimitives().reduce((a, p) => a + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
console.log('meshes in the kit:'); for (const n of root.listNodes()) if (n.getMesh()) console.log(' ', n.getName().padEnd(40), Math.round(tris(n.getMesh())), 'triangles');
if (!process.argv.includes('--write')) process.exit(0);
const keep = new Set();
for (const [role, re] of Object.entries(PICK)) {
  const n = root.listNodes().filter(n => n.getMesh() && re.test(n.getName())).sort((a, b) => tris(a.getMesh()) - tris(b.getMesh()))[0];
  if (!n) { console.log('no piece for', role); continue; }
  n.setName(role); n.setTranslation([0, 0, 0]); keep.add(n); console.log(role, '<-', n.getMesh().getName(), Math.round(tris(n.getMesh())), 'triangles');
}
const scene = root.listScenes()[0];
for (const n of root.listNodes()) if (!keep.has(n)) n.dispose();
for (const n of keep) scene.addChild(n);
await doc.transform(dedup(), weld(), prune(), quantize());
const out = path.resolve('assets/props/facade-pieces.glb'); await io.write(out, doc);
console.log('wrote', out, (fs.statSync(out).size / 1024 | 0) + ' KB');
