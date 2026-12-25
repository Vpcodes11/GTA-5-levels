// Entry point: input, the player on foot and at the wheel, the camera, and the frame loop.
import { T, $, R, clamp, wrap } from './util.js';
import { S, plPos } from './state.js';
import { renderer, scene, camera, sky, sun, headlight, lightDir, applyTime, buildWorld, seaTick, ground, collideCircle, solid, nf, lampsTick, clampWalk, worldTick, smokeStacks } from './world.js';
import { pl, peds, initPeds, pedTick, animate, knock, fallTick, equipPlayerModel } from './people.js';
import { cullFar, doubleParkTick, trafficCrimes } from './cars.js';
import { cars, initCars, aiCar, drive, carStatic, carPairs, place, hitPeds, nearestCar, enterCar, exitCar, trafficTop } from './cars.js';
import { agents, agentsTick, playerAttack, WEAPONS } from './combat.js';
import { policeTick, copDist, endRun } from './police.js';
import { initMissions, missionTick, getBlips, closeShop, setLatch, retryMission } from './missions.js';
import { initHUD, hudTick, drawMap, say, money$, setHelp, renderStars, radioToast, toast, banner, fade } from './hud.js';
import { initAudio, audioTick, STATIONS, sfx, toggleVoices } from './audio.js';
import { openMap, closeMap, mapOpen, openWheel, closeWheel, wheelOpen } from './menus.js';
import { initFx, fxTick, smoke } from './fx.js';
import { loadSave, applySave, wipeSave, save } from './save.js';
import { loadAssets } from './assets.js';
import { loadCharacters, pedModels } from './characters.js';
import { upgrade } from './people.js';
import { pick } from './util.js';
import { initPost, render } from './post.js';
import { loadVehicleModels } from './vehicleModels.js';
import { Q, setQuality, nextQuality } from './quality.js';
import { cineOn, cineTick } from './cutscene.js';
import { initActivities, activitiesTick, activityBlips } from './activities.js';
import { initSkids, skidTick, skidsFrame } from './skids.js';
import { initWeather, weatherTick, cycleWeather } from './weather.js';
import { streetEventsTick } from './streetEvents.js';
import { taxiHailTick } from './taxiHail.js';
import { deliveriesTick } from './deliveries.js';
import { hangoutsTick } from './hangouts.js';
import { initPigeons, pigeonsTick } from './pigeons.js';
import { interiorTick, interiorPrompt, doors } from './shops.js';
import { safehouseTick, safehousePrompt } from './safehouse.js';
import { gunshopTick, gunshopPrompt } from './gunshop.js';
import { clothesTick, clothesPrompt } from './clothes.js';
import { makeBus, busTick } from './bus.js';
import { initStreetDamage, carHitsProps, streetDamageTick } from './streetDamage.js';
import { togglePhone, phoneKey, phoneOpen, phoneTick, text } from './phone.js';
import { initBoardwalk, boardwalkTick, boardwalkPrompt } from './boardwalk.js';

$('app').appendChild(renderer.domElement);
await loadVehicleModels();
buildWorld(); initPost(); initPeds(); initPigeons(); initCars(); initFx(); initSkids(); initWeather(); initStreetDamage(); makeBus(0); makeBus(3); initMissions(); initActivities(); initHUD(); initBoardwalk();
// graphics quality: the start screen menu, or G at any time
const gfx = $('gfx'); gfx.value = Q.level; gfx.addEventListener('change', () => { setQuality(gfx.value); gfx.blur(); });
const qName = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
$('load').remove();
loadAssets().then(f => { window.__assets = f; });
loadCharacters().then(f => {
  window.__chars = f; upgrade(pl, 'player');
  const pm = pedModels(); if (pm.length) for (const p of peds) upgrade(p, pick(pm));
  for (const a of agents) upgrade(a, a.team);
});

// ---------- input ----------
const K = S.keys; let trigger = false;
addEventListener('keydown', e => {
  if (e.code === 'KeyY' && !e.repeat && !S.shopOpen) toast('Weather: ' + cycleWeather());
  if (e.code === 'KeyG' && !e.repeat && !S.shopOpen) { nextQuality(); gfx.value = Q.level; toast('Graphics: ' + qName[Q.level]); }
  if (S.playing && phoneOpen() && phoneKey(e.code)) { e.preventDefault(); return; }
  K[e.code] = true;
  if (e.code === 'Space') { S.jumpQ = true; e.preventDefault(); }
  if (e.code === 'Tab') e.preventDefault();
  if (e.repeat || !S.playing || mapOpen()) return;
  if (S.shopOpen) { if (e.code === 'Escape' || e.code === 'KeyE') closeShop(); return; }
  if (e.code === 'Enter' && retryMission()) return;
  if (cineOn()) return;
  if (e.code === 'KeyE' || e.code === 'KeyF') S.useQ = true;
  if (e.code === 'Digit1') S.weapon = 0;
  if (e.code === 'Digit2' && S.owned[1]) S.weapon = 1;
  if (e.code === 'Digit3' && S.owned[2]) S.weapon = 2;
  if (e.code === 'KeyQ') cycleWeapon();
  if (e.code === 'KeyM' || e.code === 'KeyP') openMap(() => getBlips().concat(activityBlips()));
  if (e.code === 'Tab') openWheel();
  if (e.code === 'KeyN') { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) K[k] = false; togglePhone(); }
  if (e.code === 'KeyV') toast(toggleVoices() ? 'Voices on' : 'Voices off (subtitles only)');
  if (e.code === 'KeyR' && S.myCar) { S.station = S.station >= STATIONS.length - 1 ? -1 : S.station + 1; radioToast(); }
});
addEventListener('keyup', e => { K[e.code] = false; if (e.code === 'Tab') closeWheel(); });
addEventListener('blur', () => { for (const k in K) K[k] = false; S.firing = false; S.aiming = false; closeWheel(); });
function cycleWeapon() { for (let i = 1; i <= 3; i++) { const w = (S.weapon + i) % 3; if (S.owned[w]) { S.weapon = w; return; } } }
const cv = renderer.domElement, locked = () => document.pointerLockElement === cv;
function lock() { try { const r = cv.requestPointerLock && cv.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
addEventListener('mousemove', e => { if (S.playing && locked() && !wheelOpen()) { S.yaw -= e.movementX * .0026 * (S.aiming ? .6 : 1); S.pitch = clamp(S.pitch + e.movementY * .002 * (S.aiming ? .6 : 1), -.35, 1.25); S.lookIdle = 0; } });
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousedown', e => {
  if (!S.playing || S.shopOpen || mapOpen() || e.target !== cv) return;
  if (wheelOpen()) return;
  if (!locked()) { lock(); return; }
  if (e.button === 0) { S.firing = true; trigger = true; } if (e.button === 2) S.aiming = true;
});
addEventListener('mouseup', e => { if (e.button === 0) S.firing = false; if (e.button === 2) S.aiming = false; });
addEventListener('wheel', e => { if (S.playing && locked() && !S.myCar) cycleWeapon(); }, { passive: true });
let drag = null;
cv.addEventListener('pointerdown', e => { if (!S.playing || e.pointerType === 'mouse') return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; S.yaw -= (e.clientX - drag.x) * .006; S.pitch = clamp(S.pitch + (e.clientY - drag.y) * .004, -.35, 1.25); drag.x = e.clientX; drag.y = e.clientY; S.lookIdle = 0; });
const endDrag = e => { if (drag && e.pointerId === drag.id) drag = null; }; cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
// touch controls
const joyEl = $('joy'), knob = $('knob'); let jid = null;
function joyMove(e) { const r = joyEl.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const l = Math.hypot(dx, dy), m = 50; if (l > m) { dx *= m / l; dy *= m / l; } S.joy.x = dx / m; S.joy.y = -dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`; }
joyEl.addEventListener('pointerdown', e => { jid = e.pointerId; joyEl.setPointerCapture(jid); joyMove(e); });
joyEl.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e); });
const joyEnd = e => { if (e.pointerId !== jid) return; jid = null; S.joy.x = S.joy.y = 0; knob.style.transform = ''; }; joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
const tb = (id, down, up) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); down(b); }); if (up) { b.addEventListener('pointerup', () => up(b)); b.addEventListener('pointercancel', () => up(b)); } };
tb('bPhone', () => togglePhone());
tb('bAct', b => { if (S.myCar) S.hand = true; else { S.touchRun = !S.touchRun; b.classList.toggle('on', S.touchRun); } }, () => { S.hand = false; });
tb('bJump', () => { S.jumpQ = true; });
tb('bCar', () => { S.useQ = true; });
tb('bFire', () => { S.firing = true; trigger = true; }, () => { S.firing = false; });
tb('bAim', b => { S.aiming = !S.aiming; b.classList.toggle('on', S.aiming); });
tb('bWpn', () => { if (S.myCar) { S.station = S.station >= STATIONS.length - 1 ? -1 : S.station + 1; radioToast(); } else cycleWeapon(); });

// ---------- start ----------
const saved = loadSave();
if (saved) { $('cont').hidden = false; $('cont').textContent = 'Continue · $' + (saved.money || 0).toLocaleString('en-US'); $('play').textContent = 'New game'; }
function begin(fromSave) {
  initAudio(); S.playing = true; $('start').hidden = true; $('hud').hidden = false;
  if (fromSave) { applySave(saved); S.pos.set(-50, .2, 101.5); S.face = 0; S.yaw = Math.PI; setLatch('safe'); toast('Welcome back'); }
  else { wipeSave(); S.texts = []; S.outfit = null; text('Rico', 'Hey, it’s Rico. Meet me on the boardwalk, I’ve got work for you.', true); say('Rico', 'Hey, it’s Rico. Meet me on the boardwalk, I’ve got work for you.', 6); }
  setHelp(); money$(); renderStars();
  if (!matchMedia('(pointer:coarse)').matches) lock();
}
$('play').addEventListener('click', () => begin(false));
$('cont').addEventListener('click', () => begin(true));

// ---------- the player ----------
function onFoot(dt) {
  const free = S.playing && !S.shopOpen && !cineOn();
  let ix = 0, iz = 0;
  if (free) { ix = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + S.joy.x; iz = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) + S.joy.y; }
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const aim = S.aiming && S.weapon > 0;
  const spd = aim ? 2.8 : K.ShiftLeft || K.ShiftRight || S.touchRun ? 9.5 : 4.6;
  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw), v = S.vel, p = S.pos;
  const k = 1 - Math.exp(-(S.onGround ? 12 : 3) * dt);
  v.x += ((rx * ix + fx * iz) * spd - v.x) * k; v.z += ((rz * ix + fz * iz) * spd - v.z) * k;
  if (S.jumpQ && S.onGround && free) { v.y = 7; S.onGround = false; }
  v.y -= 22 * dt; p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt;
  collideCircle(p, .38);
  for (const c of cars) {
    const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > (c.hl ? 40 : 16) || p.y > (c.hl ? 3.2 : 1.4)) continue;
    const f2x = Math.sin(c.h), f2z = Math.cos(c.h), lf = dx * f2x + dz * f2z, ls = dx * f2z - dz * f2x, pf = (c.hl || 2.15) + .38 - Math.abs(lf), ps = (c.hw || .95) + .38 - Math.abs(ls);
    if (pf <= 0 || ps <= 0) continue;
    if (ps < pf) { const s = Math.sign(ls) * ps; p.x += f2z * s; p.z -= f2x * s; } else { const s = Math.sign(lf) * pf; p.x += f2x * s; p.z += f2z * s; }
    if (Math.abs(c.v) > 5 && S.playing) { S.health -= Math.abs(c.v) * 2.2; S.hurt = .6; v.set(f2x * c.v * .5 + Math.sign(ls || 1) * f2z * 4, 5, f2z * c.v * .5 - Math.sign(ls || 1) * f2x * 4); S.onGround = false; S.shake = .4; }
  }
  clampWalk(p);
  const g = ground(p.x, p.z, p.y); if (p.y <= g) { p.y = g; v.y = 0; S.onGround = true; } else if (p.y - g > .25) S.onGround = false;
  const hs = Math.hypot(v.x, v.z);
  if (aim || S.punchT > 0 || (S.firing && S.weapon > 0)) S.face += wrap(S.yaw + Math.PI - S.face) * (1 - Math.exp(-20 * dt));
  else if (hs > .4) S.face += wrap(Math.atan2(v.x, v.z) - S.face) * (1 - Math.exp(-14 * dt));
  pl.g.position.copy(p); pl.g.rotation.y = S.face; equipPlayerModel(S.weapon);
  animate(pl, hs, !S.onGround, dt, aim || (S.firing && S.weapon > 0), S.punchT);
  if (free) playerAttack(dt, trigger, S.firing);
  const nc = free && nearestCar(); $('prompt').hidden = !nc;
  if (nc) $('prompt').textContent = nc.driver && nc.kind !== 'parked' ? 'Press E to pull the driver out' : 'Press E to get in';
  if (S.useQ && nc) enterCar(nc);
}
function inCar(dt) {
  const c = S.myCar; let thr = 0, st = 0;
  if (S.playing && !S.freeze && !S.shopOpen) { thr = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) + S.joy.y; st = (K.KeyA || K.ArrowLeft ? 1 : 0) - (K.KeyD || K.ArrowRight ? 1 : 0) - S.joy.x; }
  thr = clamp(thr, -1, 1); st = clamp(st, -1, 1);
  if (c.dead) { thr = 0; }
  const hb = S.freeze ? true : K.Space || S.hand ? 'drift' : false;
  for (let s = 0; s < 2; s++) { drive(c, thr, st, hb, dt / 2, c.maxV); carStatic(c); }
  S.pos.set(c.x, 0, c.z); $('prompt').hidden = true;
  if (S.useQ && Math.abs(c.v) < 6 && !S.freeze) exitCar(false);
}

// ---------- frame ----------
const timer = new T.Timer(), tmp = new T.Vector3(), off = new T.Vector3(), camT = new T.Vector3().copy(S.pos);
let topT = 0;
// ---------- death: the body falls in slow motion, the colour drains, then the hospital ----------
function startDying() {
  if (S.myCar) exitCar(true);
  S.dying = 2.6; S.firing = S.aiming = false; $('prompt').hidden = true;
  Object.assign(pl, { x: S.pos.x, y: S.pos.y, z: S.pos.z }); pl.g.rotation.y = S.face;
  knock(pl, S.vel.x * .5, Math.max(1.5, S.vel.y), S.vel.z * .5, 99);
  banner('WASTED', 'The hospital bill was $100', '#e2483b', 4.5); sfx('wasted');
  document.body.classList.add('dying');
}
function dyingTick(dt) {
  fallTick(pl, dt); S.pos.set(pl.x, pl.y, pl.z);
  S.yaw += dt * .5; S.pitch += (.55 - S.pitch) * (1 - Math.exp(-1.5 * dt));
}
function finishDying() {
  S.dying = 0; pl.state = undefined; pl.g.rotation.set(0, S.face, 0);
  document.body.classList.remove('dying'); endRun('wasted', true); fade();
}
function step(dt) {
  dt *= S.slow || 1;
  const real = dt; if (S.dying > 0) { dt *= .4; S.dying -= real; if (S.dying <= 0) finishDying(); }
  S.t += dt; const t = S.t;
  if (S.playing && !S.shopOpen) S.hour = (S.hour + dt / 20 * (K.KeyT ? 30 : 1)) % 24;
  applyTime(); weatherTick(dt); S.crimeCD -= dt; S.lookIdle += dt; S.hurt = Math.max(0, S.hurt - dt);
  if (S.playing && !S.dying && !cineOn() && (interiorTick(dt) || safehouseTick(dt) || gunshopTick(dt) || clothesTick(dt))) S.useQ = false;
  // indoors, the city position is the door (state.js plPos)
  if (!S.inside) S.outside = null; else if (!S.outside) S.outside = doors().find(d => d.name === S.insideName) || null;
  const onWheel = boardwalkTick(dt);
  if (S.dying > 0) dyingTick(dt); else if (S.myCar) inCar(dt); else if (!onWheel) onFoot(dt);
  boardwalkPrompt();
  { const ip = interiorPrompt() || safehousePrompt() || gunshopPrompt() || clothesPrompt(); if (ip && !S.myCar) { $('prompt').hidden = false; $('prompt').textContent = ip; } }
  S.useQ = false; S.jumpQ = false; trigger = false;
  for (const c of cars) {
    if (c === S.myCar) continue;
    if ((c.ai || c.race) && c.driver && !c.dead) { if (!busTick(c, dt)) aiCar(c, dt); else drive(c, 0, 0, true, dt, 0); } else if (c.v !== 0 || c.yv || c.px || c.pz) drive(c, 0, 0, true, dt, 0);
    if (c.v !== 0 || c.yv || c.px || c.pz) carStatic(c);
  }
  carPairs(); skidsFrame(dt); streetDamageTick(dt);
  const P0 = plPos();
  for (const c of cars) {
    place(c, dt); if ((c.driver && !c.dead) || Math.abs(c.v) > 3) hitPeds(c);
    if (Math.abs(c.v) > 3) carHitsProps(c);
    if ((c.slip > .3 || c._sk?.on) && Math.abs(c.x - P0.x) < 120 && Math.abs(c.z - P0.z) < 120) skidTick(c, dt);
  }
  for (const p of peds) pedTick(p, dt);
  pigeonsTick(dt);
  if (!cineOn()) agentsTick(dt);
  if (S.playing) {
    policeTick(dt, t); missionTick(dt, t); activitiesTick(dt, t); phoneTick(dt);
    if ((topT -= dt) < 0) { topT = 2; trafficTop(); }
    doubleParkTick(dt); trafficCrimes(dt); streetEventsTick(dt); taxiHailTick(dt); deliveriesTick(dt); hangoutsTick(dt);
    if (S.health <= 0) { if (!(S.dying > 0)) startDying(); }
    else S.health = Math.min(S.health < 60 ? 60 : S.health, S.health + dt);
  }
  fxTick(dt); audioTick(t, copDist, camera, cars);
  // camera
  if (!S.playing) S.yaw += dt * .06;
  const aim = S.aiming && S.weapon > 0 && !S.myCar;
  const c = S.myCar;
  if (c) tmp.set(c.x, 1.7, c.z);
  else if (aim) tmp.set(S.pos.x + Math.cos(S.yaw) * .95, S.pos.y + 1.6, S.pos.z - Math.sin(S.yaw) * .95);
  else tmp.set(S.pos.x, S.pos.y + 1.6, S.pos.z);
  camT.lerp(tmp, 1 - Math.exp(-(c ? 14 : aim ? 20 : 10) * dt));
  const sp = c ? Math.min(Math.abs(c.v), 42) / 42 : 0;
  if (c && S.lookIdle > 1.2 && c.v > 2) { S.yaw += wrap(c.h - c.sa * .6 + Math.PI - S.yaw) * (1 - Math.exp(-(2.2 + sp * 1.5) * dt)); S.pitch += (.24 - sp * .07 - S.pitch) * (1 - Math.exp(-2 * dt)); }
  const want = c ? 8.3 + sp * sp * 3.4 : aim ? 3.3 : (Math.hypot(S.vel.x, S.vel.z) > 6 ? 6.2 : 5.4);
  S.camDist += (want - S.camDist) * (1 - Math.exp(-(aim ? 10 : 3) * dt));
  off.set(Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), Math.cos(S.yaw) * Math.cos(S.pitch));
  let dist = S.camDist;
  // other vehicles block the camera too, or it ends up inside a bus
  const near = []; for (const k of cars) if (k !== c && !k.dead && Math.abs(k.x - camT.x) < 22 && Math.abs(k.z - camT.z) < 22) near.push(k);
  const inCarBox = q => { for (const k of near) { const dx = q.x - k.x, dz = q.z - k.z, fx = Math.sin(k.h), fz = Math.cos(k.h); if (q.y < (k.hl ? 3.6 : 1.8) && Math.abs(dx * fx + dz * fz) < (k.hl || 2.2) + .35 && Math.abs(dx * fz - dz * fx) < (k.hw || .95) + .35) return true; } return false; };
  for (let s = 1; s <= 24; s++) { tmp.copy(camT).addScaledVector(off, S.camDist * s / 24); if (solid(tmp) || tmp.y < .3 || inCarBox(tmp)) { dist = Math.max(.8, S.camDist * (s - 1) / 24); break; } }
  camera.position.copy(camT).addScaledVector(off, dist); camera.lookAt(camT);
  if (S.shake > 0) { S.shake = Math.max(0, S.shake - dt * 1.5); camera.position.x += R(-1, 1) * S.shake * .3; camera.position.y += R(-1, 1) * S.shake * .3; }
  const fov = aim ? 48 : 62 + sp * 13;
  if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); }
  cineTick(dt, camera, scene);
  cullFar(camera.position, dt);
  sky.position.copy(camera.position);
  const F = plPos(), Sh = S.inside ? S.pos : F; // the shadow map covers the room you are in, so its walls keep the sun out
  sun.position.set(Sh.x, 0, Sh.z).addScaledVector(lightDir, 160); sun.target.position.set(Sh.x, 0, Sh.z); lampsTick(dt, F.x, F.z);
  if (c && nf > .05) { const fx = Math.sin(c.h), fz = Math.cos(c.h); headlight.position.set(c.x + fx * 2.2, 1, c.z + fz * 2.2); headlight.target.position.set(c.x + fx * 22, 0, c.z + fz * 22); headlight.intensity = nf * 70; } else headlight.intensity = 0;
  seaTick(t); worldTick(t);
  for (const k of smokeStacks) if (Math.random() < dt * 5 && Math.hypot(k.x - F.x, k.z - F.z) < 260) smoke(k.x, k.y, k.z, false);
  if (S.playing) { hudTick(dt); drawMap(getBlips().concat(activityBlips()), cars.filter(k => k.police && !k.dead && k.driver), agents.filter(a => (a.team === 'gang' && a.state !== 'down') || (a.team === 'cop' && S.wanted > 0 && a.state !== 'down')), t, dt); }
}
function frame(ts) { timer.update(ts); const dt = Math.max(0, Math.min(timer.getDelta(), .05)); if (!S.paused) { step(dt); render(); } requestAnimationFrame(frame); }
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
window.__game = { S, pl, cars, peds, agents, step, begin, save, camera, fire: () => { trigger = true; S.firing = true; } };
frame();
if (new URLSearchParams(location.search).has('bench')) import('./bench.js').then(m => m.startBench());
