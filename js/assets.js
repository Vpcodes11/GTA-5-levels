// Optional image assets. Any file in /assets replaces the built-in placeholder art; a missing file is skipped.
import { T, srgb } from './util.js';
import { mats, renderer, scene, SHORE, sandY } from './world.js';

export const ASSETS = {
  // wall facades: ambientCG painted plaster (CC0) with the city's window layout, built by tools/facade/build_facade.py
  facadeWall: 'facade-wall.jpg', facadeWall2: 'facade-wall-2.jpg', facadeWallN: 'facade-wall-normal.jpg', facadeWall2N: 'facade-wall-2-normal.jpg',
  // facade-glass.png is no longer loaded: the towers' curtain wall is drawn by js/curtainWall.js (bays, spandrels, mullions, a normal map)
  road: 'asphalt.jpg', sidewalk: 'sidewalk.jpg', sand: 'sand.jpg', sandDamp: 'sand-damp.jpg', grass: 'dry-grass.jpg', park: 'lawn.jpg',   // road, grass, lawn: tools/textures/make_ground.py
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
// damp sand: a 12 m band down to the waterline, fading in from the dry sand above it; darker and a little glossy
function dampBand(img) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#000'); gr.addColorStop(.45, '#fff'); gr.addColorStop(1, '#fff');   // top of the canvas = the dry side g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const a = new T.CanvasTexture(c), m = new T.MeshStandardMaterial({ map: tex(img, 400, 2), color: 0xe2dcd2, alphaMap: a, transparent: true, depthWrite: false, roughness: .5, polygonOffset: true, polygonOffsetFactor: -1 });
  const bg = new T.PlaneGeometry(2400, 12, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, SHORE - 5), pa = bg.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, sandY(pa.getZ(i)) + .005);
  const band = new T.Mesh(bg, m);   // follows the beach slope down into the water band.receiveShadow = true; scene.add(band);
}
function setMap(m, t) { m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }
// which wall materials take which plaster: every third one is the weathered plaster (all of them if it is missing)
const wallSet = (key, have) => mats.wall.filter((m, i) => !have.facadeWall2 && !have.facadeWall2N ? true : (key.startsWith('facadeWall2') ? i % 3 === 2 : i % 3 !== 2));
function apply(key, img, have) {
  if (key === 'facadeWallN' || key === 'facadeWall2N') {
    const t = tex(img); t.colorSpace = T.NoColorSpace;
    for (const m of wallSet(key, have)) { m.normalMap = t; m.normalScale.set(.9, .9); m.needsUpdate = true; }
  }
  else if (key === 'facadeWall' || key === 'facadeWall2') {
    const t = tex(img), e = nightMap(img), f = finishMap(img);
    for (const m of wallSet(key, have)) { m.map = t; m.emissiveMap = e; m.roughnessMap = m.metalnessMap = f; m.color.lerp(new T.Color(0xffffff), .12); m.needsUpdate = true; }
  }
  else if (key === 'road') { setMap(mats.road, tex(img, 40, 34.5)); mats.road.color.setRGB(2.2, 2.1, 1.9); }   // the image is dark and cool: sun-bleached, warm grey asphalt
  else if (key === 'sidewalk') setMap(mats.walk, tex(img, 8, 8));
  else if (key === 'sand') { setMap(mats.sand, tex(img, 400, 12.4)); mats.sand.color.setRGB(1.45, 1.36, 1.08); } // the photo sand is a dark grey-beige: lift it to light, sun-bleached beach sand
  else if (key === 'sandDamp') dampBand(img);
  else if (key === 'grass') setMap(mats.grass, tex(img, 240, 126));
  else if (key === 'park') setMap(mats.park, tex(img, 3, 3));
  else if (key.startsWith('ad')) { const m = mats.ads[+key[2] - 1]; if (m) { const t = tex(img); m.map = t; m.emissiveMap = t; m.needsUpdate = true; } }
  else portraits[key] = img.src;
}
export async function loadAssets() {
  const found = [];
  const imgs = {};
  await Promise.all(Object.entries(ASSETS).map(async ([k, f]) => { const img = await loadImg('assets/' + f); if (img) imgs[k] = img; }));
  // a normal map only goes with its own plaster: without the colour image the built-in facade stays as it is
  if (!imgs.facadeWall) delete imgs.facadeWallN; if (!imgs.facadeWall2) delete imgs.facadeWall2N;
  for (const [k, img] of Object.entries(imgs)) { apply(k, img, imgs); found.push(k); }
  return found;
}
