// Converts the CC0 "Old Revolver" (Lucian Pavel, opengameart.org/content/old-revolver; GLB from the
// Sunreach alternate handheld pack) into assets/weapons/old-revolver.glb: barrel along +z like the game's other
// handhelds, real size (28 cm), the grip where the pistol's grip is (so it sits in the same hand pose), and
// 512 px JPEG textures. Runs three.js in headless Chromium.
// Run: node tools/weapons/convert_revolver.js <path/to/old-revolver.glb>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), THREE = path.join(ROOT, 'tests/three186/package'), SRC = path.resolve(process.argv[2]);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('http://x/three/**', r => r.fulfill({ path: THREE + new URL(r.request().url()).pathname.replace('/three', ''), contentType: 'text/javascript' }));
  await p.route('http://x/src.glb', r => r.fulfill({ path: SRC, contentType: 'model/gltf-binary' }));
  await p.route('http://x/pistol.glb', r => r.fulfill({ path: path.join(ROOT, 'assets/weapons/sunreach-pistol.glb'), contentType: 'model/gltf-binary' }));
  await p.route('http://x/', r => r.fulfill({ contentType: 'text/html', body: `<script type="importmap">{"imports":{"three":"http://x/three/build/three.module.js","three/addons/":"http://x/three/examples/jsm/"}}</script>
  <script type="module">
  import * as T from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
  const L = new GLTFLoader(), pistol = (await L.loadAsync('http://x/pistol.glb')).scene, src = (await L.loadAsync('http://x/src.glb')).scene;
  pistol.updateMatrixWorld(true); const pb = new T.Box3().setFromObject(pistol);
  // one mesh, geometry baked: barrel from +x to +z, then scaled to 28 cm long
  src.updateMatrixWorld(true); let mesh = null; src.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld); g.rotateY(-Math.PI / 2); g.computeBoundingBox();
  let bb = g.boundingBox; const k = .28 / (bb.max.z - bb.min.z); g.scale(k, k, k); g.computeBoundingBox(); bb = g.boundingBox;
  // grip under the hand: the bottom and the back of the gun where the pistol's are, centred left-right
  g.translate(-(bb.min.x + bb.max.x) / 2, pb.min.y - bb.min.y + .04, pb.min.z - bb.min.z); g.computeBoundingBox(); g.computeBoundingSphere();
  const m = mesh.material; for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (t) t.userData.mimeType = 'image/jpeg';
  m.name = 'Old revolver'; const out = new T.Mesh(g, m); out.name = 'old_revolver'; const sc = new T.Scene(); sc.add(out);
  const glb = await new GLTFExporter().parseAsync(sc, { binary: true, maxTextureSize: 512 });
  const bytes = new Uint8Array(glb); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  window.__out = { b64: btoa(s), pistol: [pb.min.toArray(), pb.max.toArray()], revolver: [g.boundingBox.min.toArray(), g.boundingBox.max.toArray()], tris: g.index ? g.index.count / 3 : g.attributes.position.count / 3, maps: Object.keys(m).filter(n => /Map$|^map$/.test(n) && m[n]) };
  </script>` }));
  await p.goto('http://x/'); await p.waitForFunction(() => window.__out, null, { timeout: 120000 });
  const o = await p.evaluate(() => window.__out), file = path.join(ROOT, 'assets/weapons/old-revolver.glb');
  fs.writeFileSync(file, Buffer.from(o.b64, 'base64'));
  console.log(JSON.stringify({ pistol: o.pistol, revolver: o.revolver, tris: o.tris, maps: o.maps, kb: fs.statSync(file).size >> 10 }), errs);
  await b.close();
})();
