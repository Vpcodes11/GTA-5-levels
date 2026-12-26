// Street detail: raised kerbs with a gutter on every block, and in Downtown (the blocks around Sunreach Tower
// and the bank) worn asphalt with tyre tracks, cracks and repair patches, manhole covers, storm drains and
// street name signs at the junctions. Everything is instanced or merged, and drawn from its own random stream
// so the seeded city plan is untouched. To spread the detail to another area, widen detailed().
import { T, std, srgb } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const P = 44, ROAD = 12; // block pitch and road width (blocks are 32 m, so roads are 12 m kerb to kerb)
let seed = 52731;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a);

// Downtown (the blocks round the tower and the bank) got the full treatment first; Midtown, the ring of blocks
// around it up to Old Mission, Ironworks, Palmera Heights and the beach road, has it too now.
export const downtown = (x, z) => Math.hypot(x, z + 22) < 80;
export const detailed = (x, z) => Math.abs(x) < 90 && z > -112 && z < 92;
// road wear and street signs also round the Old Mission block (its own props and parking come with oldMission.js)
const NOBLOCK = new URLSearchParams(location.search).has('noblock');
const roadDetail = (x, z) => detailed(x, z) || (!NOBLOCK && x > -156 && x < -20 && z > 64 && z < 112); // with the beach-road row east of it

// Street names: avenues run north-south (along z) at x = (i - 3.5) * 44, streets run east-west at z = (j - 3.5) * 44.
const AVES = ['Juniper Ave', 'Palmetto Ave', 'Cormorant Ave', 'Adobe Ave', 'Bayfront Ave', 'Sunreach Ave', 'Lantern Ave', 'Copperline Ave', 'Foundry Ave', 'Gannet Ave', 'Bollard Ave', 'Wharf Ave', 'Tidewater Ave'];
const STS = ['Ridgecrest Rd', 'Heights Blvd', 'Canyon St', 'Marigold St', 'Tower St', 'Coral St', 'Seabright St', 'Strand Blvd'];
const GX0 = -1, GZ0 = -1;
export function streetName(axis, k) { return axis === 'z' ? AVES[k - GX0] : STS[k - GZ0]; }
// the name of the road at (x, z), or null off the road grid
export function streetAt(x, z) {
  const i = Math.round(x / P + 3.5), j = Math.round(z / P + 3.5), dx = Math.abs(x - (i - 3.5) * P), dz = Math.abs(z - (j - 3.5) * P);
  if (dx < ROAD / 2 && AVES[i - GX0]) return AVES[i - GX0];
  if (dz < ROAD / 2 && STS[j - GZ0]) return STS[j - GZ0];
  return null;
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
// worn asphalt overlay for one road segment (12 m across, 32 m along; the canvas x runs across the road)
function wearTexture(variant) {
  const [c, g] = canvas(192, 512), sx = 192 / ROAD, sy = 512 / 32;
  // tyre tracks: two darker, polished bands per lane
  for (const lane of [-2.9, 2.9]) for (const w of [-.8, .8]) {
    const x = (ROAD / 2 + lane + w) * sx, gr = g.createLinearGradient(x - 10, 0, x + 10, 0);
    gr.addColorStop(0, 'rgba(10,10,12,0)'); gr.addColorStop(.5, 'rgba(10,10,12,.22)'); gr.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = gr; g.fillRect(x - 10, 0, 20, 512);
  }
  // oil drips down the middle of each lane
  for (let n = 0; n < 26; n++) { const x = (ROAD / 2 + (fr() < .5 ? -2.9 : 2.9) + FR(-.3, .3)) * sx, y = FR(0, 512), r = FR(2, 9); g.fillStyle = `rgba(8,8,10,${FR(.12, .3).toFixed(2)})`; g.beginPath(); g.ellipse(x, y, r, r * FR(1, 2.4), 0, 0, 7); g.fill(); }
  // repair patches: slightly different asphalt with a sealed seam
  const patches = variant === 0 ? 1 : variant === 3 ? 3 : 2;
  for (let n = 0; n < patches; n++) {
    const w = FR(1.4, 4.5) * sx, h = FR(1.5, 6) * sy, x = FR(.6 * sx, 192 - w - .6 * sx), y = FR(10, 500 - h), dark = fr() < .6;
    g.fillStyle = dark ? 'rgba(14,14,16,.38)' : 'rgba(150,150,150,.16)'; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(5,5,6,.55)'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  }
  // cracks: wandering branches, plus a longitudinal crack along a lane edge
  g.strokeStyle = 'rgba(6,6,8,.5)'; g.lineCap = 'round';
  for (let n = 0; n < 5 + variant * 2; n++) {
    let x = FR(10, 182), y = FR(0, 512), a = FR(0, 6.3); g.lineWidth = FR(.8, 1.8); g.beginPath(); g.moveTo(x, y);
    for (let k = 0, m = 4 + Math.floor(FR(0, 10)); k < m; k++) { a += FR(-.9, .9); x += Math.cos(a) * FR(4, 12); y += Math.sin(a) * FR(4, 12); g.lineTo(x, y); }
    g.stroke();
  }
  if (variant !== 1) { let x = (ROAD / 2 + FR(-1.2, 1.2)) * sx, y = FR(0, 200); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); while (y < 512) { y += FR(6, 16); x += FR(-2.5, 2.5); g.lineTo(x, y); } g.stroke(); }
  // fine speckle of aggregate
  for (let n = 0; n < 1400; n++) { g.fillStyle = fr() < .5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.07)'; g.fillRect(FR(0, 192), FR(0, 512), 1.5, 1.5); }
  const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 4; return t;
}
// a junction box: crossing tyre tracks and stains
function junctionTexture() {
  const [c, g] = canvas(256, 256);
  for (let n = 0; n < 60; n++) { const x = FR(20, 236), y = FR(20, 236), r = FR(3, 12); g.fillStyle = `rgba(8,8,10,${FR(.06, .2).toFixed(2)})`; g.beginPath(); g.ellipse(x, y, r, r * FR(1, 2), FR(0, 3), 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(6,6,8,.45)'; g.lineWidth = 1.3;
  for (let n = 0; n < 7; n++) { let x = FR(0, 256), y = FR(0, 256), a = FR(0, 6.3); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { a += FR(-.8, .8); x += Math.cos(a) * 10; y += Math.sin(a) * 10; g.lineTo(x, y); } g.stroke(); }
  for (let n = 0; n < 900; n++) { g.fillStyle = fr() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.06)'; g.fillRect(FR(0, 256), FR(0, 256), 1.5, 1.5); }
  return srgb(new T.CanvasTexture(c));
}
function manholeTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#2b2a28'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill();
  g.strokeStyle = '#5b5852'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
  g.save(); g.beginPath(); g.arc(64, 64, 52, 0, 7); g.clip(); g.strokeStyle = '#4a4843'; g.lineWidth = 3;
  for (let k = -60; k < 70; k += 11) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); g.beginPath(); g.moveTo(k + 128, 0); g.lineTo(k, 128); g.stroke(); }
  g.restore(); g.fillStyle = '#1a1918'; g.fillRect(36, 54, 56, 20); g.fillStyle = '#6a665e'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText('SEWER', 64, 69);
  return srgb(new T.CanvasTexture(c));
}
function grateTexture() {
  const [c, g] = canvas(128, 64); g.fillStyle = '#3c3b38'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#0b0b0b';
  for (let x = 10; x < 120; x += 12) g.fillRect(x, 10, 6, 44);
  return srgb(new T.CanvasTexture(c));
}

const o = new T.Object3D();
export const streetStats = {};
function instanced(geo, mat, list, shadow) {
  const im = new T.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, y, z, ry, sx, sz], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx ?? 1, 1, sz ?? 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.receiveShadow = true; im.castShadow = !!shadow; return im;
}

// blocks: [{ cx, cz, kind }]; addBox: collision boxes; nodes: [[x, z, i, j]] every junction
export function buildStreets({ scene, blocks, addBox, nodes, HB, kerbRuns }) {
  // ---------- kerbs and gutters on every block ----------
  const kerbs = [], gutters = [];
  for (const b of blocks) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const ry = nx ? 0 : Math.PI / 2;   // the kerb runs along the block's edge: north-south on the east and west sides
    // the driveways of Palm Grove and Palmera Heights cut through the kerb on the avenues
    const runs = nx && (b.kind === 'houses' || b.kind === 'villas') ? kerbRuns(b, nx, -HB, HB) : [[-HB, HB]]; for (const [p, q] of runs) kerbs.push([b.cx + nx * (HB - .16), .1, b.cz + nz * (HB - .16) + (nx ? (p + q) / 2 : 0), ry, 1, (q - p) / (2 * HB)]);
    gutters.push([b.cx + nx * (HB + .3), .004, b.cz + nz * (HB + .3), ry, 1, 1]);
  }
  const kerbGeo = new T.BoxGeometry(.32, .21, HB * 2 + .02), kerbMat = std(0xd2cdc3, { roughness: .82 });
  scene.add(instanced(kerbGeo, kerbMat, kerbs));
  const gutterMat = new T.MeshStandardMaterial({ color: 0x1d1e21, roughness: .95, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  scene.add(instanced(new T.PlaneGeometry(.6, HB * 2).rotateX(-Math.PI / 2), gutterMat, gutters));

  // ---------- Downtown roads: wear, patches, manholes, drains ----------
  const segs = [[], [], [], []], junc = [], holes = [], drains = [];
  const nodeSet = new Set(nodes.map(([x, z]) => x + ',' + z));
  for (const [x, z] of nodes) {
    if (!roadDetail(x, z)) continue;
    junc.push([x, .007, z, Math.floor(fr() * 4) * Math.PI / 2, 1, 1]);
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const x2 = x + dx * P, z2 = z + dz * P; if (!nodeSet.has(x2 + ',' + z2) || !roadDetail((x + x2) / 2, (z + z2) / 2)) continue;
      const mx = (x + x2) / 2, mz = (z + z2) / 2, ry = dx ? Math.PI / 2 : 0, flip = fr() < .5 ? Math.PI : 0;
      segs[Math.floor(fr() * 4)].push([mx, .006, mz, ry + flip, 1, 1]);
      // manholes in the lanes, storm drains at the gutters
      for (let n = 0, m = fr() < .5 ? 1 : 2; n < m; n++) {
        const along = FR(-11, 11), across = (fr() < .5 ? -1 : 1) * FR(.6, 3.2);
        holes.push([mx + (dx ? along : across), .012, mz + (dx ? across : along), FR(0, 6.3), 1, 1]);
      }
      for (const side of [-1, 1]) if (fr() < .7) { const along = FR(-12, 12), across = side * (ROAD / 2 - .32); drains.push([mx + (dx ? along : across), .011, mz + (dx ? across : along), ry, 1, 1]); }
    }
  }
  const segGeo = new T.PlaneGeometry(ROAD, P - ROAD).rotateX(-Math.PI / 2);
  segs.forEach((list, v) => {
    if (!list.length) return;
    const m = new T.MeshStandardMaterial({ map: wearTexture(v), transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    scene.add(instanced(segGeo, m, list));
  });
  if (junc.length) scene.add(instanced(new T.PlaneGeometry(ROAD, ROAD).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: junctionTexture(), transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), junc));
  if (holes.length) scene.add(instanced(new T.CircleGeometry(.42, 20).rotateX(-Math.PI / 2), std(0xffffff, { map: manholeTexture(), roughness: .6, metalness: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), holes));
  if (drains.length) scene.add(instanced(new T.PlaneGeometry(.45, .9).rotateX(-Math.PI / 2), std(0xffffff, { map: grateTexture(), roughness: .6, metalness: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), drains));

  // ---------- street name signs: a post on one corner of each Downtown junction, two blades ----------
  const names = AVES.concat(STS), RH = 64, [ac, ag] = canvas(512, RH * names.length);
  names.forEach((n, r) => {
    const y = r * RH; ag.fillStyle = '#1d6b3f'; ag.fillRect(0, y, 512, RH); ag.strokeStyle = '#f2f2ea'; ag.lineWidth = 4; ag.strokeRect(5, y + 5, 502, RH - 10);
    ag.fillStyle = '#f7f7f0'; ag.textAlign = 'center'; ag.textBaseline = 'middle'; ag.font = 'bold 38px "Archivo", "Arial Narrow", sans-serif'; ag.fillText(n.toUpperCase(), 256, y + RH / 2 + 2, 480);
  });
  const atlas = srgb(new T.CanvasTexture(ac)); atlas.anisotropy = 4;
  const blades = [], posts = [];
  for (const [x, z, i, j] of nodes) {
    if (!roadDetail(x, z)) continue;
    // the south-west corner of the junction, on the kerb a couple of metres from the lamp
    const px = x - (ROAD / 2 + .45), pz = z + (ROAD / 2 + 2.2);
    posts.push(new T.CylinderGeometry(.05, .05, 3.3, 8).translate(px, .18 + 1.65, pz));
    for (const [axis, k, h] of [['z', i, 3.05], ['x', j, 3.37]]) {
      const r = names.indexOf(streetName(axis, k)); if (r < 0) continue;
      const g = new T.BoxGeometry(1.75, .27, .03), uv = g.attributes.uv;
      for (let n = 0; n < uv.count; n++) uv.setY(n, 1 - (r + 1 - uv.getY(n)) / names.length);
      // the blade for an avenue runs along z (it names the road you look along), a street's along x
      if (axis === 'z') g.rotateY(Math.PI / 2);
      g.translate(px + (axis === 'x' ? .85 : 0), .18 + h, pz + (axis === 'z' ? -.85 : 0)); blades.push(g);
    }
    addBox({ x0: px - .08, x1: px + .08, z0: pz - .08, z1: pz + .08, top: 3.5 });
  }
  if (blades.length) {
    const sign = new T.Mesh(mergeGeometries(blades), std(0xffffff, { map: atlas, roughness: .5 })); sign.castShadow = true; scene.add(sign);
    const post = new T.Mesh(mergeGeometries(posts), std(0x5a5e63, { metalness: .6, roughness: .45 })); post.castShadow = true; scene.add(post);
  }
  return Object.assign(streetStats, { kerbs: kerbs.length, segments: segs.reduce((a, l) => a + l.length, 0), manholes: holes.length, drains: drains.length, signs: posts.length });
}
