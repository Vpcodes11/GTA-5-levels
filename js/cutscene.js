// Cutscenes: letterboxed camera shots with subtitles. The world keeps running underneath while the player waits.
// A shot is { cam, look, dur } with optional { to, look2 } to move the camera, { line: [who, text] }, { fov }, and { run } called when it starts.
// Space, Enter or a click moves on to the next shot.
import { T, $ } from './util.js';
import { S } from './state.js';
import { portraits } from './assets.js';
import { speak, stopVoice } from './audio.js';

let shots = null, idx = 0, t = 0, done = null, ui = null;
const a = new T.Vector3(), b = new T.Vector3();
const V = p => a.set(p[0], p[1], p[2]);

function build() {
  if (ui) return;
  const root = document.createElement('div'); root.id = 'cine';
  root.innerHTML = '<i class="lb top"></i><i class="lb bot"></i><p id="cineSub" hidden></p><span id="cineSkip">Space · next</span>';
  document.body.append(root); ui = { root, sub: $('cineSub') };
  addEventListener('keydown', e => { if (shots && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); skip(); } });
  addEventListener('pointerdown', () => { if (shots) skip(); });
}
// Shot length grows with the line so there is time to read it.
export const readTime = text => Math.max(2.6, text.length * .058);
export const cineOn = () => !!shots;
// who is speaking in the current shot, and how far the camera is focused (for depth of field)
export const cineSpeaker = () => shots && shots[idx] && shots[idx].line ? shots[idx].line[0] : null;
let focus = 10; export const cineFocus = () => focus;
export function playCine(list, onDone) {
  build(); shots = list; idx = -1; done = onDone || null;
  S.freeze = true; S.firing = S.aiming = false; document.body.classList.add('cine'); next();
}
function next() {
  idx++; t = 0;
  if (idx >= shots.length) return end();
  const s = shots[idx]; if (s.run) s.run();
  if (!s.dur) s.dur = s.line ? readTime(s.line[1]) : 2.5;
  const el = ui.sub;
  if (s.line) {
    el.innerHTML = ''; const [who, text] = s.line, src = portraits[who.toLowerCase()];
    if (src) { const im = document.createElement('img'); im.src = src; im.alt = ''; el.append(im); }
    const n = document.createElement('b'); n.textContent = who + ': '; el.append(n, text); el.hidden = false;
    s.voice = speak(who, text);
  } else el.hidden = true;
}
function end() {
  stopVoice(); shots = null; ui.sub.hidden = true; document.body.classList.remove('cine'); S.freeze = false;
  const d = done; done = null; if (d) d();
}
function skip() { if (t > .3) next(); }
// Called every frame after the game camera is placed; a running cutscene takes the camera over.
// A shot whose camera stands behind a tree trunk, a pole or a wall would show a blurred smear across the frame:
// cast a ray from what the shot looks at back to the camera and bring the camera in front of the first solid thing.
let world = null; const ray = new T.Raycaster(), rd = new T.Vector3(), ro = new T.Vector3();
const solidHit = h => { const o = h.object; if (o.isSprite || o.isPoints || o.isLine || o.isSkinnedMesh) return false; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.transparent || m.visible === false) return false; for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
function clearShot(p, look, cam) {
  ro.set(look[0], look[1], look[2]); rd.set(p[0] - look[0], p[1] - look[1], p[2] - look[2]); const d = rd.length(); if (d < 1.2) return p; rd.divideScalar(d);
  ro.addScaledVector(rd, .6); ray.set(ro, rd); ray.far = d - .6 + .5; ray.camera = cam;
  const h = ray.intersectObject(world, true).find(solidHit); if (!h) return p;
  const k = Math.max(1.2, h.distance + .6 - .7); return [look[0] + rd.x * k, look[1] + rd.y * k, look[2] + rd.z * k];
}
export function cineTick(dt, cam, scene) {
  if (scene) world = scene;
  if (!shots) return false;
  const s = shots[idx]; t += dt;
  const k = Math.min(1, t / s.dur), e = k * k * (3 - 2 * k);
  if (!s._clear && world) { s._clear = true; s.cam = clearShot(s.cam, s.look, cam); if (s.to) s.to = clearShot(s.to, s.look2 || s.look, cam); }
  cam.position.copy(V(s.cam)); if (s.to) cam.position.lerp(V(s.to), e);
  b.copy(V(s.look)); if (s.look2) b.lerp(V(s.look2), e);
  // a handheld camera: a slow drift of a few centimetres, never perfectly still
  const T0 = S.t, hx = Math.sin(T0 * .53) * .5 + Math.sin(T0 * 1.31) * .25, hy = Math.sin(T0 * .71 + 1) * .5 + Math.sin(T0 * 1.7) * .2;
  cam.position.x += hx * .035; cam.position.y += hy * .025; b.x += hy * .02; b.y += hx * .015;
  cam.lookAt(b); focus = cam.position.distanceTo(b);
  const fov = s.fov || 42; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  // a voiced line holds the shot until it has been said (with a limit, in case a voice never reports back)
  if (t >= s.dur && (!s.voice || s.voice.done || t > s.dur + 6)) next();
  return true;
}
// Two people talking. Each line cuts to whoever says it (A.who or B.who; anyone else, such as a phone call, cuts to B),
// alternating an over-the-shoulder shot with a closer angle. The first shot is a wide establishing move.
export function talkShots(A, B, lines, wide = true) {
  const onto = (P, Q, i) => {
    const gx = Q.x - P.x, gz = Q.z - P.z, l = Math.hypot(gx, gz) || 1, ux = gx / l, uz = gz / l, vx = uz, vz = -ux;
    return i % 2 ? { cam: [Q.x - ux * 2.7 - vx * 1.3, 1.95, Q.z - uz * 2.7 - vz * 1.3], look: [Q.x, 1.45, Q.z] }
      : { cam: [P.x - ux * 2.6 + vx * .85, 2.05, P.z - uz * 2.6 + vz * .85], look: [Q.x, 1.4, Q.z] };
  };
  const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, rx = fz, rz = -fx;
  const out = lines.map(([who, text], i) => Object.assign(A.who && who === A.who ? onto(B, A, i) : onto(A, B, i), { line: [who, text] }));
  if (wide) out.unshift({ cam: [A.x + rx * 5.5 - fx * 1.5, 2.6, A.z + rz * 5.5 - fz * 1.5], to: [A.x + rx * 4 + fx * .5, 2, A.z + rz * 4 + fz * .5], look: [(A.x + B.x) / 2, 1.4, (A.z + B.z) / 2], dur: 2.2 });
  return out;
}
