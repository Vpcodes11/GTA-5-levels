// Taxi hails: now and then someone on the pavement steps to the kerb and puts an arm up as a taxi comes along the
// near lane; the taxi pulls over beside them with its hazards on, they walk round to the kerb-side door and get in,
// and it drives off. One at a time, every 40-80 s, on the finished streets near the player, outside missions.
// The pick uses its own counter, not Math.random, so the game's random sequence is untouched.
import { S, plPos } from './state.js';
import { peds, pedPos, startHail, boardAt } from './people.js';
import { cars } from './cars.js';
import { detailed } from './streets.js';
import { HB, P, LO } from './world.js';
import { sfx } from './audio.js';
import { missionActive } from './missions.js';
import { cineOn } from './cutscene.js';

const PH = 14.4, ROAD = (P - 2 * HB) / 2;        // the walking line is PH from the block centre; roads are 2 * ROAD wide
export const TX = { next: 30, now: null, log: [] };
let tick = 0;
const quiet = () => S.playing && !missionActive() && !cineOn() && !S.activity && !(S.wanted > 0) && !S.freeze && !S.inside;

// a walker on a straight stretch of pavement, and a taxi coming along the lane next to it
function find() {
  const Pp = plPos();
  for (const p of peds) {
    if (p.state !== 'walk' || !p.b || !detailed(p.x, p.z)) continue;
    const dP = Math.hypot(p.x - Pp.x, p.z - Pp.z); if (dP < 18 || dP > 90) continue;
    const [lx, lz] = pedPos(p.s), onZ = Math.abs(Math.abs(lz) - PH) < .01, u = onZ ? lx : lz; if (Math.abs(u) > PH - 6) continue;   // not near a corner
    const nx = onZ ? 0 : Math.sign(lx), nz = onZ ? Math.sign(lz) : 0, fx = -nz, fz = nx;             // outward from the block; the near lane runs along f
    const off = HB + ROAD - LO - PH, lane = { x: p.x + nx * off, z: p.z + nz * off };   // the near lane's centre line, level with them
    for (const c of cars) {
      if (c.style !== 'taxi' || c.kind !== 'traffic' || !c.driver || c.dead || c.keep || c.dp > 0 || c === S.myCar || !c.ai || c.ai.phase !== 'go') continue;
      const hx = Math.sin(c.h), hz = Math.cos(c.h); if (hx * fx + hz * fz < .95) continue;
      const ahead = (p.x - c.x) * fx + (p.z - c.z) * fz, lat = Math.abs((c.x - lane.x) * nx + (c.z - lane.z) * nz);
      if (ahead > 26 && ahead < 95 && lat < 1.8) return { p, c, n: [nx, nz], f: [fx, fz] };
    }
  }
  return null;
}
export function taxiHailTick(dt) {
  const e = TX.now;
  if (e) {
    e.t -= dt; const { p, c } = e;
    const gone = c.dead || !c.driver || c === S.myCar || p.state === 'down' || p.state === 'flee';
    if (e.phase === 'hail') {
      const ahead = (p.x - c.x) * e.f[0] + (p.z - c.z) * e.f[1];
      if (gone || e.t <= 0 || ahead < -4) return end(e, 'missed');
      if (ahead < 9) { c.dp = 12; e.phase = 'stop'; }                          // pull over: brake to a stop with the hazards on
    } else if (e.phase === 'stop') {
      if (gone || e.t <= -15) return end(e, 'missed');
      // stopped: walk to the rear door on the kerb side (towards the block) and get in
      if (Math.abs(c.v) < .4) { boardAt(p, c.x - e.n[0] * 1.15 - Math.sin(c.h) * .5, c.z - e.n[1] * 1.15 - Math.cos(c.h) * .5); e.phase = 'board'; sfx('door', c.x, c.z); }
    } else if (e.phase === 'board') {
      if (p.state !== 'board') { c.dp = Math.min(c.dp, .9); TX.log.push('picked-up'); TX.now = null; TX.next = 40 + (tick++ * 37) % 40; return; }
      if (gone || e.t <= -30) return end(e, 'missed');
      c.dp = Math.max(c.dp, 1);                                                   // the taxi waits until they are in
    }
    return;
  }
  if ((TX.next -= dt) > 0 || !quiet()) return;
  TX.next = 6;                                                                  // nothing lined up: look again soon
  const m = find(); if (!m) return;
  const { p, c, n } = m; startHail(p, 30); p.hailTo = [n[0] * 1.3, n[1] * 1.3, Math.atan2(-m.f[0], -m.f[1])];
  TX.now = { ...m, phase: 'hail', t: 25 }; TX.log.push('hail');
}
function end(e, why) { if (e.p.idle?.kind === 'hail') e.p.idle.t = 0; if (e.c.dp > 0) e.c.dp = Math.min(e.c.dp, .5); TX.log.push(why); TX.now = null; TX.next = 40 + (tick++ * 37) % 40; }
