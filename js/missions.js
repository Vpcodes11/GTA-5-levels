// Story missions, the gun shop, the respray garage, the safehouse and hidden cash.
import { T, $, mc_, std, pick, paint } from './util.js';
import { S } from './state.js';
import { scene, nodeX, nodeZ, LO } from './world.js';
import { cars, makeCar, enterCar, exitCar, removeCar, resetAI, CARC } from './cars.js';
import { spawnAgent, clearAgents } from './combat.js';
import { crime, clearWanted } from './police.js';
import { say, banner, toast, setObjective, money$, renderStars, fade } from './hud.js';
import { sfx } from './audio.js';
import { save } from './save.js';

function markerMesh(color, r = 1.6, h = 2.4) {
  const g = new T.Group();
  const cyl = new T.Mesh(new T.CylinderGeometry(r, r, h, 24, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: .35, side: T.DoubleSide, depthWrite: false }));
  cyl.position.y = h / 2;
  const ar = new T.Mesh(new T.ConeGeometry(.5, 1, 4), new T.MeshBasicMaterial({ color })); ar.rotation.x = Math.PI; ar.position.y = h + 1.2;
  g.add(cyl, ar); g.userData = { ar, h }; g.visible = false; scene.add(g); return g;
}
const near = (o, p, r) => Math.hypot(o.x - p.x, o.z - p.z) < r;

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

export const MISSIONS = [
  {
    name: 'The Setup', start: { x: -22, z: 119.5 }, giver: 'Rico', reward: 2500,
    begin(m) { say('Rico', 'A buyer in Ironworks wants a car. Any car. Bring it to his garage and try not to scratch it.'); m.step = 0; },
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
    begin(m) { say('Rico', 'Dee is hitting the First Coastal Bank downtown. She needs a driver. Be outside with the engine running.'); m.step = 0; },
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
    begin(m) {
      S.owned[1] = true; S.ammo.pistol += 48; S.weapon = 1;
      say('Rico', 'The Saltdogs are squeezing my people in Old Mission. Take this pistol and run them out. Hold right mouse to aim, click to shoot.', 9);
      m.gang = [[-117, -50], [-117, -38], [-125, -29.5], [-139, -29.5], [-148, -40]].map(([x, z]) => spawnAgent('gang', x, z));
    },
    tick(m) { const left = m.gang.filter(a => a.state !== 'down' && a.hp > 0).length; obj('Take out the Saltdogs in Old Mission: ' + left + ' left.', left ? GANG : null); if (!left) pass(m); },
    cleanup(m, failed) { if (failed) clearAgents('gang'); },
  },
  {
    name: 'Harbor Run', start: { x: 66, z: 119.5 }, giver: 'Rico', reward: 6000,
    begin(m) {
      say('Rico', 'Some rich kid says he owns these streets. Win his race and prove him wrong. Your car is on the line.', 6);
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
];

function pass(m) {
  const d = MISSIONS[S.missionIdx]; S.money += d.reward; money$();
  banner('MISSION PASSED', '+$' + d.reward.toLocaleString('en-US'), '#8ee07a', 4.5); sfx('pass');
  if (d.cleanup) d.cleanup(m, false); cur = null; S.missionIdx++; save();
  if (S.missionIdx >= MISSIONS.length) setTimeout(() => banner('SUNREACH BAY IS YOURS', 'Every job done. The city is yours to roam.', '#ffd23f', 6), 5000);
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
}
export function setLatch(k) { latch[k] = true; }
export function missionTick(dt, t) {
  objText = ''; objTarget = null;
  const d = MISSIONS[S.missionIdx];
  if (cur) d.tick(cur, dt);
  else if (d) {
    startMk.visible = true; startMk.position.set(d.start.x, .02, d.start.z);
    obj('Next job: ' + d.name + '. Meet ' + d.giver + ' at the yellow marker.', d.start);
    if (!S.myCar && near(S.pos, d.start, 1.8)) {
      if (S.wanted > 0) obj('Lose your wanted level before starting a job.');
      else { cur = {}; startMk.visible = false; banner(d.name.toUpperCase(), 'A job for ' + d.giver, '#ffd23f', 2.5); d.begin(cur); }
    }
  }
  if (cur || !d) startMk.visible = false;
  objMk.visible = !!(cur && objTarget); if (objMk.visible) objMk.position.set(objTarget.x, .02, objTarget.z);
  for (const m of [startMk, objMk, ...Object.values(placeMk)]) { m.userData.ar.position.y = m.userData.h + 1.2 + Math.sin(t * 3) * .3; m.rotation.y += dt; }
  setObjective(objText, objTarget);

  // places
  const foot = !S.myCar, P0 = S.myCar || S.pos;
  if (foot && near(S.pos, PLACES.gun, 1.6)) { if (!latch.gun && !S.shopOpen) { latch.gun = true; openShop(); } } else if (!near(P0, PLACES.gun, 3)) latch.gun = false;
  if (S.myCar && near(S.myCar, PLACES.spray, 4.5) && Math.abs(S.myCar.v) < 8) {
    if (!latch.spray) {
      latch.spray = true; const c = S.myCar;
      if (S.wanted === 0 && c.hp >= 100) toast('Fresh Coat: nothing to fix.');
      else if (S.money < 100) toast('Fresh Coat: you need $100.');
      else { S.money -= 100; money$(); clearWanted(); c.hp = 100; c.body.material = paint(pick(CARC)); fade(); sfx('cash'); toast('Fresh Coat: new paint, no questions asked. −$100'); }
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
