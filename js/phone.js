// The phone: call the cast, read their texts, check your progress. N opens and closes it (PHONE on touch
// screens). Up/down or W/S choose, Enter/E/right open, Backspace/left/Esc go back.
// A call to whoever has the next job marks it on the map; texts arrive after each job and are saved.
import { S } from './state.js';
import { $ } from './util.js';
import { sfx, stopVoice } from './audio.js';
import { say, toast } from './hud.js';
import { cineOn } from './cutscene.js';

// missions.js fills these in: the next job { name, giver, start } or null, the hidden cash total, the cast met so far
export const phoneHooks = { job: () => null, cashTotal: () => 0, jobs: () => 0 };

const CONTACTS = [
  { who: 'Rico', from: 0, gone: 8 },
  { who: 'Dee', from: 4 },
  { who: 'Officer Hale', from: 8 },
];
// what each of them says on the phone: about the job they have for you, or when they have nothing
const CALLS = {
  Rico: { job: ['Yeah, I got work. I’m putting it on your map, come find me.'], idle: ['Not now, I’m busy. I’ll call you.'] },
  Dee: { job: ['You ready? I’m sending you the spot. Don’t keep me waiting.'], idle: ['Lie low for a bit. I’ll text you when there’s something.'],
    done: ['We did it. The whole bay, and nobody left to answer to. Enjoy the view.'] },
  'Officer Hale': { job: ['Not on this line. The spot’s on your map. Come in person.'], idle: ['Don’t call me. I’ll call you.'] },
};
// the text each giver sends about their next job
const NOTE = {
  Rico: n => `Got a job for you: ${n}. Meet me at the marker.`,
  Dee: n => `${n}. Marker’s on your map. Come alone.`,
  'Officer Hale': n => `${n}. You know where to find me.`,
};

let open = false, screen = 'home', sel = 0, homeSel = 0, thread = null, call = null;
export const phoneOpen = () => open;

// ---------- texts ----------
export function text(from, body, quiet) {
  S.texts = S.texts || []; S.texts.push({ from, body, read: false, h: S.hour });
  if (S.texts.length > 40) S.texts.splice(0, S.texts.length - 40);
  if (!quiet) { sfx('beep'); toast('New message from ' + from + ' · N to read'); }
  if (open) render();
}
// a text from the giver of the job now open, after a job is done
export function jobText() {
  const j = phoneHooks.job(); if (!j) return;
  setTimeout(() => text(j.giver, (NOTE[j.giver] || NOTE.Dee)(j.name)), 9000);
}
const unread = () => (S.texts || []).filter(t => !t.read).length;

// ---------- calls ----------
function dial(c) {
  const j = phoneHooks.job(), done = !j && phoneHooks.jobs() > 0 && S.missionIdx >= phoneHooks.jobs();
  if (c.gone !== undefined && S.missionIdx >= c.gone) { call = { who: c.who, t: 2.2, lines: [], dead: true }; sfx('beep'); return; }
  const L = CALLS[c.who], lines = j && j.giver === c.who ? L.job : done && L.done ? L.done : L.idle;
  call = { who: c.who, t: 1.6, lines: lines.slice(), mark: j && j.giver === c.who ? j.start : null }; sfx('beep');
}
function callTick(dt) {
  if (!call) return;
  if ((call.t -= dt) > 0) return;
  if (call.dead) { toast('The number you have dialled is not in service.'); call = null; render(); return; }
  if (call.lines.length) { const line = call.lines.shift(); say(call.who, line, 5); call.t = 4.6; render(); return; }
  if (call.mark) { S.waypoint = { x: call.mark.x, z: call.mark.z }; toast('Marked on your map'); }
  call = null; render();
}
function hangUp() { if (call) { call = null; stopVoice(); } }

// ---------- screens ----------
function items() {
  if (screen === 'home') { const n = unread(); return [
    { label: 'Contacts', icon: 'C', go: () => go('contacts') },
    { label: 'Messages', icon: 'M', badge: n || '', go: () => go('messages') },
    { label: 'Stats', icon: 'S', go: () => go('stats') }]; }
  if (screen === 'contacts') return CONTACTS.filter(c => S.missionIdx >= c.from).map(c => ({ label: c.who, sub: call && call.who === c.who ? 'Calling…' : 'Call', go: () => { if (!call) dial(c); render(); } }));
  if (screen === 'messages') {
    const T = (S.texts || []).slice().reverse();
    if (!T.length) return [{ label: 'No messages', sub: '' }];
    return T.map(t => ({ label: t.from, sub: t.body, unread: !t.read, go: () => { thread = t; t.read = true; go('read'); } }));
  }
  if (screen === 'read') return thread ? [{ label: thread.from, sub: thread.body, long: true }] : [];
  if (screen === 'stats') {
    const jobs = phoneHooks.jobs(), st = S.stats || { shots: 0, hits: 0 }, races = Object.keys(S.best || {}).filter(k => k !== 'taxi');
    const rows = [
      ['Story', Math.min(S.missionIdx, jobs) + ' / ' + jobs + ' jobs (' + Math.round(Math.min(S.missionIdx, jobs) / (jobs || 1) * 100) + '%)'],
      ['Money', '$' + S.money.toLocaleString('en-US')],
      ['Hidden cash', (S.collected || []).length + ' / ' + phoneHooks.cashTotal() + ' found'],
      ...races.map(r => ['Best: ' + r, S.best[r].toFixed(1) + ' s']),
      ['Taxi', (S.best?.taxi || 0) + ' fares in one shift'],
      ['Accuracy', st.shots ? Math.round(st.hits / st.shots * 100) + '% of ' + st.shots + ' shots' : 'no shots fired'],
    ];
    return rows.map(([k, v]) => ({ label: k, sub: v, stat: true }));
  }
  return [];
}
const TITLES = { home: 'Sunreach', contacts: 'Contacts', messages: 'Messages', read: 'Message', stats: 'Stats' };
function go(s) { if (screen === 'home') homeSel = sel; screen = s; sel = s === 'home' ? homeSel : 0; render(); }
function back() { if (screen === 'read') go('messages'); else if (screen === 'home') togglePhone(false); else go('home'); }
function render() {
  if (!open) return;
  const h = Math.floor(S.hour), m = Math.floor((S.hour % 1) * 60);
  $('phClock').textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  $('phTitle').textContent = TITLES[screen];
  const list = $('phList'), its = items(); list.className = screen === 'home' ? 'grid' : ''; list.innerHTML = '';
  sel = Math.max(0, Math.min(sel, its.length - 1));
  its.forEach((it, i) => {
    const li = document.createElement('li'); if (i === sel) li.className = 'on'; if (it.unread) li.classList.add('new'); if (it.long) li.classList.add('long'); if (it.stat) li.classList.add('stat');
    if (it.icon) { const ic = document.createElement('i'); ic.textContent = it.icon; li.append(ic); }
    const b = document.createElement('b'); b.textContent = it.label; li.append(b);
    if (it.badge) { const n = document.createElement('em'); n.textContent = it.badge; li.append(n); }
    if (it.sub) { const s = document.createElement('span'); s.textContent = it.sub; li.append(s); }
    if (it.go) li.addEventListener('click', () => { sel = i; it.go(); });
    list.append(li);
  });
  list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  $('phFoot').textContent = call ? 'Backspace hang up' : screen === 'home' ? 'Enter open · N put away' : 'Enter select · Backspace back';
}
export function togglePhone(want = !open) {
  if (want && (cineOn() || !S.playing)) return;
  open = want; $('phone').hidden = !open; document.body.classList.toggle('phone', open);
  if (open) { screen = 'home'; sel = 0; sfx('click'); render(); } else hangUp();
}
// keys while the phone is out; returns true when the key was the phone's
export function phoneKey(code) {
  if (!open) return false;
  const its = items(), n = its.length || 1, row = screen !== 'home'; // the home screen is one row of apps
  if (code === 'ArrowUp' || code === 'KeyW') { if (row) sel = (sel - 1 + n) % n; }
  else if (code === 'ArrowDown' || code === 'KeyS') { if (row) sel = (sel + 1) % n; }
  else if (code === 'ArrowLeft' || code === 'KeyA') { if (screen === 'home') sel = (sel + its.length - 1) % its.length; else back(); }
  else if (code === 'ArrowRight' || code === 'KeyD') { if (screen === 'home') sel = (sel + 1) % its.length; else its[sel]?.go?.(); }
  else if (code === 'Enter' || code === 'KeyE') its[sel]?.go?.();
  else if (code === 'Backspace' || code === 'Escape') { if (call) hangUp(); else back(); }
  else if (code === 'KeyN') togglePhone(false);
  else return false;
  render(); return true;
}
export function phoneTick(dt) {
  callTick(dt);
  if (open && cineOn()) togglePhone(false);
}
