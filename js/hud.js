// Everything drawn over the 3D view: money, stars, objective, dialogue, minimap, speed, weapon, radio.
import { $, clamp } from './util.js';
import { S, plPos } from './state.js';
import { mapBase, district, CITY, MAPW } from './world.js';
import { WEAPONS } from './combat.js';
import { stationName, speak } from './audio.js';
import { portraits } from './assets.js';
import { route } from './gps.js';
import { streetAt } from './streets.js';

let starEls, sayT = 0, bannerT = 0, resultT = 0, areaT = 0, toastT = 0, lastD = '', lastSt = '', mc;
export function initHUD() { starEls = [...$('stars').children]; mc = $('map').getContext('2d'); }
export function say(who, text, dur = 7) {
  speak(who, text);
  const el = $('say'); el.innerHTML = ''; const src = portraits[who.toLowerCase()];
  if (src) { const im = document.createElement('img'); im.src = src; im.alt = who; el.append(im); }
  const b = document.createElement('b'); b.textContent = who + ': '; el.append(b, text); el.hidden = false; sayT = dur;
}
export function banner(title, sub, color, dur = 4) { $('bt').textContent = title; $('bt').style.color = color; $('bs').textContent = sub; $('banner').hidden = false; bannerT = dur; }
// The end-of-mission card: title, subtitle, stat rows [label, value, total?] and a hint line (may hold <kbd>).
export function results(title, color, sub, rows = [], hint = '', dur = 7) {
  $('rt').textContent = title; $('rt').style.color = color; $('rn').textContent = sub;
  const ul = $('rs'); ul.innerHTML = '';
  rows.forEach(([k, v, total], i) => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
    a.textContent = k; b.textContent = v; li.append(a, b); if (total) li.className = 'total'; li.style.animationDelay = (.35 + i * .22) + 's'; ul.append(li);
  });
  $('rh').innerHTML = hint; $('rh').hidden = !hint;
  const el = $('result'); el.hidden = true; void el.offsetWidth; el.hidden = false; resultT = dur; $('banner').hidden = true; bannerT = 0;
}
export const hideResults = () => { $('result').hidden = true; resultT = 0; };
export const resultsOpen = () => resultT > 0;
export function toast(text) { const el = $('toast'); el.textContent = text; el.hidden = false; toastT = 3; }
export function fade() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 1.2s'; f.style.opacity = 0; })); }
export function renderStars() {
  if (!starEls) return;
  starEls.forEach((s, i) => s.classList.toggle('on', i < S.wanted)); $('stars').classList.toggle('flash', S.wanted > 0 && S.escape > 1.5);
}
export const money$ = () => { $('money').textContent = '$' + S.money.toLocaleString('en-US'); };
export function setObjective(text, target) {
  objT = text ? target || null : null;
  const el = $('obj'); if (!text || !S.playing) { el.hidden = true; return; }
  el.textContent = text;
  if (target) { const p = plPos(), e = document.createElement('em'); e.textContent = Math.round(Math.hypot(target.x - p.x, target.z - p.z)) + ' m'; el.append(e); }
  el.hidden = false;
}
export function setHelp() {
  $('help').innerHTML = S.myCar
    ? '<kbd>W</kbd><kbd>S</kbd> drive · <kbd>A</kbd><kbd>D</kbd> steer · <kbd>Space</kbd> handbrake · <kbd>R</kbd> radio · <kbd>E</kbd> get out'
    : '<kbd>WASD</kbd> move · <kbd>Shift</kbd> run · <kbd>E</kbd> car · <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> weapon · right mouse aim · click attack';
  const a = $('bAct'); a.textContent = S.myCar ? 'BRAKE' : 'RUN'; a.classList.toggle('on', !S.myCar && S.touchRun);
}
export function hudTick(dt) {
  const F = plPos(), dn = S.inside ? S.insideName : district(F.x, F.z), area = $('area');
  // the district, and the street you are on: both shown for a few seconds when either changes
  const st = S.inside ? null : streetAt(F.x, F.z);
  if (dn !== lastD || (st && st !== lastSt)) { lastD = dn; if (st) lastSt = st; $('dname').textContent = dn; $('sname').textContent = S.inside ? '' : lastSt; area.style.opacity = 1; areaT = 4; }
  if ((areaT -= dt) < 0) area.style.opacity = 0;
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').hidden = true;
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
  if (resultT > 0 && (resultT -= dt) <= 0) $('result').hidden = true;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;
  $('speed').hidden = !S.myCar; if (S.myCar) $('kmh').textContent = Math.round(Math.abs(S.myCar.v) * 3.6);
  if (S.myCar) { const h = $('carhp'); h.style.width = clamp(S.myCar.hp, 0, 100) + '%'; h.style.background = S.myCar.hp < 35 ? '#ff7a35' : '#fff4e6'; }
  $('hp').firstElementChild.style.width = clamp(S.health, 0, 100) + '%';
  $('ar').firstElementChild.style.width = clamp(S.armor, 0, 100) + '%';
  const w = WEAPONS[S.weapon]; $('wname').textContent = w.name; $('wammo').textContent = w.key ? S.ammo[w.key] : '';
  $('cross').hidden = !(S.playing && !S.myCar && S.weapon > 0 && !S.shopOpen); $('cross').classList.toggle('aim', S.aiming);
  $('hurt').style.opacity = clamp(S.hurt * 1.4 + (S.health < 30 ? .25 + Math.sin(performance.now() / 200) * .1 : 0), 0, 1);
  const hh = Math.floor(S.hour), mm = Math.floor(S.hour % 1 * 60); $('clock').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  $('stars').classList.toggle('flash', S.wanted > 0 && S.escape > 1.5);
}
export function radioToast() { if (S.myCar) toast('♪ ' + stationName()); }

// ---------- minimap ----------
// A rounded rectangle that turns with the camera, the player a little below centre so more of the road ahead
// shows, zooming out as the car speeds up. The GPS route runs along the roads: yellow to a mission target,
// purple to the player's own waypoint (set on the pause map, M).
const MS = 2, MW = MAPW, W = 480, H = 300, CX = 240, CY = 188;
let zoom = 2.5, objT = null, gps = null, gpsT = 0, gpsCol = '#ffd23f';
export const gpsTarget = () => objT || S.waypoint || null;
function toMap(x, z) {
  const T0 = plPos(), dx = (x - T0.x) * zoom, dz = (z - T0.z) * zoom, cy = Math.cos(S.yaw), sy = Math.sin(S.yaw);
  return [dx * cy - dz * sy, dx * sy + dz * cy];
}
// pull a point onto the frame's edge, keeping its direction from the player
function edge(sx, sz, m = 12) { const k = Math.min(1, (CX - m) / Math.abs(sx || 1e-6), (sz < 0 ? CY - m : H - CY - m) / Math.abs(sz || 1e-6)); return [sx * k, sz * k, k < 1]; }
function blip(x, z, col, r, edgeOk, letter) {
  let [sx, sz] = toMap(x, z), out; [sx, sz, out] = edge(sx, sz); if (out && !edgeOk) return;
  mc.beginPath(); mc.arc(CX + sx, CY + sz, r, 0, 7); mc.fillStyle = col; mc.fill(); mc.lineWidth = 2.5; mc.strokeStyle = '#1c1222'; mc.stroke();
  if (letter) { mc.fillStyle = '#1c1222'; mc.font = '800 15px Archivo, sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle'; mc.fillText(letter, CX + sx, CY + 1 + sz); }
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
export function waypointFlag(c, x, y, s = 1) { c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#b26bff'; c.strokeStyle = '#1c1222'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.fillRect(-3, -6, 2, 12); c.beginPath(); c.moveTo(-1, -6); c.lineTo(6, -3); c.lineTo(-1, 0); c.fill(); c.restore(); }
export function drawMap(blips, cops, gang, t, dt = .016) {
  const T0 = plPos(), sp = S.myCar ? Math.abs(S.myCar.v) : 0;
  zoom += ((S.myCar ? 2.5 - Math.min(sp, 34) / 34 * 1.15 : 2.5) - zoom) * Math.min(1, dt * 2);
  // the GPS: refresh the route now and then, and clear a waypoint once it is reached
  if (S.waypoint && Math.hypot(S.waypoint.x - T0.x, S.waypoint.z - T0.z) < 14) { S.waypoint = null; gps = null; }
  const tg = gpsTarget();
  if ((gpsT -= dt) < 0 || (gps && !tg)) { gpsT = .4; gps = tg && Math.hypot(tg.x - T0.x, tg.z - T0.z) > 30 ? route(T0.x, T0.z, tg.x, tg.z) : null; gpsCol = objT ? '#ffd23f' : '#b26bff'; }
  mc.clearRect(0, 0, W, H); mc.save(); rr(mc, 0, 0, W, H, 14); mc.clip();
  mc.fillStyle = '#4f86a6'; mc.fillRect(0, 0, W, H);
  mc.save(); mc.translate(CX, CY); mc.rotate(S.yaw); mc.scale(zoom / MS, zoom / MS); mc.drawImage(mapBase, -(T0.x + MW / 2) * MS, -(T0.z + MW / 2) * MS); mc.restore();
  if (gps) {
    mc.beginPath(); gps.forEach((q, i) => { const [x, z] = toMap(q.x, q.z); i ? mc.lineTo(CX + x, CY + z) : mc.moveTo(CX + x, CY + z); });
    mc.lineJoin = mc.lineCap = 'round'; mc.strokeStyle = 'rgba(28,18,34,.55)'; mc.lineWidth = 11; mc.stroke(); mc.strokeStyle = gpsCol; mc.lineWidth = 7; mc.stroke();
  }
  for (const b of blips) blip(b.x, b.z, b.col, b.letter ? 11 : 9, b.edge, b.letter);
  if (S.waypoint) { let [sx, sz] = toMap(S.waypoint.x, S.waypoint.z); [sx, sz] = edge(sx, sz); waypointFlag(mc, CX + sx, CY + sz); }
  for (const g of gang) blip(g.x, g.z, '#e2483b', 6, false);
  if (S.wanted > 0) for (const c of cops) blip(c.x, c.z, Math.sin(t * 14) > 0 ? '#ff3b3b' : '#3b7bff', 6, false);
  // north, on the rim
  { let [sx, sz] = toMap(T0.x, T0.z - 5000); [sx, sz] = edge(sx, sz, 14); mc.beginPath(); mc.arc(CX + sx, CY + sz, 10, 0, 7); mc.fillStyle = '#1c1222'; mc.fill(); mc.fillStyle = '#fff'; mc.font = '800 13px Archivo, sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle'; mc.fillText('N', CX + sx, CY + sz + 1); }
  mc.restore();
  const a = (S.myCar ? S.myCar.h : S.face) - S.yaw; mc.save(); mc.translate(CX, CY); mc.rotate(Math.atan2(Math.cos(a), Math.sin(a)));
  mc.beginPath(); mc.moveTo(16, 0); mc.lineTo(-10, 10); mc.lineTo(-5, 0); mc.lineTo(-10, -10); mc.closePath(); mc.fillStyle = '#ff7a35'; mc.strokeStyle = '#fff'; mc.lineWidth = 3; mc.fill(); mc.stroke(); mc.restore();
}
