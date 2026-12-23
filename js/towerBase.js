// Tower lobbies: the bottom of every glass office tower. Without them the curtain wall's office panes ran straight
// down into the pavement, which no real tower does. Each one gets a double-height lobby storey wrapped round its
// base, standing a hand's width proud of the glass above: polished stone piers every bay, tall lobby glazing with
// a transom bar, a dark metal fascia on top, and on one side a steel-and-glass entrance canopy with downlights.
// The lobbies are lit after dark. Static and merged (one mesh per material); its own random stream, so the seeded
// city plan is untouched. Built once, on the first frames.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';
import { scene, bldgs, nf } from './world.js';

let seed = 51917;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const LH = 5.4, OUT = .14, BAY = 4;           // lobby height, how far it stands proud of the tower, bay width (m)
export const lobbyStats = { towers: 0, canopies: 0 };
let lobbyMat = null, canopyGlow = null;

// one 4 m bay of lobby front, LH high: [colour, night glow, finish (G roughness, B metalness)]
function lobbyTex() {
  const W = 256, H = Math.round(256 * LH / BAY), px = W / BAY, Y = m => H - m * px;   // metres above the pavement -> pixels
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [e, q] = mk(), [r, h] = mk();
  q.fillStyle = '#000'; q.fillRect(0, 0, W, H);
  // polished stone pier: warm grey granite with speckle, a pier at each edge of the bay
  g.fillStyle = '#8d877e'; g.fillRect(0, 0, W, H); h.fillStyle = 'rgb(0,70,0)'; h.fillRect(0, 0, W, H);
  for (let k = 0; k < 2600; k++) { const v = 95 + fr() * 90 | 0; g.fillStyle = `rgba(${v},${v - 4},${v - 9},.55)`; g.fillRect(fr() * W, fr() * H, 1 + fr() * 2, 1 + fr() * 2); }
  const pier = .32 * px;                       // half a pier on each side: 0.64 m between panes
  // glazing between the piers, from the floor to the transom at 3.6 m, and a clerestory above it
  const gx0 = pier, gx1 = W - pier;
  for (const [y0, y1] of [[0, 3.55], [3.7, 4.75]]) {
    const gr = g.createLinearGradient(0, Y(y1), 0, Y(y0)); gr.addColorStop(0, '#41505c'); gr.addColorStop(.6, '#25303a'); gr.addColorStop(1, '#1a2128');
    g.fillStyle = gr; g.fillRect(gx0, Y(y1), gx1 - gx0, Y(y0) - Y(y1)); h.fillStyle = 'rgb(0,12,60)'; h.fillRect(gx0, Y(y1), gx1 - gx0, Y(y0) - Y(y1));
    // the lit lobby behind: brightest up by the ceiling, a little cooler down by the floor
    const lg = q.createLinearGradient(0, Y(y1), 0, Y(y0));
    if (y0 > 1) { lg.addColorStop(0, '#ffe6bd'); lg.addColorStop(1, '#c9975e'); }
    else { lg.addColorStop(0, '#f2c992'); lg.addColorStop(.35, '#9a7048'); lg.addColorStop(.8, '#5e4229'); lg.addColorStop(1, '#3a2817'); }
    q.fillStyle = lg; q.fillRect(gx0, Y(y1), gx1 - gx0, Y(y0) - Y(y1));
  }
  // what is in the lobby, as the light shows it: a darker back wall low down, a stone column, the reception desk,
  // and a row of bright downlights along the ceiling seen through the clerestory
  q.fillStyle = 'rgba(40,26,14,.45)'; q.fillRect(gx0, Y(2.2), gx1 - gx0, 2.2 * px);
  q.fillStyle = 'rgba(30,20,12,.8)'; q.fillRect(W * .7, Y(3.55), .45 * px, 3.55 * px);
  q.fillStyle = 'rgba(25,16,10,.85)'; q.fillRect(W * .14, Y(1.1), W * .42, 1.1 * px); q.fillStyle = 'rgba(255,214,150,.5)'; q.fillRect(W * .14, Y(1.12), W * .42, 3);
  for (const x of [.2, .45, .8]) { const gr = q.createRadialGradient(W * x, Y(3.95), 0, W * x, Y(3.95), 14); gr.addColorStop(0, '#fff6e0'); gr.addColorStop(1, 'rgba(255,230,180,0)'); q.fillStyle = gr; q.fillRect(W * x - 14, Y(3.95) - 14, 28, 28); }
  for (const x of [.2, .45, .8]) { const gr = q.createRadialGradient(W * x, Y(.15), 0, W * x, Y(.15), 30); gr.addColorStop(0, 'rgba(255,214,160,.55)'); gr.addColorStop(1, 'rgba(255,214,160,0)'); q.fillStyle = gr; q.fillRect(W * x - 30, Y(.6), 60, .6 * px); }
  // mullion down the middle of the bay, transom, thin frames; a dark metal fascia from 4.75 m to the top
  g.fillStyle = '#23262a'; h.fillStyle = 'rgb(0,90,200)'; q.fillStyle = '#000';
  for (const [x, y, w, hh] of [[W / 2 - 3, 0, 6, LH], [gx0, 3.55, gx1 - gx0, .15], [gx0, 0, 4, 4.75], [gx1 - 4, 0, 4, 4.75], [0, 4.75, W, LH - 4.75], [gx0, 0, gx1 - gx0, .08]]) {
    const X = x, Yt = Y(y + hh), Hh = hh * px; g.fillRect(X, Yt, w, Hh); h.fillRect(X, Yt, w, Hh); q.fillRect(X, Yt, w, Hh);
  }
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, Y(LH) , W, 3);                                     // the fascia's top edge catches the light
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, Y(.35), W, .35 * px);                                   // a darker stone skirting at the foot
  const tx = (cv, col) => { const t = new T.CanvasTexture(cv); if (col) srgb(t); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t; };
  return [tx(c, true), tx(e, true), tx(r, false)];
}

export function buildTowerBases() {
  const walls = [], canopy = [], glow = [];
  const box = (list, w, h, d, x, y, z, ry = 0) => list.push(new T.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z));
  for (const b of bldgs) {
    if (!b.glass || b.h < 15) continue;
    lobbyStats.towers++;
    const y0 = b.base, hw = b.w / 2 + OUT, hd = b.d / 2 + OUT;
    // four walls: planes facing out, UVs in bays along the wall (rounded to whole bays so the piers meet at the corners)
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const len = (nx ? hd : hw) * 2, bays = Math.max(1, Math.round(len / BAY));
      const p = new T.PlaneGeometry(len, LH), uv = p.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * bays);
      p.rotateY(Math.atan2(nx, nz)).translate(b.x + nx * hw, y0 + LH / 2, b.z + nz * hd); walls.push(p);
    }
    // the lobby's soffit: closes the 14 cm ledge between the lobby top and the tower glass
    { const s = new T.PlaneGeometry(b.w + OUT * 2, b.d + OUT * 2).rotateX(-Math.PI / 2).translate(b.x, y0 + LH, b.z); canopy.push(s); }
    // the entrance canopy on one side, centred on a bay
    const side = Math.floor(fr() * 4), [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side], len = nx ? b.d : b.w;
    const cw = Math.min(len - 2, 7 + fr() * 4), dep = 2.6 + fr() * .8, cy = y0 + 4.3, ry = Math.atan2(nx, nz);
    const cx = b.x + nx * (hw + dep / 2), cz = b.z + nz * (hd + dep / 2);
    box(canopy, cw, .32, dep, cx, cy, cz, ry);                                                               // steel slab
    for (const s of [-1, 1]) {                                                                               // tie rods back to the wall
      const ox = Math.cos(ry) * s * (cw / 2 - .4), oz = -Math.sin(ry) * s * (cw / 2 - .4);
      const rod = new T.CylinderGeometry(.035, .035, Math.hypot(dep, 1.1), 6).rotateX(-Math.atan2(dep, 1.1)).rotateY(ry);   // leaning back up to the wall
      rod.translate(cx + ox, cy + .71, cz + oz); canopy.push(rod);
    }
    for (let k = -1; k <= 1; k++) {                                                                          // three downlights under it
      const ox = Math.cos(ry) * k * cw / 3.2, oz = -Math.sin(ry) * k * cw / 3.2;
      glow.push(new T.CircleGeometry(.22, 14).rotateX(Math.PI / 2).translate(cx + ox, cy - .17, cz + oz));
    }
    lobbyStats.canopies++;
  }
  if (!walls.length) return;
  const [map, emap, rmap] = lobbyTex();
  lobbyMat = std(0xffffff, { map, emissiveMap: emap, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap: rmap, metalnessMap: rmap, roughness: 1, metalness: 1, envMapIntensity: 1.4 });
  // every bay is the same texture: vary them so a lit lobby reads as rooms, not one glowing sheet. Each bay is
  // mirrored or not, brighter or dimmer, warm or a cooler office white, and now and then a bay is dark.
  lobbyMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBaySeed;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBaySeed = dot(position.xz, abs(normal.xz));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBaySeed;\nfloat bayH(float n){ return fract(sin(n) * 43758.5453); }')
      .replace('#include <emissivemap_fragment>', `
        float bay = floor(vEmissiveMapUv.x), k = bay * 7.31 + floor(vBaySeed * 3.0) * 1.37;
        float h1 = bayH(k), h2 = bayH(k + 3.1), h3 = bayH(k + 5.7), h4 = bayH(k + 9.2);
        vec2 euv = vec2(h1 > 0.5 ? bay + 1.0 - fract(vEmissiveMapUv.x) : vEmissiveMapUv.x, vEmissiveMapUv.y);
        vec3 lit = texture2D(emissiveMap, euv).rgb;
        lit *= mix(0.45, 1.05, h2) * (h3 < 0.14 ? 0.12 : 1.0);
        lit *= mix(vec3(1.0), vec3(0.8, 0.93, 1.12), step(0.72, h4));
        totalEmissiveRadiance *= lit;`);
  };
  lobbyMat.customProgramCacheKey = () => 'lobbyBays';
  canopyGlow = new T.MeshBasicMaterial({ color: 0x3a3631 });
  const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
  const add = (list, m, shadow) => { const mesh = new T.Mesh(mergeGeometries(list.map(strip)), m); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh); return mesh; };
  add(walls, lobbyMat, false);
  add(canopy, std(0x2b2e32, { metalness: .6, roughness: .45 }), true);
  add(glow, canopyGlow, false);
}
export function towerBasesTick() {
  if (!lobbyMat) return;
  lobbyMat.emissiveIntensity = .06 + nf * .3;   // lobbies are lit all day: a faint warm glow behind the glass by day, bright after dark
  canopyGlow.color.setRGB(.23 + nf * 3.2, .21 + nf * 2.6, .19 + nf * 1.8);
}
