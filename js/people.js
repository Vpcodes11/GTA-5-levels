// People: the blocky character model, its animation, and the pedestrians walking the sidewalks.
import { T, R, pick, mc_ } from './util.js';
import { scene, blocks, ground } from './world.js';
import { S, plPos } from './state.js';
import { makeRig, rigUpdate, rigDown } from './characters.js';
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
const PH = 14.4, PER = PH * 8;
const pedPos = s => { s = ((s % PER) + PER) % PER; const k = Math.floor(s / (2 * PH)), u = s - k * 2 * PH - PH; return k === 0 ? [u, -PH, 1, 0] : k === 1 ? [PH, u, 0, 1] : k === 2 ? [-u, PH, -1, 0] : [-PH, -u, 0, -1]; };
export function spawnPed(p, far) {
  let b; do b = pick(blocks); while (far && Math.hypot(b.cx - S.pos.x, b.cz - S.pos.z) < 70);
  Object.assign(p, { b, s: R(0, PER), dir: Math.random() < .5 ? 1 : -1, state: 'walk', y: .18, hp: 30 });
  p.g.rotation.set(0, 0, 0); p.g.visible = true;
}
export function initPeds() { for (let n = 0; n < 44; n++) { const p = person(pick(SHIRTS), pick(PANTS), pick(SKIN), pick(HAIR), false); peds.push(p); spawnPed(p, false); } }
// knock someone over: they fly with velocity v and lie down
export function knock(p, vx, vy, vz, time = 9) { p.state = 'down'; p.vx = vx; p.vy = vy; p.vz = vz; p.t = time; p.y = p.y || .18; }
export function panic(x, z, r) {
  for (const p of peds) if (p.state === 'walk' && Math.hypot(p.x - x, p.z - z) < r) startFlee(p, x, z);
}
function startFlee(p, x, z) {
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
export function pedTick(p, dt) {
  const T0 = plPos(), dP = Math.hypot(p.x - T0.x, p.z - T0.z);
  if (p.state === 'down') { fallTick(p, dt); if (p.t < 0 && dP > 40) spawnPed(p, true); return; }
  if (p.state === 'free') {
    p.x += Math.sin(p.fh) * 4.2 * dt; p.z += Math.cos(p.fh) * 4.2 * dt; p.g.position.set(p.x, ground(p.x, p.z, .2), p.z); p.g.rotation.y = p.fh;
    animate(p, 4.2, false, dt); p.t -= dt; if (p.t < 0) spawnPed(p, true); return;
  }
  if (p.state === 'walk' && ((S.wanted > 0 && dP < 25) || (S.myCar && Math.abs(S.myCar.v) > 14 && dP < 12))) startFlee(p, T0.x, T0.z);
  if (p.state === 'flee') { p.calm -= dt; if (p.calm < 0 && dP > 30) p.state = 'walk'; }
  const spd = p.state === 'flee' ? 4.2 : 1.3; p.s += p.dir * spd * dt;
  const [lx, lz, dx, dz] = pedPos(p.s); p.x = p.b.cx + lx; p.z = p.b.cz + lz; p.y = .18;
  p.g.position.set(p.x, .18, p.z); p.g.rotation.y = Math.atan2(dx * p.dir, dz * p.dir); animate(p, spd, false, dt);
}
