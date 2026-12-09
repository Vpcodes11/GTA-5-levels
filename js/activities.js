// Side activities between story missions: street races against three rivals, and taxi fares.
// Both start by stopping a car inside their marker, when no mission is running and the police are not after you.
import { T, R, pick } from './util.js';
import { S, plPos } from './state.js';
import { nodeX, nodeZ, ground, scene, randNode, GZ1 } from './world.js';
import { cars, makeCar, removeCar, resetAI, CARC } from './cars.js';
import { person, upgrade, animate, SKIN } from './people.js';
import { pedModels } from './characters.js';
import { markerMesh, missionActive } from './missions.js';
import { banner, toast, say, setObjective, money$, fade } from './hud.js';
import { sfx } from './audio.js';
import { save } from './save.js';

const near = (o, p, r) => Math.hypot(o.x - p.x, o.z - p.z) < r;
const path = list => list.map(n => ({ x: nodeX(n[0]), z: nodeZ(n[1]) }));
const ORD = ['', '1st', '2nd', '3rd', '4th'];
const clock = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');

// ---------- street races ----------
export const RACES = [
  { name: 'Ironworks Sprint', at: { x: 110, z: 40 }, h: Math.PI, prize: 1500, route: path([[6, 2], [6, 0], [4, 0], [4, 2], [2, 2], [2, 4]]).concat([{ x: -66, z: 60 }]) },
  { name: 'Old Mission Circuit', at: { x: -110, z: -40 }, h: 0, prize: 2000, route: path([[1, 4], [1, 6], [3, 6], [3, 5], [0, 5], [0, 3], [1, 3]]).concat([{ x: -110, z: -30 }]) },
];
// ---------- taxi ----------
export const STAND = { x: -66, z: -30 };
const LINES = ['Airport? No, kidding. Just this address.', 'Step on it, I’m late.', 'Nice car. Is it yours?', 'Take the scenic route. Actually, don’t.', 'My ex lives near here. Drive faster.', 'Do you know a good taco place?'];
const SHIRTS = [0xd9534f, 0x3f7cc4, 0xf0c84a, 0x57a773, 0xeeeeee, 0x9b59b6, 0xf08a4b, 0x6fc3d0], PANTS = [0x2f4058, 0x3b3b3b, 0xc7b694, 0x5a4636];

let act = null, raceMk = [], standMk, goMk, latch = -1, objText = '', objTarget = null;
const obj = (t, target) => { objText = t; objTarget = target || null; };
export const activityOn = () => !!act;

export function initActivities() {
  raceMk = RACES.map(r => { const m = markerMesh(0xff5fa2, 3.4, 3); m.position.set(r.at.x, .02, r.at.z); m.visible = true; return m; });
  standMk = markerMesh(0x7fd6ff, 3.4, 3); standMk.position.set(STAND.x, .02, STAND.z); standMk.visible = true;
  goMk = markerMesh(0x7fd6ff, 1.3, 2.6);
}

// ---------- starting ----------
function canStart(where, key) {
  const c = S.myCar;
  if (!c || c.dead || !near(c, where, 5) || Math.abs(c.v) > 4) { if (latch === key && (!c || !near(c, where, 12))) latch = -1; return false; }
  if (latch === key) return false;
  latch = key;
  if (missionActive()) { toast('Finish the current job first.'); return false; }
  if (S.wanted > 0) { toast('Lose the police first.'); return false; }
  return true;
}
function startRace(r) {
  const c = S.myCar, fx = Math.sin(r.h), fz = Math.cos(r.h), rx = Math.cos(r.h), rz = -Math.sin(r.h);
  const slot = k => ({ x: r.at.x - fx * (k >> 1) * 8 + rx * (k & 1 ? 2.9 : -2.9), z: r.at.z - fz * (k >> 1) * 8 + rz * (k & 1 ? 2.9 : -2.9) });
  for (const o of cars.slice()) if (o !== c && !o.keep && near(o, r.at, 30)) removeCar(o);
  fade(); const s0 = slot(0); Object.assign(c, { x: s0.x, z: s0.z, h: r.h, v: 0, steer: 0 });
  const rivals = [1, 2, 3].map((k, i) => { const p = slot(k), o = makeCar(p.x, p.z, r.h, 'traffic', pick(CARC), Math.random() < .5); Object.assign(o, { ai: null, keep: true, race: { cps: r.route, i: 0, skill: [1, .95, .9][i] } }); return o; });
  act = { kind: 'race', r, car: c, rivals, count: 3.6, last: null, cp: 0, t: 0, away: 0, step: 0 };
  S.activity = 'race'; S.freeze = true; banner(r.name.toUpperCase(), 'Street race · $' + r.prize.toLocaleString('en-US') + ' to the winner', '#ff5fa2', 2.5);
}
function startTaxi() {
  act = { kind: 'taxi', car: S.myCar, fares: 0, earned: 0, step: 'pickup', pass: null };
  S.activity = 'taxi'; banner('TAXI', 'Pick people up, get them there on time', '#7fd6ff', 2.5); nextFare();
}

// ---------- races ----------
function raceTick(a, dt) {
  const r = a.r, route = r.route;
  if (a.step === 0) {
    a.count -= dt; const n = Math.ceil(a.count - .6);
    if (n !== a.last) { a.last = n; if (n > 0) { banner(String(n), '', '#fff4e6', .8); sfx('beep'); } else { banner('GO!', '', '#ffd23f', .8); sfx('go'); } }
    if (a.count <= .6) { S.freeze = false; a.step = 1; }
    return obj('Get ready…');
  }
  a.t += dt;
  if (a.car.dead) return endRace(a, 'Your car was wrecked.');
  if (S.myCar !== a.car) { a.away += dt; if (a.away > 8) return endRace(a, 'You left the race.'); return obj('Get back in your car!', { x: a.car.x, z: a.car.z }); }
  a.away = 0;
  if (near(a.car, route[a.cp], 10)) {
    a.cp++; sfx('beep');
    if (a.cp >= route.length) {
      const place = 1 + a.rivals.filter(o => o.race && o.race.i >= route.length).length;
      const best = S.best[r.name], rec = !best || a.t < best; if (rec) S.best[r.name] = a.t;
      if (place === 1) { S.money += r.prize; money$(); banner('RACE WON', clock(a.t) + (rec ? ' · new best time' : '') + ' · +$' + r.prize.toLocaleString('en-US'), '#8ee07a', 4.5); sfx('pass'); }
      else { banner('RACE LOST', 'You finished ' + ORD[place] + ' · ' + clock(a.t), '#ff7a35', 4); sfx('fail'); }
      return endRace(a);
    }
  }
  const prog = (i, x, z) => { const c = route[Math.min(i, route.length - 1)]; return i * 1000 - Math.hypot(c.x - x, c.z - z); };
  const me = prog(a.cp, a.car.x, a.car.z), place = 1 + a.rivals.filter(o => o.race && !o.dead && prog(o.race.i, o.x, o.z) > me).length;
  obj(r.name + ': ' + ORD[place] + ' of 4 · checkpoint ' + (a.cp + 1) + '/' + route.length + ' · ' + clock(a.t), route[a.cp]);
}
function endRace(a, why) {
  if (why) { banner('RACE OVER', why, '#ff7a35', 4); sfx('fail'); }
  for (const o of a.rivals) { o.race = null; o.keep = false; if (!o.dead) resetAI(o, false); }
  S.freeze = false; finish();
}

// ---------- taxi ----------
function sidewalk(from, min, max) {
  for (let k = 0; k < 80; k++) {
    const [i, j] = randNode(); if (j >= GZ1) continue;
    const p = { x: nodeX(i) + (Math.random() < .5 ? -6.6 : 6.6), z: nodeZ(j) + R(10, 34) };
    const d = Math.hypot(p.x - from.x, p.z - from.z); if (d > min && d < max && p.x > nodeX(-1) && p.x < nodeX(11)) return p;
  }
  return { x: nodeX(4) + 6.6, z: nodeZ(3) + 20 };
}
function nextFare() {
  const a = act, p = sidewalk(plPos(), 60, 200), pm = pedModels();
  const who = person(pick(SHIRTS), pick(PANTS), pick(SKIN), 0x2a1c14, true);
  if (pm.length) upgrade(who, pick(pm));
  Object.assign(who, { x: p.x, z: p.z, y: ground(p.x, p.z, .5) }); who.g.position.set(p.x, who.y, p.z);
  // face the road: the nearest road line is the one the sidewalk runs along
  const rx = nodeX(Math.round(p.x / 44 + 3.5)); who.g.rotation.y = rx > p.x ? Math.PI / 2 : -Math.PI / 2;
  Object.assign(a, { step: 'pickup', pass: who, pick: p, dest: null });
}
function dropPassenger(a) { if (a.pass) { scene.remove(a.pass.g); a.pass = null; } }
function taxiTick(a, dt) {
  const c = a.car;
  if (c.dead) return endTaxi(a, 'The cab was wrecked.');
  if (S.myCar !== c) return endTaxi(a, 'You left the cab.');
  if (S.wanted > 0) return endTaxi(a, a.step === 'ride' ? 'Your passenger jumped out at the first siren.' : 'No one gets in a cab the police are chasing.');
  if (a.pass) animate(a.pass, 0, false, dt, false, 0);
  if (a.step === 'pickup') {
    obj('Pick up the passenger waiting on the sidewalk.' + (a.fares ? ' Fares: ' + a.fares + ' · $' + a.earned : ''), a.pick);
    if (near(c, a.pick, 9) && Math.abs(c.v) < 4) {
      dropPassenger(a); sfx('door'); say('Passenger', pick(LINES), 4);
      const d = sidewalk(a.pick, 120, 320), dist = Math.hypot(d.x - a.pick.x, d.z - a.pick.z);
      Object.assign(a, { step: 'ride', dest: d, dist, time: dist / 11 + 12, hp: c.hp });
    }
  } else {
    a.time -= dt;
    if (a.time <= 0) { say('Passenger', 'Forget it, I’ll walk.', 4); return endTaxi(a, 'Too slow. The passenger got out.'); }
    obj('Drive the passenger to the destination: ' + Math.ceil(a.time) + 's', a.dest);
    if (near(c, a.dest, 9) && Math.abs(c.v) < 4) {
      const fare = Math.round(40 + a.dist * .5), tip = c.hp >= a.hp - 5 ? Math.round(a.time * 6) : 0;
      a.fares++; a.earned += fare + tip; S.money += fare + tip; money$(); sfx('cash');
      toast('Fare $' + fare + (tip ? ' + $' + tip + ' tip' : ' · no tip for that ride') + ' · ' + a.fares + (a.fares > 1 ? ' fares' : ' fare'));
      nextFare();
    }
  }
}
function endTaxi(a, why) {
  dropPassenger(a);
  if (a.fares > (S.best.taxi || 0)) S.best.taxi = a.fares;
  banner('SHIFT OVER', why + ' ' + a.fares + (a.fares === 1 ? ' fare' : ' fares') + ', $' + a.earned.toLocaleString('en-US') + '.', '#7fd6ff', 4.5);
  finish();
}
function finish() { act = null; S.activity = null; latch = -2; save(); }

// ---------- per frame ----------
export function activitiesTick(dt, t) {
  objText = ''; objTarget = null;
  if (act) { if (act.kind === 'race') raceTick(act, dt); else taxiTick(act, dt); }
  else if (S.myCar) {
    if (latch === -2 && !RACES.some(r => near(S.myCar, r.at, 12)) && !near(S.myCar, STAND, 12)) latch = -1;
    if (latch !== -2) {
      RACES.forEach((r, i) => { if (!act && canStart(r.at, i)) startRace(r); });
      if (!act && canStart(STAND, 9)) startTaxi();
    }
  } else if (latch === -2) latch = -1;
  for (const m of raceMk) m.visible = !act;
  standMk.visible = !act;
  goMk.visible = !!(act && objTarget); if (goMk.visible) goMk.position.set(objTarget.x, .02, objTarget.z);
  for (const m of [...raceMk, standMk, goMk]) { m.userData.ar.position.y = m.userData.h + 1.2 + Math.sin(t * 3) * .3; m.rotation.y += dt; }
  if (act) setObjective(objText, objTarget);
}
export function activityBlips() {
  if (act) return objTarget ? [{ x: objTarget.x, z: objTarget.z, col: act.kind === 'race' ? '#ff5fa2' : '#7fd6ff', edge: true }] : [];
  return RACES.map(r => ({ x: r.at.x, z: r.at.z, col: '#ff5fa2', letter: 'S', edge: false })).concat([{ x: STAND.x, z: STAND.z, col: '#7fd6ff', letter: 'T', edge: false }]);
}
