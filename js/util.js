// Shared helpers. THREE is loaded as a global by index.html before the modules run.
export const T = window.THREE;
export const $ = id => document.getElementById(id);
export const rnd = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20261208);
export const R = (a, b) => a + rnd() * (b - a);
export const pick = a => a[Math.floor(rnd() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const std = (c, o = {}) => new T.MeshLambertMaterial(Object.assign({ color: c }, o));
const matC = {};
export const mc_ = c => matC[c] || (matC[c] = std(c));
