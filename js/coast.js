// Mission Cove: the west beach below Old Mission, dressed with Poly Haven models (CC0; assets/coast/README.md).
// - the shoreline: wave-worn rocks along the waterline, boulders and small sandy rocks on the beach, a rock groyne
//   and, at the west end, sea cliffs with an old shore battery (a small fort, its cannons facing the sea);
// - island trees, ferns and dune grass at the back of the beach; picnic tables, benches and a bronze whale on a
//   little plaza at the head of a wooden fishing pier with old lamps, crates, barrels, buckets, a ladder and a
//   lifebuoy; a pinnace moored at the pier, two tall ships riding at anchor offshore, buoys and channel markers;
// - shells on the sand, and inside the shops (shops.js): pot plants, and the fisherman's hat and compass in the
//   fish shop.
// Everything is placed by its size in metres (assets/coast/manifest.json), so the layout holds if a model is
// rebuilt. Repeated models are instanced; the cove is drawn up to 420 m away, small things up to 160 m. Loads a
// few seconds after the game starts (world.js), off the critical path; ?nocove leaves the beach as it was.
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { scene, addBox, piers } from './world.js';

export const coveOn = !new URLSearchParams(location.search).has('nocove');
export const coveStats = { loaded: false, ms: 0, pieces: 0, tris: 0, missing: [] };
const at = f => new URL('../assets/coast/' + f, import.meta.url).href;
const nodes = {}, size = {};
let ready = null;
// the cove's own random sequence, so the city's layout (util.js rnd) is untouched
let seed = 7177; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)];

export function loadCove() {
  if (ready) return ready;
  return ready = (async () => {
    const t0 = performance.now(), man = await (await fetch(at('manifest.json'))).json(), L = new GLTFLoader();
    const files = [...new Set(Object.values(man).map(m => m.file))];
    await Promise.all(files.map(async f => {
      try { const { scene: s } = await L.loadAsync(at(f)); s.updateMatrixWorld(true); for (const n of s.children) nodes[n.name] = n; }
      catch (e) { console.warn('Mission Cove: missing ' + f, e); }
    }));
    for (const [k, m] of Object.entries(man)) { size[k] = m.size; if (!nodes[k]) coveStats.missing.push(k); }
    coveStats.ms = Math.round(performance.now() - t0);
    return nodes;
  })();
}

// ---------- instancing: one InstancedMesh per (model, primitive), in groups that are culled by distance ----------
// A piece keeps its node's whole transform (the build moved each model to the origin; what is left is its own
// rotation and scale and the offset that undoes the mesh quantization).
function piece(name) {
  const n = nodes[name]; if (!n) return null;
  const list = [], inv = new T.Matrix4().copy(n.parent.matrixWorld).invert();
  n.traverse(m => { if (m.isMesh) list.push({ geo: m.geometry, mat: m.material, local: new T.Matrix4().multiplyMatrices(inv, m.matrixWorld) }); });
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
  for (const [, { group, prims, items }] of inst) for (const p of prims) {
    const im = new T.InstancedMesh(p.geo, p.mat, items.length), mm = new T.Matrix4();
    items.forEach((m, i) => im.setMatrixAt(i, mm.multiplyMatrices(m, p.local)));
    im.computeBoundingSphere(); im.castShadow = !p.mat.transparent; im.receiveShadow = true;
    if (p.mat.transparent || p.mat.alphaTest > 0) { p.mat.alphaTest = Math.max(p.mat.alphaTest, .5); p.mat.transparent = false; p.mat.side = T.DoubleSide; }
    scene.add(im); groups.push({ im, group });
    coveStats.pieces += items.length; coveStats.tris += items.length * (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3;
  }
  inst.clear();
}

// ---------- the layout ----------
// The beach runs from the promenade (z 116) to the waterline (z 172); the sea floor is at y -0.25 beyond it.
// Keep clear of the spots missions use on this beach (a hidden cash bundle at (-190, 140)).
const CENTRE = { x: -120, z: 175 }, KEEP = [[-190, 140, 6]];
const clear = (x, z) => KEEP.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r);
const ships = [];
export const PIER = { x: -100, z0: 160, z1: 236, w: 4.2, deck: 1.0 };

function shoreline() {
  // wave-worn rock along the waterline at the west end, a rock groyne running out into the sea
  for (let x = -238; x < -150; x += R(7, 10)) put('far', 'coast_line_01', x, R(169.5, 172.5), { w: R(8, 11), ry: R(-.3, .3) + (rnd() < .5 ? Math.PI : 0), y: -.15 });
  for (let z = 164; z < 200; z += R(4, 5.5)) put('far', 'coast_rocks_05', -170 + R(-1, 1), z, { w: R(4.5, 6), ry: R(0, 6.28), y: z > 172 ? -.4 : -.1 });
  // sea cliffs closing off the west end of the bay, and a rock islet off the point
  for (let z = 118; z < 240; z += R(16, 22)) put('far', pick(['coastal_cliff_02', 'coastal_cliff_04']), -258 + R(-4, 4), z, { h: R(18, 26), ry: Math.PI / 2 + R(-.4, .4), y: -.5 });
  put('far', 'coastal_cliff_04', -214, 266, { h: 13, ry: 1.1, y: -.6 }); put('far', 'coast_land_rocks_04', -226, 258, { w: 9, ry: 2.2, y: -.4 });
  // rocks heaped at the foot of the cliffs and round the point
  for (let k = 0; k < 9; k++) { const z = R(150, 215), x = -242 + R(-3, 8); put('far', pick(['coast_land_rocks_03', 'coast_land_rocks_04']), x, z, { w: R(6, 10), ry: R(0, 6.28), y: z > 172 ? -.5 : -.1 }); }
  // boulders and small sandy rocks on the beach
  for (let k = 0; k < 8; k++) { const x = R(-232, -40), z = R(140, 166); if (!clear(x, z) || Math.abs(x - PIER.x) < 8) continue; const s = put('far', 'boulder_01', x, z, { w: R(1.2, 2.6), ry: R(0, 6.28), y: -.1 }); solid('boulder_01', x, z, s, 0, 1); }
  for (let k = 0; k < 16; k++) { const x = R(-236, -30), z = R(128, 168); if (!clear(x, z) || Math.abs(x - PIER.x) < 6) continue; put('near', 'sand_rocks_small_01', x, z, { w: R(.8, 1.8), ry: R(0, 6.28) }); }
}
function greenery() {
  // island trees in clumps at the back of the beach, west of the pier, and two by the plaza
  const trees = ['island_tree_01', 'island_tree_02', 'island_tree_03'];
  for (const [cx, cz, n] of [[-222, 132, 3], [-200, 150, 2], [-160, 134, 2], [-136, 152, 1], [-62, 138, 2]]) for (let k = 0; k < n; k++) {
    const x = cx + R(-6, 6), z = cz + R(-5, 5); if (!clear(x, z)) continue;
    const t = pick(trees), s = put('far', t, x, z, { h: R(7, 10.5), ry: R(0, 6.28) });
    addBox({ x0: x - .35, x1: x + .35, z0: z - .35, z1: z + .35, top: 4 });
    for (let j = 0; j < 3; j++) put('near', pick(['fern_02', 'shrub_sorrel_01']), x + R(-2.2, 2.2), z + R(-2.2, 2.2), { h: R(.6, 1.1), ry: R(0, 6.28) });
  }
  // dune grass along the back of the sand
  for (let k = 0; k < 90; k++) { const x = R(-238, -36), z = R(117.5, 138); if (!clear(x, z) || (Math.abs(x - PIER.x) < 7 && z > 140)) continue; put('near', 'grass_bermuda_01', x, z, { w: R(.9, 1.7), ry: R(0, 6.28) }); }
  // potted pachira trees at the corners of the pier-head plaza
  for (const [dx, dz] of [[-7, -5], [7, -5], [-7, 5], [7, 5]]) put('near', 'pachira_aquatica_01', PIER.x + dx, 150 + dz, { h: 2.6, ry: R(0, 6.28) });
}
function beachLife() {
  // the pier-head plaza: the bronze whale on a stone plinth, benches round it
  const plinth = new T.Mesh(new T.BoxGeometry(4.2, .7, 2.4), new T.MeshStandardMaterial({ color: 0xb9b2a4, roughness: .9 }));
  plinth.position.set(PIER.x, .35, 147); plinth.castShadow = plinth.receiveShadow = true; scene.add(plinth); groups.push({ im: plinth, group: 'far' });
  addBox({ x0: PIER.x - 2.1, x1: PIER.x + 2.1, z0: 145.8, z1: 148.2, top: .7 });
  put('far', 'bronze_whale_statue', PIER.x, 147, { w: 3.8, ry: Math.PI / 2, y: .7 });
  for (const [dx, dz, ry] of [[-5, 147, Math.PI / 2], [5, 147, -Math.PI / 2]]) { const s = put('near', 'painted_wooden_bench', PIER.x + dx, dz, { w: 1.9, ry }); solid('painted_wooden_bench', PIER.x + dx, dz, s, ry, .5); }
  // benches along the promenade, looking out to sea
  for (let x = -228; x < -40; x += R(22, 30)) { if (Math.abs(x - PIER.x) < 10) continue; const s = put('near', 'painted_wooden_bench', x, 118.6, { w: 1.9, ry: 0 }); solid('painted_wooden_bench', x, 118.6, s, 0, .5); }
  // a picnic area below the café
  for (const [x, z, ry] of [[-138, 128, .1], [-131, 131, -.2], [-124, 127.5, .25]]) { const s = put('near', 'wooden_picnic_table', x, z, { w: 2.1, ry }); solid('wooden_picnic_table', x, z, s, ry, .8); }
  for (const [x, z, ry] of [[-144, 136, .4], [-118, 135, -.3]]) { const s = put('near', 'outdoor_table_chair_set_01', x, z, { w: 2.4, ry }); solid('outdoor_table_chair_set_01', x, z, s, ry, .8); }
  // shells near the waterline
  for (let k = 0; k < 22; k++) put('near', 'lambis_shell', R(-236, -40), R(158, 170), { w: R(.18, .28), ry: R(0, 6.28), rx: R(-.2, .2) });
}
// ships ride at anchor: each a whole model (not instanced) that bobs and rolls a little
function ship(name, x, z, len, ry, draft) {
  const n = nodes[name]; if (!n) return;
  const g = new T.Group(), m = n.clone(); const z0 = size[name], s = z0 ? len / Math.max(z0[0], z0[2]) : 1;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.add(m); m.position.set(0, 0, 0); g.scale.setScalar(s); g.position.set(x, -.25 - draft, z); g.rotation.y = ry; scene.add(g);
  ships.push({ g, y: -.25 - draft, ry, ph: R(0, 6.28) }); groups.push({ im: g, group: 'far' });
  coveStats.tris += 0;
}
function seaThings() {
  ship('ship_pinnace', PIER.x + 7.5, 214, 9.5, Math.PI, .35);
  ship('dutch_ship_medium', -168, 290, 30, .35, 1.6);
  ship('dutch_ship_large_01', -36, 340, 44, -.25, 2.4);
  // the channel out from the pier: buoys and red/green channel markers
  for (const [x, z] of [[-122, 250], [-78, 252], [-130, 292], [-70, 296]]) put('far', 'ocean_buoy', x, z, { h: 1.6, ry: R(0, 6.28), y: -.55 });
  for (const [x, z] of [[-112, 272], [-88, 272]]) put('far', 'lateral_sea_marker', x, z, { h: 4.5, ry: R(0, 6.28), y: -.6 });
}
export function coveTick(dt, cam) {
  if (!groups.length) return;
  const d = Math.hypot(cam.x - CENTRE.x, cam.z - CENTRE.z), farOn = d < 460, nearOn = d < 200;
  for (const g of groups) g.im.visible = g.group === 'near' ? nearOn : g.group === 'shop' ? true : farOn;
  const t = performance.now() / 1000;
  for (const s of ships) { s.g.position.y = s.y + Math.sin(t * .7 + s.ph) * .12; s.g.rotation.z = Math.sin(t * .55 + s.ph) * .025; s.g.rotation.x = Math.sin(t * .43 + s.ph * 2) * .012; }
}
// harbour things on and around the pier: lamps down both rails, crates, barrels, buckets, a ladder, lifebuoys
function pierProps() {
  const { x, z0, z1, w, deck } = PIER, side = w / 2 - .25;
  for (let z = 174; z < z1 - 2; z += 14) for (const sx of [-1, 1]) put('far', 'street_lamp_01', x + sx * side, z, { h: 4.2, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, y: deck });
  for (const [dx, dz] of [[-6.5, 0], [6.5, 0]]) put('far', 'street_lamp_01', x + dx, 154 + dz, { h: 4.2, ry: 0 });
  // at the end of the pier, where the boats tie up
  const E = z1 - 6, crate = ['wooden_crate_01', 'wooden_crate_02'];
  for (const [dx, dz, ry] of [[-1.2, -1, .2], [-1.25, .05, -.1], [-1.15, -.5, .5]]) put('near', pick(crate), x + dx, E + dz, { w: .75, ry, y: deck });
  put('near', 'wooden_crate_01', x - 1.2, E - .6, { w: .7, ry: .9, y: deck + .7 });
  put('near', 'wooden_barrels_01', x + 1.1, E - 3, { h: 1.0, ry: 1, y: deck });
  put('near', 'Barrel_01', x - 1.1, E - 5, { h: .95, ry: 0, y: deck });
  put('near', 'wooden_bucket_01', x + 1.2, E + 1, { h: .32, ry: .4, y: deck }); put('near', 'wooden_bucket_02', x + .9, E + 1.6, { h: .3, ry: 2, y: deck });
  put('near', 'wooden_lantern_01', x - 1.4, E + 1.5, { h: .45, ry: .3, y: deck }); put('near', 'Lantern_01', x + 1.4, E - 6, { h: .4, ry: 1.2, y: deck });
  put('near', 'life_jacket', x + 1.3, E - 1.2, { w: .6, ry: 1.3, y: deck + .02, rx: -Math.PI / 2 });
  put('near', 'wooden_ladder', x + w / 2 + .05, z1 - 10, { h: 2.6, ry: -Math.PI / 2, y: deck - 2.4 });
  for (const z of [190, 214]) put('near', 'lifebuoy', x - w / 2 - .02, z, { w: .75, ry: Math.PI / 2, y: deck + .25, rx: Math.PI / 2 });
  for (const [dx, dz] of [[-1.2, -1], [-1.25, .05], [1.1, -3], [-1.1, -5]]) addBox({ x0: x + dx - .45, x1: x + dx + .45, z0: E + dz - .45, z1: E + dz + .45, top: deck + 1 });
  // a few crates and barrels where the pier meets the plaza
  put('near', 'wooden_crate_02', x + 4.2, 158.5, { w: .8, ry: .3 }); put('near', 'Barrel_01', x + 5.1, 159.3, { h: .95 }); addBox({ x0: x + 3.7, x1: x + 5.6, z0: 158, z1: 159.8, top: 1 });
}
// inside the shops (shops.js): pot plants by the walls; the fisherman's hat and the compass on the fish counter
export function decorateShops(list) {
  if (!coveOn) return;
  loadCove().then(() => {
    for (const sh of list) {
      if (!sh.O) continue; const { x, z } = sh.O;
      for (const [dx, dz, nm] of [[-3.5, -4.3, 'anthurium_botany_01'], [3.5, -4.3, 'calathea_orbifolia_01'], [3.5, 2.4, 'anthurium_botany_01']]) put('shop', nm, x + dx, z + dz, { h: .9, ry: R(0, 6.28) });
      if (sh.key === 'fish') { put('shop', 'fishermans_hat', x + 1.9, z + 2.9, { w: .38, ry: .6, y: 1.06 }); put('shop', 'seadogs_compass', x - 1.9, z + 2.9, { w: .16, ry: .2, y: 1.06 }); }
      if (sh.key === 'cafe') put('shop', 'Lantern_01', x + 1.8, z + 2.9, { h: .35, ry: .4, y: 1.06 });
    }
    flush();
  }).catch(e => console.warn('Mission Cove: shop decor not added', e));
}

// ---------- the pier and the fort, from their kits ----------
// Kit pieces are picked by name; whatever the kit calls them, the pier gets a deck, posts and rails, and the fort
// a ring of wall with a gate and a tower.
const kit = re => Object.keys(nodes).filter(n => re.test(n) && size[n]);
function pierDeck() {
  const { x, z0, z1, w, deck } = PIER;
  // walking: a ramp of shallow steps up from the sand, then the deck out over the water
  for (let k = 0; k < 5; k++) addBox({ x0: x - w / 2, x1: x + w / 2, z0: z0 + k * 2.4, z1: z0 + (k + 1) * 2.4, top: .2 * (k + 1) });
  addBox({ x0: x - w / 2, x1: x + w / 2, z0: z0 + 12, z1, top: deck });
  piers.push({ x0: x - w / 2, x1: x + w / 2, z0: z0, z1 });
  const planks = kit(/plank|floor|deck|board|straight|walk/i), posts = kit(/post|pole|pillar|support|leg|pile/i), rails = kit(/rail|fence|handrail/i);
  const P0 = planks.sort((a, b) => size[b][0] * size[b][2] - size[a][0] * size[a][2])[0] || Object.keys(nodes).find(n => /pier/i.test(n));
  if (P0) {
    const q = size[P0], wide = Math.max(q[0], q[2]), long = Math.min(q[0], q[2]) || 1, sx = w / wide, stepL = long * sx, turn = q[0] >= q[2] ? 0 : Math.PI / 2;
    for (let z = z0 + stepL / 2; z < z1; z += stepL) { const y = z < z0 + 12 ? Math.min(deck, .2 * Math.ceil((z - z0) / 2.4)) : deck; put('far', P0, x, z, { s: sx, ry: turn, y: y - q[1] * sx }); }
  }
  if (posts[0]) for (let z = z0 + 12; z <= z1; z += 4) for (const sx of [-1, 1]) put('far', posts[0], x + sx * (w / 2 - .15), z, { h: deck + 2.2, y: -2.2 });
  if (rails[0]) { const q = size[rails[0]], L = Math.max(q[0], q[2]), turn = q[0] >= q[2] ? Math.PI / 2 : 0, s = Math.min(3, 4 / L);
    for (let z = z0 + 12 + L * s / 2; z < z1; z += L * s) for (const sx of [-1, 1]) put('far', rails[0], x + sx * (w / 2 - .1), z, { s, ry: turn, y: deck }); }
}
function fort() {
  // a small shore battery at the west end of the beach: walls round a yard, the cannons looking out to sea
  const F = { x: -220, z: 146, w: 22, d: 20 };
  const walls = kit(/wall/i).filter(n => !/gate|door|corner|tower/i.test(n)), tower = kit(/tower|turret|corner/i)[0], gate = kit(/gate|door|arch/i)[0];
  const W = walls.sort((a, b) => Math.max(size[b][0], size[b][2]) - Math.max(size[a][0], size[a][2]))[0];
  if (W) {
    const q = size[W], L = Math.max(q[0], q[2]), turn = q[0] >= q[2] ? 0 : Math.PI / 2, h = 3.6, s = h / q[1], seg = L * s;
    const side = (x0, z0, x1, z1, skipMid) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / seg)), ux = (x1 - x0) / len, uz = (z1 - z0) / len, ry = Math.atan2(uz, ux) * -1 + turn;
      for (let k = 0; k < n; k++) { const t = (k + .5) / n, px = x0 + ux * len * t, pz = z0 + uz * len * t; if (skipMid && k === Math.floor(n / 2)) { if (gate) put('far', gate, px, pz, { h: h + .4, ry }); continue; } put('far', W, px, pz, { s: len / n / L, ry }); }
      addBox({ x0: Math.min(x0, x1) - .6, x1: Math.max(x0, x1) + .6, z0: Math.min(z0, z1) - .6, z1: Math.max(z0, z1) + .6, top: h }); };
    const x0 = F.x - F.w / 2, x1 = F.x + F.w / 2, z0 = F.z - F.d / 2, z1 = F.z + F.d / 2;
    side(x0, z0, x1, z0, true); side(x0, z1, x1, z1); side(x0, z0, x0, z1); side(x1, z0, x1, z1);
    if (tower) for (const [tx, tz] of [[x0, z1], [x1, z1]]) put('far', tower, tx, tz, { h: 6.5 });
    // the cannons on the sea wall
    for (const dx of [-6, 0, 6]) { const s = put('far', 'cannon_01', F.x + dx, z1 + 1.6, { w: 2.4, ry: 0, y: 0 }); solid('cannon_01', F.x + dx, z1 + 1.6, s, 0, 1); }
    // the yard: a chest on display, barrels, a crate
    put('near', 'treasure_chest', F.x + 3, F.z - 2, { w: 1.0, ry: -.4 }); addBox({ x0: F.x + 2.4, x1: F.x + 3.6, z0: F.z - 2.5, z1: F.z - 1.5, top: .7 });
    put('near', 'wooden_barrels_01', F.x - 6, F.z + 5, { h: 1.0, ry: .7 }); put('near', 'wooden_crate_01', F.x - 4.6, F.z + 6, { w: .8, ry: .2 });
  }
}

let built = false;
export async function initCove() {
  if (!coveOn || built) return coveStats; built = true;
  await loadCove();
  for (const f of [shoreline, greenery, beachLife, pierDeck, pierProps, fort, seaThings]) { try { f(); } catch (e) { console.warn('Mission Cove: ' + f.name + ' skipped', e); } }
  flush(); coveStats.loaded = true;
  return coveStats;
}
