// The pause map (M) and the weapon wheel (hold Tab).
// Pause map: the whole city with district names, every blip and the GPS route; drag to pan, scroll to zoom,
// click to set a waypoint (click it again, or right-click, to clear it). The game stops while it is open.
// Weapon wheel: time slows to a crawl; move the mouse towards a weapon and let go of Tab to pick it.
import { $, clamp } from './util.js';
import { S, plPos } from './state.js';
import { mapBase, MAPW } from './world.js';
import { WEAPONS } from './combat.js';
import { route } from './gps.js';
import { gpsTarget, waypointFlag, toast } from './hud.js';
import { pauseAudio, sfx } from './audio.js';

const MS = 2;
const AREAS = [['Downtown', 0, -30], ['Midtown', -40, 60], ['Old Mission', -125, -10], ['Palm Grove', -180, 20], ['Palmera Heights', -10, -172],
  ['Ironworks', 240, -130], ['Port Sunreach', 240, 30], ['Sunreach Docks', 250, 200], ['Coral Strand', -40, 145]];
const LEGEND = [['#ffd23f', '', 'Story mission'], ['#4aa3ff', 'G', 'Bullseye Arms'], ['#e07bd0', 'C', 'Bay Threads clothes'], ['#5ad17a', 'R', 'Fresh Coat respray'], ['#ffffff', 'H', 'Safehouse'],
  ['#ff5fa2', 'S', 'Street race'], ['#7fd6ff', 'T', 'Taxi stand'], ['#b26bff', '', 'Your waypoint']];
let el = null, cv, c, blipsOf = () => [], view = { x: 0, z: 0, s: 1 }, drag = null, raf = 0;
export const mapOpen = () => !!(el && !el.hidden);

function build() {
  el = document.createElement('div'); el.id = 'pmap'; el.hidden = true;
  el.innerHTML = '<canvas></canvas><header><b>MAP</b><span>PAUSED</span></header><aside><h3>Legend</h3><ul></ul></aside><p>Drag to move · Scroll to zoom · Click to set a waypoint · <kbd>C</kbd> centre · <kbd>M</kbd> back to the game</p>';
  document.body.append(el); cv = el.querySelector('canvas'); c = cv.getContext('2d');
  el.querySelector('ul').innerHTML = LEGEND.map(([col, l, name]) => `<li><i style="background:${col}">${l}</i>${name}</li>`).join('');
  cv.addEventListener('wheel', e => { e.preventDefault(); const [wx, wz] = toWorld(e.offsetX, e.offsetY), k = Math.exp(-e.deltaY * .0015); view.s = clamp(view.s * k, .5, 8); const [ax, az] = toWorld(e.offsetX, e.offsetY); view.x += wx - ax; view.z += wz - az; }, { passive: false });
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vz: view.z, moved: false, btn: e.button }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; if (drag.moved) { view.x = drag.vx - dx / view.s; view.z = drag.vz - dy / view.s; } });
  cv.addEventListener('pointerup', e => {
    if (drag && !drag.moved) {
      if (drag.btn === 2) clearWaypoint();
      else { const [x, z] = toWorld(e.offsetX, e.offsetY), w = S.waypoint; if (w && Math.hypot(w.x - x, w.z - z) * view.s < 16) clearWaypoint(); else { S.waypoint = { x, z }; sfx('click'); } }
    }
    drag = null;
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (!mapOpen()) return;
    const step = 60 / view.s;
    if (e.code === 'KeyM' || e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) closeMap(); }
    else if (e.code === 'KeyC') { const p = plPos(); view.x = p.x; view.z = p.z; }
    else if (e.code === 'Delete' || e.code === 'Backspace') clearWaypoint();
    else if (e.code === 'KeyW' || e.code === 'ArrowUp') view.z -= step; else if (e.code === 'KeyS' || e.code === 'ArrowDown') view.z += step;
    else if (e.code === 'KeyA' || e.code === 'ArrowLeft') view.x -= step; else if (e.code === 'KeyD' || e.code === 'ArrowRight') view.x += step;
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') view.s = clamp(view.s * 1.25, .5, 8); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') view.s = clamp(view.s / 1.25, .5, 8);
  });
}
function clearWaypoint() { if (S.waypoint) { S.waypoint = null; sfx('click'); } }
const toScreen = (x, z) => [(x - view.x) * view.s + cv.width / 2 / devicePixelRatio, (z - view.z) * view.s + cv.height / 2 / devicePixelRatio];
const toWorld = (sx, sy) => [(sx - cv.width / 2 / devicePixelRatio) / view.s + view.x, (sy - cv.height / 2 / devicePixelRatio) / view.s + view.z];

export function openMap(blips) {
  if (!el) build(); if (mapOpen()) return;
  blipsOf = blips; const p = plPos(); view = { x: p.x, z: p.z, s: Math.min(innerWidth, innerHeight) / 420 };
  S.paused = true; S.firing = S.aiming = false; pauseAudio(true); el.hidden = false; document.body.classList.add('paused');
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  const loop = () => { if (!mapOpen()) return; draw(); raf = requestAnimationFrame(loop); }; loop();
}
export function closeMap() { if (!mapOpen()) return; el.hidden = true; S.paused = false; pauseAudio(false); cancelAnimationFrame(raf); document.body.classList.remove('paused'); }

function draw() {
  const dpr = devicePixelRatio || 1, w = innerWidth, h = innerHeight;
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#3f7896'; c.fillRect(0, 0, w, h);
  const [x0, y0] = toScreen(-MAPW / 2, -MAPW / 2); c.imageSmoothingEnabled = view.s < 3; c.drawImage(mapBase, x0, y0, MAPW * view.s, MAPW * view.s);
  c.fillStyle = 'rgba(20,16,30,.12)'; c.fillRect(0, 0, w, h);
  // district names
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [n, x, z] of AREAS) { const [sx, sy] = toScreen(x, z); c.font = `400 ${clamp(10 + view.s * 6, 12, 30)}px Anton, Impact, sans-serif`; c.lineWidth = 4; c.strokeStyle = 'rgba(28,18,34,.55)'; c.strokeText(n.toUpperCase(), sx, sy); c.fillStyle = 'rgba(255,244,230,.92)'; c.fillText(n.toUpperCase(), sx, sy); }
  // the GPS route
  const p = plPos(), tg = gpsTarget();
  if (tg) {
    const pts = route(p.x, p.z, tg.x, tg.z); c.beginPath(); pts.forEach((q, i) => { const [sx, sy] = toScreen(q.x, q.z); i ? c.lineTo(sx, sy) : c.moveTo(sx, sy); });
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = 'rgba(28,18,34,.5)'; c.lineWidth = 8; c.stroke(); c.strokeStyle = tg === S.waypoint ? '#b26bff' : '#ffd23f'; c.lineWidth = 5; c.stroke();
  }
  for (const b of blipsOf()) {
    const [sx, sy] = toScreen(b.x, b.z); c.beginPath(); c.arc(sx, sy, b.letter ? 11 : 9, 0, 7); c.fillStyle = b.col; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#1c1222'; c.stroke();
    if (b.letter) { c.fillStyle = '#1c1222'; c.font = '800 14px Archivo, sans-serif'; c.fillText(b.letter, sx, sy + 1); }
  }
  if (S.waypoint) { const [sx, sy] = toScreen(S.waypoint.x, S.waypoint.z); waypointFlag(c, sx, sy, 1.2); }
  // the player
  const [px, py] = toScreen(p.x, p.z), a = S.myCar ? S.myCar.h : S.face;
  c.save(); c.translate(px, py); c.rotate(Math.atan2(Math.cos(a), Math.sin(a)));
  c.beginPath(); c.moveTo(14, 0); c.lineTo(-9, 9); c.lineTo(-4, 0); c.lineTo(-9, -9); c.closePath(); c.fillStyle = '#ff7a35'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.fill(); c.stroke(); c.restore();
}

// ---------- weapon wheel ----------
let wh = null, pick = 0, aimX = 0, aimY = 0;
const SLOT_ANG = [Math.PI, -Math.PI / 2, 0];             // fists on the left, pistol at the top, SMG on the right
export const wheelOpen = () => !!(wh && !wh.hidden);
function buildWheel() {
  wh = document.createElement('div'); wh.id = 'wheel'; wh.hidden = true;
  wh.innerHTML = WEAPONS.map((w, i) => `<div class="slot" data-i="${i}" style="--a:${SLOT_ANG[i]}rad"><b></b><span></span></div>`).join('') + '<div class="mid"><b></b><span></span></div>';
  document.body.append(wh);
  addEventListener('mousemove', e => { if (!wheelOpen()) return; if (document.pointerLockElement) { aimX += e.movementX; aimY += e.movementY; } else { aimX = e.clientX - innerWidth / 2; aimY = e.clientY - innerHeight / 2; } const l = Math.hypot(aimX, aimY); if (l > 120) { aimX *= 120 / l; aimY *= 120 / l; } if (l > 30) choose(Math.atan2(aimY, aimX)); });
}
function choose(ang) {
  let best = pick, bd = 9; SLOT_ANG.forEach((a, i) => { if (!S.owned[i]) return; const d = Math.abs(Math.atan2(Math.sin(ang - a), Math.cos(ang - a))); if (d < bd) { bd = d; best = i; } });
  if (best !== pick) { pick = best; sfx('click'); paint(); }
}
function paint() {
  wh.querySelectorAll('.slot').forEach((s, i) => { const w = WEAPONS[i]; s.classList.toggle('on', i === pick); s.classList.toggle('locked', !S.owned[i]); s.querySelector('b').textContent = w.name; s.querySelector('span').textContent = !S.owned[i] ? 'Not owned' : w.key ? S.ammo[w.key] + ' rounds' : ''; });
  const w = WEAPONS[pick]; wh.querySelector('.mid b').textContent = w.name; wh.querySelector('.mid span').textContent = w.key ? S.ammo[w.key] + ' rounds' : 'Unarmed';
}
export function openWheel() { if (!wh) buildWheel(); if (wheelOpen() || S.myCar || !S.playing) return; pick = S.weapon; aimX = aimY = 0; S.slow = .25; S.firing = S.aiming = false; paint(); wh.hidden = false; }
export function closeWheel() { if (!wheelOpen()) return; wh.hidden = true; S.slow = 1; if (S.owned[pick] && pick !== S.weapon) { S.weapon = pick; toast(WEAPONS[pick].name); } }
