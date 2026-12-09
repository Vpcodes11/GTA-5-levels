// Weapons, the player's attacks, and armed people on foot: police officers and Saltdogs gang members.
import { T, R, pick, clamp, wrap } from './util.js';
import { S, plPos } from './state.js';
import { camera, los, collideCircle, ground, scene, near } from './world.js';
import { person, animate, peds, knock, fallTick, panic, SKIN, upgrade } from './people.js';
import { cars, damageCar } from './cars.js';
import { crime } from './police.js';
import { sfx } from './audio.js';
import { tracer, muzzle, blood, sparks } from './fx.js';
import { makeHandheld } from './handheldModels.js';

export const WEAPONS = [
  { name: 'Fists' },
  { name: 'Pistol', dmg: 34, rate: .3, auto: false, spread: .008, key: 'pistol', snd: 'shot' },
  { name: 'SMG', dmg: 18, rate: .085, auto: true, spread: .026, key: 'smg', snd: 'smg' },
];
export const agents = [];
// look: the model slot to wear, when it differs from the team (Hale's off-duty cops fight on the gang's side)
export function spawnAgent(team, x, z, look = team) {
  const cop = look === 'cop';
  const p = person(cop ? 0x23406e : pick([0x2a7a7a, 0x1f5f5f, 0x2d6a8a]), cop ? 0x1a2238 : 0x34302a, pick(SKIN), 0x111111, false, cop ? 0x1a2a4a : 0xc0392b);
  p.gun.visible = true; upgrade(p, look);
  // the gang carries old revolvers; the police keep the service pistol
  if (!cop) { p.gun.clear(); p.gun.add(makeHandheld(false, 'revolver')); }
  // SWAT (cops at 4+ stars) carry the compact SMG
  else if (p.rig?.slot === 'swat') { p.gun.clear(); p.gun.add(makeHandheld(true)); }
  Object.assign(p, { team, x, z, y: ground(x, z, .5), hp: team === 'cop' ? 100 : 80, state: 'go', fireT: R(.8, 1.6), face: 0, life: 0, alert: false });
  p.g.position.set(x, p.y, z); agents.push(p); return p;
}
export function removeAgent(a) { scene.remove(a.g); const i = agents.indexOf(a); if (i >= 0) agents.splice(i, 1); }
export function clearAgents(team) { for (const a of agents.slice()) if (!team || a.team === team) removeAgent(a); }
export function damagePlayer(amt) {
  if (!S.playing || S.dying > 0) return;
  if (S.armor > 0) { const a = Math.min(S.armor, amt * .7); S.armor -= a; amt -= a; }
  S.stats.dmg += amt; S.health -= amt; S.hurt = .6; S.shake = Math.max(S.shake, .25);
}

function agentFire(a, T0, d) {
  const gx = a.x + Math.sin(a.face) * .6, gz = a.z + Math.cos(a.face) * .6, gy = a.y + 1.5;
  const moving = S.myCar ? Math.abs(S.myCar.v) > 8 : Math.hypot(S.vel.x, S.vel.z) > 5;
  const miss = Math.random() > clamp(.48 - d * .012 - (moving ? .18 : 0) - (S.myCar ? .1 : 0), .08, .6);
  const tx = T0.x + (miss ? R(-1.6, 1.6) : 0), ty = (S.myCar ? 1 : S.pos.y + 1.3) + (miss ? R(-.4, 1) : 0), tz = T0.z + (miss ? R(-1.6, 1.6) : 0);
  tracer(gx, gy, gz, tx, ty, tz); muzzle(gx, gy, gz); sfx('shot', a.x, a.z);
  if (!miss) { if (S.myCar) damageCar(S.myCar, 5, false); else { damagePlayer(a.team === 'cop' ? 8 : 7); blood(tx, ty, tz); } }
  panic(a.x, a.z, 25);
}
export function agentsTick(dt) {
  const T0 = plPos();
  for (const a of agents.slice()) {
    const d = Math.hypot(a.x - T0.x, a.z - T0.z);
    if (a.state === 'down') { fallTick(a, dt); if (a.t < 0 && d > 35) removeAgent(a); continue; }
    const hostile = a.team === 'cop' ? S.wanted > 0 : true;
    if (!hostile) { a.life += dt; if (a.life > 12 || d > 70) removeAgent(a); else animate(a, 0, false, dt); continue; }
    if (a.team === 'cop' && d > 95) { removeAgent(a); continue; }
    if (a.team === 'gang' && !a.alert) { if (d < 30) a.alert = true; else { animate(a, 0, false, dt); continue; } }
    const range = a.team === 'gang' ? 15 : (S.wanted >= 2 ? 12 : 1.2);
    const see = d < 45 && los(a.x, a.y + 1.5, a.z, T0.x, 1.4, T0.z);
    let spd = 0;
    if (d > range || !see) {
      spd = a.team === 'cop' ? 4.8 : 3.6; const dx = (T0.x - a.x) / d, dz = (T0.z - a.z) / d;
      a.x += dx * spd * dt; a.z += dz * spd * dt; collideCircle(a, .38);
    }
    a.face += wrap(Math.atan2(T0.x - a.x, T0.z - a.z) - a.face) * Math.min(1, dt * 8);
    a.y = ground(a.x, a.z, a.y + .3);
    const shoots = (a.team === 'gang' || S.wanted >= 2) && d < range + 8 && see;
    if (shoots) { a.fireT -= dt; if (a.fireT <= 0) { a.fireT = a.team === 'gang' ? R(1.3, 2.3) : R(.8, 1.4); agentFire(a, T0, d); } }
    a.g.position.set(a.x, a.y, a.z); a.g.rotation.y = a.face; animate(a, spd, false, dt, shoots && spd === 0);
  }
}

// ---------- the player's attacks ----------
const ray = new T.Vector3(), org = new T.Vector3();
function raySphere(o, d, cx, cy, cz, r) {
  const lx = cx - o.x, ly = cy - o.y, lz = cz - o.z, t = lx * d.x + ly * d.y + lz * d.z; if (t < 0) return -1;
  const px = lx - d.x * t, py = ly - d.y * t, pz = lz - d.z * t; return px * px + py * py + pz * pz < r * r ? t : -1;
}
function hitPerson(p, dmg, dx, dz, hx, hy, hz) {
  p.hp = (p.hp ?? 30) - dmg; blood(hx, hy, hz); sfx('hit', p.x, p.z);
  if (p.hp <= 0) knock(p, dx * 3, 2, dz * 3, 12);
  if (p.team === 'cop') crime(2); else if (p.team === 'gang') p.alert = true; else if (p.hp <= 0) crime(1);
}
export function playerAttack(dt, trigger, held) {
  S.fireCD -= dt; S.punchT = Math.max(0, S.punchT - dt);
  const w = WEAPONS[S.weapon];
  if (S.weapon === 0) {
    if (!trigger || S.punchT > 0) return;
    S.punchT = .35; S.face = S.yaw + Math.PI; sfx('punch');
    const fx = Math.sin(S.face), fz = Math.cos(S.face);
    for (const p of peds.concat(agents)) {
      if (p.state === 'down') continue; const dx = p.x - S.pos.x, dz = p.z - S.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.8 && (dx * fx + dz * fz) / d > .4) {
        p.hp = (p.hp ?? 30) - 20; if (p.hp <= 0 || !p.team) knock(p, fx * 3, 2.5, fz * 3, p.hp <= 0 ? 12 : 4);
        if (p.team === 'cop') crime(2); else if (p.team === 'gang') p.alert = true;
        else if (cars.some(c => c.police && !c.dead && Math.hypot(c.x - S.pos.x, c.z - S.pos.z) < 35)) crime(1);
        panic(S.pos.x, S.pos.z, 15); break;
      }
    }
    return;
  }
  if (!(w.auto ? held : trigger) || S.fireCD > 0) return;
  if (S.ammo[w.key] <= 0) { if (trigger) sfx('click'); S.fireCD = .3; return; }
  S.ammo[w.key]--; S.stats.shots++; S.fireCD = w.rate; S.face = S.yaw + Math.PI;
  camera.getWorldDirection(ray); ray.x += R(-1, 1) * w.spread; ray.y += R(-1, 1) * w.spread; ray.z += R(-1, 1) * w.spread; ray.normalize();
  org.copy(camera.position);
  // light aim assist: snap to the nearest person close to the crosshair (more on touch screens)
  { const lim = matchMedia('(pointer:coarse)').matches ? .22 : .1; let bestA = lim, bx = 0, by = 0, bz = 0;
    for (const p of agents.concat(peds)) {
      if (p.state === 'down') continue; const dx = p.x - org.x, dy = (p.y ?? .18) + 1.3 - org.y, dz = p.z - org.z, d = Math.hypot(dx, dy, dz);
      if (d > 60 || d < 2) continue; const a = Math.acos(clamp((dx * ray.x + dy * ray.y + dz * ray.z) / d, -1, 1)) * (p.team ? 1 : 1.6);
      if (a < bestA && los(org.x, org.y, org.z, p.x, (p.y ?? .18) + 1.3, p.z)) { bestA = a; bx = dx / d; by = dy / d; bz = dz / d; }
    }
    if (bestA < lim) ray.set(bx, by, bz); }
  const minT = Math.hypot(org.x - S.pos.x, org.z - S.pos.z) + .4;
  let best = 90, hit = null;
  if (ray.y < 0) best = Math.min(best, -org.y / ray.y);
  for (const p of peds.concat(agents)) { if (p.state === 'down') continue; for (const hy of [.7, 1.5]) { const t = raySphere(org, ray, p.x, (p.y ?? .18) + hy, p.z, .42); if (t > minT && t < best) { best = t; hit = p; } } }
  for (const c of cars) { if (c === S.myCar) continue; for (const o of [1.2, -1.2]) { const t = raySphere(org, ray, c.x + Math.sin(c.h) * o, .8, c.z + Math.cos(c.h) * o, 1.05); if (t > minT && t < best) { best = t; hit = c; } } }
  for (let t = minT; t < best; t += .7) {
    const px = org.x + ray.x * t, py = org.y + ray.y * t, pz = org.z + ray.z * t; let blocked = false;
    for (const b of near(px, pz)) if (b.big && py < b.top && px > b.x0 && px < b.x1 && pz > b.z0 && pz < b.z1) { blocked = true; break; }
    if (blocked) { best = t; hit = null; break; }
  }
  const hx = org.x + ray.x * best, hy = org.y + ray.y * best, hz = org.z + ray.z * best;
  const fx = Math.sin(S.face), fz = Math.cos(S.face), gx = S.pos.x + fx * .7 + fz * .35, gz = S.pos.z + fz * .7 - fx * .35, gy = S.pos.y + 1.55;
  tracer(gx, gy, gz, hx, hy, hz); muzzle(gx, gy, gz); sfx(w.snd); S.shake = Math.max(S.shake, .06);
  if (hit) S.stats.hits++;
  if (hit && hit.legs) hitPerson(hit, w.dmg, ray.x, ray.z, hx, hy, hz);
  else if (hit) { damageCar(hit, w.dmg * .35, true); sparks(hx, hy, hz); if (hit.police) crime(2); }
  else sparks(hx, hy, hz);
  panic(S.pos.x, S.pos.z, 35);
  if (S.wanted === 0 && (cars.some(c => c.police && !c.dead && Math.hypot(c.x - S.pos.x, c.z - S.pos.z) < 45) || agents.some(a => a.team === 'cop' && Math.hypot(a.x - S.pos.x, a.z - S.pos.z) < 45))) crime(1);
}
