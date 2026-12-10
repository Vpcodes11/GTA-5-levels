// People: the blocky character model, its animation, and the pedestrians walking the sidewalks.
import { T, R, pick, mc_, clamp, wrap } from './util.js';
import { scene, blocks, ground, P } from './world.js';
import { lightState, phaseTime, spots } from './districts.js';
import { S, plPos } from './state.js';
import { makeRig, rigUpdate, rigDown, rigTalk } from './characters.js';
import { makeHandheld } from './handheldModels.js';

export const SKIN = [0xf1c8a4, 0xd9a066, 0xb97c55, 0x8d5a3b, 0x5e3a26];
const SHIRTS = [0xd9534f, 0x3f7cc4, 0xf0c84a, 0x57a773, 0xeeeeee, 0x9b59b6, 0xf08a4b, 0x2b2b33, 0x6fc3d0], PANTS = [0x2f4058, 0x3b3b3b, 0xc7b694, 0x5a4636, 0x1f2a44], HAIR = [0x2a1c14, 0x111111, 0x6b4a2b, 0xc9a15a, 0x888888];

export function person(sc, pc, kc, hc, shadow, hat) {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const bx = (w, h, d, c, x, y, z, p = body, sh = shadow) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), mc_(c)); o.position.set(x, y, z); o.castShadow = sh; p.add(o); return o; };
  bx(.6, .7, .32, sc, 0, 1.3, 0, body, true); bx(.56, .22, .3, pc, 0, .94, 0); bx(.32, .34, .32, kc, 0, 1.84, 0); bx(.35, .12, .35, hc, 0, 2.03, -.01);
  if (hat) bx(.38, .1, .46, hat, 0, 2.1, .04);
  const limb = (x, y) => { const l = new T.Group(); l.position.set(x, y, 0); body.add(l); return l; };
  const legs = [-.15, .15].map(x => { const l = limb(x, .92); bx(.24, .84, .26, pc, 0, -.42, 0, l, true); bx(.26, .1, .36, 0x1e1e22, 0, -.86, .05, l); return l; });
  const arms = [-.41, .41].map(x => { const l = limb(x, 1.6); bx(.2, .26, .22, sc, 0, -.1, 0, l); bx(.16, .6, .18, kc, 0, -.48, 0, l); return l; });
  const gun = new T.Group();
  gun.add(makeHandheld());
  gun.position.set(0, -.76, .09); gun.visible = false; arms[1].add(gun);
  scene.add(g);
  return { g, body, legs, arms, gun, phase: R(0, 6) };
}
// walk cycle; aim raises the right arm, punch swings it
const hv = new T.Vector3();
// swap the box body for a real 3D character if a model is loaded for this slot
export function upgrade(p, slot) {
  if (p.rig) return true; const r = makeRig(slot); if (!r) return false;
  p.body.visible = false; p.g.add(r.obj); p.rig = r; p.g.add(p.gun); p.gun.rotation.set(0, 0, 0); return true;
}
export function animate(p, hs, air, dt, aim, punch) {
  if (p.rig) {
    rigUpdate(p.rig, dt, hs, air, aim, punch || 0, p.g.rotation.y, p.gun.visible);
    if (p.gun.visible && p.rig.bones.hand) { p.g.updateMatrixWorld(true); hv.setFromMatrixPosition(p.rig.bones.hand.matrixWorld); p.g.worldToLocal(hv); p.gun.position.set(hv.x, hv.y - .015, hv.z + (aim ? .092 : .032)); }
    return;
  }
  p.phase += hs * dt * 1.7; const amp = Math.min(hs / 9.5, 1) * .95;
  if (!air) {
    const s = Math.sin(p.phase);
    p.legs[0].rotation.x = s * amp; p.legs[1].rotation.x = -s * amp; p.arms[0].rotation.x = -s * amp * .85; p.arms[1].rotation.x = s * amp * .85;
    p.arms[0].rotation.z = p.arms[1].rotation.z = 0; p.body.position.y = Math.abs(Math.cos(p.phase)) * amp * .12; p.body.rotation.x = amp * .12;
  } else {
    p.legs[0].rotation.x = .5; p.legs[1].rotation.x = -.35; p.arms[0].rotation.x = p.arms[1].rotation.x = -.5; p.arms[0].rotation.z = -.5; p.arms[1].rotation.z = .5; p.body.rotation.x = .05;
  }
  if (aim) { p.arms[1].rotation.x = -Math.PI / 2; p.arms[1].rotation.z = 0; p.arms[0].rotation.x = -1.2; p.arms[0].rotation.z = -.35; }
  p.gun.rotation.x = aim ? Math.PI / 2 : .35;
  if (punch > 0) { p.arms[1].rotation.x = -Math.PI / 2 * Math.sin(Math.min(1, punch / .35) * Math.PI); }
}

export const pl = person(0xf4f1ea, 0x2f4058, 0xb97c55, 0x2a1c14, true);
const playerSmg = makeHandheld(true);
playerSmg.visible = false;
pl.gun.add(playerSmg);
export function equipPlayerModel(weapon) {
  pl.gun.visible = weapon > 0;
  pl.gun.children[0].visible = weapon === 1;
  playerSmg.visible = weapon === 2;
}
export const peds = [];
// Pedestrians walk a loop around their block (path parameter s, PH from the block centre). At a corner they may
// cross to the next block on the zebra crossing: they wait at the kerb until their walk phase (the traffic
// running alongside them has a fresh green), then cross briskly. Some stop to look at their phone, sit on a
// bench or wait at a bus stop for a while.
const PH = 14.4, PER = PH * 8, CORNER = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export const pedPos = s => { s = ((s % PER) + PER) % PER; const k = Math.floor(s / (2 * PH)), u = s - k * 2 * PH - PH; return k === 0 ? [u, -PH, 1, 0] : k === 1 ? [PH, u, 0, 1] : k === 2 ? [-u, PH, -1, 0] : [-PH, -u, 0, -1]; };
// path parameter of the point on a block's loop nearest to (lx, lz), relative to the block centre
export function pathS(lx, lz) {
  const ax = Math.abs(lx), az = Math.abs(lz);
  if (az >= ax) return lz < 0 ? clamp(lx, -PH, PH) + PH : 5 * PH - clamp(lx, -PH, PH);
  return lx > 0 ? 3 * PH + clamp(lz, -PH, PH) : (7 * PH - clamp(lz, -PH, PH)) % PER;
}
const blockAt = new Map(), spotsAt = new Map(), key = (x, z) => Math.round(x) + ',' + Math.round(z);
// people on the zebra crossings: AI cars treat them like the player and stop for them
export const crossers = [];
export function spawnPed(p, far) {
  let b; do b = pick(blocks); while (far && Math.hypot(b.cx - S.pos.x, b.cz - S.pos.z) < 70);
  if (p.idle?.spot) p.idle.spot.who = null;
  Object.assign(p, { b, s: R(0, PER), dir: Math.random() < .5 ? 1 : -1, state: 'walk', y: .18, hp: 30, ox: 0, oz: 0, idle: null, cross: null, pose: 0, phoneIn: R(8, 40) });
  p.g.rotation.set(0, 0, 0); p.g.visible = true; dropCross(p);
}
export function initPeds() {
  for (const b of blocks) blockAt.set(key(b.cx, b.cz), b);
  for (const sp of spots) { const k = key(sp.cx, sp.cz); if (!spotsAt.has(k)) spotsAt.set(k, []); spotsAt.get(k).push(sp); sp.who = null; }
  for (let n = 0; n < 44; n++) {
    const p = person(pick(SHIRTS), pick(PANTS), pick(SKIN), pick(HAIR), false); peds.push(p); spawnPed(p, false);
    // a few start out already sitting or waiting, so the streets look lived-in from the first frame
    if (n % 4 === 0) { const sp = pick(spots); if (sp && !sp.who) { p.b = blockAt.get(key(sp.cx, sp.cz)) || p.b; startIdle(p, sp, R(10, 40)); p.ox = sp.x - p.b.cx - pedPos(p.s)[0]; p.oz = sp.z - p.b.cz - pedPos(p.s)[1]; p.pose = 1; } }
  }
}
function dropCross(p) { const i = crossers.indexOf(p); if (i >= 0) crossers.splice(i, 1); p.cross = null; }
function endIdle(p) { if (p.idle?.spot) p.idle.spot.who = null; p.idle = null; p.standAt = null; if (p.state === 'idle') p.state = 'walk'; }
// a chat between two people on the same block: they turn to face each other and take turns talking
export function startChat(a, b) {
  const t = R(12, 30);
  for (const [p, o, first] of [[a, b, true], [b, a, false]]) { startIdle(p, null, t); p.idle.kind = 'talk'; p.idle.partner = o; p.idle.first = first; }
}
// sp: a bench or bus stop spot, or null to stop where they are (phone)
export function startIdle(p, sp, time) {
  p.state = 'idle';
  if (sp) { sp.who = p; p.s = pathS(sp.x - p.b.cx, sp.z - p.b.cz); }
  p.idle = { kind: sp ? sp.kind : 'phone', spot: sp, t: time, f: sp ? sp.f : null }; p.phoneStop = !!sp && sp.kind === 'stop' && Math.random() < .4;
}
// knock someone over: they fly with velocity v and lie down
export function knock(p, vx, vy, vz, time = 9) { if (p.idle) endIdle(p); if (p.cross) dropCross(p); p.state = 'down'; p.vx = vx; p.vy = vy; p.vz = vz; p.t = time; p.y = p.y || .18; }
export function panic(x, z, r) {
  for (const p of peds) if ((p.state === 'walk' || p.state === 'idle' || p.state === 'wait' || p.state === 'look') && Math.hypot(p.x - x, p.z - z) < r) {
    // some freeze and duck with their hands over their heads first
    if (Math.random() < .35 && Math.hypot(p.x - x, p.z - z) < r * .7) { if (p.idle) endIdle(p); if (p.cross) dropCross(p); p.state = 'duck'; p.duck = { t: R(.8, 1.8), x, z }; p.ox = p.oz = 0; }
    else startFlee(p, x, z);
  }
}
// The bus is at a stop (spots: the stop's places, door at x, z): whoever waits there gets on.
// streetEvents-style helpers for taxis (taxiHail.js): stand at the kerb with an arm up, then walk to a door and get in
export function startHail(p, time) { if (p.idle) endIdle(p); if (p.cross) dropCross(p); startIdle(p, null, time); p.idle.kind = 'hail'; }
export function boardAt(p, x, z) { if (p.idle) endIdle(p); if (p.cross) dropCross(p); p.state = 'board'; p.board = { x, z }; }
// errands (deliveries.js): walk a list of points ({x, z, wait, carry}), a parcel in both hands where carry is set;
// with done: 'board' they get into a vehicle at the last point, otherwise they rejoin the pavement where they are
// hangouts.js: walk over to a spot (x, z) and stay there facing `face`, as a vendor, in a queue, watching a busker,
// busking, or with a drink outside a late-night shop; `time` in seconds
export function joinSpot(p, x, z, face, kind, time) {
  startIdle(p, null, time); p.idle.kind = kind; const [lx, lz] = pedPos(p.s); p.standAt = [x - p.b.cx - lx, z - p.b.cz - lz, face]; p.gest = 0;
}
export function moveSpot(p, x, z, face) { const [lx, lz] = pedPos(p.s); p.standAt = [x - p.b.cx - lx, z - p.b.cz - lz, face]; }
export function leaveSpot(p) { if (p.state === 'idle' && p.standAt) { p.idle.t = 0; } }
export function startErrand(p, wps, done) { if (p.idle) endIdle(p); if (p.cross) dropCross(p); p.state = 'errand'; p.errand = { wps, done, w: 0 }; p.ox = p.oz = 0; }
const parcelGeo = new T.BoxGeometry(.46, .3, .36), parcelMat = new T.MeshStandardMaterial({ color: 0xb08a5a, roughness: .9 });
function errandTick(p, dt) {
  const E = p.errand, w = E.wps[0];
  if (!w) {
    p.errand = null; p.carryOn = false; if (p.parcel) p.parcel.visible = false;
    if (E.done === 'board') { spawnPed(p, true); return; }
    let b = p.b, best = 1e9; for (const k of blocks) { const d = Math.hypot(k.cx - p.x, k.cz - p.z); if (d < best) { best = d; b = k; } }
    p.b = b; p.s = pathS(p.x - b.cx, p.z - b.cz); const [lx, lz] = pedPos(p.s); p.ox = p.x - b.cx - lx; p.oz = p.z - b.cz - lz; p.state = 'walk'; return;
  }
  const dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz), moving = d > .3;
  if (moving) { const st = Math.min(d, 1.4 * dt); p.x += dx / d * st; p.z += dz / d * st; p.g.rotation.y = Math.atan2(dx, dz); }
  else if ((E.w += dt) >= (w.wait || 0)) { E.wps.shift(); E.w = 0; if (w.carry !== undefined) p.carryOn = w.carry; }
  p.y = ground(p.x, p.z, .5); p.g.position.set(p.x, p.y, p.z);
  if (p.carryOn && !p.parcel) { p.parcel = new T.Mesh(parcelGeo, parcelMat); p.parcel.castShadow = true; p.g.add(p.parcel); }
  if (p.parcel) p.parcel.visible = !!p.carryOn;
  animate(p, moving ? 1.4 : 0, false, dt); posePed(p, dt, 0, false);
  if (p.carryOn && p.parcel) { const hb = p.rig?.bones.hand; if (hb) { p.g.updateMatrixWorld(true); uv.setFromMatrixPosition(hb.matrixWorld); p.g.worldToLocal(uv); p.parcel.position.set(0, uv.y + .05, Math.max(.28, uv.z)); } else p.parcel.position.set(0, 1.05, .35); }
}
export function boardBus(stopSpots, x, z) {
  for (const sp of stopSpots) { const p = sp.who; if (!p || p.state !== 'idle') continue; endIdle(p); p.state = 'board'; p.board = { x, z }; }
}
// ... and someone gets off and walks away along the block
export function alightBus(stopSpots, x, z) {
  const sp = stopSpots[0]; if (!sp) return; const b = blocks.find(b => b.cx === sp.cx && b.cz === sp.cz); if (!b) return;
  for (let n = 0, m = 1 + (Math.random() < .5 ? 1 : 0); n < m; n++) {
    const p = peds.find(p => p.state === 'walk' && Math.hypot(p.x - x, p.z - z) > 70); if (!p) return;
    p.b = b; p.s = pathS(sp.x - b.cx, sp.z - b.cz) + (n ? 1.2 : -1.2); p.dir = n ? 1 : -1; p.ox = x - (b.cx + pedPos(p.s)[0]); p.oz = z - (b.cz + pedPos(p.s)[1]);
  }
}
function boardTick(p, dt) {
  const B = p.board, dx = B.x - p.x, dz = B.z - p.z, d = Math.hypot(dx, dz);
  if (d < .35) { p.board = null; spawnPed(p, true); return; }
  const st = Math.min(d, 1.8 * dt); p.x += dx / d * st; p.z += dz / d * st; p.y = ground(p.x, p.z, .5);
  p.g.position.set(p.x, p.y, p.z); p.g.rotation.y = Math.atan2(dx, dz); animate(p, 1.8, false, dt);
}
// Something happened at (x, z) (a crash, a car on fire): people on the nearby sidewalks drift over to the
// nearest point of their own block, stop and stare; some hold up their phones to film it.
export function gawk(x, z, r = 34) {
  for (const p of peds) {
    if (!(p.state === 'walk' || p.state === 'idle') || Math.hypot(p.x - x, p.z - z) > r || Math.random() < .25) continue;
    if (p.idle) endIdle(p);
    const s = pathS(x - p.b.cx, z - p.b.cz) + R(-2, 2);
    let d = s - (((p.s % PER) + PER) % PER); if (d > PER / 2) d -= PER; if (d < -PER / 2) d += PER;
    p.state = 'look'; p.look = { x, z, ds: d, t: R(8, 16), film: Math.random() < .45 }; p.ox = p.oz = 0;
  }
}
function lookTick(p, dt) {
  const L = p.look, step = Math.min(Math.abs(L.ds), 2.2 * dt), moving = Math.abs(L.ds) > .05;
  if (moving) { p.s += Math.sign(L.ds) * step; L.ds -= Math.sign(L.ds) * step; } else L.t -= dt;
  const [lx, lz, dx, dz] = pedPos(p.s); p.x = p.b.cx + lx; p.z = p.b.cz + lz; p.y = .18; p.g.position.set(p.x, .18, p.z);
  const face = moving ? Math.atan2(dx * Math.sign(L.ds), dz * Math.sign(L.ds)) : Math.atan2(L.x - p.x, L.z - p.z), cur = p.g.rotation.y;
  p.g.rotation.y = cur + wrap(face - cur) * Math.min(1, dt * 6);
  p.pose += ((moving ? 0 : 1) - p.pose) * Math.min(1, dt * 3);
  p.pk = L.film ? 'film' : null; animate(p, moving ? 2.2 : 0, false, dt); posePed(p, dt, p.pose, false); p.pk = null;
  if (L.t <= 0) { p.state = 'walk'; p.look = null; p.pose = 0; }
}
function duckTick(p, dt) {
  const D = p.duck; D.t -= dt; p.pose += (1 - p.pose) * Math.min(1, dt * 10);
  const [lx, lz] = pedPos(p.s); p.x = p.b.cx + lx; p.z = p.b.cz + lz; p.g.position.set(p.x, .18, p.z);
  p.pk = 'duck'; animate(p, 0, false, dt); posePed(p, dt, p.pose, false); p.pk = null;
  if (D.t <= 0) { p.pose = 0; p.state = 'walk'; startFlee(p, D.x, D.z); }
}
export function startFlee(p, x, z) {
  p.look = null; p.duck = null; p.pose = 0;
  if (p.idle) endIdle(p); if (p.cross) dropCross(p);
  p.state = 'flee'; const a = pedPos(p.s + 1), b = pedPos(p.s - 1);
  p.dir = Math.hypot(p.b.cx + a[0] - x, p.b.cz + a[1] - z) > Math.hypot(p.b.cx + b[0] - x, p.b.cz + b[1] - z) ? 1 : -1; p.calm = 6;
}
export function fallTick(p, dt) {
  p.vy -= 20 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
  const g = ground(p.x, p.z, p.y); if (p.y <= g) { p.y = g; p.vx *= .85; p.vz *= .85; p.vy = 0; }
  // a death animation lays the body down itself; otherwise tip the body over (a limp pose is layered on real characters)
  const clip = p.rig && rigDown(p.rig, dt);
  if (!clip) p.g.rotation.x += (-Math.PI / 2 - p.g.rotation.x) * Math.min(1, dt * (p.rig ? 5 : 7));
  p.g.position.set(p.x, p.y + (clip ? 0 : p.rig ? .14 : .2), p.z); p.gun.visible = false; p.t -= dt;
}
// At a corner: maybe cross to the neighbouring block. ci: corner index (see CORNER).
function atCorner(p, ci) {
  if (p.state !== 'walk' || Math.random() > .45) return;
  const [sx, sz] = CORNER[ci], opts = [];
  if (blockAt.has(key(p.b.cx + sx * P, p.b.cz))) opts.push('x');
  if (blockAt.has(key(p.b.cx, p.b.cz + sz * P))) opts.push('z');
  if (!opts.length) return;
  const ax = pick(opts), x0 = p.b.cx + sx * PH, z0 = p.b.cz + sz * PH;
  p.state = 'wait'; p.ox = p.oz = 0;
  p.cross = { ax, x0, z0, x1: ax === 'x' ? p.b.cx + sx * (P - PH) : x0, z1: ax === 'z' ? p.b.cz + sz * (P - PH) : z0, sx, sz, u: 0, nb: blockAt.get(key(p.b.cx + (ax === 'x' ? sx * P : 0), p.b.cz + (ax === 'z' ? sz * P : 0))) };
}
const WALK_START = 1.6, CROSS_V = 2.6;
function crossTick(p, dt) {
  const c = p.cross, L = Math.hypot(c.x1 - c.x0, c.z1 - c.z0), ux = (c.x1 - c.x0) / L, uz = (c.z1 - c.z0) / L;
  let spd = 0;
  if (p.state === 'wait') {
    // walk when the traffic running alongside has just turned green; everyone else waits at the kerb
    if (lightState(c.ax) === 'green' && phaseTime(c.ax) < WALK_START) { p.state = 'cross'; crossers.push(p); }
    else { const k = 1 - Math.exp(-3 * dt); p.ox += (ux * .9 - p.ox) * k; p.oz += (uz * .9 - p.oz) * k; }
  }
  if (p.state === 'cross') {
    spd = CROSS_V; c.u += spd * dt;
    if (c.u >= L) {
      dropCross(p); p.state = 'walk'; p.b = c.nb;
      p.s = pathS(c.x1 - p.b.cx, c.z1 - p.b.cz); p.ox = p.oz = 0; p.dir = Math.random() < .5 ? 1 : -1;
      return pathTick(p, dt, 1.3 * (1 + .4 * (S.raining || 0)));
    }
  }
  const px = c.x0 + ux * c.u + (p.state === 'wait' ? p.ox : 0), pz = c.z0 + uz * c.u + (p.state === 'wait' ? p.oz : 0);
  p.x = px; p.z = pz; p.y = ground(px, pz, .5);
  p.g.position.set(px, p.y, pz); p.g.rotation.y = Math.atan2(ux, uz); animate(p, spd, false, dt); posePed(p, dt, 0, false);
}
// walking (or fleeing) around the block; the offset (ox, oz) eases back to zero after stepping off the path
function pathTick(p, dt, spd) {
  const s0 = p.s; p.s += p.dir * spd * dt;
  const k0 = Math.floor(s0 / (2 * PH)), k1 = Math.floor(p.s / (2 * PH));
  if (k0 !== k1) atCorner(p, ((p.dir > 0 ? k1 : k0) % 4 + 4) % 4);
  if (p.state === 'wait') return crossTick(p, dt);
  const d = Math.hypot(p.ox, p.oz); if (d > 0) { const m = Math.max(0, d - 1.4 * dt) / d; p.ox *= m; p.oz *= m; }
  const [lx, lz, dx, dz] = pedPos(p.s); p.x = p.b.cx + lx + p.ox; p.z = p.b.cz + lz + p.oz; p.y = .18;
  p.g.position.set(p.x, .18, p.z); p.g.rotation.y = Math.atan2(dx * p.dir, dz * p.dir); animate(p, spd, false, dt); posePed(p, dt, 0, false);
  // nearby: sometimes take a seat or wait at the bus stop on this block, or stop to check the phone
  if (p.state === 'walk') {
    if ((p.phoneIn -= dt) < 0) { p.phoneIn = R(40, 90); startIdle(p, null, Math.random() < .5 ? R(4, 9) : R(10, 22)); if (p.idle.t > 9.5 && Math.random() < .5) p.idle.kind = 'call'; return; }
    // two people who pass each other sometimes stop for a chat (checked twice a second)
    if ((p.chatIn = (p.chatIn ?? R(0, .5)) - dt) < 0) {
      p.chatIn = .5;
      for (const o of peds) if (o !== p && o.state === 'walk' && o.b === p.b && Math.abs(o.x - p.x) + Math.abs(o.z - p.z) < 2.6 && Math.random() < .12) { startChat(p, o); return; }
    }
    const list = spotsAt.get(key(p.b.cx, p.b.cz));
    if (list) for (const sp of list) if (!sp.who && Math.abs(sp.x - p.x) + Math.abs(sp.z - p.z) < 1.6 && Math.random() < dt * .7) { startIdle(p, sp, sp.kind === 'sit' ? R(12, 35) : R(8, 25)); return; }
  }
}
function idleTick(p, dt) {
  const I = p.idle, [lx, lz, dx, dz] = pedPos(p.s);
  I.t -= dt;
  let tx = 0, tz = 0, face = Math.atan2(dx * p.dir, dz * p.dir);
  if (I.spot) {
    // the seat is a little behind the bench's front edge; the bus queue stands near the kerb
    const back = I.kind === 'sit' ? -.12 : 0;
    tx = I.spot.x + Math.sin(I.f) * back - p.b.cx - lx; tz = I.spot.z + Math.cos(I.f) * back - p.b.cz - lz; face = I.f;
  }
  if (I.kind === 'hail' && p.hailTo) { tx = p.hailTo[0]; tz = p.hailTo[1]; face = p.hailTo[2]; }   // at the kerb edge, looking up the road
  if (p.standAt) { tx = p.standAt[0]; tz = p.standAt[1]; face = p.standAt[2]; }                         // a hangout spot (hangouts.js)
  if (I.kind === 'talk') {
    const o = I.partner; if (!o || o.state !== 'idle' || o.idle?.partner !== p) { I.t = 0; I.partner = null; }
    else { // stand about 1.2 m apart, facing each other
      const vx = o.x - p.x, vz = o.z - p.z, dd = Math.hypot(vx, vz) || 1, gap = (dd - 1.2) / 2; tx = p.ox + vx / dd * gap; tz = p.oz + vz / dd * gap; face = Math.atan2(vx, vz);
    }
  }
  const ex = tx - p.ox, ez = tz - p.oz, d = Math.hypot(ex, ez), step = Math.min(d, 1.3 * dt);
  const moving = d > .05 && I.t > 0 && I.kind !== 'talk' || (I.kind === 'talk' && d > .25);
  if (moving) { p.ox += ex / d * step; p.oz += ez / d * step; face = Math.atan2(ex, ez); }
  p.x = p.b.cx + lx + p.ox; p.z = p.b.cz + lz + p.oz; p.y = .18;
  const cur = p.g.rotation.y; p.g.rotation.y = cur + wrap(face - cur) * Math.min(1, dt * 6);
  const want = moving ? 0 : 1; p.pose += (want - p.pose) * Math.min(1, dt * 3);
  p.g.position.set(p.x, .18, p.z);
  animate(p, moving ? 1.3 : 0, false, dt); posePed(p, dt, p.pose, true);
  // in a chat they take turns: the one talking gestures, the other nods along a little
  if ((I.kind === 'drink' || I.kind === 'vendor') && p.rig && !moving && p.gest > 0) rigTalk(p.rig, dt, p.gest * p.pose);
  if (I.kind === 'talk' && p.rig && !moving) { const turn = Math.floor((S.t + (I.first ? 0 : 3.5)) / 3.5) % 2 === 0; rigTalk(p.rig, dt, (turn ? 1 : .25) * p.pose); }
  if (I.t <= 0) { p.pose = 0; const o = I.partner; endIdle(p); if (o && o.idle?.partner === p) o.idle.t = Math.min(o.idle.t, .1); }
}

// ---------- idle poses ----------
// Real characters get bone turns layered on the clip; the box body bends its limbs. Bone turns are undone at the
// start of the next frame (before the clip plays), so they never pile up on a held pose.
const qa = new T.Quaternion(), qb = new T.Quaternion(), qw = new T.Quaternion(), AXX = new T.Vector3(), AXY = new T.Vector3();
function turnW(p, b, ax, ang) {
  if (!b || !b.parent || !ang) return;
  if (!p.turned.has(b)) p.turned.set(b, b.quaternion.clone());
  b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(qa);
  qb.setFromAxisAngle(ax, ang); qw.copy(qa).invert().multiply(qb).multiply(qa); b.quaternion.premultiply(qw);
}
// Umbrellas: about four in ten people put one up when it rains (held in the right hand, canopy over the head).
// Shared geometry; six canopy colours. Down again when the rain stops, or when they run, fall or sit.
const UMB_COL = [0x1d1f24, 0x8c1f28, 0x214f8a, 0x2f6b3a, 0xd9b23a, 0x6b4a8a];
let umbGeo = null; const umbMats = UMB_COL.map(c => new T.MeshStandardMaterial({ color: c, roughness: .55, side: T.DoubleSide }));
const shaftMat = new T.MeshStandardMaterial({ color: 0x2a2a2a, metalness: .6, roughness: .35 });
function makeUmbrella(col) {
  if (!umbGeo) umbGeo = { can: new T.ConeGeometry(.6, .26, 10, 1, true).translate(0, -.12, 0), shaft: new T.CylinderGeometry(.011, .011, 1.0, 5).translate(0, -.5, 0) };
  const g = new T.Group(), can = new T.Mesh(umbGeo.can, umbMats[col]), sh = new T.Mesh(umbGeo.shaft, shaftMat);
  can.position.y = .1; can.castShadow = true; g.add(can, sh); g.visible = false; return g;
}
const uv = new T.Vector3();
function umbrellaTick(p) {
  // chosen from the person's place in the crowd, not Math.random, so the game's random sequence is untouched
  if (p.umb === undefined) { const h = (peds.indexOf(p) * 2654435761 >>> 0) % 1000; p.umb = h < 420 ? h % UMB_COL.length : -1; }
  const want = p.umb >= 0 && (S.raining || 0) > .25 && (p.state === 'walk' || p.state === 'wait' || p.state === 'cross' || (p.state === 'idle' && p.idle?.kind !== 'sit'));
  if (want && !p.umbG) { p.umbG = makeUmbrella(p.umb); p.g.add(p.umbG); }
  if (p.umbG) {
    p.umbG.visible = want;
    // the shaft rises from the right hand (last frame's pose), the canopy just over the head
    const hb = p.rig?.bones.hand;
    if (want && hb) { p.g.updateMatrixWorld(true); uv.setFromMatrixPosition(hb.matrixWorld); p.g.worldToLocal(uv); p.umbG.position.set(uv.x * .6, Math.max(uv.y + .85, 1.95), uv.z * .6); }
    else p.umbG.position.set(.1, 2.0, .1);
  }
  p.umbOn = want;
}
// hangout props: a guitar slung in front of a busker, a bottle in a drinker's right hand
let guitarGeo = null; const guitarMat = new T.MeshStandardMaterial({ color: 0x8a5a2e, roughness: .5 }), neckMat = new T.MeshStandardMaterial({ color: 0x2a1c12, roughness: .6 });
const bottleGeo = new T.CylinderGeometry(.032, .036, .22, 8).translate(0, .06, 0), bottleMat = new T.MeshStandardMaterial({ color: 0x3f5a2a, roughness: .2, metalness: .1, transparent: true, opacity: .85 });
function guitar() {
  if (!guitarGeo) guitarGeo = { body: new T.SphereGeometry(.2, 12, 8).scale(1, 1.25, .28), neck: new T.BoxGeometry(.05, .5, .03).translate(0, .45, 0) };
  const g = new T.Group(), b = new T.Mesh(guitarGeo.body, guitarMat), n = new T.Mesh(guitarGeo.neck, neckMat); g.add(b, n); g.rotation.set(0, 0, 1.15); b.castShadow = true; return g;
}
function propTick(p) {
  const kind = p.state === 'idle' ? p.idle?.kind : null, want = kind === 'busk' ? 'guitar' : kind === 'drink' ? 'bottle' : null;
  if (p.prop && p.propKind !== want) { p.g.remove(p.prop); p.prop = null; p.propKind = null; }
  if (!want) return;
  if (!p.prop) { p.prop = want === 'guitar' ? guitar() : new T.Mesh(bottleGeo, bottleMat); p.propKind = want; p.g.add(p.prop); }
  if (want === 'guitar') p.prop.position.set(.03, 1.08, .2);
  else { const hb = p.rig?.bones.hand; if (hb) { p.g.updateMatrixWorld(true); uv.setFromMatrixPosition(hb.matrixWorld); p.g.worldToLocal(uv); p.prop.position.copy(uv); } else p.prop.position.set(-.25, 1.1, .2); }
}
export function unposePed(p) { if (p.turned) { for (const [b, q] of p.turned) b.quaternion.copy(q); p.turned.clear(); } }
export function posePed(p, dt, w, idle) {
  const kind = p.pk || (idle && p.idle ? p.idle.kind : null), sit = kind === 'sit' ? w : 0, phone = kind === 'phone' || (kind === 'stop' && p.phoneStop) ? w : 0;
  const film = kind === 'film' ? w : 0, duck = kind === 'duck' ? w : 0, call = kind === 'call' ? w : 0, hail = kind === 'hail' ? w : 0, carry = p.carryOn ? 1 : 0, busk = kind === 'busk' ? w : 0, drink = kind === 'drink' ? w : 0, umb = p.umbOn && !call && !film && !hail && !carry && !busk && !drink ? 1 : 0;
  p.sitW = sit;
  if (p.rig) {
    p.rig.obj.position.y = -.38 * sit - .5 * duck;
    if (!sit && !phone && !film && !duck && !call && !umb && !hail && !carry && !busk && !drink) return;
    p.turned = p.turned || new Map();
    const B = p.rig.bones; p.rig.obj.updateWorldMatrix(true, false); p.rig.obj.getWorldQuaternion(qa);
    AXX.set(1, 0, 0).applyQuaternion(qa); AXY.set(0, 1, 0).applyQuaternion(qa);
    if (sit) {
      for (const [up, lo] of [[B.lUp, B.lLeg], [B.rUp, B.rLeg]]) { turnW(p, up, AXX, -1.45 * sit); turnW(p, lo, AXX, 1.5 * sit); }
      turnW(p, B.spine, AXX, -.06 * sit);
      turnW(p, B.arm, AXX, -.35 * sit); turnW(p, B.lArm, AXX, -.35 * sit); turnW(p, B.fore, AXX, -.5 * sit); turnW(p, B.lFore, AXX, -.5 * sit);
    }
    // under an umbrella: right upper arm forward, forearm up, the hand at chest height holding the shaft
    if (umb) { turnW(p, B.arm, AXX, -.3); turnW(p, B.fore, AXX, -1.75); }
    // carrying a parcel in front of them: both upper arms forward, forearms bent up under it
    if (carry) { for (const [a, f] of [[B.arm, B.fore], [B.lArm, B.lFore]]) { turnW(p, a, AXX, -.55); turnW(p, f, AXX, -1.05); } }
    // busking: the left hand up the guitar's neck, the right strumming across the body
    if (busk) { turnW(p, B.lArm, AXX, -.75 * busk); turnW(p, B.lFore, AXX, -1.2 * busk); turnW(p, B.arm, AXX, -.35 * busk); turnW(p, B.fore, AXX, (-1.0 + Math.sin(S.t * 9.5) * .22) * busk); }
    // a drink in the right hand at chest height, raised to the mouth now and then
    if (drink) { const sip = Math.max(0, Math.sin(S.t * .9 + (p.ph || 0)) - .85) / .15; turnW(p, B.arm, AXX, (-.25 - .35 * sip) * drink); turnW(p, B.fore, AXX, (-1.45 - .9 * sip) * drink); }
    // hailing a taxi: the right arm up and out towards the road
    if (hail) { turnW(p, B.arm, AXX, -2.3 * hail); turnW(p, B.arm, AXY, .45 * hail); turnW(p, B.fore, AXX, -.35 * hail); }
    // on a call: the phone at the right ear, head tipped towards it
    if (call) { turnW(p, B.arm, AXX, -.85 * call); turnW(p, B.arm, AXY, .2 * call); turnW(p, B.fore, AXX, -2.5 * call); turnW(p, B.head, AXX, .08 * call); }
    // filming: the phone held up at eye height in the right hand
    if (film) { turnW(p, B.arm, AXX, -1.15 * film); turnW(p, B.arm, AXY, .35 * film); turnW(p, B.fore, AXX, -1.0 * film); }
    // ducking: knees bent, bent forward, both hands over the head
    if (duck) {
      for (const [up, lo] of [[B.lUp, B.lLeg], [B.rUp, B.rLeg]]) { turnW(p, up, AXX, -1.1 * duck); turnW(p, lo, AXX, 1.7 * duck); }
      turnW(p, B.spine, AXX, .45 * duck); turnW(p, B.head, AXX, .3 * duck);
      turnW(p, B.arm, AXX, -2.0 * duck); turnW(p, B.lArm, AXX, -2.0 * duck); turnW(p, B.fore, AXX, -2.1 * duck); turnW(p, B.lFore, AXX, -2.1 * duck);
    }
    if (phone) { turnW(p, B.arm, AXX, -.45 * phone); turnW(p, B.fore, AXX, -1.7 * phone); turnW(p, B.neck, AXX, .25 * phone); turnW(p, B.head, AXX, .3 * phone); }
    return;
  }
  p.body.position.y -= .42 * sit;
  if (sit) { p.legs[0].rotation.x = p.legs[1].rotation.x = -1.45 * sit; p.arms[0].rotation.x = p.arms[1].rotation.x = -.5 * sit; }
  if (phone) { p.arms[1].rotation.x = -1.3 * phone; p.arms[1].rotation.z = .35 * phone; }
  if (film) { p.arms[1].rotation.x = -2.2 * film; p.arms[1].rotation.z = .3 * film; }
  if (call) { p.arms[1].rotation.x = -2.7 * call; p.arms[1].rotation.z = .55 * call; }
  if (umb) { p.arms[1].rotation.x = -1.25; p.arms[1].rotation.z = .2; }
  if (hail) { p.arms[1].rotation.x = -2.6 * hail; p.arms[1].rotation.z = .4 * hail; }
  if (carry) { p.arms[0].rotation.x = p.arms[1].rotation.x = -1.3; }
  if (busk) { p.arms[0].rotation.x = -1.1; p.arms[1].rotation.x = -.8 + Math.sin(S.t * 9.5) * .25; }
  if (drink) p.arms[1].rotation.x = -1.4;
  if (duck) { p.body.position.y -= .45 * duck; p.legs[0].rotation.x = p.legs[1].rotation.x = -1.2 * duck; p.body.rotation.x = .5 * duck; p.arms[0].rotation.x = p.arms[1].rotation.x = -2.8 * duck; }
}

// boardwalk.js borrows a few peds (state 'held') and moves them itself
export const heldTick = { fn: null };
export function pedTick(p, dt) {
  umbrellaTick(p); if (p.prop || p.state === 'idle') propTick(p);
  unposePed(p);
  const T0 = plPos(), dP = Math.hypot(p.x - T0.x, p.z - T0.z);
  if (p.rig) p.rig.obj.position.y = 0;
  if (p.state === 'down') { fallTick(p, dt); if (p.t < 0 && dP > 40) spawnPed(p, true); return; }
  if (p.state === 'free') {
    if (p.cross) dropCross(p); if (p.idle) endIdle(p);
    p.x += Math.sin(p.fh) * 4.2 * dt; p.z += Math.cos(p.fh) * 4.2 * dt; p.g.position.set(p.x, ground(p.x, p.z, .2), p.z); p.g.rotation.y = p.fh;
    animate(p, 4.2, false, dt); p.t -= dt; if (p.t < 0) spawnPed(p, true); return;
  }
  if (p.state === 'held') return (p.hold?.tick || heldTick.fn)?.(p, dt);   // boardwalk.js, streetLife.js
  const scare = (S.wanted > 0 && dP < 25) || (S.myCar && Math.abs(S.myCar.v) > 14 && dP < 12);
  if (scare && (p.state === 'walk' || p.state === 'idle' || p.state === 'wait' || p.state === 'look')) startFlee(p, T0.x, T0.z);
  if (p.state === 'flee') { p.calm -= dt; if (p.calm < 0 && dP > 30) p.state = 'walk'; }
  if (p.state === 'wait' || p.state === 'cross') return crossTick(p, dt);
  if (p.state === 'idle') return idleTick(p, dt);
  if (p.state === 'look') return lookTick(p, dt);
  if (p.state === 'board') return boardTick(p, dt);
  if (p.state === 'errand') return errandTick(p, dt);
  if (p.state === 'duck') return duckTick(p, dt);
  pathTick(p, dt, p.state === 'flee' ? 4.2 : 1.3 * (1 + .4 * (S.raining || 0)));   // a quicker step in the rain
}
