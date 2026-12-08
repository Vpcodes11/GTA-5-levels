// Shared helpers. Three.js comes from the import map in index.html.
import * as THREE from 'three';
export const T = THREE;
// textures made from images or canvases hold sRGB colour
export const srgb = t => { t.colorSpace = T.SRGBColorSpace; return t; };
export const $ = id => document.getElementById(id);
export const rnd = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(20261208);
export const R = (a, b) => a + rnd() * (b - a);
export const pick = a => a[Math.floor(rnd() * a.length)];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
// physically based surfaces: matte by default; pass roughness/metalness for anything shiny
export const std = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .88, metalness: 0 }, o));
// car paint: coloured metallic base under a glossy clear coat
const paintC = {};
export const paint = c => paintC[c] || (paintC[c] = new T.MeshPhysicalMaterial({ color: c, metalness: .5, roughness: .38, clearcoat: 1, clearcoatRoughness: .06 }));
const matC = {};
export const mc_ = c => matC[c] || (matC[c] = std(c));
