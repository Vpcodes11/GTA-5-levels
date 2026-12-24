// The city's palms, two species as on a real southern coast: tall thin fan palms (a small round crown of fans over a
// shaggy skirt of dead ones) and stouter feather palms with long arching fronds. Two shapes of each, instanced by
// world.js. Leaves are cards cut out by drawn textures; they are lit softly as one crown, let the sun through from
// behind, and sway a little. Uses its own random stream: the seeded city plan is untouched.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';

let seed = 5517;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a), TAU = Math.PI * 2, H = 9;
export const palmWind = { value: 0 };   // seconds; world.js advances it

function canvas(w, h, draw, color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (color) srgb(t); t.anisotropy = 8; return t;
}
// one leaflet: a thin blade from (x, y) along angle a
function blade(g, x, y, a, len, w, col) {
  const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx; g.fillStyle = col; g.beginPath(); g.moveTo(x - nx * w * .35, y - ny * w * .35);
  g.quadraticCurveTo(x + dx * len * .4 - nx * w * .75, y + dy * len * .4 - ny * w * .75, x + dx * len, y + dy * len);
  g.quadraticCurveTo(x + dx * len * .4 + nx * w * .75, y + dy * len * .4 + ny * w * .75, x + nx * w * .35, y + ny * w * .35); g.fill();
}
const green = (l = 1) => { const k = FR(.82, 1.15) * l; return `rgb(${FR(92, 118) * k | 0},${FR(116, 134) * k | 0},${FR(58, 74) * k | 0})`; };
// a transparent canvas averages towards black at the edges in the smaller mips: fill the clear pixels with leaf colour
function bleed(g, w, h) { const d = g.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = 92; p[i + 1] = 110; p[i + 2] = 58; p[i + 3] = 1; } g.putImageData(d, 0, 0); }
const featherTex = () => canvas(256, 1024, (g, w, h) => {
  for (let i = 0; i < 74; i++) { const t = i / 74, y = h * (.93 - t * .9), len = 124 * Math.pow(Math.sin(Math.PI * Math.min(1, .16 + t * .84)), .6) * FR(.88, 1.06), a = .62 + t * .5 + FR(-.07, .07);
    for (const s of [-1, 1]) blade(g, w / 2, y, s > 0 ? -a : Math.PI + a, len, FR(6, 8.5), green(.85 + t * .3)); }
  g.strokeStyle = 'rgb(150,142,84)'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 24); g.stroke(); bleed(g, w, h);
});
const fanTex = () => canvas(256, 256, (g, w, h) => {
  const cx = 128, cy = 146, n = 34;
  for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, a = -Math.PI / 2 + u * 2.35, len = (136 - 42 * u * u) * FR(.9, 1.02); blade(g, cx, cy, a, len, 15 - 3 * Math.abs(u), green(i % 2 ? 1.05 : .86)); }
  g.strokeStyle = 'rgba(170,166,100,.7)'; g.lineWidth = 1.2; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / (n - 1) * 2 - 1) * 2.35; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80); g.stroke(); }
  g.fillStyle = 'rgb(140,134,78)'; g.fillRect(122, cy, 12, h - cy); bleed(g, w, h);
});
// bark: grey-brown, cracked lengthways, with uneven leaf scars; the same drawing serves as the bump map
const barkTex = (scar, color) => canvas(256, 512, (g, w, h) => {
  g.fillStyle = color ? '#8b8072' : '#999'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const v = FR(-1, 1); g.fillStyle = v > 0 ? `rgba(196,184,164,${v * .22})` : `rgba(48,38,30,${-v * .28})`; g.fillRect(fr() * w, fr() * h, FR(.7, 2.6), FR(10, 90)); }
  for (let y = 0; y < h; y += FR(scar * .7, scar * 1.3)) { const k = FR(.06, .3); g.strokeStyle = `rgba(46,36,28,${k})`; g.lineWidth = FR(1, 3); g.beginPath(); for (let x = -8; x <= w + 8; x += 16) g.lineTo(x, y + Math.sin(x / w * TAU * 2 + y) * 2.5 + FR(-1.2, 1.2)); g.stroke();
    g.strokeStyle = `rgba(214,202,180,${k * .5})`; g.lineWidth = 2; g.beginPath(); for (let x = -8; x <= w + 8; x += 16) g.lineTo(x, y + 4 + Math.sin(x / w * TAU * 2 + y) * 2.5); g.stroke(); }
}, color);

// ---------- shape ----------
const line = (lean, wob, ph) => t => [lean * t * t + wob * Math.sin(t * 4 + ph) * t * (1 - t), t * H, wob * .8 * Math.cos(t * 3.4 + ph) * t * (1 - t)];
function trunk(path, radius, vRep) {
  const N = 26, S = 11, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = i / N, [x, y, z] = path(t), r = radius(t) * (1 + (i % 2 ? .02 : -.02)); for (let k = 0; k <= S; k++) { const a = k / S * TAU; pos.push(x + Math.cos(a) * r, y - (i ? 0 : .25), z + Math.sin(a) * r); uv.push(k / S, t * vRep); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) { const a = i * (S + 1) + k, b = a + S + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a leaf card along a curve that starts at elevation el and bends down by 'bend' over its length; its sides hang by 'fold'
function leaf(L, c, { az, el, len, wide, bend, fold, rows, v0 = 0, tone, roll = 0 }) {
  const pos = [], uv = [], col = [], nor = [], idx = [], dx = Math.cos(az), dz = Math.sin(az), n = new T.Vector3(); let r = 0, y = 0;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, e = el - bend * Math.pow(t, 1.25); if (i) { r += Math.cos(e) * len / rows; y += Math.sin(e) * len / rows; }
    for (const s of [-1, 0, 1]) {
      const w = s * wide, drop = Math.abs(s) * fold * wide, up = Math.cos(e), out = Math.sin(e), tw = s * roll * wide;
      pos.push(c[0] + dx * (r + drop * out) - dz * w, c[1] + y - drop * up + tw, c[2] + dz * (r + drop * out) + dx * w); uv.push(.5 + s * .5, v0 + (1 - v0) * t);
      const k = tone[0] * (.62 + .5 * t); col.push(k * tone[1], k * tone[2], k * tone[3]);
      n.set(dx * (r + .4) - dz * w * .6, y + .9, dz * (r + .4) + dx * w * .6).normalize(); nor.push(n.x, n.y, n.z);   // lit as part of one round crown
    }
  }
  for (let i = 0; i < rows; i++) for (const s of [0, 1]) { const a = i * 3 + s, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); for (const [k, v, m] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3], ['normal', nor, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(v, m)); g.setIndex(idx); L.push(g);
}
const GA = 2.39996;   // golden angle: leaves spiral round the bud and never line up
function fanPalm(lean) {
  const path = line(lean, .16, fr() * 6), top = path(1), L = [];
  for (let i = 0; i < 40; i++) { const t = i / 39, el = 1.45 - t * 2.05 + FR(-.12, .12), len = FR(1.45, 1.75) * (.72 + .28 * Math.min(1, t * 4)); leaf(L, [top[0], top[1] + .08 - t * .3, top[2]], { az: i * GA + FR(-.15, .15), el, len, wide: FR(.52, .66), bend: FR(.45, .95), fold: FR(.15, .45), rows: 4, roll: FR(-.25, .25), tone: [FR(.85, 1.15), 1, 1, 1] }); }
  // the skirt: dead fans folded down against the trunk
  for (let i = 0; i < 34; i++) { const t = i / 33, p = path(1 - t * .17); leaf(L, [p[0], p[1] - .22, p[2]], { az: i * GA, el: -.95 - t * .35 + FR(-.1, .1), len: FR(1.0, 1.45), wide: FR(.3, .46), bend: FR(.15, .45), fold: FR(.4, .8), rows: 3, tone: [FR(.55, .95), 1.22, .86, .9] }); }
  return { trunk: trunk(path, t => .085 + .062 * Math.pow(1 - t, 1.6) + .12 * Math.exp(-t * 26), 7), leaves: mergeGeometries(L) };
}
function featherPalm(lean) {
  const path = line(lean, .12, fr() * 6), top = path(1), L = [];
  for (let i = 0; i < 34; i++) { const t = i / 33, el = 1.42 - t * 1.75 + FR(-.1, .1); leaf(L, [top[0], top[1] + .1 - t * .25, top[2]], { az: i * GA + FR(-.12, .12), el, len: FR(3, 3.7) * (.7 + .3 * Math.min(1, t * 3)), wide: FR(.44, .54), bend: FR(1.0, 1.55) - t * .35, fold: FR(.35, .8), rows: 9, roll: FR(-.35, .35), tone: t > .93 ? [1, 1.3, .95, .8] : [FR(.8, 1.12), 1, 1, 1] }); }
  return { trunk: trunk(path, t => .165 + .05 * (1 - t) + .15 * Math.exp(-t * 22) + .1 * Math.exp(-Math.pow((t - .985) / .03, 2)), 7), leaves: mergeGeometries(L) };
}

// ---------- materials ----------
// the trunk bends with the square of its height and the crown rides along; leaf tips flutter on top of that
const sway = leaf => `#include <begin_vertex>
  { vec3 org = vec3(0.);
    #ifdef USE_INSTANCING
    org = instanceMatrix[3].xyz;
    #endif
    float h = position.y / ${H.toFixed(1)}, ph = org.x * .13 + org.z * .17, g = .6 + .4 * sin(uWind * .37 + ph * .4);
    vec2 b = vec2(sin(uWind * .9 + ph), cos(uWind * .7 + ph * 1.3)) * .07 * g * h * h;
    ${leaf ? 'float tip = uv.y * uv.y; b += vec2(sin(uWind * 2.3 + position.x * 2. + ph), cos(uWind * 2.6 + position.z * 2. + ph)) * .05 * g * tip; transformed.y += sin(uWind * 2.9 + position.x * 3. + position.z * 2. + ph) * .05 * g * tip;' : ''}
    transformed.xz += b; }`;
// k: how strongly sunlight shows through the leaves
export function windy(m, isLeaf, k = 1) {
  m.userData.leaf = isLeaf;   // js/post.js
  m.onBeforeCompile = sh => {
    sh.uniforms.uWind = palmWind; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', sway(isLeaf));
    if (!isLeaf) return;
    sh.fragmentShader = sh.fragmentShader
      // thin leaflets lose coverage in the smaller mips and the crown would go bald in the distance: give it back
      .replace('#include <alphatest_fragment>', `{ vec2 sz = vec2(textureSize(map, 0)), dx = dFdx(vMapUv * sz), dy = dFdy(vMapUv * sz); diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))) * .32; }
      #include <alphatest_fragment>`)
      // one soft normal for both faces of a card, or every underside would be black
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      // sunlight coming through the leaves when the sun is behind them
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { vec3 sl = directionalLights[0].direction; float back = max(0., .25 - dot(normal, sl)) * .5 + pow(max(0., -dot(normalize(vViewPosition), sl)), 5.) * .8;
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.1, .5) * directionalLights[0].color * back * ${k.toFixed(2)} * RECIPROCAL_PI; }
      #endif`);
  };
  m.customProgramCacheKey = () => 'palm' + isLeaf + k; return m;
}
const leafMat = map => windy(std(0xffffff, { map, vertexColors: true, alphaTest: .42, side: T.DoubleSide, roughness: .62, envMapIntensity: .5 }), true);
export const barkMat = (scar, color) => windy(std(color, { map: rep(barkTex(scar, true)), bumpMap: rep(barkTex(scar, false)), bumpScale: 1.1, roughness: .95 }), false);
const rep = t => { t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

const fanM = [barkMat(34, 0xcfc6ba), leafMat(fanTex())], featherM = [barkMat(22, 0xb9ab9a), leafMat(featherTex())];
export const PALMS = [
  { id: 'fanA', ...fanPalm(.35), mats: fanM, tall: 1.42 }, { id: 'fanB', ...fanPalm(-.55), mats: fanM, tall: 1.3 },
  { id: 'feaA', ...featherPalm(.7), mats: featherM, tall: .95 }, { id: 'feaB', ...featherPalm(-.4), mats: featherM, tall: .85 },
];
