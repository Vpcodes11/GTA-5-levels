// Everything drawn over the 3D view: money, stars, objective, dialogue, minimap, speed, weapon, radio.
import { $, clamp } from './util.js';
import { S, plPos } from './state.js';
import { mapBase, district, CITY, MAPW } from './world.js';
import { WEAPONS } from './combat.js';
import { stationName, speak } from './audio.js';
import { portraits } from './assets.js';

let starEls, sayT = 0, bannerT = 0, areaT = 0, toastT = 0, lastD = '', mc;
export function initHUD() { starEls = [...$('stars').children]; mc = $('map').getContext('2d'); }
export function say(who, text, dur = 7) {
  speak(who, text);
  const el = $('say'); el.innerHTML = ''; const src = portraits[who.toLowerCase()];
  if (src) { const im = document.createElement('img'); im.src = src; im.alt = who; el.append(im); }
  const b = document.createElement('b'); b.textContent = who + ': '; el.append(b, text); el.hidden = false; sayT = dur;
}
export function banner(title, sub, color, dur = 4) { $('bt').textContent = title; $('bt').style.color = color; $('bs').textContent = sub; $('banner').hidden = false; bannerT = dur; }
export function toast(text) { const el = $('toast'); el.textContent = text; el.hidden = false; toastT = 3; }
export function fade() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 1.2s'; f.style.opacity = 0; })); }
export function renderStars() {
  if (!starEls) return;
  starEls.forEach((s, i) => s.classList.toggle('on', i < S.wanted)); $('stars').classList.toggle('flash', S.wanted > 0 && S.escape > 1.5);
}
export const money$ = () => { $('money').textContent = '$' + S.money.toLocaleString('en-US'); };
export function setObjective(text, target) {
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
  const F = plPos(), dn = district(F.x, F.z), area = $('area');
  if (dn !== lastD) { lastD = dn; $('dname').textContent = dn; area.style.opacity = 1; areaT = 4; }
  if ((areaT -= dt) < 0) area.style.opacity = 0;
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').hidden = true;
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;
  $('speed').hidden = !S.myCar; if (S.myCar) $('kmh').textContent = Math.round(Math.abs(S.myCar.v) * 3.6);
  if (S.myCar) { const h = $('carhp'); h.style.width = clamp(S.myCar.hp, 0, 100) + '%'; h.style.background = S.myCar.hp < 35 ? '#ff7a35' : '#fff4e6'; }
  $('hp').firstElementChild.style.width = clamp(S.health, 0, 100) + '%';
  $('ar').firstElementChild.style.width = clamp(S.armor, 0, 100) + '%'; $('ar').hidden = S.armor <= 0;
  const w = WEAPONS[S.weapon]; $('wname').textContent = w.name; $('wammo').textContent = w.key ? S.ammo[w.key] : '';
  $('cross').hidden = !(S.playing && !S.myCar && S.weapon > 0 && !S.shopOpen); $('cross').classList.toggle('aim', S.aiming);
  $('hurt').style.opacity = clamp(S.hurt * 1.4 + (S.health < 30 ? .25 + Math.sin(performance.now() / 200) * .1 : 0), 0, 1);
  const hh = Math.floor(S.hour), mm = Math.floor(S.hour % 1 * 60); $('clock').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  $('stars').classList.toggle('flash', S.wanted > 0 && S.escape > 1.5);
}
export function radioToast() { if (S.myCar) toast('♪ ' + stationName()); }

// ---------- minimap ----------
const MS = 2, MW = MAPW;
function toMap(x, z) {
  const T0 = plPos(), dx = (x - T0.x) * 2.5, dz = (z - T0.z) * 2.5, cy = Math.cos(S.yaw), sy = Math.sin(S.yaw);
  return [dx * cy - dz * sy, dx * sy + dz * cy];
}
function blip(x, z, col, r, edge, letter) {
  let [sx, sz] = toMap(x, z); const l = Math.hypot(sx, sz);
  if (l > 160) { if (!edge) return; sx *= 160 / l; sz *= 160 / l; }
  mc.beginPath(); mc.arc(180 + sx, 180 + sz, r, 0, 7); mc.fillStyle = col; mc.fill(); mc.lineWidth = 2.5; mc.strokeStyle = '#1c1222'; mc.stroke();
  if (letter) { mc.fillStyle = '#1c1222'; mc.font = '800 15px Archivo, sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle'; mc.fillText(letter, 180 + sx, 181 + sz); }
}
export function drawMap(blips, cops, gang, t) {
  const T0 = plPos(); mc.clearRect(0, 0, 360, 360); mc.save(); mc.beginPath(); mc.arc(180, 180, 180, 0, 7); mc.clip();
  mc.save(); mc.translate(180, 180); mc.rotate(S.yaw); mc.scale(1.25, 1.25); mc.drawImage(mapBase, -(T0.x + MW / 2) * MS, -(T0.z + MW / 2) * MS); mc.restore();
  for (const b of blips) blip(b.x, b.z, b.col, b.letter ? 11 : 9, b.edge, b.letter);
  for (const g of gang) blip(g.x, g.z, '#e2483b', 6, false);
  if (S.wanted > 0) for (const c of cops) blip(c.x, c.z, Math.sin(t * 14) > 0 ? '#ff3b3b' : '#3b7bff', 6, false);
  mc.restore();
  const a = (S.myCar ? S.myCar.h : S.face) - S.yaw; mc.save(); mc.translate(180, 180); mc.rotate(Math.atan2(Math.cos(a), Math.sin(a)));
  mc.beginPath(); mc.moveTo(16, 0); mc.lineTo(-10, 10); mc.lineTo(-5, 0); mc.lineTo(-10, -10); mc.closePath(); mc.fillStyle = '#ff7a35'; mc.strokeStyle = '#fff'; mc.lineWidth = 3; mc.fill(); mc.stroke(); mc.restore();
}
