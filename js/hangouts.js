// Hangouts on the Downtown pavements, each staffed from the passing pedestrians while the player is within 170 m:
// - two hot-dog carts (striped umbrella, steel cart), a vendor behind each and a short queue: whoever is at the
//   front is served for a few seconds (the vendor chats and gestures) and walks off, and passers-by join the back;
// - a busker against a wall with a guitar and an open case, and a little crowd in a half-ring that comes and goes;
// - after dark, small groups with drinks outside the late-night places (Tony's Pizza, Harbor Liquor, 24 HR Mart).
// People are picked by their place in the crowd, not Math.random, so the game's random sequence is untouched.
import { T, std } from './util.js';
import { S, plPos } from './state.js';
import { scene, addBox, blocks, shopfronts, nf } from './world.js';
import { peds, joinSpot, leaveSpot, moveSpot, pathS, pedPos } from './people.js';

const RANGE = 170, carts = [], buskers = [], bars = [];
let built = false, k = 0;
const next = () => (k = (k * 1103515245 + 12345) >>> 0) / 4294967296;
// a point on a block's pavement: d metres out from the block centre along n, u metres along the side
const at = (b, n, d, u) => ({ x: b.cx + n[0] * d - n[1] * u, z: b.cz + n[1] * d + n[0] * u });
const faceTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const blockNear = (x, z) => blocks.reduce((a, b) => Math.hypot(b.cx - x, b.cz - z) < Math.hypot(a.cx - x, a.cz - z) ? b : a);

function stripes() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 8; const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4efe4' : '#c8352b'; g.fillRect(i * 16, 0, 16, 8); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function signTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#f6d34a'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#b5281f'; g.font = 'bold 34px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('HOT DOGS  $2', 128, 44);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function cartMesh() {
  const g = new T.Group(), steel = std(0xc9ccd0, { metalness: .7, roughness: .3 }), dark = std(0x2b2b2b);
  const box = (sx, sy, sz, x, y, z, m) => { const o = new T.Mesh(new T.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  box(1.7, .75, .8, 0, .6, 0, steel); box(1.74, .05, .84, 0, .99, 0, std(0x8e9296, { metalness: .8, roughness: .25 }));
  const sign = new T.Mesh(new T.PlaneGeometry(1.4, .35), new T.MeshStandardMaterial({ map: signTex(), roughness: .6 })); sign.position.set(0, .62, .41); g.add(sign);
  for (const x of [-.6, .6]) { const w = new T.Mesh(new T.CylinderGeometry(.2, .2, .06, 14).rotateX(Math.PI / 2), dark); w.position.set(x, .2, .42); g.add(w); }
  const pole = new T.Mesh(new T.CylinderGeometry(.025, .025, 1.5, 6), steel); pole.position.set(0, 1.75, 0); g.add(pole);
  const umb = new T.Mesh(new T.ConeGeometry(1.05, .35, 16, 1, true), new T.MeshStandardMaterial({ map: stripes(), side: T.DoubleSide, roughness: .7 }));
  umb.position.set(0, 2.55, 0); umb.castShadow = true; g.add(umb);
  return g;
}
function caseMesh() {
  const g = new T.Group(), c = new T.Mesh(new T.BoxGeometry(1.05, .1, .4), std(0x1c1c1c)), lining = new T.Mesh(new T.BoxGeometry(.95, .02, .32), std(0x7a1f2b));
  lining.position.y = .055; g.add(c, lining);
  for (let i = 0; i < 7; i++) { const coin = new T.Mesh(new T.CylinderGeometry(.013, .013, .004, 8), std(0xd9b44a, { metalness: .9, roughness: .3 })); coin.position.set(-.35 + next() * .7, .068, -.1 + next() * .2); g.add(coin); }
  return g;
}

function build() {
  built = true;
  // two carts: on the kerb side of the pavement, the vendor on the kerb, the queue along the pavement
  for (const [bx, bz, n, u] of [[44, 0, [0, 1], -5], [-44, -44, [1, 0], 4]]) {
    const b = blockNear(bx, bz), c = at(b, n, 15.1, u), m = cartMesh(); m.position.set(c.x, .18, c.z); m.rotation.y = Math.atan2(-n[0], -n[1]); scene.add(m);
    addBox({ x0: c.x - (n[0] ? .45 : .9), x1: c.x + (n[0] ? .45 : .9), z0: c.z - (n[1] ? .45 : .9), z1: c.z + (n[1] ? .45 : .9), top: 1.1 });
    const vendor = at(b, n, 15.75, u), q = [0, 1, 2].map(i => at(b, n, 13.9, u - 1.1 - i * .85));
    carts.push({ b, n, c, vendor, q, faceV: Math.atan2(-n[0], -n[1]), staff: null, line: [], serve: 0 });
  }
  // a busker against the wall of a Downtown block, the crowd in a half-ring in front
  { const b = blockNear(0, 44), n = [0, -1], s = at(b, n, 13.4, 6), cm = caseMesh(), cp = at(b, n, 14.1, 6); cm.position.set(cp.x, .18, cp.z); cm.rotation.y = Math.atan2(n[0], n[1]); scene.add(cm);
    const ring = [-1.2, -.6, 0, .6, 1.2].map(a => ({ ...at(b, n, 13.4 + 2.6 * Math.cos(a), 6 + 2.6 * Math.sin(a)) }));
    buskers.push({ b, n, s, face: Math.atan2(n[0], n[1]), ring, who: null, crowd: [] }); }
  // late-night places: in front of the Downtown ones nearest the middle of town
  for (const name of ['TONY’S PIZZA', 'HARBOR LIQUOR', '24 HR MART']) {
    const f = shopfronts.filter(f => f.name === name).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; if (!f) continue;
    const c = { x: f.x + f.nx * 1.9, z: f.z + f.nz * 1.9 }, tx = -f.nz, tz = f.nx;
    const spots = [[-1, .2], [-.1, .8], [.9, .3], [.4, -.5]].map(([a, b2]) => ({ x: c.x + tx * a + f.nx * b2, z: c.z + tz * a + f.nz * b2 }));
    bars.push({ c, n: [f.nx, f.nz], spots, group: [] });
  }
}

// someone walking nearby on the same block; failing that, someone from out of view put on this block's pavement
// about 15 m along from the spot (or right at it, for vendors and buskers, while the spot itself is out of view)
function recruit(near, r = 30, b = blockNear(near.x, near.z), place = false) {
  const free = peds.filter(p => p.state === 'walk' && p.rig && !p.errand && p.b === b && Math.hypot(p.x - near.x, p.z - near.z) < r);
  if (free.length) return free[Math.floor(next() * free.length)];
  const P = plPos(), far = peds.filter(p => p.state === 'walk' && p.rig && !p.errand && Math.hypot(p.x - P.x, p.z - P.z) > 70);
  if (!far.length) return null;
  const p = far[Math.floor(next() * far.length)]; p.b = b; p.s = pathS(near.x - b.cx, near.z - b.cz) + (place ? 0 : (next() < .5 ? -15 : 15)); p.ox = p.oz = 0;
  const [lx, lz] = pedPos(p.s); p.x = b.cx + lx; p.z = b.cz + lz;
  if (place) { p.ox = near.x - p.x; p.oz = near.z - p.z; p.x = near.x; p.z = near.z; }
  return p;
}
const unseen = q => Math.hypot(q.x - plPos().x, q.z - plPos().z) > 70;
const held = (p, kind) => p && p.state === 'idle' && p.idle?.kind === kind && p.standAt;
const release = list => { for (const p of list) if (p) leaveSpot(p); };

export function hangoutsTick(dt) {
  if (!S.playing) return;
  if (!built) build();
  const P = plPos(), night = nf > .55;
  for (const c of carts) {
    const on = Math.hypot(c.c.x - P.x, c.c.z - P.z) < RANGE;
    if (!on) { release([c.staff, ...c.line]); c.staff = null; c.line = []; continue; }
    if (!held(c.staff, 'vendor')) { const p = recruit(c.vendor, 30, c.b, unseen(c.vendor)); if (p) { joinSpot(p, c.vendor.x, c.vendor.z, c.faceV, 'vendor', 1e9); c.staff = p; } }
    c.line = c.line.filter(p => held(p, 'queue'));
    // the front of the queue is served, then walks off with their lunch; the rest shuffle up
    if (c.line.length) { c.serve += dt; if (c.staff) c.staff.gest = c.serve < 4 ? 1 : 0; if (c.serve > 6) { leaveSpot(c.line[0]); c.line.shift(); c.serve = 0; } }
    else if (c.staff) c.staff.gest = 0;
    c.line.forEach((p, i) => { if (p.qi !== i) { p.qi = i; const q = c.q[i]; moveSpot(p, q.x, q.z, faceTo(q, c.c)); } });
    if (c.line.length < 3 && next() < dt * .12) { const p = recruit(c.c, 22); if (p) { const q = c.q[c.line.length]; joinSpot(p, q.x, q.z, faceTo(q, c.c), 'queue', 60); p.qi = c.line.length; c.line.push(p); } }
  }
  for (const b of buskers) {
    const on = Math.hypot(b.s.x - P.x, b.s.z - P.z) < RANGE && !(S.raining > .3);
    if (!on) { release([b.who, ...b.crowd]); b.who = null; b.crowd = []; continue; }
    if (!held(b.who, 'busk')) { const p = recruit(b.s, 30, b.b, unseen(b.s)); if (p) { joinSpot(p, b.s.x, b.s.z, b.face, 'busk', 1e9); b.who = p; } }
    b.crowd = b.crowd.filter(p => held(p, 'watch'));
    if (b.crowd.length < 4 && next() < dt * .1) { const free = b.ring.find(r => !b.crowd.some(p => p.ringAt === r)), p = free && recruit(b.s, 25);
      if (p) { joinSpot(p, free.x, free.z, faceTo(free, b.s), 'watch', 15 + next() * 25); p.ringAt = free; b.crowd.push(p); } }
  }
  for (const g of bars) {
    const on = night && Math.hypot(g.c.x - P.x, g.c.z - P.z) < RANGE;
    if (!on) { release(g.group); g.group = []; continue; }
    g.group = g.group.filter(p => held(p, 'drink'));
    if (g.group.length < g.spots.length && next() < dt * .15) { const sp = g.spots.find(s => !g.group.some(p => p.spotAt === s)), p = sp && recruit(g.c, 30);
      if (p) { joinSpot(p, sp.x, sp.z, faceTo(sp, g.c), 'drink', 40 + next() * 60); p.spotAt = sp; p.ph = next() * 6; g.group.push(p); } }
    // they take turns to talk
    g.group.forEach((p, i) => { p.gest = Math.floor(S.t / 4 + i * .7) % g.group.length === i ? 1 : .2; });
  }
}
export const hangouts = { carts, buskers, bars };
