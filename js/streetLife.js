// Street life: a few of the pedestrians near the player stop walking past and do something, the way people do —
// two or three friends talking on the pavement, someone smoking by a doorway, a jogger doing laps of the block,
// a dog walker with the dog on a lead. They are borrowed from the existing pool (nobody new is created), set up
// out of the camera's view, and handed back when the player leaves or trouble starts (they run, like anyone else).
// Joggers wear the joggers' outfits (ped-23, ped-24) and dog walkers whatever they had on.
import { T, std, clamp } from './util.js';
import { scene, camera, blocks, bldgs, ground, HB, P } from './world.js';
import { S, plPos } from './state.js';
import { peds, animate, posePed, spawnPed, upgrade } from './people.js';
import { rigTalk } from './characters.js';

const MAX = 10, NEAR = 32, FAR = 95, DROP = 150;
const rnd = Math.random, V = new T.Vector3();
const scenes = [];                       // { kind, peds: [], ... }
let checkT = 1;
export const lifeStats = () => scenes.map(s => s.kind + ':' + s.peds.length);
export const lifeScenes = () => scenes.map(s => ({ kind: s.kind, x: s.peds[0].x, z: s.peds[0].z, f: s.peds[0].g.rotation.y }));

const offscreen = (x, z) => { V.set(x, 1, z).project(camera); return !(Math.abs(V.x) < 1.15 && Math.abs(V.y) < 1.2 && V.z < 1); };
const free = p => p.state === 'walk' && !p.cross && !p.idle && !p.local && p.rig;
function borrow(n, near) {
  const P0 = plPos(), got = [];
  for (const p of peds) { if (got.length >= n) break; const d = Math.hypot(p.x - P0.x, p.z - P0.z); if (free(p) && d > 50 && !p.hold) got.push(p); }
  return got.length === n ? got : null;
}
function hold(p, sc, x, z, f) {
  Object.assign(p, { state: 'held', hold: { tick: sceneTick, sc }, idle: null, x, z, pose: 0 }); p.g.rotation.y = f; p.g.position.set(x, ground(x, z, .3), z);
}
function giveBack(sc, scared) {
  const P0 = plPos();
  for (const p of sc.peds) {
    p.hold = null; p.idle = null; p.pose = 0; if (sc.cig) { p.gun.remove(sc.cig); for (const o of p.gun.children) o.visible = true; p.gun.visible = false; }
    if (p.state !== 'held') continue;
    if (scared) { p.state = 'free'; p.fh = Math.atan2(p.x - P0.x, p.z - P0.z); p.t = 6; } else spawnPed(p, true);
  }
  if (sc.dog) { scene.remove(sc.dog.g); scene.remove(sc.dog.lead); }
  scenes.splice(scenes.indexOf(sc), 1);
}

// a pavement spot by a building wall, near the player but not in view: [x, z, facing out from the wall]
function wallSpot() {
  const P0 = plPos();
  for (let k = 0; k < 30; k++) {
    const b = bldgs[Math.floor(rnd() * bldgs.length)]; if ((b.base ?? .18) > .3) continue;
    const [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)];
    const u = (rnd() - .5) * ((nx ? b.d : b.w) - 2), x = b.x + nx * (b.w / 2 + 1.3) + nz * u, z = b.z + nz * (b.d / 2 + 1.3) - nx * u;
    const cx = Math.round(b.x / P) * P, cz = Math.round(b.z / P) * P;
    if (Math.abs(x - cx) > HB - .6 || Math.abs(z - cz) > HB - .6) continue;       // on this block's pavement
    const d = Math.hypot(x - P0.x, z - P0.z);
    if (d > NEAR && d < FAR && offscreen(x, z) && !scenes.some(s => Math.hypot(s.x - x, s.z - z) < 12)) return [x, z, Math.atan2(nx, nz)];
  }
  return null;
}
// the loop round a block along the middle of its pavement, starting at the corner nearest t
function blockLoop() {
  const P0 = plPos(); let best = null, bd = 1e9;
  for (const b of blocks) { const d = Math.hypot(b.cx - P0.x, b.cz - P0.z); if (d > 40 && d < 110 && d < bd && !b.kind) { bd = d; best = b; } }
  if (!best) return null;
  const r = HB - 1.7, c = [[best.cx - r, best.cz - r], [best.cx + r, best.cz - r], [best.cx + r, best.cz + r], [best.cx - r, best.cz + r]];
  return { pts: c, len: r * 8, cx: best.cx, cz: best.cz };
}
const along = (L, s) => { s = ((s % L.len) + L.len) % L.len; const side = L.len / 4, i = Math.floor(s / side), f = s / side - i, a = L.pts[i], b = L.pts[(i + 1) % 4]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1])]; };

// ---------- a dog: a small four-legged figure of boxes, legs swinging as it trots ----------
function makeDog() {
  const coat = [0x8a6a48, 0x2b2622, 0xd8c8a8, 0xa66a3a][Math.floor(rnd() * 4)], m = std(coat, { roughness: .9 }), dark = std(0x1a1614, { roughness: .8 });
  const g = new T.Group(), body = new T.Mesh(new T.BoxGeometry(.22, .22, .58), m); body.position.y = .42; g.add(body);
  const head = new T.Mesh(new T.BoxGeometry(.18, .18, .22), m); head.position.set(0, .58, .34); g.add(head);
  const snout = new T.Mesh(new T.BoxGeometry(.1, .09, .12), m); snout.position.set(0, .54, .5); g.add(snout);
  const nose = new T.Mesh(new T.BoxGeometry(.05, .04, .03), dark); nose.position.set(0, .56, .565); g.add(nose);
  for (const s of [-1, 1]) { const ear = new T.Mesh(new T.BoxGeometry(.05, .1, .06), m); ear.position.set(s * .07, .7, .3); ear.rotation.z = s * .3; g.add(ear); }
  const tail = new T.Mesh(new T.BoxGeometry(.04, .04, .22), m); tail.position.set(0, .5, -.36); tail.rotation.x = -.6; g.add(tail);
  const legs = [];
  for (const [x, z] of [[-.07, .2], [.07, .2], [-.07, -.2], [.07, -.2]]) { const piv = new T.Group(); piv.position.set(x, .34, z); const l = new T.Mesh(new T.BoxGeometry(.06, .32, .06), m); l.position.y = -.16; piv.add(l); g.add(piv); legs.push(piv); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const lead = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), new T.LineBasicMaterial({ color: 0x8a2020 })); scene.add(lead);
  scene.add(g); return { g, legs, tail, lead, ph: 0 };
}

// ---------- scenes ----------
function startChat() {
  const at = wallSpot(); if (!at) return; const n = rnd() < .5 ? 2 : 3, ps = borrow(n); if (!ps) return;
  const [x, z, f] = at, sc = { kind: 'chat', peds: ps, x, z, t: 0, who: 0 };
  ps.forEach((p, i) => { const a = f + Math.PI / 2 + (i / n) * Math.PI * 2, px = x + Math.sin(a) * .55, pz = z + Math.cos(a) * .55; hold(p, sc, px, pz, Math.atan2(x - px, z - pz)); });
  scenes.push(sc);
}
function startSmoke() {
  const at = wallSpot(); if (!at) return; const ps = borrow(1); if (!ps) return;
  const [x, z, f] = at, sc = { kind: 'smoke', peds: ps, x: x - Math.sin(f) * .7, z: z - Math.cos(f) * .7, t: 0 };
  hold(ps[0], sc, sc.x, sc.z, f + (rnd() - .5) * .8);
  // a cigarette in the hand: a white stick with an ember that glows after dark
  const cig = new T.Group(), stick = new T.Mesh(new T.CylinderGeometry(.005, .005, .08, 5).rotateX(Math.PI / 2), std(0xf0ece2)), ember = new T.Mesh(new T.SphereGeometry(.007, 6, 4), new T.MeshStandardMaterial({ color: 0x441000, emissive: 0xff5a1a, emissiveIntensity: 1.5 }));
  ember.position.z = .042; cig.add(stick, ember); sc.cig = cig; ps[0].gun.add(cig); ps[0].gun.visible = true; for (const o of ps[0].gun.children) if (o !== cig) o.visible = false;
  scenes.push(sc);
}
function startJog() {
  const L = blockLoop(); if (!L) return; const ps = borrow(1); if (!ps) return; const p = ps[0];
  // into running kit while out of view
  const old = p.rig; p.g.remove(old.obj); p.rig = null; if (!upgrade(p, rnd() < .5 ? 'ped-23' : 'ped-24')) { p.g.add(old.obj); p.rig = old; }
  const s0 = rnd() * L.len, [x, z, f] = along(L, s0); const sc = { kind: 'jog', peds: ps, L, s: s0, x: L.cx, z: L.cz, laps: 0, dir: rnd() < .5 ? 1 : -1 };
  if (!offscreen(x, z)) { giveBackRig(p, old); return; }
  hold(p, sc, x, z, f); scenes.push(sc);
}
function giveBackRig(p, old) { if (p.rig !== old) { p.g.remove(p.rig.obj); p.rig = old; p.g.add(old.obj); } }
function startDog() {
  const L = blockLoop(); if (!L) return; const ps = borrow(1); if (!ps) return;
  const s0 = rnd() * L.len, [x, z, f] = along(L, s0); if (!offscreen(x, z)) return;
  const sc = { kind: 'dog', peds: ps, L, s: s0, x: L.cx, z: L.cz, dog: makeDog(), dir: rnd() < .5 ? 1 : -1, sniff: 0 };
  hold(ps[0], sc, x, z, f); scenes.push(sc);
}

// per held pedestrian, from people.js
function sceneTick(p, dt) {
  const sc = p.hold.sc; let speed = 0;
  if (sc.kind === 'chat') {
    // take turns: the speaker talks with their hands, the others nod along
    animate(p, 0, false, dt); p.idle = { kind: null };
    rigTalk(p.rig, dt, sc.peds[sc.who % sc.peds.length] === p ? 1 : .25);
  } else if (sc.kind === 'smoke') {
    p.idle = { kind: 'phone' }; p.pose = Math.min(1, p.pose + dt); animate(p, 0, false, dt); posePed(p, dt, p.pose, true);
  } else {
    const jog = sc.kind === 'jog', v = jog ? 3.3 : (sc.sniff > 0 ? 0 : 1.15);
    if (p === sc.peds[0]) sc.s += v * dt * sc.dir;
    const [x, z, f] = along(sc.L, sc.s); p.x = x; p.z = z; p.g.rotation.y = f + (sc.dir < 0 ? Math.PI : 0); speed = v;
    animate(p, v, false, dt);
    if (sc.dog) {
      const D = sc.dog, [dx, dz, df] = along(sc.L, sc.s + 1.6 * sc.dir); D.g.position.set(dx + Math.cos(f) * .4, ground(dx, dz, .3), dz - Math.sin(f) * .4); D.g.rotation.y = df + (sc.dir < 0 ? Math.PI : 0);
      D.ph += dt * (v > 0 ? 11 : 0); D.legs.forEach((l, i) => l.rotation.x = Math.sin(D.ph + (i === 0 || i === 3 ? 0 : Math.PI)) * .55); D.tail.rotation.y = Math.sin(S.t * 9) * .5;
      const a = D.lead.geometry.attributes.position; p.g.updateMatrixWorld(true); const hb = p.rig?.bones?.hand; if (hb) { V.setFromMatrixPosition(hb.matrixWorld); a.setXYZ(0, V.x, V.y, V.z); }
      a.setXYZ(1, D.g.position.x + Math.sin(D.g.rotation.y) * .4, D.g.position.y + .55, D.g.position.z + Math.cos(D.g.rotation.y) * .4); a.needsUpdate = true;
    }
  }
  p.y = ground(p.x, p.z, .3); p.g.position.set(p.x, p.y, p.z);
  if (sc.cig) sc.cig.children[1].material.emissiveIntensity = .6 + .9 * Math.max(0, Math.sin(S.t * 1.3 + p.x)) ;
}

export function streetLifeTick(dt) {
  const P0 = plPos(), trouble = S.wanted > 0;
  for (const sc of scenes.slice()) {
    if (sc.peds.some(p => p.state !== 'held' || p.hold?.sc !== sc)) { giveBack(sc, false); continue; }   // someone was hit or scared off: the rest go too
    const d = Math.hypot(sc.x - P0.x, sc.z - P0.z);
    if (trouble && d < 40) { giveBack(sc, true); continue; }
    if (d > DROP) { giveBack(sc, false); continue; }
    if (sc.kind === 'chat') { sc.t += dt; if (sc.t > 3 + rnd() * 3) { sc.t = 0; sc.who++; } }
    if (sc.kind === 'dog') { sc.sniff -= dt; if (sc.sniff < -6 - rnd() * 8) sc.sniff = 1.5 + rnd() * 2; }
  }
  if ((checkT -= dt) > 0 || trouble || S.freeze) return; checkT = 1.5;
  const n = scenes.reduce((a, s) => a + s.peds.length, 0); if (n >= MAX) return;
  const want = { chat: 2, smoke: 2, jog: 1, dog: 1 }, have = k => scenes.filter(s => s.kind === k).length;
  const kinds = Object.keys(want).filter(k => have(k) < want[k]); if (!kinds.length) return;
  const k = kinds[Math.floor(rnd() * kinds.length)];
  ({ chat: startChat, smoke: startSmoke, jog: startJog, dog: startDog })[k]();
}
