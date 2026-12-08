// Optional image assets. Any file in /assets replaces the built-in placeholder art; a missing file is skipped.
import { T, srgb } from './util.js';
import { mats, renderer } from './world.js';

export const ASSETS = {
  facadeWall: 'facade-wall.png', facadeGlass: 'facade-glass.png',
  road: 'asphalt.png', sidewalk: 'sidewalk.png', sand: 'sand.png', grass: 'dry-grass.png', park: 'lawn.png',
  ad1: 'billboard-1.png', ad2: 'billboard-2.png', ad3: 'billboard-3.png', ad4: 'billboard-4.png',
  rico: 'portrait-rico.png', dee: 'portrait-dee.png',
};
export const portraits = {};
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

function tex(img, rx = 1, ry = 1) {
  const t = new T.Texture(img); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; return srgb(t);
}
// night lights: in a 4x4 grid of window bays, light the dark glass of some bays in warm colours
function nightMap(img) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.drawImage(img, 0, 0, S, S); const d = g.getImageData(0, 0, S, S), p = d.data, lit = [];
  for (let i = 0; i < 16; i++) lit.push(Math.random() < .4 ? [255, 190 + Math.random() * 40 | 0, 110 + Math.random() * 60 | 0] : null);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4, L = .3 * p[k] + .59 * p[k + 1] + .11 * p[k + 2], cell = lit[(y >> 7) * 4 + (x >> 7)];
    if (cell && L < 105 && p[k + 2] >= p[k] - 10) { p[k] = cell[0]; p[k + 1] = cell[1]; p[k + 2] = cell[2]; } else p[k] = p[k + 1] = p[k + 2] = 0;
  }
  g.putImageData(d, 0, 0); const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
// surface finish from a facade image: the same dark glass that lights up at night is smooth and reflective
function finishMap(img) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.drawImage(img, 0, 0, S, S); const d = g.getImageData(0, 0, S, S), p = d.data;
  for (let k = 0; k < p.length; k += 4) {
    const L = .3 * p[k] + .59 * p[k + 1] + .11 * p[k + 2], glass = L < 105 && p[k + 2] >= p[k] - 10;
    p[k] = 0; p[k + 1] = glass ? 35 : 235; p[k + 2] = glass ? 150 : 0;
  }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
function setMap(m, t) { m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
function apply(key, img) {
  if (key === 'facadeWall' || key === 'facadeGlass') {
    const t = tex(img), e = nightMap(img), f = finishMap(img);
    for (const m of key === 'facadeWall' ? mats.wall : mats.glass) { m.map = t; m.emissiveMap = e; m.roughnessMap = m.metalnessMap = f; m.color.lerp(new T.Color(0xffffff), .75); m.needsUpdate = true; }
  }
  else if (key === 'road') setMap(mats.road, tex(img, 40, 34.5));
  else if (key === 'sidewalk') setMap(mats.walk, tex(img, 8, 8));
  else if (key === 'sand') setMap(mats.sand, tex(img, 400, 10.7));
  else if (key === 'grass') setMap(mats.grass, tex(img, 240, 126));
  else if (key === 'park') setMap(mats.park, tex(img, 3, 3));
  else if (key.startsWith('ad')) { const m = mats.ads[+key[2] - 1]; if (m) { const t = tex(img); m.map = t; m.emissiveMap = t; m.needsUpdate = true; } }
  else portraits[key] = img.src;
}
export async function loadAssets() {
  const found = [];
  await Promise.all(Object.entries(ASSETS).map(async ([k, f]) => { const img = await loadImg('assets/' + f); if (img) { apply(k, img); found.push(k); } }));
  return found;
}
