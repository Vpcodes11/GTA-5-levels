// Visual effects: smoke, fire, sparks, blood, bullet tracers, muzzle flashes and explosion light.
import { T, R, srgb } from './util.js';
import { scene } from './world.js';

const parts = [];
let tracers = [], flash, boom;
const BOOM = 900; // explosion flash, in physical light units
function dot(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.62)'); gr.addColorStop(.7, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');   // soft-edged
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return srgb(new T.CanvasTexture(c));
}
export function initFx() {
  const tex = dot();
  for (let i = 0; i < 160; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xffffff }));
    s.visible = false; scene.add(s); parts.push({ s, life: 0, max: 1, v: new T.Vector3(), grow: 1, fade: 1 });
  }
  for (let i = 0; i < 12; i++) {
    const g = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]);
    const l = new T.Line(g, new T.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: .9 })); l.visible = false; l.frustumCulled = false; scene.add(l);
    tracers.push({ l, life: 0 });
  }
  flash = new T.Sprite(new T.SpriteMaterial({ map: tex, color: 0xffd27a, transparent: true, depthWrite: false })); flash.scale.setScalar(.9); flash.visible = false; scene.add(flash);
  boom = new T.PointLight(0xff8a30, 0, 40, 2); scene.add(boom);
}
let pi = 0;
export function emit(x, y, z, color, size, life, vx = 0, vy = 0, vz = 0, grow = 1, alpha = 1) {
  const p = parts[pi = (pi + 1) % parts.length];
  p.s.position.set(x, y, z); p.s.material.color.setHex(color); p.s.material.opacity = alpha; p.s.scale.setScalar(size); p.s.visible = true;
  p.life = p.max = life; p.v.set(vx, vy, vz); p.grow = grow; p.size = size; p.a = alpha;
}
export const smoke = (x, y, z, dark) => emit(x + R(-.3, .3), y, z + R(-.3, .3), dark ? 0x2a2a2a : 0x8a8a8a, R(.6, 1), R(1.2, 2), R(-.3, .3), R(1.2, 2.2), R(-.3, .3), 2.2);
export function blood(x, y, z) { for (let i = 0; i < 6; i++) emit(x, y, z, 0x9a1010, R(.15, .3), R(.3, .6), R(-2, 2), R(0, 3), R(-2, 2), .5); }
export function sparks(x, y, z) { for (let i = 0; i < 4; i++) emit(x, y, z, 0xffd27a, R(.1, .2), R(.15, .3), R(-3, 3), R(0, 3), R(-3, 3), .3); }
export function explosion(x, y, z) {
  for (let i = 0; i < 26; i++) emit(x, y + 1, z, i % 3 ? 0xff7a20 : 0xffd060, R(1.5, 3), R(.5, 1.1), R(-7, 7), R(2, 9), R(-7, 7), 1.8);
  for (let i = 0; i < 14; i++) emit(x, y + 1.5, z, 0x222222, R(2, 3), R(2, 3.5), R(-2, 2), R(2, 5), R(-2, 2), 2.5);
  boom.position.set(x, y + 3, z); boom.intensity = BOOM;
}
export function tracer(ax, ay, az, bx, by, bz) {
  const t = tracers.find(t => t.life <= 0) || tracers[0];
  const p = t.l.geometry.attributes.position; p.setXYZ(0, ax, ay, az); p.setXYZ(1, bx, by, bz); p.needsUpdate = true;
  t.l.visible = true; t.life = .06;
}
export function muzzle(x, y, z) { flash.position.set(x, y, z); flash.visible = true; flash.life = .05; }
export function fxTick(dt) {
  for (const p of parts) {
    if (p.life <= 0) continue;
    p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
    p.s.position.addScaledVector(p.v, dt); p.v.y -= p.grow < 1 ? 9 * dt : 0; p.v.multiplyScalar(1 - dt * 1.5);
    const f = p.life / p.max; p.s.material.opacity = f * p.a; p.s.scale.setScalar(p.size * (1 + (1 - f) * p.grow));
  }
  for (const t of tracers) if (t.life > 0 && (t.life -= dt) <= 0) t.l.visible = false;
  if (flash.visible && (flash.life -= dt) <= 0) flash.visible = false;
  if (boom.intensity > 0) boom.intensity = Math.max(0, boom.intensity - dt * BOOM * 1.33);
}
