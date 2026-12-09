// Builds assets/vehicles/traffic-lod.glb: low-poly stand-ins drawn instead of the detailed traffic cars far from
// the camera. From RGSDev's "Free Low Poly Vehicles Pack" (opengameart.org, CC0): taxi, van and pickup, plus a
// sedan made from the taxi without its roof sign. Each becomes two meshes, "<kind>_paint" (the body colour, which
// the game repaints per car) and "<kind>_rest" (everything else, flat colours baked into vertex colours), so a
// stand-in costs two draw calls. Front along +z, bottom at y = 0, centred, sized like the game's cars.
// Run: node tools/vehicles/build_traffic_lod.js <folder with taxi.glb, van.glb, pickup.glb>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), THREE = path.join(ROOT, 'tests/three186/package'), SRC = path.resolve(process.argv[2]);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.route('http://x/three/**', r => r.fulfill({ path: THREE + new URL(r.request().url()).pathname.replace('/three', ''), contentType: 'text/javascript' }));
  await p.route('http://x/src/**', r => r.fulfill({ path: path.join(SRC, path.basename(new URL(r.request().url()).pathname)), contentType: 'model/gltf-binary' }));
  await p.route('http://x/', r => r.fulfill({ contentType: 'text/html', body: `<script type="importmap">{"imports":{"three":"http://x/three/build/three.module.js","three/addons/":"http://x/three/examples/jsm/"}}</script>
  <script type="module">
  import * as T from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
  import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
  // target length, width, height of the body (the game's cars: about 4.6-5.0 m long, 1.95 m wide)
  const SPEC = { sedan: ['taxi', 4.7, 1.95, 1.45], taxi: ['taxi', 4.7, 1.95, 1.45], van: ['van', 5.1, 2.0, 2.1], pickup: ['pickup', 5.2, 2.0, 1.8] };
  const out = new T.Scene(), report = {};
  const src = {}; for (const k of ['taxi', 'van', 'pickup']) { const s = (await new GLTFLoader().loadAsync('http://x/src/' + k + '.glb')).scene; s.updateMatrixWorld(true); src[k] = s; }
  for (const [kind, [from, len, wid, hgt]] of Object.entries(SPEC)) {
    const paint = [], rest = []; let lights = null;
    src[from].traverse(o => {
      if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); const n = o.material.name;
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      if (g.index) { const ng = g.toNonIndexed(); g.dispose(); var gg = ng; } else var gg = g;
      if (/^body (yellow|dark blue|dark green)/.test(n)) { paint.push(gg); return; }
      if (n === 'headlights') { gg.computeBoundingBox(); lights = gg.boundingBox.getCenter(new T.Vector3()); }
      const c = o.material.color, col = new Float32Array(gg.attributes.position.count * 3); for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
      gg.setAttribute('color', new T.BufferAttribute(col, 3)); rest.push({ g: gg, n });
    });
    let P = mergeGeometries(paint), Rg = mergeGeometries(rest.map(r => r.g));
    // the sedan: drop the roof sign (the highest white parts) from the taxi
    const all = new T.Box3().setFromBufferAttribute(Rg.attributes.position).union(new T.Box3().setFromBufferAttribute(P.attributes.position));
    if (kind === 'sedan') {
      const top = all.max.y, cut = top - (top - all.min.y) * .14, pos = Rg.attributes.position, keep = [];
      for (let t = 0; t < pos.count; t += 3) { const y = Math.min(pos.getY(t), pos.getY(t + 1), pos.getY(t + 2)); if (y < cut) keep.push(t); }
      const R2 = new T.BufferGeometry(); for (const a of ['position', 'normal', 'color']) { const s = Rg.attributes[a], arr = new Float32Array(keep.length * 9); keep.forEach((t, i) => { for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) arr[i * 9 + v * 3 + c] = s.array[(t + v) * 3 + c]; }); R2.setAttribute(a, new T.BufferAttribute(arr, 3)); }
      report.sedanDropped = pos.count / 3 - keep.length; Rg = R2;
    }
    // orient: headlights to +z
    const turn = lights && lights.z < (all.min.z + all.max.z) / 2 ? Math.PI : 0;
    for (const g of [P, Rg]) g.rotateY(turn);
    const bb = new T.Box3().setFromBufferAttribute(Rg.attributes.position).union(new T.Box3().setFromBufferAttribute(P.attributes.position)), sz = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
    for (const g of [P, Rg]) { g.translate(-c.x, -bb.min.y, -c.z); g.scale(wid / sz.x, hgt / sz.y, len / sz.z); g.computeVertexNormals(); }
    const pm = new T.Mesh(P, new T.MeshStandardMaterial({ name: 'paint', color: 0xffffff, roughness: .5 })); pm.name = kind + '_paint';
    const rm = new T.Mesh(Rg, new T.MeshStandardMaterial({ name: 'rest', vertexColors: true, roughness: .7 })); rm.name = kind + '_rest';
    out.add(pm, rm); report[kind] = { tris: (P.attributes.position.count + Rg.attributes.position.count) / 3, turned: turn !== 0, size: [wid, hgt, len] };
  }
  const glb = await new GLTFExporter().parseAsync(out, { binary: true }); const bytes = new Uint8Array(glb); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  window.__out = { b64: btoa(s), report };
  </script>` }));
  await p.goto('http://x/'); await p.waitForFunction(() => window.__out || null, null, { timeout: 120000 }).catch(() => {});
  const o = await p.evaluate(() => window.__out); if (!o) { console.log('failed', errs); process.exit(1); }
  const file = path.join(ROOT, 'assets/vehicles/traffic-lod.glb'); fs.writeFileSync(file, Buffer.from(o.b64, 'base64'));
  console.log(JSON.stringify(o.report), (fs.statSync(file).size >> 10) + ' KB', errs); await b.close();
})();
