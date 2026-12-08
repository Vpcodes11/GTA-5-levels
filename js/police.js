// Wanted level, police cars, officers leaving their cars, roadblocks, and being busted or wasted.
import { R, pick } from './util.js';
import { S, plPos } from './state.js';
import { cars, makeCar, resetAI, removeCar, sirR, sirB, exitCar } from './cars.js';
import { agents, spawnAgent, clearAgents } from './combat.js';
import { nodeX, nodeZ, nbrs, lanePt } from './world.js';
import { renderStars, banner, money$, toast } from './hud.js';
import { failMission } from './missions.js';
import { sfx } from './audio.js';

export function crime(min) {
  if (!S.playing) return;
  if (S.crimeCD > 0 && S.wanted >= min) return;
  S.wanted = Math.min(5, Math.max(min, S.wanted + 1)); S.crimeCD = 1.5; S.escape = 0; renderStars();
}
export function clearWanted() {
  S.wanted = 0; S.escape = 0; S.bustT = 0; renderStars();
  for (const c of cars) if (c.police && c.driver && c.kind === 'police' && !c.dead) resetAI(c, false);
}
let spawnT = 0, blockT = 8;
export let copDist = 1e9;
const d2p = (o, T0) => Math.hypot(o.x - T0.x, o.z - T0.z);

export function policeTick(dt, t) {
  const T0 = plPos(), cops = cars.filter(c => c.police && !c.dead), officers = agents.filter(a => a.team === 'cop' && a.state !== 'down');
  copDist = 1e9;
  for (const c of cops) if (c.driver) copDist = Math.min(copDist, d2p(c, T0));
  for (const a of officers) copDist = Math.min(copDist, d2p(a, T0));
  if (S.wanted > 0) {
    if (copDist > 60) S.escape += dt; else S.escape = 0;
    if (S.escape > 7 + S.wanted * 2) { clearWanted(); toast('You lost the police'); return; }
    const driving = cops.filter(c => c.driver && c.kind === 'police');
    spawnT -= dt; if (driving.length < Math.min(S.wanted * 2, 6) && spawnT <= 0 && S.escape < 2) { spawnT = 2.5; spawnCop(); }
    // officers get out when the car is close and stopped
    for (const c of driving) {
      if (!c.unloaded && d2p(c, T0) < 16 && Math.abs(c.v) < 3 && (!S.myCar || Math.abs(S.myCar.v) < 4) && officers.length < 6) {
        c.unloaded = true; c.driver = false; c.kind = 'parked';
        for (const s of [1, -1]) spawnAgent('cop', c.x + Math.cos(c.h) * 2 * s, c.z - Math.sin(c.h) * 2 * s);
      }
    }
    if (S.wanted >= 3 && S.myCar) { blockT -= dt; if (blockT <= 0) { blockT = 22; roadblock(); } }
    // busted: an officer is beside you on foot, or a police car boxes in your stopped car
    const ps = S.myCar ? Math.abs(S.myCar.v) : Math.hypot(S.vel.x, S.vel.z);
    const close = S.myCar
      ? ps < 2 && cops.some(c => c !== S.myCar && d2p(c, T0) < 5.5) && (S.wanted < 3 || officers.some(a => d2p(a, T0) < 4))
      : (ps < 3 && officers.some(a => d2p(a, T0) < 1.7)) || (ps < 2 && cops.some(c => c.driver && d2p(c, T0) < 4.5 && Math.abs(c.v) < 4));
    if (close) S.bustT += dt; else S.bustT = Math.max(0, S.bustT - dt);
    if (S.bustT > 2.2 && !(S.dying > 0)) endRun('busted');
  } else {
    for (const c of cops) if (c !== S.myCar && (!c.driver || cops.length > 2) && d2p(c, T0) > 90) { removeCar(c); break; }
  }
  const on = S.wanted > 0 && Math.sin(t * 14) > 0;
  sirR.emissiveIntensity = S.wanted > 0 ? (on ? 2 : 0) : 0; sirB.emissiveIntensity = S.wanted > 0 ? (on ? 0 : 2) : 0;
  renderStars();
}
function spawnCop() {
  const T0 = plPos(), opts = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 7; j++) { const d = Math.hypot(nodeX(i) - T0.x, nodeZ(j) - T0.z); if (d > 100 && d < 170) opts.push([i, j]); }
  if (!opts.length) return;
  const a = pick(opts), b = pick(nbrs(a)), A = lanePt(a, b, false);
  if (cars.some(c => Math.hypot(c.x - A.x, c.z - A.z) < 6)) return;
  const c = makeCar(A.x, A.z, Math.atan2(nodeX(b[0]) - nodeX(a[0]), nodeZ(b[1]) - nodeZ(a[1])), 'police');
  c.ai = { from: a, to: b, next: null, target: lanePt(a, b, true), phase: 'go', direct: false }; c.v = 10;
}
function roadblock() {
  const c = S.myCar, fx = Math.sin(c.h), fz = Math.cos(c.h); let best = null, bd = 1e9;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 7; j++) {
    const dx = nodeX(i) - c.x, dz = nodeZ(j) - c.z, along = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
    if (along > 60 && along < 130 && lat < 8 && along < bd) { bd = along; best = [nodeX(i), nodeZ(j)]; }
  }
  if (!best) return;
  const alongX = Math.abs(fx) > Math.abs(fz), sx = alongX ? Math.sign(fx) : 0, sz = alongX ? 0 : Math.sign(fz);
  const bx = best[0] - sx * 9, bz = best[1] - sz * 9;
  for (const s of [-1, 1]) {
    const x = bx + (alongX ? 0 : s * 3), z = bz + (alongX ? s * 3 : 0);
    const k = makeCar(x, z, alongX ? 0 : Math.PI / 2, 'police'); k.driver = false; k.kind = 'parked'; k.unloaded = true;
    spawnAgent('cop', x - sx * 3, z - sz * 3);
  }
  toast('Roadblock ahead!');
}
export function endRun(kind, quiet) {
  if (S.myCar) exitCar(true);
  const busted = kind === 'busted', cost = busted ? 200 : 100;
  S.money = Math.max(0, S.money - cost); money$();
  if (busted) { S.ammo.pistol = Math.floor(S.ammo.pistol / 2); S.ammo.smg = Math.floor(S.ammo.smg / 2); }
  else S.armor = 0;
  if (!quiet) { banner(busted ? 'BUSTED' : 'WASTED', busted ? 'Bail cost $200 and half your ammo' : 'The hospital bill was $100', busted ? '#7fb2ff' : '#e2483b', 4); sfx('fail'); }
  failMission(busted ? 'You were arrested.' : 'You were killed.', 4300);
  clearWanted(); clearAgents('cop'); S.health = 100; S.vel.set(0, 0, 0); S.yaw = busted ? Math.PI : 0.4;
  if (busted) S.pos.set(44, .2, -116.6); else S.pos.set(15.6, .2, 0);
  S.face = S.yaw + Math.PI;
}
