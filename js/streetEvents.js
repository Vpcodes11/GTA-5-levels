// Little events on the finished streets (Downtown, Midtown, the beach row), near the player but out of a mission:
// - a bag snatch: a passer-by grabs someone's bag and runs off along the pavement; knock the thief down
//   (fists or bumper) within 40 s and the owner pays a reward;
// - a fender-bender at a red light: the car behind taps the one in front, both put their hazards on, the two
//   drivers get out and argue in the road for a while, then drive on.
// One event at a time, every 1.5 to 3 minutes. Nothing happens during missions, activities or chases.
import { R } from './util.js';
import { S, plPos } from './state.js';
import { peds, startFlee, startChat, gawk, pathS, pedPos } from './people.js';
import { cars } from './cars.js';
import { detailed } from './streets.js';
import { toast, say, money$ } from './hud.js';
import { sfx } from './audio.js';
import { missionActive } from './missions.js';
import { cineOn } from './cutscene.js';

export const EV = { next: 60, now: null, log: [] };
const quiet = () => S.playing && !missionActive() && !cineOn() && !S.activity && S.wanted === 0 && !S.freeze;

function bagSnatch() {
  const P = plPos(), near = peds.filter(p => p.state === 'walk' && p.rig !== undefined && detailed(p.x, p.z) && Math.hypot(p.x - P.x, p.z - P.z) > 18 && Math.hypot(p.x - P.x, p.z - P.z) < 60);
  const victim = near[0]; if (!victim) return null;
  const thief = near.find(p => p !== victim && p.b === victim.b) || near.find(p => p !== victim); if (!thief) return null;
  thief.ox = victim.ox; thief.oz = victim.oz; thief.b = victim.b; thief.s = victim.s - .8;
  startFlee(thief, victim.x, victim.z); thief.calm = 40; thief.thief = true; thief.dir = victim.dir || 1;
  startFlee(victim, thief.x, thief.z); victim.calm = 3; victim.dir = -thief.dir;
  sfx('hit', victim.x, victim.z); gawk(victim.x, victim.z, 22);
  say('Passer-by', 'Hey! My bag! Stop, thief!', 4); toast('A bag snatch: knock the thief down');
  return { kind: 'snatch', thief, victim, t: 40 };
}
function fenderBender() {
  const P = plPos();
  const front = cars.find(c => c.kind === 'traffic' && c.held && c.v < .5 && !c.keep && !c.route && detailed(c.x, c.z) && Math.hypot(c.x - P.x, c.z - P.z) < 70 && Math.hypot(c.x - P.x, c.z - P.z) > 12);
  if (!front) return null;
  const fx = Math.sin(front.h), fz = Math.cos(front.h);
  const back = cars.find(c => c !== front && c.kind === 'traffic' && !c.keep && !c.route && Math.abs((c.x - front.x) * fz - (c.z - front.z) * fx) < 1.5 && (front.x - c.x) * fx + (front.z - c.z) * fz > 3 && (front.x - c.x) * fx + (front.z - c.z) * fz < 14);
  if (!back) return null;
  // the bump
  back.x = front.x - fx * 4.7; back.z = front.z - fz * 4.7; back.v = 0; front.yv = .15; front.pitch = .03;
  sfx('crash', front.x, front.z, .6); for (const c of [front, back]) c.dp = 30; gawk(front.x, front.z, 25);
  // the two drivers: two pedestrians take their places beside the cars and argue
  const free = peds.filter(p => p.state === 'walk' && Math.hypot(p.x - P.x, p.z - P.z) > 45).slice(0, 2);
  if (free.length === 2) {
    const sx = fz, sz = -fx; // the driver's side
    // stand them in the road by the driver's doors: their walking loop is the nearest block's, with an offset out to the car
    [[front, free[0]], [back, free[1]]].forEach(([c, p], i) => {
      const x = c.x + sx * 1.6 + fx * (i ? 1.8 : -1.8), z = c.z + sz * 1.6 + fz * (i ? 1.8 : -1.8), b = nearestBlock(x, z);
      p.b = b; p.s = pathS(x - b.cx, z - b.cz); const [lx, lz] = pedPos(p.s); p.ox = x - b.cx - lx; p.oz = z - b.cz - lz; p.x = x; p.z = z; });
    startChat(free[0], free[1]); for (const p of free) { p.idle.t = 28; p.arguing = true; }
  }
  return { kind: 'bender', cars: [front, back], drivers: free, t: 30 };
}
function nearestBlock(x, z) { let best = null, d = 1e9; for (const p of peds) { const b = p.b; const e = Math.hypot(b.cx - x, b.cz - z); if (e < d) { d = e; best = b; } } return best; }
export function streetEventsTick(dt) {
  const e = EV.now;
  if (e) {
    e.t -= dt;
    if (e.kind === 'snatch') {
      if (e.thief.state === 'down') {
        const r = 150 + Math.round(R(0, 4)) * 25; S.money += r; money$(); sfx('cash'); toast('You stopped the thief. The owner thanks you: +$' + r);
        e.thief.thief = false; EV.log.push('snatch-stopped'); EV.now = null; EV.next = R(90, 180); return;
      }
      if (e.t <= 0 || Math.hypot(e.thief.x - plPos().x, e.thief.z - plPos().z) > 140) { e.thief.thief = false; EV.log.push('snatch-escaped'); EV.now = null; EV.next = R(90, 180); }
      return;
    }
    if (e.kind === 'bender' && e.t <= 0) { for (const c of e.cars) c.dp = Math.min(c.dp || 0, .1); for (const p of e.drivers) p.arguing = false; EV.log.push('bender'); EV.now = null; EV.next = R(90, 180); }
    return;
  }
  if ((EV.next -= dt) > 0 || !quiet()) return;
  EV.next = 20; // try again soon if nothing fits right now
  const ev = Math.random() < .5 ? bagSnatch() || fenderBender() : fenderBender() || bagSnatch();
  if (ev) { EV.now = ev; EV.log.push(ev.kind); }
}
