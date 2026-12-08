// Story missions and their cutscenes, the people who give them, the gun shop, the respray garage, the safehouse and hidden cash.
import { T, $, mc_, std, pick } from './util.js';
import { S, plPos } from './state.js';
import { scene, nodeX, nodeZ, LO, ground } from './world.js';
import { pl, person, upgrade, animate } from './people.js';
import { pedModels } from './characters.js';
import { playCine, cineOn, talkShots } from './cutscene.js';
import { cars, makeCar, enterCar, exitCar, removeCar, resetAI, CARC, repaintCar } from './cars.js';
import { spawnAgent, clearAgents } from './combat.js';
import { crime, clearWanted } from './police.js';
import { say, banner, toast, setObjective, money$, renderStars, fade } from './hud.js';
import { sfx } from './audio.js';
import { save } from './save.js';

export function markerMesh(color, r = 1.6, h = 2.4) {
  const g = new T.Group();
  const cyl = new T.Mesh(new T.CylinderGeometry(r, r, h, 24, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: .35, side: T.DoubleSide, depthWrite: false }));
  cyl.position.y = h / 2;
  const ar = new T.Mesh(new T.ConeGeometry(.5, 1, 4), new T.MeshBasicMaterial({ color })); ar.rotation.x = Math.PI; ar.position.y = h + 1.2;
  g.add(cyl, ar); g.userData = { ar, h }; g.visible = false; scene.add(g); return g;
}
const near = (o, p, r) => Math.hypot(o.x - p.x, o.z - p.z) < r;
const alive = list => list.filter(a => a.state !== 'down' && a.hp > 0).length;

// ---------- the cast: mission givers at their markers, and people in cutscenes ----------
// Each named character uses its own model slot if one is loaded (rico, dee, cop), else a pedestrian model, else the box body.
const LOOKS = { Rico: [0xc8312b, 0x2b2b33, 0xb97c55, 0x111111, 0], Dee: [0x2b2b33, 0x1f2a44, 0x8d5a3b, 0x6b4a2b, 0x111111], 'Officer Hale': [0x23406e, 0x1a2238, 0xf1c8a4, 0x888888, 0x1a2a4a] };
const SLOT = { Rico: 'rico', Dee: 'dee', 'Officer Hale': 'cop' };
const actors = [];
function actor(who, x, z) {
  const L = LOOKS[who], p = person(L[0], L[1], L[2], L[3], true, L[4]), pm = pedModels();
  if (!upgrade(p, SLOT[who]) && pm.length) upgrade(p, pm[who.length % pm.length]);
  Object.assign(p, { who, x, z, y: ground(x, z, .5) }); p.g.position.set(x, p.y, z); actors.push(p); return p;
}
function dropActor(p) { if (!p) return; scene.remove(p.g); const i = actors.indexOf(p); if (i >= 0) actors.splice(i, 1); }
const faceTo = (p, x, z) => { p.g.rotation.y = Math.atan2(x - p.x, z - p.z); };
// The giver stands beside the marker, on the sidewalk rather than in the road.
function giverSpot(s) {
  const dx = Math.abs(s.x - nodeX(Math.round(s.x / 44 + 3.5))), dz = Math.abs(s.z - nodeZ(Math.round(s.z / 44 + 3.5)));
  return dx < dz ? { x: s.x, z: s.z + 2.2 } : { x: s.x + 2.2, z: s.z };
}
let giver = null;
// A mission car of a given body style, standing still with nobody driving it yet.
function carOf(style, x, z, h, color) {
  for (let i = 0; ; i++) { const c = makeCar(x, z, h, 'traffic', color, style === 'sport'); if (c.style === style || i > 40) { c.keep = true; c.ai = null; return c; } removeCar(c); }
}

// ---------- places ----------
export const PLACES = {
  gun: { x: 44, z: -28.6, name: 'Bullseye Arms', col: 0x4aa3ff, css: '#4aa3ff', icon: 'G' },
  spray: { x: 66, z: 0, name: 'Fresh Coat respray', col: 0x5ad17a, css: '#5ad17a', icon: 'R' },
  safe: { x: -50, z: 103.4, name: 'Safehouse', col: 0xffffff, css: '#ffffff', icon: 'H' },
};
const CASH = [[-88, 0], [88, -88], [120, 150], [-190, 140], [0, -154], [154, 60], [-154, -100], [40, 135]];
let cashMeshes = [];
const latch = { gun: false, spray: false, safe: false };

// ---------- missions ----------
const GARAGE = { x: 110 + LO, z: -44 }, BANK = { x: -22 + LO, z: 0 }, HIDEOUT = { x: -110 + LO, z: 44 }, GANG = { x: -132, z: -40 };
const RACE_CPS = [[1, 6], [1, 2], [4, 2], [4, 0], [7, 0], [7, 4], [6, 4], [6, 6]].map(n => ({ x: nodeX(n[0]), z: nodeZ(n[1]) })).concat([{ x: 70, z: 110 }]);
let objText = '', objTarget = null, cur = null;
const obj = (text, target) => { objText = text; objTarget = target || null; };
const ORD = ['', '1st', '2nd', '3rd', '4th'];
// Act 2 places and routes
const HIDE_FOOT = { x: -103.4, z: 52 }, OFFICE = { x: 116.6, z: -48 }, BEACH = { x: 148, z: 127 };
const path = list => list.map(n => ({ x: nodeX(n[0]), z: nodeZ(n[1]) }));
const TAIL = path([[1, 6], [3, 6], [3, 4], [5, 4], [5, 6]]).concat([{ x: 140, z: 110 }]);
const VAN_LOOP = path([[2, 4], [2, 2], [5, 2], [5, 4]]), FLEE = path([[4, 6], [4, 3], [7, 3], [7, 6]]);
const GUARDS = [[116.6, -40], [116.6, -56], [124, -59.4], [134, -59.4], [116.6, -30], [103.4, -50]];
const CREW = [[138, 122], [146, 128], [154, 122], [142, 134], [152, 132], [160, 127]];
let ledger, bag;

export const MISSIONS = [
  {
    name: 'The Setup', start: { x: -22, z: 119.5 }, giver: 'Rico', reward: 2500,
    intro: [['Rico', 'So you’re the new face in Sunreach Bay. Good. New faces are useful.'], ['Rico', 'A buyer in Ironworks wants a car. Any car. Bring it to his garage and try not to scratch it.']],
    begin(m) { m.step = 0; },
    tick(m) {
      if (m.step === 0) { obj('Get a car. Press E next to one.'); if (S.myCar) m.step = 1; }
      if (m.step === 1) {
        if (!S.myCar) return obj('Get back in a car.');
        obj('Drive the car to the garage in Ironworks.', GARAGE);
        if (near(S.myCar, GARAGE, 5)) { m.step = 2; S.wanted = Math.max(S.wanted, 2); S.escape = 0; renderStars(); say('Rico', 'It’s a setup! The cops were waiting. Lose them, now!'); }
      }
      if (m.step === 2) { obj('Lose the police. Stay out of sight until the stars go away.'); if (S.wanted === 0) pass(m); }
    },
  },
  {
    name: 'Getaway Driver', start: { x: -28.6, z: 8 }, giver: 'Rico', reward: 5000,
    intro: [['Rico', 'You walked away from the garage. Not many do.'], ['Rico', 'Dee is hitting the First Coastal Bank downtown. She needs a driver. Be outside with the engine running.']],
    begin(m) { m.step = 0; },
    tick(m, dt) {
      if (m.step === 0) {
        if (!S.myCar) return obj('Get a car.');
        obj('Drive to the bank downtown and stop outside.', BANK);
        if (near(S.myCar, BANK, 5) && Math.abs(S.myCar.v) < 4) { m.step = 1; m.wait = 8; say('Dee', 'Keep it running. I’ll be quick.', 4); }
      } else if (m.step === 1) {
        if (!S.myCar || !near(S.myCar, BANK, 8)) return obj('Get back to the bank.', BANK);
        m.wait -= dt; obj('Wait for Dee: ' + Math.max(0, Math.ceil(m.wait)) + 's', BANK);
        if (m.wait <= 0) { m.step = 2; m.car = S.myCar; m.car.keep = true; S.wanted = Math.max(S.wanted, 3); S.escape = 0; renderStars(); sfx('door'); say('Dee', 'Drive! Lose the cops, then get us to the hideout in Old Mission.'); }
      } else if (m.step === 2) {
        if (m.car.dead) return fail('Dee didn’t make it.');
        if (S.myCar !== m.car) return obj('Get back in the car. Dee is waiting.', { x: m.car.x, z: m.car.z });
        if (S.wanted > 0) obj('Lose the police.');
        else { obj('Take Dee to the hideout in Old Mission.', HIDEOUT); if (near(S.myCar, HIDEOUT, 5)) { m.car.keep = false; pass(m); } }
      }
    },
  },
  {
    name: 'Saltdogs', start: { x: -103.4, z: 44 }, giver: 'Rico', reward: 4000,
    intro: [['Rico', 'The Saltdogs are squeezing my people here in Old Mission.'], ['Rico', 'Take this pistol and run them out.']],
    begin(m) {
      S.owned[1] = true; S.ammo.pistol += 48; S.weapon = 1;
      say('Rico', 'Hold right mouse to aim, click to shoot.', 6);
      m.gang = [[-117, -50], [-117, -38], [-125, -29.5], [-139, -29.5], [-148, -40]].map(([x, z]) => spawnAgent('gang', x, z));
    },
    tick(m) { const left = m.gang.filter(a => a.state !== 'down' && a.hp > 0).length; obj('Take out the Saltdogs in Old Mission: ' + left + ' left.', left ? GANG : null); if (!left) pass(m); },
    cleanup(m, failed) { if (failed) clearAgents('gang'); },
  },
  {
    name: 'Harbor Run', start: { x: 66, z: 119.5 }, giver: 'Rico', reward: 6000,
    intro: [['Rico', 'Some rich kid says he owns these streets.'], ['Rico', 'Win his race and prove him wrong. Your car is on the line.']],
    begin(m) {
      for (const c of cars.slice()) if (c !== S.myCar && Math.abs(c.z - 110) < 9 && c.x > 70 && c.x < 102) removeCar(c);
      const grid = [[82, 107.1], [82, 112.9], [90, 107.1], [90, 112.9]];
      const mine = makeCar(grid[0][0], grid[0][1], -Math.PI / 2, 'parked', 0xff7a35, true); mine.keep = true;
      m.racers = [1, 2, 3].map((k, i) => { const c = makeCar(grid[k][0], grid[k][1], -Math.PI / 2, 'traffic', [0x2f6db3, 0xe6b422, 0x1d1f24][i], true); c.race = { cps: RACE_CPS, i: 0, skill: [1, .95, .9][i] }; c.keep = true; return c; });
      enterCar(mine); m.car = mine; m.step = 0; m.count = 3.6; S.freeze = true; m.cp = 0;
    },
    tick(m, dt) {
      if (m.step === 0) {
        m.count -= dt; const n = Math.ceil(m.count - .6);
        if (n !== m.last) { m.last = n; if (n > 0) { banner(String(n), '', '#fff4e6', .8); sfx('beep'); } else { banner('GO!', '', '#ffd23f', .8); sfx('go'); } }
        if (m.count <= .6) { S.freeze = false; m.step = 1; } return obj('Get ready…');
      }
      const cp = RACE_CPS[m.cp];
      if (S.myCar !== m.car) { if (m.car.dead) return fail('Your car was wrecked.'); return obj('Get back in your car!', { x: m.car.x, z: m.car.z }); }
      if (near(S.myCar, cp, 10)) {
        m.cp++; sfx('beep');
        if (m.cp >= RACE_CPS.length) { const place = 1 + m.racers.filter(r => r.race && r.race.i >= RACE_CPS.length).length; if (place === 1) pass(m); else fail('You finished ' + ORD[place] + '.'); return; }
      }
      const prog = (i, x, z) => { const c = RACE_CPS[Math.min(i, RACE_CPS.length - 1)]; return i * 1000 - Math.hypot(c.x - x, c.z - z); };
      const me = prog(m.cp, S.myCar.x, S.myCar.z), place = 1 + m.racers.filter(r => r.race && !r.dead && prog(r.race.i, r.x, r.z) > me).length;
      obj('Race: ' + ORD[place] + ' of 4 · checkpoint ' + (m.cp + 1) + '/' + RACE_CPS.length, RACE_CPS[m.cp]);
    },
    cleanup(m) { for (const r of m.racers || []) { r.race = null; r.keep = false; if (!r.dead) resetAI(r, false); } if (m.car) m.car.keep = false; S.freeze = false; },
  },
  // ---------- Act 2: Rico has been selling the crew to the police ----------
  {
    name: 'Loose Ends', start: { x: -103.4, z: 60 }, giver: 'Dee', reward: 3500,
    intro: [['Dee', 'The garage was a setup. At the bank the cops showed up in under a minute.'], ['Dee', 'Somebody is feeding them our moves. I think it’s Rico.'],
      ['Dee', 'I put a bug in his car, but it only reaches a block or so. Get a car and tail him. Close, but not so close he sees you.']],
    begin(m) { m.rc = carOf('sedan', -110, 84, 0, 0x7b2d8a); m.rc.hp = 400; m.step = 0; m.wait = 45; m.close = 0; m.far = 0; m.hp = m.rc.hp; },
    tick(m, dt) {
      const c = m.rc, P = plPos(), d = Math.hypot(c.x - P.x, c.z - P.z);
      if (c.dead || (c.hp < m.hp - .5 && (d < 8 || S.firing))) return fail('Rico saw you coming. Now he knows.');
      m.hp = c.hp;
      if (m.step === 0) {
        obj('Get a car. Rico is about to leave.', { x: c.x, z: c.z, noMk: true }); m.wait -= dt;
        if (S.myCar || m.wait < 0) { m.step = 1; c.race = { cps: TAIL, i: 0, skill: .62 }; say('Dee', 'He’s moving. Stay with him.', 4); }
        return;
      }
      if (m.step === 1) {
        if (c.race.i >= TAIL.length && Math.abs(c.v) < 1) { m.step = 2; return meetScene(m); }
        m.close = d < 10 && Math.abs(c.v) > 3 ? m.close + dt : Math.max(0, m.close - dt * .5); m.far = d > 80 ? m.far + dt : 0;
        if (m.close > 3) return fail('Rico spotted you.');
        if (m.far > 8) return fail('You lost Rico.');
        obj(d < 14 ? 'Too close! Drop back or he’ll spot you.' : d > 60 ? 'You’re losing him! Catch up.' : 'Tail Rico. Keep your distance.', { x: c.x, z: c.z, noMk: true });
      }
    },
    cleanup(m) { for (const p of m.cast || []) dropActor(p); if (m.cop) removeCar(m.cop); if (m.rc) { m.rc.keep = false; m.rc.race = null; if (!m.rc.dead) resetAI(m.rc, false); } },
  },
  {
    name: 'Paper Trail', start: { x: -103.4, z: 60 }, giver: 'Dee', reward: 4500,
    intro: [['Dee', 'Rico writes everything down. Every deal, every payoff, every cop.'], ['Dee', 'The ledger is in his office in Ironworks, and he’s paying the Saltdogs to guard it.'], ['Dee', 'Take my SMG. Bring me that book.']],
    begin(m) { S.owned[2] = true; S.ammo.smg += 90; S.weapon = 2; m.step = 0; toast('SMG +90 rounds. Press 3 to switch to it.'); },
    tick(m) {
      const P = plPos();
      if (m.step === 0) { obj('Go to Rico’s office in Ironworks.', OFFICE); if (near(P, OFFICE, 60)) { m.step = 1; m.gang = GUARDS.map(([x, z]) => spawnAgent('gang', x, z)); } }
      else if (m.step === 1) { const left = alive(m.gang); obj('Take out Rico’s guards: ' + left + ' left.', OFFICE); if (!left) { m.step = 2; ledger.position.set(OFFICE.x, 1, OFFICE.z); ledger.visible = true; } }
      else if (m.step === 2) {
        obj('Grab the ledger.', OFFICE);
        if (!S.myCar && near(S.pos, OFFICE, 1.8)) { m.step = 3; ledger.visible = false; sfx('cash'); S.wanted = Math.max(S.wanted, 2); S.escape = 0; renderStars(); say('Dee', 'Got it? The whole block heard that. Lose the cops and bring it to me.'); }
      } else if (S.wanted > 0) obj('Lose the police.');
      else { obj('Bring the ledger to Dee at the hideout.', HIDE_FOOT); if (near(P, HIDE_FOOT, 4)) pass(m); }
    },
    cleanup(m, failed) { ledger.visible = false; if (failed) clearAgents('gang'); },
  },
  {
    name: 'Cash Flow', start: { x: 15.4, z: 103.4 }, giver: 'Dee', reward: 7000,
    intro: [['Dee', 'The ledger says Rico moves the Saltdogs’ money every week in an armored van.'], ['Dee', 'It’s on the road right now, circling downtown.'], ['Dee', 'Wreck it and take the cash. Let’s see how Rico likes being robbed.']],
    begin(m) { m.van = carOf('suv', nodeX(5), nodeZ(4), -Math.PI / 2, 0x5b6168); Object.assign(m.van, { hp: 220, maxV: 30, race: { cps: VAN_LOOP, i: 0, skill: .78 } }); m.step = 0; m.far = 0; },
    tick(m, dt) {
      const v = m.van, P = plPos();
      if (m.step === 0) {
        if (v.race && v.race.i >= VAN_LOOP.length) v.race.i = 0;
        if (v.dead) { m.step = 1; bag.position.set(v.x + Math.cos(v.h) * 2.6, .6, v.z - Math.sin(v.h) * 2.6); bag.visible = true; say('Dee', 'That’s it! Grab the money before the Saltdogs do.', 5); return; }
        m.far = Math.hypot(v.x - P.x, v.z - P.z) > 170 ? m.far + dt : 0; if (m.far > 10) return fail('The van got away.');
        obj('Wreck the armored van. Ram it or shoot it. Armor ' + Math.max(0, Math.round(v.hp / 2.2)) + '%', { x: v.x, z: v.z, noMk: true });
      } else if (m.step === 1) {
        obj('Grab the cash from the wreck.', bag.position);
        if (near(P, bag.position, S.myCar ? 3.5 : 1.8)) { m.step = 2; bag.visible = false; sfx('cash'); S.wanted = Math.max(S.wanted, 2); S.escape = 0; renderStars(); say('Dee', 'Now lose the cops and take it to your safehouse.'); }
      } else if (S.wanted > 0) obj('Lose the police.');
      else { obj('Take the money to your safehouse.', PLACES.safe); if (near(P, PLACES.safe, 4)) pass(m); }
    },
    cleanup(m, failed) { bag.visible = false; if (m.van) { m.van.keep = false; m.van.race = null; if (failed && !m.van.dead) resetAI(m.van, false); } },
  },
  {
    name: 'Last Light', start: { x: 120, z: 103.4 }, giver: 'Dee', reward: 10000,
    intro: [['Dee', 'Rico knows we took his money. He’s down on the beach with what’s left of his crew.'], ['Dee', 'He still thinks he can sell us to Hale.'], ['Dee', 'End it. I’ll make a call of my own.']],
    begin(m) {
      m.gang = CREW.map(([x, z]) => spawnAgent('gang', x, z));
      m.car = carOf('sport', 146, 112.9, -Math.PI / 2, 0x1d1f24); m.car.hp = 180; m.rico = actor('Rico', 146, 117.5); m.step = 0;
    },
    tick(m, dt) {
      const c = m.car, P = plPos();
      if (m.step === 0) {
        faceTo(m.rico, P.x, P.z); const left = alive(m.gang);
        obj('Take out Rico’s crew: ' + left + ' left.', BEACH);
        if (left <= 2 || near(P, m.rico, 7) || c.hp < 180) {
          m.step = 1; dropActor(m.rico); m.rico = null; c.race = { cps: FLEE, i: 0, skill: 1 }; m.far = 0;
          say('Dee', 'He’s running for his car! Don’t let him get away!', 5);
        }
      } else if (m.step === 1) {
        if (c.race && c.race.i >= FLEE.length) c.race.i = 0;
        if (c.dead || c.hp < 50) { m.step = 2; return finale(m); }
        m.far = Math.hypot(c.x - P.x, c.z - P.z) > 180 ? m.far + dt : 0; if (m.far > 10) return fail('Rico got away.');
        obj('Stop Rico. Wreck his car.', { x: c.x, z: c.z, noMk: true });
      }
    },
    cleanup(m) { clearAgents('gang'); dropActor(m.rico); for (const p of m.cast || []) dropActor(p); if (m.cop) removeCar(m.cop); if (m.car) { m.car.keep = false; m.car.race = null; } },
  },
];

// Loose Ends: Rico parks on the strand and a police car pulls up to meet him.
function meetScene(m) {
  const c = m.rc, fx = Math.sin(c.h), fz = Math.cos(c.h), px = Math.cos(c.h), pz = -Math.sin(c.h), P = plPos();
  clearWanted(); if (S.myCar) S.myCar.v = 0;
  m.cop = makeCar(c.x + fx * 8, c.z + fz * 8, c.h + Math.PI, 'police'); Object.assign(m.cop, { driver: false, kind: 'parked', unloaded: true });
  const R0 = { x: c.x + fx * 2.4 + px * 1.9, z: c.z + fz * 2.4 + pz * 1.9, who: 'Rico' }, H = { x: c.x + fx * 5.6 + px * 1.9, z: c.z + fz * 5.6 + pz * 1.9, who: 'Officer Hale' };
  const rico = actor('Rico', R0.x, R0.z), hale = actor('Officer Hale', H.x, H.z); faceTo(rico, H.x, H.z); faceTo(hale, R0.x, R0.z); m.cast = [rico, hale];
  const mx = (R0.x + H.x) / 2, mz = (R0.z + H.z) / 2;
  playCine([
    { cam: [mx + px * 15 - fx * 7, 5.5, mz + pz * 15 - fz * 7], to: [mx + px * 9 - fx * 3, 3, mz + pz * 9 - fz * 3], look: [mx, 1, mz], dur: 3.4 },
    ...talkShots(H, R0, [['Officer Hale', 'You’re late, Rico.'], ['Rico', 'The new kid is good. Too good. Dee trusts him now.'],
      ['Officer Hale', 'Then use him. Bring me Dee and the bank money, and your file disappears.'], ['Rico', 'Give me a week.']], false),
    { cam: [P.x + 4, 3.4, P.z + 4], look: [P.x, 1, P.z], line: ['Dee', 'I heard every word. Rico sold us out. Get back to the hideout.'] },
  ], () => { fade(); if (cur === m) pass(m); });
}
// Last Light: Rico gives up, and Officer Hale arrives with the ledger Dee sent him. Then the bay at sunset.
function finale(m) {
  const c = m.car; c.race = null; c.driver = false; clearWanted(); clearAgents('gang');
  const fx = Math.sin(c.h), fz = Math.cos(c.h), px = Math.cos(c.h), pz = -Math.sin(c.h);
  let shots;
  if (c.dead) shots = [{ cam: [c.x + px * 12 - fx * 8, 4.5, c.z + pz * 12 - fz * 8], to: [c.x + px * 8, 3, c.z + pz * 8], look: [c.x, 1, c.z], line: ['Dee', 'It’s over. Rico went down with his car.'] }];
  else {
    const R0 = { x: c.x + px * 2.2, z: c.z + pz * 2.2, who: 'Rico' }, H = { x: R0.x + px * 3.4 + fx, z: R0.z + pz * 3.4 + fz, who: 'Officer Hale' };
    const rico = actor('Rico', R0.x, R0.z), hale = actor('Officer Hale', H.x, H.z); faceTo(rico, H.x, H.z); faceTo(hale, R0.x, R0.z); hale.g.visible = false; m.cast = [rico, hale];
    m.cop = makeCar(H.x + px * 4 - fx * 2, H.z + pz * 4 - fz * 2, c.h + Math.PI / 2, 'police'); Object.assign(m.cop, { driver: false, kind: 'parked', unloaded: true }); m.cop.g.visible = false;
    shots = talkShots(H, R0, [['Rico', 'Okay! Okay. You win.'], ['Rico', 'So what now? You going to shoot me in front of the whole beach?'],
      ['Officer Hale', 'Nobody’s shooting anybody. Rico, you’re under arrest.'], ['Rico', 'Hale? We had a deal!'],
      ['Officer Hale', 'Dee sent me your ledger. Every deal, every payoff, every name.'], ['Rico', 'Dee… you gave them the book?'], ['Dee', 'You taught me that, Rico. Always have a buyer.']]);
    shots[3].run = () => { hale.g.visible = true; m.cop.g.visible = true; sfx('door'); };
  }
  shots.push({ run: () => { fade(); S.hour = 18.4; for (const p of m.cast || []) p.g.visible = false; banner('SUNREACH BAY IS YOURS', 'Rico is gone. The bay belongs to you and Dee.', '#ffd23f', 6.5); },
    cam: [c.x, 3, c.z + 8], to: [c.x - 6, 16, c.z + 30], look: [c.x - 20, 2, 230], look2: [c.x - 40, 8, 260], dur: 7, fov: 50 });
  playCine(shots, () => { fade(); if (cur === m) pass(m); });
}

function pass(m) {
  const d = MISSIONS[S.missionIdx]; S.money += d.reward; money$();
  banner('MISSION PASSED', '+$' + d.reward.toLocaleString('en-US'), '#8ee07a', 4.5); sfx('pass');
  if (d.cleanup) d.cleanup(m, false); cur = null; S.missionIdx++; save();
  if (S.missionIdx >= MISSIONS.length) setTimeout(() => toast('Every job done. The city is yours to roam.'), 5000);
}
function fail(reason) { failMission(reason, 0); }
export function failMission(reason, delay = 0) {
  if (!cur) return; const d = MISSIONS[S.missionIdx]; if (d.cleanup) d.cleanup(cur, true); cur = null;
  setTimeout(() => { banner('MISSION FAILED', reason, '#ff7a35', 4); sfx('fail'); }, delay);
}
export const missionActive = () => !!cur;

// ---------- gun shop ----------
const ITEMS = [
  { name: () => S.owned[1] ? 'Pistol ammo ×36' : 'Pistol', desc: () => S.owned[1] ? 'A box of 36 rounds.' : 'Semi-automatic, 36 rounds included.', price: () => S.owned[1] ? 100 : 400, buy() { S.owned[1] = true; S.ammo.pistol += 36; } },
  { name: () => S.owned[2] ? 'SMG ammo ×90' : 'SMG', desc: () => S.owned[2] ? 'Three magazines, 90 rounds.' : 'Fully automatic, 90 rounds included.', price: () => S.owned[2] ? 250 : 1500, buy() { S.owned[2] = true; S.ammo.smg += 90; } },
  { name: () => 'Body armor', desc: () => S.armor >= 100 ? 'You are already fully armored.' : 'Soaks up most of the damage from bullets.', price: () => 250, buy() { S.armor = 100; }, off: () => S.armor >= 100 },
];
export function openShop() {
  S.shopOpen = true; try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  renderShop(); $('shop').hidden = false; $('shopClose').focus();
}
export function closeShop() { S.shopOpen = false; $('shop').hidden = true; }
function renderShop() {
  const list = $('shopList'); list.innerHTML = '';
  ITEMS.forEach(it => {
    const li = document.createElement('li'), info = document.createElement('div'), b = document.createElement('button');
    const n = document.createElement('b'); n.textContent = it.name(); const p = document.createElement('span'); p.textContent = it.desc(); info.append(n, p);
    const price = it.price(); b.type = 'button'; b.textContent = '$' + price.toLocaleString('en-US');
    b.disabled = S.money < price || (it.off && it.off());
    b.addEventListener('click', () => { if (S.money < price) return; S.money -= price; it.buy(); money$(); sfx('cash'); renderShop(); });
    li.append(info, b); list.append(li);
  });
  $('shopCash').textContent = 'You have $' + S.money.toLocaleString('en-US');
}

// ---------- setup and per-frame ----------
let startMk, objMk, placeMk = {};
export function initMissions() {
  startMk = markerMesh(0xffd23f); objMk = markerMesh(0xffd23f, 2.6, 3);
  for (const k in PLACES) { const p = PLACES[k], m = markerMesh(p.col, k === 'spray' ? 3.4 : 1.2, k === 'spray' ? 3 : 2); m.position.set(p.x, .02, p.z); m.visible = true; placeMk[k] = m; }
  const geo = new T.BoxGeometry(.7, .45, .4), mat = std(0x3fbf5a, { emissive: 0x2a8a3a, emissiveIntensity: .6 });
  cashMeshes = CASH.map(([x, z]) => { const m = new T.Mesh(geo, mat); m.position.set(x, 1, z); m.castShadow = true; scene.add(m); return m; });
  $('shopClose').addEventListener('click', closeShop);
  ledger = new T.Mesh(new T.BoxGeometry(.5, .12, .38), std(0x6e1c1c, { emissive: 0xffd23f, emissiveIntensity: .35 }));
  bag = new T.Mesh(new T.BoxGeometry(.7, .5, .5), std(0x2e5d34, { emissive: 0x3fbf5a, emissiveIntensity: .45 }));
  for (const o of [ledger, bag]) { o.castShadow = true; o.visible = false; scene.add(o); }
}
export function setLatch(k) { latch[k] = true; }
// The giver appears when the player comes near the next job, and leaves once the job is done and the player has gone.
function giverTick(d, P0) {
  if (giver) {
    const dd = Math.hypot(giver.p.x - P0.x, giver.p.z - P0.z);
    if ((giver.idx !== S.missionIdx && dd > 45) || (!cur && dd > 130)) { dropActor(giver.p); giver = null; }
    else if (!cur && dd < 20) faceTo(giver.p, P0.x, P0.z);
  }
  if (!giver && d && !cur && near(P0, d.start, 90)) { const g = giverSpot(d.start); giver = { idx: S.missionIdx, p: actor(d.giver, g.x, g.z) }; }
}
function startMission(d) {
  const m = cur = {}; startMk.visible = false; banner(d.name.toUpperCase(), 'A job for ' + d.giver, '#ffd23f', 2.5);
  const go = () => { if (cur !== m) return; m.ready = true; d.begin(m); };
  if (!d.intro) return go();
  if (!giver) { say(...d.intro.at(-1)); return go(); }
  const G = giver.p, P = { x: S.pos.x, z: S.pos.z };
  faceTo(G, P.x, P.z); S.face = Math.atan2(G.x - P.x, G.z - P.z); pl.g.rotation.y = S.face; S.vel.set(0, 0, 0);
  playCine(talkShots(P, { x: G.x, z: G.z, who: d.giver }, d.intro), go);
}
export function missionTick(dt, t) {
  objText = ''; objTarget = null;
  const d = MISSIONS[S.missionIdx], P0 = S.myCar || S.pos;
  giverTick(d, P0);
  for (const p of actors) animate(p, 0, false, dt, false, 0);
  if (cur) { if (cur.ready && !cineOn()) d.tick(cur, dt); }
  else if (d && !S.activity) {
    startMk.visible = true; startMk.position.set(d.start.x, .02, d.start.z);
    obj('Next job: ' + d.name + '. Meet ' + d.giver + ' at the yellow marker.', d.start);
    if (!S.myCar && near(S.pos, d.start, 1.8)) {
      if (S.wanted > 0) obj('Lose your wanted level before starting a job.');
      else startMission(d);
    }
  }
  if (cur || !d || S.activity) startMk.visible = false;
  objMk.visible = !!(cur && objTarget && !objTarget.noMk); if (objMk.visible) objMk.position.set(objTarget.x, .02, objTarget.z);
  for (const m of [startMk, objMk, ...Object.values(placeMk)]) { m.userData.ar.position.y = m.userData.h + 1.2 + Math.sin(t * 3) * .3; m.rotation.y += dt; }
  if (!S.activity) setObjective(objText, objTarget);

  // places
  const foot = !S.myCar;
  if (foot && near(S.pos, PLACES.gun, 1.6)) { if (!latch.gun && !S.shopOpen) { latch.gun = true; openShop(); } } else if (!near(P0, PLACES.gun, 3)) latch.gun = false;
  if (S.myCar && near(S.myCar, PLACES.spray, 4.5) && Math.abs(S.myCar.v) < 8) {
    if (!latch.spray) {
      latch.spray = true; const c = S.myCar;
      if (S.wanted === 0 && c.hp >= 100) toast('Fresh Coat: nothing to fix.');
      else if (S.money < 100) toast('Fresh Coat: you need $100.');
      else { S.money -= 100; money$(); clearWanted(); c.hp = 100; repaintCar(c, pick(CARC)); fade(); sfx('cash'); toast('Fresh Coat: new paint, no questions asked. −$100'); }
    }
  } else if (!(S.myCar && near(S.myCar, PLACES.spray, 7))) latch.spray = false;
  if (foot && near(S.pos, PLACES.safe, 1.6)) { if (!latch.safe) { latch.safe = true; S.health = 100; toast(save() ? 'Game saved' : 'Could not save in this browser'); sfx('cash'); } } else if (!near(P0, PLACES.safe, 3)) latch.safe = false;

  // hidden cash
  cashMeshes.forEach((m, i) => {
    if (S.collected.includes(i)) { m.visible = false; return; }
    m.rotation.y += dt * 2; m.position.y = 1 + Math.sin(t * 2 + i) * .2;
    if (near(P0, m.position, S.myCar ? 3 : 1.6)) { S.collected.push(i); S.money += 250; money$(); sfx('cash'); toast('Cash stash +$250 · ' + S.collected.length + ' of ' + CASH.length + ' found'); }
  });
}
export function getBlips() {
  const b = [];
  for (const k in PLACES) b.push({ x: PLACES[k].x, z: PLACES[k].z, col: PLACES[k].css, letter: PLACES[k].icon, edge: false });
  const d = MISSIONS[S.missionIdx];
  if (!cur && d) b.push({ x: d.start.x, z: d.start.z, col: '#ffd23f', letter: d.giver[0], edge: true });
  if (cur && objTarget) b.push({ x: objTarget.x, z: objTarget.z, col: '#ffd23f', edge: true });
  return b;
}
