// Cars: models, driving physics, damage and explosions, traffic, police and racing AI, entering and leaving.
import { T, R, pick, clamp, wrap, mc_, std, paint } from './util.js';
import { scene, slabAt, CITY, SHORE, near, nbrs, node, same, lanePt, nearestNode, nodeX, nodeZ, headMat, blocks, HB, LO, ground, solid } from './world.js';
import { S, plPos } from './state.js';
import { peds, pl, knock } from './people.js';
import { crime } from './police.js';
import { agents, damagePlayer } from './combat.js';
import { sfx, stationName } from './audio.js';
import { smoke, explosion, sparks } from './fx.js';
import { toast, setHelp } from './hud.js';

export const cars = [];
const CG = { body: new T.BoxGeometry(1.9, .62, 4.3), cab: new T.BoxGeometry(1.72, .58, 2.2), wheel: new T.CylinderGeometry(.36, .36, .3, 10), lamp: new T.BoxGeometry(1.5, .14, .06), stripe: new T.BoxGeometry(1.94, .3, 1.9), bar: new T.BoxGeometry(.5, .14, .32), spoiler: new T.BoxGeometry(1.8, .08, .45) };
const tailMat = std(0x701010, { emissive: 0xff2a2a, emissiveIntensity: .4 }), glassC = std(0x0d1218, { roughness: .06, metalness: .35, envMapIntensity: 1.8 }), tyre = std(0x1b1c20, { roughness: .95 }), burnt = mc_(0x1c1a18);
export const sirR = std(0x400000, { emissive: 0xff1010, emissiveIntensity: 0 }), sirB = std(0x000040, { emissive: 0x2060ff, emissiveIntensity: 0 });
export const CARC = [0xc8312b, 0xf2f2ee, 0x1d1f24, 0x2f6db3, 0xe6b422, 0x7a8288, 0x2e7d5b, 0xd96a26, 0x7b2d8a, 0x9fd3e0];

export function makeCar(x, z, h, kind, color, sport) {
  const g = new T.Group(), police = kind === 'police';
  const add = (geo, mat, px, py, pz, sh) => { const m = new T.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = !!sh; m.receiveShadow = true; g.add(m); return m; };
  const body = add(CG.body, paint(police ? 0x15171c : color || pick(CARC)), 0, .62, 0, true);
  const cab = add(CG.cab, glassC, 0, sport ? 1.12 : 1.22, -.2, true); if (sport) cab.scale.set(1, .7, .9);
  if (sport) add(CG.spoiler, mc_(0x111111), 0, 1.15, -1.95);
  if (police) { add(CG.stripe, paint(0xf4f4f0), 0, .66, .1); add(CG.bar, sirR, -.27, 1.58, -.2); add(CG.bar, sirB, .27, 1.58, -.2); }
  add(CG.lamp, headMat, 0, .66, 2.16); add(CG.lamp, tailMat, 0, .66, -2.16);
  const wheels = [];
  for (const sx of [-.92, .92]) for (const sz of [1.4, -1.35]) { const piv = new T.Group(); piv.position.set(sx, .36, sz); const w = new T.Mesh(CG.wheel, tyre); w.rotation.z = Math.PI / 2; piv.add(w); g.add(piv); wheels.push([piv, w, sz > 0]); }
  scene.add(g);
  const c = { g, body, wheels, x, z, h, v: 0, steer: 0, kind, police, driver: kind !== 'parked', spin: 0, ai: null, stuck: 0, rev: 0, wait: 0, push: 0, hp: 100, dead: false, maxV: sport ? 42 : 34 };
  cars.push(c); place(c, 0); return c;
}
export function removeCar(c) { scene.remove(c.g); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); }
export function place(c, dt) {
  c.spin += c.v * dt / .36; c.g.position.set(c.x, slabAt(c.x, c.z) ? .18 : c.z > CITY.z1 ? .02 : 0, c.z); c.g.rotation.y = c.h;
  for (const [p, w, f] of c.wheels) { p.rotation.y = f ? c.steer * .5 : 0; w.rotation.x = c.spin; }
  if (!c.dead && c.hp < 35 && Math.random() < dt * (c.hp < 15 ? 14 : 6)) smoke(c.x + Math.sin(c.h) * 1.8, 1.2, c.z + Math.cos(c.h) * 1.8, c.hp < 15);
  if (c.dead && Math.random() < dt * 3) smoke(c.x, 1.2, c.z, true);
}
export function drive(c, thr, st, hand, dt, maxV) {
  if (thr > 0) c.v += (c.v < 0 ? 26 : 12 * (1 - c.v / maxV) * (maxV > 36 ? 1.25 : 1)) * thr * dt;
  else if (thr < 0) c.v += (c.v > .5 ? -28 : -9 * (1 + c.v / 9)) * (-thr) * dt;
  else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 3 * dt);
  if (hand) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 18 * dt);
  c.steer += (st - c.steer) * (1 - Math.exp(-8 * dt));
  const yr = clamp(c.steer * c.v / 3.2 * .62, -2.8, 2.8) / (1 + Math.abs(c.v) / 38) * (hand && Math.abs(c.v) > 6 ? 1.6 : 1);
  c.h += yr * dt; c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt;
  c.x = clamp(c.x, -235, 235); c.z = clamp(c.z, -235, SHORE - 3);
}
export function damageCar(c, amt, byPlayer) {
  if (c.dead) return; c.hp -= amt;
  if (c.hp <= 0) explode(c, byPlayer);
}
export function explode(c, byPlayer) {
  c.dead = true; c.hp = 0; c.v *= .2; c.body.material = burnt; explosion(c.x, .5, c.z); sfx('boom', c.x, c.z);
  if (c.police && byPlayer) crime(3); else if (byPlayer) crime(1);
  S.shake = Math.max(S.shake, 1 / (1 + Math.hypot(c.x - plPos().x, c.z - plPos().z) / 10));
  for (const o of cars) if (o !== c && !o.dead && Math.hypot(o.x - c.x, o.z - c.z) < 7) damageCar(o, 45, byPlayer);
  for (const p of peds.concat(agents)) if (p.state !== 'down') { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < 7) { p.hp = 0; knock(p, (p.x - c.x) * 2, 7, (p.z - c.z) * 2, 12); } }
  if (c === S.myCar) { S.health = 0; }
  else if (!S.myCar && Math.hypot(S.pos.x - c.x, S.pos.z - c.z) < 7) damagePlayer(70);
  if (c.driver && c !== S.myCar) c.driver = false;
}
export function carStatic(c) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  for (const o of [1.25, -1.25]) {
    const px = c.x + fx * o, pz = c.z + fz * o;
    for (const b of near(px, pz)) {
      if (b.top < .5) continue;
      const cx = clamp(px, b.x0, b.x1), cz = clamp(pz, b.z0, b.z1); let dx = px - cx, dz = pz - cz; const d2 = dx * dx + dz * dz; if (d2 >= 1) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-4) { dx = px - (b.x0 + b.x1) / 2; dz = pz - (b.z0 + b.z1) / 2; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; d = 0; } else { dx /= d; dz /= d; }
      c.x += dx * (1 - d); c.z += dz * (1 - d);
      const imp = -(fx * c.v * dx + fz * c.v * dz);
      if (imp > 0) {
        if (imp > 7) { c.v *= -.25; damageCar(c, imp * 1.6, c === S.myCar); sparks(px, .8, pz); sfx('crash', px, pz); if (c === S.myCar) S.shake = .6; }
        else c.v *= 1 - .5 * imp / 7;
      }
    }
  }
}

// ---------- AI ----------
function chooseNext(from, to, chase) {
  const nb = nbrs(to).filter(n => !same(n, from)), T0 = plPos();
  return chase ? nb.map(n => [n, Math.hypot(nodeX(n[0]) - T0.x, nodeZ(n[1]) - T0.z) + R(0, 12)]).sort((a, b) => a[1] - b[1])[0][0] : pick(nb);
}
export function resetAI(c, chase) {
  const from = nearestNode(c.x, c.z), fx = Math.sin(c.h), fz = Math.cos(c.h), nb = nbrs(from), A = node(from);
  let to = nb[0], best = -1e9;
  for (const n of nb) { const N = node(n); let s = ((N.x - A.x) * fx + (N.z - A.z) * fz) / 44; if (chase) { const T0 = plPos(); s = -Math.hypot(N.x - T0.x, N.z - T0.z); } if (s > best) { best = s; to = n; } }
  c.ai = { from, to, next: null, target: lanePt(from, to, true), phase: 'go', direct: false };
}
export function aiCar(c, dt) {
  const T0 = plPos(), ai = c.ai, chase = c.police && S.wanted > 0 && (S.escape < 3 || Math.hypot(T0.x - c.x, T0.z - c.z) < 60);
  let desired = chase ? 22 : 11, tx, tz;
  if (c.race) {
    const cp = c.race.cps[c.race.i]; if (!cp) { drive(c, 0, 0, true, dt, 10); return; }
    tx = cp.x; tz = cp.z;
    if (Math.hypot(tx - c.x, tz - c.z) < 9) c.race.i++;
    const diff0 = Math.abs(wrap(Math.atan2(tx - c.x, tz - c.z) - c.h)), dd = Math.hypot(tx - c.x, tz - c.z);
    desired = (dd < 30 ? 24 - diff0 * 8 : 29) * c.race.skill; desired = Math.max(desired, 9);
    if (S.freeze) desired = 0;
  } else {
    const dP = Math.hypot(T0.x - c.x, T0.z - c.z);
    if (chase && dP < 35) { ai.direct = true; tx = T0.x; tz = T0.z; desired = dP < 9 ? Math.max(0, (dP - 4) * 2.5) : 24; }
    else {
      if (ai.direct) resetAI(c, chase);
      if (Math.hypot(c.ai.target.x - c.x, c.ai.target.z - c.z) < 4.5) {
        const a = c.ai;
        if (a.phase === 'go') { a.next = chooseNext(a.from, a.to, chase); a.target = lanePt(a.to, a.next, false); a.phase = 'turn'; }
        else { a.from = a.to; a.to = a.next; a.target = lanePt(a.from, a.to, true); a.phase = 'go'; }
      }
      tx = c.ai.target.x; tz = c.ai.target.z; if (c.ai.phase === 'turn') desired = Math.min(desired, chase ? 13 : 7);
    }
  }
  if (c.push > 0) c.push -= dt;
  else if (!(chase && c.ai && c.ai.direct)) {
    const fx = Math.sin(c.h), fz = Math.cos(c.h), free = desired;
    const chk = (ox, oz, gap) => { const dx = ox - c.x, dz = oz - c.z, a = dx * fx + dz * fz; if (a > 0 && a < 14 && Math.abs(dx * fz - dz * fx) < 2.3) desired = Math.min(desired, Math.max(0, (a - gap) * 1.4)); };
    for (const o of cars) if (o !== c) chk(o.x, o.z, 6);
    if (!S.myCar && S.playing) chk(S.pos.x, S.pos.z, 4);
    if (desired < 1 && free > 1) { c.wait += dt; if (c.wait > (c.race ? 1.2 : 4)) { c.wait = 0; c.push = 2.5; } } else c.wait = 0;
  }
  const diff = wrap(Math.atan2(tx - c.x, tz - c.z) - c.h); let st = clamp(diff * 2.2, -1, 1), thr = c.v < desired - .5 ? 1 : c.v > desired + 1 ? -.6 : 0;
  if (c.rev > 0) { c.rev -= dt; thr = -1; st = -st; }
  else if (thr > 0 && Math.abs(c.v) < .8 && desired > 3) { c.stuck += dt; if (c.stuck > 1.5) { c.stuck = 0; c.rev = 1.1; } } else c.stuck = 0;
  drive(c, thr, st, false, dt, Math.max(desired + 2, 6));
}
export function carPairs() {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j], dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 36) continue;
      for (const oa of [1.2, -1.2]) for (const ob of [1.2, -1.2]) {
        const ax = a.x + Math.sin(a.h) * oa, az = a.z + Math.cos(a.h) * oa, bx = b.x + Math.sin(b.h) * ob, bz = b.z + Math.cos(b.h) * ob;
        let ex = bx - ax, ez = bz - az; const d = Math.hypot(ex, ez); if (d >= 2 || d < 1e-4) continue;
        ex /= d; ez /= d; const p = (2 - d) / 2; a.x -= ex * p; a.z -= ez * p; b.x += ex * p; b.z += ez * p;
        const rel = (Math.sin(a.h) * a.v - Math.sin(b.h) * b.v) * ex + (Math.cos(a.h) * a.v - Math.cos(b.h) * b.v) * ez;
        if (rel > 1) {
          a.v *= .6; b.v *= .6;
          if (rel > 5) {
            const mine = a === S.myCar || b === S.myCar, o = a === S.myCar ? b : a;
            damageCar(a, rel * 1.2, mine); damageCar(b, rel * 1.2, mine); sfx('crash', (a.x + b.x) / 2, (a.z + b.z) / 2);
            if (mine) { S.shake = .5; if (o.police) crime(1); }
          }
        }
      }
    }
  }
}
export function hitPeds(c) {
  if (Math.abs(c.v) < 3) return; const fx = Math.sin(c.h), fz = Math.cos(c.h);
  for (const p of peds.concat(agents)) {
    if (p.state === 'down') continue; const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 9) continue;
    if (Math.abs(dx * fx + dz * fz) < 2.5 && Math.abs(dx * fz - dz * fx) < 1.25) {
      p.hp = Math.abs(c.v) > 9 ? 0 : (p.hp || 40) - 30; knock(p, fx * c.v * .7, 3 + Math.abs(c.v) * .15, fz * c.v * .7, 9); sfx('hit', p.x, p.z);
      if (c === S.myCar) { crime(p.team === 'cop' ? 2 : 1); S.shake = .3; }
    }
  }
}
export function nearestCar() { let best = null, bd = 3.4; for (const c of cars) { if (c.dead) continue; const d = Math.hypot(c.x - S.pos.x, c.z - S.pos.z); if (d < bd) { bd = d; best = c; } } return best; }
export function enterCar(c) {
  if (c.driver && c.kind !== 'parked') {
    crime(c.police ? 2 : 1);
    const p = peds.find(p => p.state !== 'down' && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) > 40) || peds[0];
    p.state = 'free'; p.x = c.x + Math.cos(c.h) * 2.2; p.z = c.z - Math.sin(c.h) * 2.2; p.fh = Math.atan2(p.x - S.pos.x, p.z - S.pos.z); p.t = 6; p.g.rotation.set(0, 0, 0);
  }
  else if (c.police) crime(2);
  if (c.race) c.race = null;
  S.myCar = c; c.kind = 'player'; c.driver = true; c.ai = null; pl.g.visible = false; S.camDist = 8.5; S.aiming = false;
  sfx('door'); setHelp(); toast(stationName());
}
export function exitCar(force) {
  const c = S.myCar; S.myCar = null; c.kind = 'parked'; c.driver = false; pl.g.visible = true;
  for (const s of [1, -1]) { S.pos.set(c.x + Math.cos(c.h) * 2.1 * s, 0, c.z - Math.sin(c.h) * 2.1 * s); S.pos.y = ground(S.pos.x, S.pos.z, 9); if (!solid({ x: S.pos.x, y: S.pos.y + .5, z: S.pos.z }) || force) break; }
  S.vel.set(0, 0, 0); S.camDist = 5.4; sfx('door'); setHelp();
}

export function initCars() {
  for (let n = 0; n < 26; n++) for (let tries = 0; tries < 20; tries++) {
    const a = [Math.floor(R(0, 8)), Math.floor(R(0, 7))], b = pick(nbrs(a)), A = node(a), B = node(b), u = R(.3, .7);
    let fx = B.x - A.x, fz = B.z - A.z; const l = Math.hypot(fx, fz); fx /= l; fz /= l;
    const x = A.x + (B.x - A.x) * u - fz * LO, z = A.z + (B.z - A.z) * u + fx * LO;
    if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 10) || Math.hypot(x - S.pos.x, z - S.pos.z) < 12) continue;
    const c = makeCar(x, z, Math.atan2(fx, fz), 'traffic'); c.ai = { from: a, to: b, next: null, target: lanePt(a, b, true), phase: 'go', direct: false }; c.v = 8; break;
  }
  for (let n = 0; n < 26; n++) {
    const b = pick(blocks), side = Math.floor(R(0, 4)), u = R(-9, 9), o = HB + 1.05;
    const [x, z, h] = side === 0 ? [b.cx + u, b.cz - o, Math.PI / 2] : side === 1 ? [b.cx + u, b.cz + o, -Math.PI / 2] : side === 2 ? [b.cx - o, b.cz + u, 0] : [b.cx + o, b.cz + u, Math.PI];
    if (!cars.some(c => Math.hypot(c.x - x, c.z - z) < 6)) makeCar(x, z, h, 'parked');
  }
  makeCar(19.05, 92, Math.PI, 'parked');
}
// keep traffic topped up as cars get destroyed or stolen
export function trafficTop() {
  const live = cars.filter(c => c.kind === 'traffic' && !c.dead).length; if (live >= 24) return;
  const T0 = plPos();
  for (let tries = 0; tries < 10; tries++) {
    const a = [Math.floor(R(0, 8)), Math.floor(R(0, 7))], A = node(a); if (Math.hypot(A.x - T0.x, A.z - T0.z) < 90) continue;
    const b = pick(nbrs(a)), p = lanePt(a, b, false); if (cars.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 8)) continue;
    const c = makeCar(p.x, p.z, Math.atan2(nodeX(b[0]) - A.x, nodeZ(b[1]) - A.z), 'traffic'); c.ai = { from: a, to: b, next: null, target: lanePt(a, b, true), phase: 'go', direct: false }; return;
  }
  // tidy far-away wrecks and abandoned cars so the city does not fill up
  for (const c of cars) if ((c.dead || (c.kind === 'parked' && c.hp < 100)) && c !== S.myCar && Math.hypot(c.x - T0.x, c.z - T0.z) > 140 && !c.keep) { removeCar(c); break; }
}
