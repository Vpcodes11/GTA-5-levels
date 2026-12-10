// Deliveries: when a van double-parks on the finished streets (cars.js, doubleParkTick), a courier comes round to
// the back on the kerb side, carries a parcel to the nearest shop door, goes back for a second one, then climbs
// back in and the van moves off. The courier is borrowed from the pedestrians out of view and handed back after.
import { S, plPos } from './state.js';
import { peds, startErrand } from './people.js';
import { cars } from './cars.js';
import { shopfronts } from './world.js';
import { detailed } from './streets.js';
import { sfx } from './audio.js';

export const DV = { now: null, log: [] };
const served = new WeakSet();

function start(c) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx;                       // forward, and the right (kerb) side
  const back = { x: c.x + rx * 1.25 - fx * 2.9, z: c.z + rz * 1.25 - fz * 2.9 };            // the kerb-side rear corner
  // the nearest shop door on the kerb side, within 26 m
  let door = null, best = 26;
  for (const f of shopfronts) {
    const side = (f.x - c.x) * rx + (f.z - c.z) * rz; if (side < 3) continue;
    const d = Math.hypot(f.x - c.x, f.z - c.z); if (d < best) { best = d; door = { x: f.x + f.nx * .9, z: f.z + f.nz * .9 }; }
  }
  if (!door) return null;
  const P = plPos(), p = peds.find(p => p.state === 'walk' && p.rig && Math.hypot(p.x - P.x, p.z - P.z) > 45);
  if (!p) return null;
  p.x = back.x; p.z = back.z; p.ox = p.oz = 0;
  // two parcels: from the van to the door and back again
  const wps = [{ ...back, wait: .8, carry: true }, { ...door, wait: 1.4, carry: false }, { ...back, wait: .8, carry: true }, { ...door, wait: 1.4, carry: false }, { ...back, wait: .3 }];
  startErrand(p, wps, 'board');
  c.dp = Math.max(c.dp, 60); sfx('door', c.x, c.z);
  return { c, p, t: 0 };
}
export function deliveriesTick(dt) {
  const e = DV.now;
  if (e) {
    e.t += dt;
    if (e.p.state !== 'errand' || e.c.dead || !e.c.driver || e.t > 75) {         // done (or something went wrong): drive on
      e.c.dp = Math.min(e.c.dp, .9); DV.log.push(e.p.state === 'errand' ? 'cut-short' : 'delivered'); DV.now = null;
      if (e.p.state === 'errand') { e.p.errand.wps.length = 0; }
    }
    return;
  }
  const P = plPos();
  for (const c of cars) {
    if (!(c.dp > 0) || served.has(c) || Math.abs(c.v) > .4 || c === S.myCar || !/van|pickup/.test(c.style || '') || !detailed(c.x, c.z)) continue;
    if (Math.hypot(c.x - P.x, c.z - P.z) > 120) continue;
    served.add(c); const n = start(c); if (n) { DV.now = n; DV.log.push('start'); } return;
  }
}
