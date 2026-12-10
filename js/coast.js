// Mission Cove: the west beach below Old Mission, dressed with Poly Haven models (CC0; assets/coast/README.md).
// - the shoreline: wave-worn rocks along the waterline, boulders and small sandy rocks on the beach, a rock groyne
//   and, at the west end, sea cliffs with an old shore battery (a small fort, its cannons facing the sea);
// - island trees, ferns and dune grass at the back of the beach; picnic tables, benches and a bronze whale on a
//   little plaza at the head of a wooden fishing pier with old lamps, crates, barrels, buckets, a ladder and a
//   lifebuoy; a pinnace moored at the pier, two tall ships riding at anchor offshore, buoys and channel markers;
// - a working city beach: lifeguard towers on stilts, striped umbrellas and towels, a volleyball court;
// - shells on the sand, and inside the shops (shops.js): pot plants, and the fisherman's hat and compass in the
//   fish shop.
// Everything is placed by its size in metres (assets/coast/manifest.json), so the layout holds if a model is
// rebuilt. Repeated models are instanced; the cove is drawn up to 420 m away, small things up to 160 m. Loads a
// few seconds after the game starts (world.js), off the critical path; ?nocove leaves the beach as it was.
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene, addBox, piers, nf } from './world.js';

export const coveOn = !new URLSearchParams(location.search).has('nocove');
export const coveStats = { loaded: false, ms: 0, pieces: 0, tris: 0, missing: [] };
const at = f => new URL('../assets/coast/' + f, import.meta.url).href;
const nodes = {}, size = {}, base = {}, variants = {};
// one of a set's variants (or the model itself when it is not a set)
const vary = name => variants[name] ? pick(variants[name]) : name;
let ready = null;
// the cove's own random sequence, so the city's layout (util.js rnd) is untouched
let seed = 7177; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)];

export function loadCove() {
  if (ready) return ready;
  return ready = (async () => {
    const t0 = performance.now(), man = await (await fetch(at('manifest.json'))).json(), L = new GLTFLoader(), bb = new T.Box3(), c = new T.Vector3();
    await Promise.all(Object.keys(man.files).map(async f => {
      try {
        const { scene: s } = await L.loadAsync(at(f)); s.updateMatrixWorld(true);
        for (const n of [...s.children]) {
          nodes[n.name] = n; base[n.name] = new T.Matrix4().copy(s.matrixWorld).invert();
          // a set of variants side by side (Poly Haven plant sets): each child is its own piece, moved to the origin
          // (a variant's bark and leaves are separate children: they are grouped back together by name)
          if (!n.isMesh && n.children.length > 1) {
            const sets = new Map(); for (const k of n.children) { const key = k.name.replace(/_(bark|leaves|leaf|trunk|stem)(?=_|$)/, ''); if (!sets.has(key)) sets.set(key, []); sets.get(key).push(k); }
            for (const [key, list] of sets) {
              bb.makeEmpty(); for (const k of list) bb.expandByObject(k, true); if (bb.isEmpty()) continue; bb.getCenter(c);
              nodes[key] = list; size[key] = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
              base[key] = new T.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z).multiply(new T.Matrix4().copy(s.matrixWorld).invert());
              (variants[n.name] = variants[n.name] || []).push(key);
            }
          }
        }
      } catch (e) { console.warn('Mission Cove: missing ' + f, e); }
    }));
    for (const f of Object.values(man.files)) for (const m of f.nodes) { size[m.node] = m.size; if (!nodes[m.node]) coveStats.missing.push(m.node); }
    coveStats.ms = Math.round(performance.now() - t0);
    return nodes;
  })();
}

// ---------- instancing: one InstancedMesh per (model, primitive), in groups that are culled by distance ----------
// A piece keeps its node's whole transform (the build moved each model to the origin; what is left is its own
// rotation and scale and the offset that undoes the mesh quantization).
function piece(name) {
  if (!nodes[name]) return null;
  const list = [], inv = base[name];
  for (const n of [].concat(nodes[name])) n.traverse(m => { if (m.isMesh) list.push({ geo: m.geometry, mat: m.material, local: new T.Matrix4().multiplyMatrices(inv, m.matrixWorld) }); });
  return list;
}
const inst = new Map(), groups = [];
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Sc = new T.Vector3();
const mat4 = (x, y, z, ry, s, rx = 0, rz = 0) => new T.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.set(s, s, s));
// put a model by a target size: h (height), w (largest width) or s (plain scale)
function scaleFor(name, o) {
  const z = size[name]; if (!z) return 1;
  return o.s ?? (o.h ? o.h / z[1] : o.w ? o.w / Math.max(z[0], z[2]) : 1);
}
function put(group, name, x, z, o = {}) {
  const prims = piece(name); if (!prims) return 0;
  const s = scaleFor(name, o), key = group + '|' + name;
  if (!inst.has(key)) inst.set(key, { group, prims, items: [] });
  inst.get(key).items.push(mat4(x, o.y ?? 0, z, o.ry ?? 0, s, o.rx, o.rz));
  return s;
}
// solid: a collision box for people and cars, from the model's scaled footprint
function solid(name, x, z, s, ry = 0, top) {
  const q = size[name]; if (!q) return;
  const hx = q[0] * s / 2, hz = q[2] * s / 2, c = Math.abs(Math.cos(ry)), si = Math.abs(Math.sin(ry)), ex = hx * c + hz * si, ez = hx * si + hz * c;
  addBox({ x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, top: top ?? q[1] * s });
}
function flush() {
  for (const [key, { group, prims, items }] of inst) for (const p of prims) {
    const im = new T.InstancedMesh(p.geo, p.mat, items.length), mm = new T.Matrix4();
    items.forEach((m, i) => im.setMatrixAt(i, mm.multiplyMatrices(m, p.local)));
    im.computeBoundingSphere(); im.castShadow = !p.mat.transparent && !/fern|shell|sand_rocks|anthurium|calathea|cliff|coast_line|coast_land|coast_rocks|buoy|marker/.test(key); im.receiveShadow = true;
    if (p.mat.transparent || p.mat.alphaTest > 0) { p.mat.alphaTest = Math.max(p.mat.alphaTest, .5); p.mat.transparent = false; p.mat.side = T.DoubleSide; }
    if (/glass/i.test(p.mat.name) && !glass.includes(p.mat)) glass.push(p.mat);
    scene.add(im); groups.push({ im, group });
    coveStats.pieces += items.length; coveStats.tris += items.length * (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3;
  }
  inst.clear();
}

// ---------- the layout ----------
// The beach runs from the promenade (z 116) to the waterline (z 172); the sea floor is at y -0.25 beyond it.
// Keep clear of the spots missions use on this beach (a hidden cash bundle at (-190, 140)).
const CENTRE = { x: -130, z: 180 }, KEEP = [[-190, 140, 6]];
const clear = (x, z) => KEEP.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r);
const ships = [], lampGlow = new T.MeshBasicMaterial({ color: 0xffd9a0 }), glass = [];
export const PIER = { x: -100, z0: 160, z1: 236, w: 3.3, deck: 1.0 };
export const FORT = { x: -216, z: 146 };

// the height of a model's top surface at its middle, found by a ray (the pier deck inside a pier section)
function topAt(name, dx = 0, dz = 0) {
  const g = new T.Group(); for (const p of piece(name) || []) { const m = new T.Mesh(p.geo, p.mat); m.applyMatrix4(p.local); g.add(m); }
  g.updateMatrixWorld(true); const hit = new T.Raycaster(new T.Vector3(dx, 100, dz), new T.Vector3(0, -1, 0)).intersectObject(g, true)[0];
  return hit ? hit.point.y : size[name]?.[1] ?? 0;
}

function shoreline() {
  // sea cliffs closing off the west end of the bay, beyond the walkable edge, and a rock islet off the point
  put('far', 'coastal_cliff_04', -266, 150, { s: 1.25, ry: Math.PI / 2, y: -.6 });
  put('far', 'coastal_cliff_04', -268, 246, { s: 1.15, ry: Math.PI / 2 + .25, y: -.8 });
  put('far', 'coastal_cliff_02', -214, 272, { s: 1.1, ry: 1.1, y: -3.2 });
  // rock shelves at the waterline under the cliffs
  put('far', 'coast_line_01', -236, 186, { s: .75, ry: .3, y: -.9 }); put('far', 'coast_line_01', -196, 196, { s: .5, ry: 2.1, y: -1.1 });
  // rocks heaped at the foot of the cliffs and round the point
  for (let k = 0; k < 7; k++) { const z = R(128, 222), x = -246 + R(-2, 7); put('far', pick(['coast_land_rocks_03', 'coast_land_rocks_04']), x, z, { s: R(.7, 1.1), ry: R(0, 6.28), y: z > 172 ? -.4 : -.15 }); }
  // a rock groyne running out into the sea
  for (let z = 164; z < 202; z += R(4, 5)) put('far', 'coast_rocks_05', -170 + R(-1.2, 1.2), z, { s: R(1.3, 1.7), ry: R(0, 6.28), y: z > 172 ? -.45 : -.15 });
  addBox({ x0: -173, x1: -167, z0: 162, z1: 172, top: 1.2 });
  // boulders and small sandy rocks on the beach
  for (let k = 0; k < 6; k++) { const x = R(-234, -40), z = R(140, 168); if (!clear(x, z) || Math.abs(x - PIER.x) < 7 || Math.abs(x - FORT.x) < 18) continue; const s = put('far', 'boulder_01', x, z, { w: R(1.3, 2.6), ry: R(0, 6.28), y: -.1 }); solid('boulder_01', x, z, s, 0, 1); }
  for (let k = 0; k < 6; k++) { const x = R(-236, -34), z = R(126, 169); if (!clear(x, z) || Math.abs(x - PIER.x) < 6 || Math.abs(x - FORT.x) < 16) continue; put('near', 'sand_rocks_small_01', x, z, { s: R(.45, .9), ry: R(0, 6.28) }); }
}
function greenery() {
  // island trees in clumps by the cliffs at the west end (the city's palms line the rest of the beach)
  const trees = ['island_tree_01', 'island_tree_02', 'island_tree_03'];
  for (const [cx, cz, n] of [[-234, 124, 2], [-246, 140, 2]]) for (let k = 0; k < n; k++) {
    const x = cx + R(-6, 6), z = cz + R(-4, 4); if (!clear(x, z)) continue;
    put('far', pick(trees), x, z, { h: R(6.5, 9.5), ry: R(0, 6.28) });
    addBox({ x0: x - .35, x1: x + .35, z0: z - .35, z1: z + .35, top: 4 });
    for (let j = 0; j < 2; j++) put('near', vary('fern_02'), x + R(-2.4, 2.4), z + R(-2.4, 2.4), { h: R(.55, .9), ry: R(0, 6.28) });
  }
  // low ferns in drifts along the back of the sand
  for (let k = 0; k < 24; k++) { const x = R(-236, -36), z = R(118, 136); if (!clear(x, z) || Math.abs(x - PIER.x) < 9 || Math.abs(x - FORT.x) < 15) continue;
    for (let j = 0; j < 2; j++) put('near', vary('fern_02'), x + R(-1.6, 1.6), z + R(-1.2, 1.2), { h: R(.45, .8), ry: R(0, 6.28) }); }
  // potted pachira trees at the corners of the pier-head plaza
  const pots = (variants.pachira_aquatica_01 || []).filter(n => size[n][1] > 1.2);
  for (const [dx, dz] of [[-7.5, -5.5], [7.5, -5.5], [-7.5, 4.5], [7.5, 4.5]]) put('near', pots.length ? pick(pots) : vary('pachira_aquatica_01'), PIER.x + dx, 150 + dz, { h: R(2.2, 2.8), ry: R(0, 6.28) });
}
function beachLife() {
  // the pier-head plaza: the bronze whale on a stone plinth, benches either side
  const plinth = new T.Mesh(new T.BoxGeometry(2.6, .8, 3.6), new T.MeshStandardMaterial({ color: 0x8c8478, roughness: .85 }));
  plinth.position.set(PIER.x, .4, 147); plinth.castShadow = plinth.receiveShadow = true; scene.add(plinth); groups.push({ im: plinth, group: 'far' });
  addBox({ x0: PIER.x - 1.3, x1: PIER.x + 1.3, z0: 145.2, z1: 148.8, top: .8 });
  const cap = new T.Mesh(new T.BoxGeometry(2.9, .12, 3.9), new T.MeshStandardMaterial({ color: 0x5f5952, roughness: .7 })); cap.position.set(PIER.x, .86, 147); cap.receiveShadow = true; scene.add(cap); groups.push({ im: cap, group: 'far' });
  put('far', 'bronze_whale_statue', PIER.x, 147, { h: 2.6, ry: 0, y: .92 });
  for (const p of piece('bronze_whale_statue') || []) if (!p.mat.userData.bronze) { p.mat.userData.bronze = true; p.mat.color.setHex(0xb98a52); p.mat.envMapIntensity = .55; p.mat.roughness = Math.max(p.mat.roughness, .55); }   // patinated bronze, not chrome
  for (const [dx, ry] of [[-4.2, Math.PI / 2], [4.2, -Math.PI / 2]]) { const s = put('near', 'painted_wooden_bench', PIER.x + dx, 147, { s: 1.25, ry }); solid('painted_wooden_bench', PIER.x + dx, 147, s, ry, .5); }
  // benches along the promenade, looking out to sea
  for (let x = -226; x < -40; x += R(22, 30)) { if (Math.abs(x - PIER.x) < 10) continue; const s = put('near', 'painted_wooden_bench', x, 118.8, { s: 1.25, ry: 0 }); solid('painted_wooden_bench', x, 118.8, s, 0, .5); }
  // a picnic area on the sand below the café, with the barrels from the fish shop's deliveries
  for (const [x, z, ry] of [[-138, 128, .1], [-130, 132, -.2], [-122, 127.5, 1.4]]) { const s = put('near', 'wooden_picnic_table', x, z, { s: 1, ry }); solid('wooden_picnic_table', x, z, s, ry, .8); }
  for (const [x, z, ry] of [[-145, 135, .4], [-116, 136, -.3]]) { const s = put('near', 'outdoor_table_chair_set_01', x, z, { s: 1.1, ry }); solid('outdoor_table_chair_set_01', x, z, s, ry, .8); }
  put('near', 'wooden_barrels_01', PIER.x + 9, 157, { s: 1, ry: .4 }); addBox({ x0: PIER.x + 6.6, x1: PIER.x + 11.4, z0: 155.2, z1: 158.8, top: 1 });
  // shells near the waterline
  for (let k = 0; k < 26; k++) put('near', 'lambis_shell', R(-236, -40), R(156, 170), { s: R(1.3, 2.2), ry: R(0, 6.28), rx: R(-.2, .2) });
}
// ships ride at anchor: each a whole model (not instanced) that bobs and rolls a little
function ship(name, x, z, len, ry, draft) {
  const list = piece(name); if (!list) return;
  const q = size[name], s = len / Math.max(q[0], q[2]), g = new T.Group(), inner = new T.Group();
  for (const p of list) { const m = new T.Mesh(p.geo, p.mat); m.applyMatrix4(p.local); m.castShadow = name === 'ship_pinnace'; m.receiveShadow = true; inner.add(m); coveStats.tris += (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3; }
  inner.scale.setScalar(s); g.add(inner); g.position.set(x, -.25 - draft, z); g.rotation.y = ry; scene.add(g);
  ships.push({ g, y: -.25 - draft, ph: R(0, 6.28) }); groups.push({ im: g, group: 'far' });
}
function seaThings() {
  ship('ship_pinnace', PIER.x + 5.2, 214, 11, 0, .5);                // moored along the pier
  ship('dutch_ship_medium', -172, 292, 30, .3, 2.2);                  // two tall ships at anchor in the bay
  ship('dutch_ship_large_01', -40, 345, 44, -.2, 2.8);
  // the channel out from the pier: buoys and channel markers
  for (const [x, z] of [[-116, 252], [-84, 254], [-124, 296], [-76, 300]]) put('far', 'ocean_buoy', x, z, { h: 1.8, ry: R(0, 6.28), y: -.7 });
  for (const [x, z] of [[-108, 274], [-92, 274]]) put('far', 'lateral_sea_marker', x, z, { h: 4.6, ry: R(0, 6.28), y: -.9 });
}
export function coveTick(dt, cam) {
  if (!groups.length) return;
  const d = Math.hypot(cam.x - CENTRE.x, cam.z - CENTRE.z), farOn = d < 480, nearOn = d < 190;
  for (const g of groups) g.im.visible = g.group === 'near' ? nearOn : g.group === 'shop' ? true : farOn;
  // lamps and lantern glass come on as the light goes
  lampGlow.color.setRGB(.35 + nf * 1.6, .32 + nf * 1.25, .28 + nf * .7);
  for (const m of glass) { m.emissive?.setRGB(1, .72, .38); if (m.emissive) m.emissiveIntensity = nf * 2.2; }
  const t = performance.now() / 1000;
  for (const s of ships) { s.g.position.y = s.y + Math.sin(t * .7 + s.ph) * .12; s.g.rotation.z = Math.sin(t * .55 + s.ph) * .02; s.g.rotation.x = Math.sin(t * .43 + s.ph * 2) * .01; }
}
// harbour things on and around the pier: lamps down both rails, crates, barrels, buckets, a ladder, lifebuoys
function pierProps() {
  const { x, z1, w, deck } = PIER, side = w / 2 - .2;
  for (let z = 176; z < z1 - 2; z += 13) for (const sx of [-1, 1]) put('far', 'street_lamp_01', x + sx * side, z, { h: 3.8, ry: sx > 0 ? Math.PI : 0, y: deck });
  for (const dx of [-6.5, 6.5]) put('far', 'street_lamp_01', x + dx, 153.5, { h: 3.8, ry: 0 });
  // the light inside each lamp head, lit at dusk (the lamp model is one material, so its glass cannot glow alone)
  const heads = []; for (let z = 176; z < z1 - 2; z += 13) for (const sx of [-1, 1]) heads.push([x + sx * side, deck + 3.28, z]); for (const dx of [-6.5, 6.5]) heads.push([x + dx, 3.28, 153.5]);
  const bulb = new T.InstancedMesh(new T.SphereGeometry(.11, 10, 8), lampGlow, heads.length); heads.forEach(([hx, hy, hz], i) => bulb.setMatrixAt(i, mat4(hx, hy, hz, 0, 1)));
  scene.add(bulb); groups.push({ im: bulb, group: 'far' });
  const E = z1 - 5;
  for (const [dx, dz, ry, k] of [[-.95, -1, .2, 1], [-.95, .2, -.1, 2], [-1, -1.9, .5, 1]]) put('near', 'wooden_crate_0' + k, x + dx, E + dz, { s: 1, ry, y: deck });
  put('near', 'wooden_crate_01', x - .95, E - 1, { s: 1, ry: .9, y: deck + .34 });
  for (const dz of [-4, -4.7]) put('near', 'Barrel_01', x + .95, E + dz, { s: 1, ry: dz, y: deck });
  put('near', 'wooden_bucket_01', x + 1, E + 1, { s: 1, ry: .4, y: deck }); put('near', 'wooden_bucket_02', x + .8, E + 1.8, { s: .9, ry: 2, y: deck });
  put('near', 'wooden_lantern_01', x - 1.1, E + 1.6, { s: 1, ry: .3, y: deck }); put('near', 'Lantern_01', x + 1.1, E - 6, { s: 1.2, ry: 1.2, y: deck });
  put('near', 'life_jacket', x + 1, E - 1.4, { s: 1, ry: 1.3, y: deck + .1, rx: -Math.PI / 2 });
  put('near', 'wooden_ladder', x + w / 2 + .1, z1 - 9, { h: 2.2, ry: -Math.PI / 2, y: deck - 2.1 });
  for (const z of [192, 218]) put('near', 'lifebuoy', x - w / 2 - .03, z, { s: 1, ry: Math.PI / 2, y: deck + .15 });
  addBox({ x0: x - 1.5, x1: x - .4, z0: E - 2.5, z1: E + .7, top: deck + 1 }); addBox({ x0: x + .4, x1: x + 1.4, z0: E - 5.2, z1: E - 3.5, top: deck + 1 });
}
// inside the shops (shops.js): pot plants by the walls; the fisherman's hat and the compass on the fish counter
export function decorateShops(list) {
  if (!coveOn) return;
  loadCove().then(() => {
    for (const sh of list) {
      if (!sh.O) continue; const { x, z } = sh.O;
      for (const [dx, dz, nm] of [[-3.4, -4.3, 'anthurium_botany_01'], [3.4, -4.3, 'calathea_orbifolia_01'], [3.4, 2.2, 'anthurium_botany_01'], [-3.4, 2.2, 'calathea_orbifolia_01']]) put('shop', vary(nm), x + dx, z + dz, { h: R(.8, 1.1), ry: R(0, 6.28) });
      if (sh.key === 'fish') { put('shop', 'fishermans_hat', x + 1.9, z + 2.9, { s: 1.1, ry: .6, y: 1.06 }); put('shop', 'seadogs_compass', x - 1.9, z + 2.9, { s: 1.4, ry: .2, y: 1.06 }); put('shop', 'wooden_bucket_02', x - 3.2, z - 3.2, { s: 1, ry: 1 }); put('shop', 'lifebuoy', x + 3.95, z - 1, { s: 1, ry: -Math.PI / 2, y: 1.4 }); }
      if (sh.key === 'cafe') put('shop', 'Lantern_01', x + 1.8, z + 2.9, { s: 1.1, ry: .4, y: 1.06 });
    }
    flush();
  }).catch(e => console.warn('Mission Cove: shop decor not added', e));
}

// ---------- the pier and the fort, from their kits ----------
function pierDeck() {
  const { x, z0, z1, w, deck } = PIER, sec = ['modular_wooden_pier_section_02', 'modular_wooden_pier_section_03'].filter(n => size[n]);
  // walking: a ramp of shallow steps up from the sand, then the deck out over the water
  const RAMP = 10;
  for (let k = 0; k < 5; k++) addBox({ x0: x - w / 2, x1: x + w / 2, z0: z0 + k * RAMP / 5, z1: z0 + (k + 1) * RAMP / 5, top: deck * (k + 1) / 5 });
  addBox({ x0: x - w / 2, x1: x + w / 2, z0: z0 + RAMP, z1, top: deck });
  piers.push({ x0: x - w / 2, x1: x + w / 2, z0, z1 });
  if (!sec.length) return;
  const q = size[sec[0]], s = w / q[0], L = q[2] * s, top = topAt(sec[0], 0, 0) * s;
  for (let z = z0 + RAMP + L / 2, k = 0; z < z1 + L / 2 - .5; z += L, k++) put('far', sec[k % sec.length], x, z, { s, y: deck - top });
  // the ramp: deck planks laid on a slope from the sand
  const pl = 'modular_wooden_pier_planks';
  if (size[pl]) { const pq = size[pl], ps = w / pq[0], pL = pq[2] * ps, a = Math.atan2(deck, RAMP); for (let d = pL / 2; d < RAMP; d += pL * .96) put('far', pl, x, z0 + d, { s: ps, rx: -a, y: deck * d / RAMP - pq[1] * ps * .5 }); }
}
function fort() {
  // a small shore battery at the west end of the beach: four walls round a yard, a gate on the landward side, a
  // round tower at the seaward corner, the cannons out in front on the sand
  const S_ = .6, F = FORT, k = n => 'modular_fort_01_' + n;
  const STR = k('wall_thin_straight_01'), SHORT = k('wall_thin_straight_04'), GATE = k('wall_thin_gate_01'), CORNER = k('wall_thin_corner_01'), TOWER = k('tower_round');
  if (!size[STR]) return;
  const L = size[STR][2] * S_, Ls = size[SHORT]?.[2] * S_ || L / 2, H = L, C = H + (size[CORNER]?.[0] ?? 4.56) * S_ / 2, h = size[STR][1] * S_;
  // walls: pieces run along z at ry 0; the north (landward) wall has the gate in it
  const wall = (cx, cz, along) => {
    const ry = along === 'z' ? 0 : Math.PI / 2, ux = along === 'x' ? 1 : 0, uz = along === 'z' ? 1 : 0;
    if (along === 'x' && cz < F.z) { [SHORT, GATE, SHORT, SHORT].forEach((n, i) => put('far', n, cx + ux * (-H + Ls * (i + .5)), cz, { s: S_, ry }));
      addBox({ x0: cx - H, x1: cx - H + Ls, z0: cz - .9, z1: cz + .9, top: h }); addBox({ x0: cx - H + 2 * Ls, x1: cx + H, z0: cz - .9, z1: cz + .9, top: h }); return; }
    for (const t of [-.5, .5]) put('far', STR, cx + ux * t * L, cz + uz * t * L, { s: S_, ry: ry + (along === 'z' && cx < F.x ? Math.PI : 0) + (along === 'x' && cz > F.z ? Math.PI : 0) });
    addBox({ x0: cx - (ux ? H : .9), x1: cx + (ux ? H : .9), z0: cz - (uz ? H : .9), z1: cz + (uz ? H : .9), top: h });
  };
  wall(F.x - C, F.z, 'z'); wall(F.x + C, F.z, 'z'); wall(F.x, F.z - C, 'x'); wall(F.x, F.z + C, 'x');
  const corners = [[-1, -1, 0], [1, -1, -Math.PI / 2], [1, 1, Math.PI], [-1, 1, Math.PI / 2]];
  for (const [sx, sz, ry] of corners) {
    if (sx < 0 && sz > 0 && size[TOWER]) { const ts = .42; put('far', TOWER, F.x + sx * C, F.z + sz * C, { s: ts, ry }); addBox({ x0: F.x - C - 3.3, x1: F.x - C + 3.3, z0: F.z + C - 3.3, z1: F.z + C + 3.3, top: size[TOWER][1] * ts }); continue; }
    if (size[CORNER]) { put('far', CORNER, F.x + sx * C, F.z + sz * C, { s: S_, ry }); addBox({ x0: F.x + sx * C - 1.4, x1: F.x + sx * C + 1.4, z0: F.z + sz * C - 1.4, z1: F.z + sz * C + 1.4, top: h }); }
  }
  // cannons out in front on the sand, looking to sea; a chest on display and barrels in the yard
  for (const dx of [-6, 0, 6]) { const s = put('far', 'cannon_01', F.x + dx, F.z + C + 4, { s: 1.4, ry: 0 }); solid('cannon_01', F.x + dx, F.z + C + 4, s, 0, 1); }
  put('near', 'treasure_chest', F.x + 3, F.z - 2, { s: 1.1, ry: -.4 }); addBox({ x0: F.x + 2.4, x1: F.x + 3.6, z0: F.z - 2.5, z1: F.z - 1.5, top: .7 });
  put('near', 'Barrel_01', F.x - 6, F.z + 5, { s: 1, ry: .7 }); put('near', 'Barrel_01', F.x - 5.3, F.z + 5.7, { s: 1, ry: 2 }); put('near', 'wooden_crate_02', F.x - 4.4, F.z + 6.2, { s: 1, ry: .2 });
}

// ---------- a working city beach: lifeguard towers, umbrellas and towels, a volleyball court ----------
const BOX = new T.BoxGeometry(1, 1, 1);
const mats = {
  wood: new T.MeshStandardMaterial({ color: 0x9a8566, roughness: .9 }), trim: new T.MeshStandardMaterial({ color: 0xf1eee6, roughness: .6 }),
  glass: new T.MeshStandardMaterial({ color: 0x1c2a33, roughness: .15, metalness: .4 }), red: new T.MeshStandardMaterial({ color: 0xd8382c, roughness: .7 }),
  roof: new T.MeshStandardMaterial({ color: 0xd8d2c4, roughness: .7 }),
};
// a lifeguard tower on stilts: a pastel hut with a wrap-round window band, a deck facing the sea, a ramp down to the sand
function lifeguard(x, z, color, ry = 0) {
  const g = new T.Group(), H = 1.9, body = new T.MeshStandardMaterial({ color, roughness: .65 });
  const box = (w, h, d, m, px, py, pz, rx = 0) => { const b = new T.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(px, py, pz); b.rotation.x = rx; b.castShadow = b.receiveShadow = true; g.add(b); };
  for (const sx of [-1.3, 1.3]) for (const sz of [-1.6, 1.6]) box(.2, H, .2, mats.wood, sx, H / 2, sz);
  for (const sx of [-1.3, 1.3]) box(.08, .08, 3.4, mats.wood, sx, H * .45, 0, .5);                        // cross braces
  box(3.2, .16, 4.2, mats.wood, 0, H, .3);                                                                  // platform and deck
  box(2.8, 2.2, 2.4, body, 0, H + 1.18, -.6);                                                               // the hut
  box(2.86, .14, 2.46, mats.trim, 0, H + .2, -.6); box(2.86, .1, 2.46, mats.trim, 0, H + 2.2, -.6);
  box(2.5, .72, .06, mats.glass, 0, H + 1.5, .62); for (const sx of [-1, 1]) box(.06, .72, 1.9, mats.glass, sx * 1.42, H + 1.5, -.6);
  box(3.4, .14, 3.1, mats.roof, 0, H + 2.4, -.5, .1);                                                       // roof, overhanging the sea side
  box(3.2, .07, .07, mats.trim, 0, H + 1.05, 2.35); for (const sx of [-1, 1]) box(.07, .07, 1.8, mats.trim, sx * 1.57, H + 1.05, 1.45);
  for (const px of [-1.57, -.5, .5, 1.57]) box(.07, 1.05, .07, mats.trim, px, H + .52, 2.35);
  const L = 4.4, a = Math.atan2(H, L); box(1, .1, Math.hypot(H, L), mats.wood, .7, H / 2, -1.8 - L / 2, -a);  // ramp to the sand behind
  box(.06, 2.4, .06, mats.trim, 1.45, H + 3.4, -1.6); box(.02, .45, .7, mats.red, 1.45, H + 4.3, -1.95);     // flagpole and red flag
  box(.5, .5, .06, mats.red, 0, H + .55, 2.42);                                                             // rescue-can board on the rail
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); groups.push({ im: g, group: 'far' });
  addBox({ x0: x - 1.6, x1: x + 1.6, z0: z - 1.8, z1: z + 2.4, top: H + 2.5 });
}
// beach umbrellas (two-tone striped canopies), towels and a few cool boxes, all instanced: a handful of draw calls
function umbrellas(spots) {
  const cone = new T.ConeGeometry(1.25, .42, 12, 1, true).toNonIndexed(), pos = cone.attributes.position, half = [[], []];
  for (let i = 0; i < pos.count; i += 3) { let ax = 0, az = 0; for (let j = 0; j < 3; j++) { ax += pos.getX(i + j); az += pos.getZ(i + j); } const k = Math.floor((Math.atan2(az, ax) + Math.PI) / (Math.PI / 6)) % 2;
    for (let j = 0; j < 3; j++) half[k].push(pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)); }
  const geo = half.map(h => { const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(h, 3)); b.computeVertexNormals(); return b; });
  const cMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .8, side: T.DoubleSide }), wMat = new T.MeshStandardMaterial({ color: 0xf6f2e8, roughness: .8, side: T.DoubleSide });
  const pole = new T.CylinderGeometry(.03, .03, 2.25, 6), tMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), cool = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .5 });
  const umb = [], tow = [], box = [], PAL = [0xd8382c, 0x1f7fc4, 0xf2b01e, 0x2aa58a, 0xe2558f, 0xf26a21], TOW = [0xe94e3c, 0x2f6fd6, 0xf5c518, 0x3cb371, 0xff8fb1, 0x8e44ad, 0xffffff, 0x20b2aa];
  for (const [cx, cz, n] of spots) for (let k = 0; k < n; k++) {
    const x = cx + R(-9, 9), z = cz + R(-5, 5); if (!clear(x, z)) continue;
    const tilt = R(-.18, .18), ry = R(0, 6.28); umb.push([x, z, tilt, ry, pick(PAL)]);
    for (let j = 0; j < (rnd() < .6 ? 2 : 1); j++) { const a = ry + R(-.5, .5), d = R(.6, 1.6); tow.push([x + Math.cos(a) * d, z + Math.sin(a) * d, R(0, 6.28), pick(TOW)]); }
    if (rnd() < .35) box.push([x + R(-1, 1), z + R(-1, 1), R(0, 6.28), pick([0x2f6fd6, 0xd8382c, 0xf1eee6])]);
    addBox({ x0: x - .1, x1: x + .1, z0: z - .1, z1: z + .1, top: 2.2 });
  }
  const mk = (g, m, list, f, shadow = true) => { const im = new T.InstancedMesh(g, m, list.length); list.forEach((it, i) => { im.setMatrixAt(i, f(it)); if (m === cMat || m === tMat || m === cool) im.setColorAt(i, new T.Color(it[it.length - 1])); });
    im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); groups.push({ im, group: 'near' }); coveStats.pieces += list.length; };
  const top = ([x, z, t, ry]) => new T.Matrix4().compose(V.set(x, 2.15, z), Q.setFromEuler(E.set(t, ry, 0)), Sc.set(1, 1, 1));
  mk(geo[0], cMat, umb, top); mk(geo[1], wMat, umb, top); mk(pole, mats.trim, umb, ([x, z, t, ry]) => new T.Matrix4().compose(V.set(x, 1.05, z), Q.setFromEuler(E.set(t, ry, 0)), Sc.set(1, 1, 1)));
  mk(BOX, tMat, tow, ([x, z, ry]) => new T.Matrix4().compose(V.set(x, .015, z), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(.85, .02, 1.75)), false);
  mk(BOX, cool, box, ([x, z, ry]) => new T.Matrix4().compose(V.set(x, .2, z), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(.6, .4, .4)));
}
// a beach volleyball court: posts, a net with a white top band, rope boundary lines on the sand
function volleyball(x, z) {
  const g = new T.Group(), W = 16, D = 8;
  const add = (geo, m, px, py, pz, sx = 1, sy = 1, sz = 1, sh = true) => { const b = new T.Mesh(geo, m); b.scale.set(sx, sy, sz); b.position.set(px, py, pz); b.castShadow = sh; b.receiveShadow = true; g.add(b); };
  const post = new T.CylinderGeometry(.05, .05, 2.6, 8), net = new T.MeshStandardMaterial({ color: 0x1a1a1a, transparent: true, opacity: .45, side: T.DoubleSide, depthWrite: false }), rope = new T.MeshStandardMaterial({ color: 0x1f5fbf, roughness: .8 });
  for (const sz of [-1, 1]) add(post, mats.trim, 0, 1.3, sz * (D / 2 + .6));
  add(BOX, net, 0, 1.95, 0, .02, .9, D + 1, false); add(BOX, mats.trim, 0, 2.42, 0, .04, .07, D + 1.1, false);
  for (const sz of [-1, 1]) add(BOX, rope, 0, .02, sz * D / 2, W, .03, .06, false);
  for (const sx of [-1, 1]) add(BOX, rope, sx * W / 2, .02, 0, .06, .03, D, false);
  const ball = new T.Mesh(new T.SphereGeometry(.11, 12, 8), new T.MeshStandardMaterial({ color: 0xf4e9c8, roughness: .6 })); ball.position.set(3.2, .11, 1.4); ball.castShadow = true; g.add(ball);
  g.position.set(x, 0, z); scene.add(g); groups.push({ im: g, group: 'near' });
  for (const sz of [-1, 1]) addBox({ x0: x - .1, x1: x + .1, z0: z + sz * (D / 2 + .6) - .1, z1: z + sz * (D / 2 + .6) + .1, top: 2.6 });
}
function cityBeach() {
  lifeguard(-58, 156, 0x5cc0dc); lifeguard(-142, 158, 0xf4c84a, .08); lifeguard(-192, 156, 0xef8f86, -.1);
  umbrellas([[-74, 150, 7], [-48, 146, 5], [-128, 150, 6], [-158, 148, 5], [-182, 146, 4]]);
  volleyball(-70, 134);
}

let built = false;
export async function initCove() {
  if (!coveOn || built) return coveStats; built = true;
  await loadCove();
  for (const f of [shoreline, greenery, beachLife, cityBeach, pierDeck, pierProps, fort, seaThings]) { try { f(); } catch (e) { console.warn('Mission Cove: ' + f.name + ' skipped', e); } }
  flush(); coveStats.loaded = true;
  return coveStats;
}
