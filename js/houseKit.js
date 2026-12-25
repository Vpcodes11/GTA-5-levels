// The kit the houses are built from: a small mesh builder that works in metres and writes straight into one buffer per
// block, and the two materials it feeds.
//   houseMaterial: every solid part. The surface (js/houseSurfaces.js), its paint colour, how worn it is and how much sky
//     it sees are stored per vertex, so stucco, clapboard, roof and brick share one draw call. Paint chips and fades,
//     rain streaks walls, soil splashes the foot of them, and porch lamps light what is near them after dark.
//   glassMaterial: every window. Curtains, blinds or shades hang just behind the glass and a room lies beyond them, traced
//     in the shader; at night some rooms are lit, and in a few of them the television is on.
import { T } from './util.js';
import { interiorU } from './interiors.js';
import { SURF, houseSurfaces } from './houseSurfaces.js';

export const LAMPS = 12;                               // porch lamps a block's walls and ground can be lit by
export const houseU = { uTime: { value: 0 }, uHA: { value: null }, uHD: { value: null } };
const byte = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// the normal of a polygon, sound even when two corners coincide (the crown of an arch)
const newell = p => { let x = 0, y = 0, z = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[i + 1 < n ? i + 1 : 0]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } const l = Math.hypot(x, y, z); return l < 1e-9 ? [0, 0, 0] : [x / l, y / l, z / l]; };

// Parts are placed in a frame: x to the right, y up, z towards the viewer. at() nests a frame inside the current one
// (turned by ry about the upright axis), end() leaves it. Boxes are given by the middle of their underside.
// Options: ao (how much sky a part sees, 0-1), rot (turn the pattern), gloss (roughness, 100 = as made), wear (0-255),
// glow (1: a lamp, lit after dark), j (shift the pattern, so repeated parts differ), skip (faces to leave out: f k l r t b).
export class Kit {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; this.fi = []; this.fr = [[0, 0, 0, 1, 0]]; this.f = this.fr[0]; this.wear = 90; this.sky = 1; this.seed = 1; }
  at(x, y, z, ry = 0) { const [a, b, c, k, s] = this.f, cs = Math.cos(ry), sn = Math.sin(ry); this.fr.push(this.f = [a + x * k + z * s, b + y, c - x * s + z * k, k * cs - s * sn, s * cs + k * sn]); return this; }
  end() { this.fr.pop(); this.f = this.fr[this.fr.length - 1]; return this; }
  world(x, y, z) { const [a, b, c, k, s] = this.f; return [a + x * k + z * s, b + y, c - x * s + z * k]; }
  rnd() { this.seed = this.seed + 0x6D2B79F5 | 0; let t = Math.imul(this.seed ^ this.seed >>> 15, 1 | this.seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  vert(q, nr, u, v, col, ao, sf, o) {
    const [a, b, c, k, s] = this.f; this.p.push(a + q[0] * k + q[2] * s, b + q[1], c - q[0] * s + q[2] * k); this.n.push(nr[0] * k + nr[2] * s, nr[1], -nr[0] * s + nr[2] * k); this.u.push(u, v);
    this.c.push(col >> 16 & 255, col >> 8 & 255, col & 255, byte(ao * this.sky * 255)); this.s.push(sf.k, o.wear ?? this.wear, byte(o.gloss ?? 100), o.glow || 0); return this.p.length / 3 - 1;
  }
  // a flat convex face, corners anticlockwise seen from outside; ao may be one value or one per corner
  face(pts, sf, col, o = {}) {
    const n0 = pts.length, nr = o.n || newell(pts), flat = Math.abs(nr[1]) > .999; if (!nr[0] && !nr[1] && !nr[2]) return;
    const U = flat ? [1, 0, 0] : unit([nr[2], 0, -nr[0]]), V = flat ? [0, 0, -Math.sign(nr[1])] : cross(nr, U), [sx, sy] = sf.s, j = o.j || 0, first = this.p.length / 3;
    for (let k = 0; k < n0; k++) { const q = pts[k], a = dot(q, U) + j * 3.7, b = dot(q, V) + j * 5.3; this.vert(q, nr, o.rot ? b / sx : a / sx, o.rot ? a / sy : b / sy, col, o.ao === undefined ? 1 : o.ao.length ? o.ao[k] : o.ao, sf, o); }
    for (let k = 2; k < n0; k++) this.i.push(first, first + k - 1, first + k);
  }
  box(x, y, z, w, h, d, sf, col, o = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, sk = o.skip || '', g = sf.grain, L = g ? (w >= h && w >= d ? 0 : h >= d ? 1 : 2) : -1, j = o.j ?? (g ? this.rnd() : 0), q = r => g ? { ...o, rot: r, j } : { ...o, j };
    if (!sk.includes('f')) this.face([[x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]], sf, col, q(L === 0));
    if (!sk.includes('k')) this.face([[x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]], sf, col, q(L === 0));
    if (!sk.includes('r')) this.face([[x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]], sf, col, q(L === 2));
    if (!sk.includes('l')) this.face([[x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]], sf, col, q(L === 2));
    if (!sk.includes('t')) this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], sf, col, q(L === 0));
    if (!sk.includes('b')) this.face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], sf, col, { ...q(L === 0), ao: Math.min(.6, o.ao?.length ? .6 : o.ao ?? 1) });
  }
  // a straight timber, rail or pipe from p to q: w across, h in the upright plane
  beam(p, q, w, h, sf, col, o = {}) {
    const d = unit(sub(q, p)), sd = Math.abs(d[1]) > .99 ? [1, 0, 0] : unit(cross(d, [0, 1, 0])), up = cross(sd, d), j = o.j ?? this.rnd();
    const P = (e, a, b) => [e[0] + sd[0] * a * w / 2 + up[0] * b * h / 2, e[1] + sd[1] * a * w / 2 + up[1] * b * h / 2, e[2] + sd[2] * a * w / 2 + up[2] * b * h / 2], sk = o.skip || '';
    const A = [P(p, -1, -1), P(p, 1, -1), P(p, 1, 1), P(p, -1, 1)], B = [P(q, -1, -1), P(q, 1, -1), P(q, 1, 1), P(q, -1, 1)], flat = Math.abs(d[1]) < .9, r = { ...o, j, rot: flat }, up1 = { ...o, j, rot: flat && Math.abs(d[0]) > Math.abs(d[2]) || flat && Math.abs(d[1]) > .02 };
    this.face([A[1], B[1], B[2], A[2]], sf, col, r); this.face([B[0], A[0], A[3], B[3]], sf, col, r); if (!sk.includes('t')) this.face([A[3], A[2], B[2], B[3]], sf, col, up1); if (!sk.includes('b')) this.face([A[1], A[0], B[0], B[1]], sf, col, up1);
    if (!sk.includes('e')) { this.face([A[0], A[1], A[2], A[3]], sf, col, { ...o, j }); this.face([B[1], B[0], B[3], B[2]], sf, col, { ...o, j }); }
  }
  // a turned shape: prof is [radius, height] from bottom to top
  lathe(x, y, z, prof, seg, sf, col, o = {}) {
    const first = this.p.length / 3, m = prof.length, per = 2 * Math.PI * Math.max(...prof.map(q => q[0])), j = o.j ?? this.rnd();
    for (let i = 0; i < m; i++) { const [r, h] = prof[i], a = prof[Math.max(0, i - 1)], b = prof[Math.min(m - 1, i + 1)], dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1;
      for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.vert([x + s * r, y + h, z + c * r], [s * dh / l, -dr / l, c * dh / l], k / seg * per / sf.s[0] + j, h / sf.s[1] + j, col, o.ao ?? 1, sf, o); } }
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < seg; k++) { const a = first + i * (seg + 1) + k, b = a + seg + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  cyl(x, y, z, r0, r1, h, seg, sf, col, o = {}) { this.lathe(x, y, z, [[r0, 0], [r1, h]], seg, sf, col, o); if (!o.open && r1 > 0) { const c = []; for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2; c.push([x + Math.sin(t) * r1, y + h, z + Math.cos(t) * r1]); } this.face(c, sf, col, o); } }
  ball(x, y, z, r, sf, col, o = {}) { const p = [], n = o.rings || 5; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; p.push([Math.sin(a) * r, r - Math.cos(a) * r]); } this.lathe(x, y, z, p, o.seg || 8, sf, col, o); }
  // a round rail or cable through a list of points
  tube(pts, r, seg, sf, col, o = {}) {
    const first = this.p.length / 3; let run = 0;
    pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = unit(sub(b, a)), sd = Math.abs(d[1]) > .98 ? [1, 0, 0] : unit(cross(d, [0, 1, 0])), up = cross(sd, d); if (i) run += Math.hypot(...sub(q, pts[i - 1]));
      for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nr = [sd[0] * c + up[0] * s, sd[1] * c + up[1] * s, sd[2] * c + up[2] * s]; this.vert([q[0] + nr[0] * r, q[1] + nr[1] * r, q[2] + nr[2] * r], nr, k / seg * r * 6.28 / sf.s[0], run / sf.s[1], col, o.ao ?? 1, sf, o); } });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = first + i * (seg + 1) + k, b = a + seg + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  // a face only the distant version of a block shows (js/palmGrove.js), standing in for many small parts
  farFace(pts, sf, col, o) { const m = this.i.length; this.face(pts, sf, col, o); this.fi.push(...this.i.splice(m)); }
  get tris() { return this.i.length / 3; }
  geometry() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    const nn = new Int8Array(this.n.length / 3 * 4); for (let i = 0, k = 0; i < this.n.length; i += 3, k += 4) { nn[k] = this.n[i] * 127; nn[k + 1] = this.n[i + 1] * 127; nn[k + 2] = this.n[i + 2] * 127; }
    g.setAttribute('normal', new T.BufferAttribute(nn, 4, true)); g.setAttribute('aU', new T.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aC', new T.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aS', new T.BufferAttribute(new Uint8Array(this.s), 4, false)); g.setIndex(new T.BufferAttribute(new Uint32Array(this.i), 1)); return g;
  }
}
// The panes. Positions come from a Kit's current frame; each pane knows the whole window it belongs to.
// kind: 0 bare, 1 drawn-back curtains, 2 nets, 3 blinds, 4 roller shade, 5 closed curtains, 6 frosted; +8 lit after dark, +16 television
export class Panes {
  constructor() { this.p = []; this.n = []; this.u = []; this.w = []; this.i = []; this.count = 0; }
  add(K, x0, x1, y0, y1, z, win) {
    const o = this.p.length / 3, n0 = K.world(0, 0, 0), n1 = K.world(0, 0, 1), nr = [n1[0] - n0[0], 0, n1[2] - n0[2]];
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { this.p.push(...K.world(x, y, z)); this.n.push(...nr); this.u.push(x - win.x, y - win.y); this.w.push(win.w, win.h, win.seed, win.kind); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); this.count++;
  }
  poly(K, pts, z, win) {
    const o = this.p.length / 3, n0 = K.world(0, 0, 0), n1 = K.world(0, 0, 1), nr = [n1[0] - n0[0], 0, n1[2] - n0[2]];
    for (const [x, y] of pts) { this.p.push(...K.world(x, y, z)); this.n.push(...nr); this.u.push(x - win.x, y - win.y); this.w.push(win.w, win.h, win.seed, win.kind); } for (let k = 2; k < pts.length; k++) this.i.push(o, o + k - 1, o + k); this.count++;
  }
  geometry() { const g = new T.BufferGeometry(); for (const [k, a, m] of [['position', this.p, 3], ['normal', this.n, 3], ['aU', this.u, 2], ['aW', this.w, 4]]) g.setAttribute(k, new T.Float32BufferAttribute(a, m)); g.setIndex(this.i); return g; }
}

const NOISE = /* glsl */`
float hsH(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float hsN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(hsH(i), hsH(i + vec2(1, 0)), f.x), mix(hsH(i + vec2(0, 1)), hsH(i + vec2(1, 1)), f.x), f.y); }
`;
const LIGHT = /* glsl */`
uniform vec4 uLp[${LAMPS}]; uniform float uNight;
// warm light from the porch lamps nearby: soft, and gone within a few metres
vec3 porchLight(vec3 p, vec3 n) { float s = 0.; if (uNight > .01) for (int i = 0; i < ${LAMPS}; i++) { vec4 l = uLp[i]; if (l.w <= 0.) break; vec3 d = l.xyz - p; float q = dot(d, d); if (q < 64.) s += max(0., dot(n, d) / sqrt(q) * .85 + .15) * l.w / (q + .2) * (1. - q / 64.); } return vec3(1., .66, .34) * s * uNight; }
`;
const VERT = /* glsl */`
varying vec3 vHp, vHn;
`;
const vertPatch = (sh, extra = '') => { sh.vertexShader = VERT + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.); vec3 m = objectNormal;
    #ifdef USE_INSTANCING
    q = instanceMatrix * q; m = mat3(instanceMatrix) * m;
    #endif
    vHp = (modelMatrix * q).xyz; vHn = mat3(modelMatrix) * m; ${extra} }`); };

// after dark, let a material (lawn, plants, props) catch the block's porch lamps too
export function porchLit(m, lamps) {
  const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev && prev(sh, r); sh.uniforms.uLp = lamps; sh.uniforms.uNight = interiorU.uNight; vertPatch(sh);
    sh.fragmentShader = VERT + LIGHT + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * porchLight(vHp, normalize(vHn)) * .32;'); };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => ''; m.customProgramCacheKey = () => key() + 'porch'; return m;
}
export const lampUniform = list => ({ value: Array.from({ length: LAMPS }, (_, i) => new T.Vector4(...(list[i] || [0, 0, 0, 0]))) });

export function houseMaterial(renderer, lamps) {
  const s = houseSurfaces(renderer); houseU.uHA.value = s.color; houseU.uHD.value = s.detail;
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uHA: houseU.uHA, uHD: houseU.uHD, uNight: interiorU.uNight, uLp: lamps });
    vertPatch(sh, 'vHu = aU; vHc = vec4(pow(aC.rgb, vec3(2.2)), aC.a); vHs = aS;'); sh.vertexShader = 'attribute vec4 aC, aS; attribute vec2 aU; varying vec4 vHc, vHs; varying vec2 vHu;\n' + sh.vertexShader;
    sh.fragmentShader = 'uniform sampler2DArray uHA, uHD; varying vec4 vHc, vHs; varying vec2 vHu;\n' + VERT + NOISE + LIGHT + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 hl = vec3(vHu, floor(vHs.x + .5)); vec4 hA = texture(uHA, hl), hD = texture(uHD, hl); vec3 hBase = pow(hA.rgb, vec3(2.2)), hN0 = normalize(vHn);
      { float k = hl.z, wear = vHs.y / 255., up = hN0.y, y = vHp.y, u = abs(hN0.x) > abs(hN0.z) ? vHp.z : vHp.x; vec2 w = abs(up) > .5 ? vHp.xz : vec2(u, y);
        float big = hsN(w / 2.7 + 3.) * .6 + hsN(w / .8 + 11.) * .4, fine = 1. - smoothstep(.004, .02, max(fwidth(vHu.x), fwidth(vHu.y))); vec3 c;
        if (k < 4.5 || k == 6. || k == 7.) {   // painted: where the paint no longer holds, what is under it shows
          float lim = wear * (.2 + .34 * big), bare = smoothstep(lim, lim - .035, hA.a) * fine; vec3 under = k == 1. ? vec3(.36, .34, .31) : k == 6. ? vec3(.33, .13, .085) : k == 7. ? vec3(.38, .37, .35) : vec3(.27, .23, .185);
          c = mix(hBase * vHc.rgb, hBase * under, bare); float l = dot(c, vec3(.3, .59, .11)); c = mix(c, vec3(l) * vec3(1.03, 1., .94), .06 + .2 * wear);   // sun-faded
        } else c = mix(hBase, hBase * vHc.rgb, hA.a);
        if (abs(up) < .6) {
          c *= mix(1., .84 + .26 * big, .35 + .65 * wear);
          float st = hsN(vec2(u * 1.7 + k, y * .13)) * hsN(vec2(u * 14.3 + 5., y * .22)); c *= 1. - smoothstep(.34, .8, st) * (.06 + .34 * wear);               // rain streaks
          float ft = smoothstep(.95, .16, y) * (.55 + .45 * hsN(vec2(u * 1.9, 4.))); c *= mix(vec3(1.), vec3(.66, .58, .48), ft * (.18 + .62 * wear));          // splashed soil
        } else if (up > .5) {
          c *= .82 + .32 * big; if (k == 8.) { float st = hsN(vec2(dot(vHp.xz, vec2(-hN0.z, hN0.x)) * 4.2 / max(.05, length(hN0.xz)), dot(vHp.xz, hN0.xz) * .7)); c *= 1. - smoothstep(.55, .9, st) * (.1 + .3 * wear); }   // roofs: washed-down streaks
        }
        diffuseColor.rgb = c * mix(1., vHc.a, .3); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(hD.z * vHs.z * .01, .05, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vHu), s1 = dFdy(vHu); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), t = q1p * s0.x + q0p * s1.x, b = q1p * s0.y + q0p * s1.y; float d = max(dot(t, t), dot(b, b)), sc = d == 0. ? 0. : inversesqrt(d);
        vec3 nn = vec3(hD.xy * 2. - 1., 0.); nn.z = sqrt(max(.05, 1. - dot(nn.xy, nn.xy))); normal = normalize(t * sc * nn.x * faceDirection + b * sc * nn.y * faceDirection + normal * nn.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (vHs.w > .5) totalEmissiveRadiance += vHc.rgb * (uNight * 5. + .04); else totalEmissiveRadiance += diffuseColor.rgb * porchLight(vHp, inverseTransformDirection(normal, viewMatrix)) * .32 * hD.w;`)
      .replace('#include <aomap_fragment>', `{ float ambientOcclusion = vHc.a * mix(1., hD.w, .85); reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.indirectSpecular *= ambientOcclusion * ambientOcclusion; }`);
  };
  m.customProgramCacheKey = () => 'house1'; return m;
}

export function glassMaterial() {
  const m = new T.MeshStandardMaterial({ color: 0x000000, roughness: .07, metalness: 0, envMapIntensity: 1.9 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNight: interiorU.uNight, uTime: houseU.uTime }); vertPatch(sh, 'vGu = aU; vGw = aW;'); sh.vertexShader = 'attribute vec2 aU; attribute vec4 aW; varying vec2 vGu; varying vec4 vGw;\n' + sh.vertexShader;
    sh.fragmentShader = `varying vec2 vGu; varying vec4 vGw; uniform float uNight, uTime;\n` + VERT + NOISE + `
vec3 gPal(float h) { return h < .2 ? vec3(.62, .57, .48) : h < .38 ? vec3(.50, .30, .24) : h < .54 ? vec3(.30, .38, .42) : h < .7 ? vec3(.55, .50, .30) : h < .85 ? vec3(.36, .42, .32) : vec3(.66, .62, .58); }
// what is seen through a pane. p: place on the window, metres from its lower left; d: view direction, z into the room
void gLook(vec2 p, vec3 d, vec4 w, out vec3 cloth, out vec3 room, out vec3 thru) {
  float sd = w.z * 61.7; int kd = int(w.w + .5), cu = kd & 7; float lit = float((kd >> 3) & 1) * uNight, tv = float((kd >> 4) & 1) * uNight, a = hsH(vec2(sd, 1.7)), b = hsH(vec2(sd, 5.1)), c3 = hsH(vec2(sd, 9.4));
  vec2 q = p + d.xy / d.z * .08; float cov = 0., sh = 1.; vec3 cc = gPal(a);
  float fold = sin(q.x * 41. + sin(q.y * 1.7 + sd) * .9 + sd) * .5 + .5; fold = mix(fold, sin(q.x * 23. + sd) * .5 + .5, .35);
  if (cu == 1) { float cw = w.x * (.13 + .13 * b) + .03 * sin(q.y * 2.3 + sd) + .05 * smoothstep(.9, 0., q.y / w.y); cov = step(q.x, cw) + step(w.x - cw, q.x); sh = .5 + .5 * fold; }
  else if (cu == 2) { cov = .74 + .2 * fold; cc = vec3(.80, .79, .75); sh = .74 + .26 * fold; }
  else if (cu == 3) { float dr = b < .45 ? 1. : .35 + b * .55; cov = step(w.y * (1. - dr), q.y); cc = vec3(.76, .74, .69); float sl = fract(q.y / .05), hz = 1. - smoothstep(.2, .5, fwidth(q.y) / .05); sh = mix(.8, .52 + .48 * smoothstep(0., .75, sl), hz); cov *= mix(.94, 1. - .75 * step(.87, sl), hz); }
  else if (cu == 4) { float dr = .28 + .5 * b; cov = step(w.y * (1. - dr), q.y); cc = mix(vec3(.80, .75, .62), vec3(.72, .74, .72), c3); sh = .92; }
  else if (cu == 5) { cov = 1.; sh = .48 + .52 * fold; if (abs(q.x - w.x * .5) < .012) sh = .25; }
  else if (cu == 6) { cov = .9; cc = vec3(.60, .66, .66); sh = .85 + .15 * hsN(p * 60.); }
  // the room: as wide as the window and more, floor below the sill, ceiling above the head
  float W = max(w.x + 1.5, 3.4), sill = w.y > 1.75 ? .2 : .85, H = sill + w.y + .4, D = 3.5; vec3 o = vec3(p.x + (W - w.x) * (.25 + .5 * b), p.y + sill, 0.);
  vec3 t3 = (vec3(step(0., d.x) * W, step(0., d.y) * H, D) - o) / d; float t = min(min(t3.x, t3.y), t3.z); vec3 h = o + d * t, wall = c3 < .4 ? vec3(.74, .70, .60) : c3 < .7 ? vec3(.60, .66, .62) : vec3(.70, .58, .48), c = wall;
  if (t == t3.y) c = d.y > 0. ? vec3(.80) : (a > .5 ? vec3(.34, .22, .14) * (.8 + .3 * step(.5, fract(h.x * 5.))) : vec3(.42, .38, .33));
  else if (t == t3.z) {                                                   // against the back wall: a sofa, shelves or a doorway, and pictures
    float x = h.x / W, y = h.y;
    if (b < .4) { if (y < .82 && abs(x - .42) < .27) c = gPal(fract(a + .37)) * .7 * (y < .45 ? .8 : 1.); if (y > 1.25 && y < 1.75 && abs(x - .42) < .11) c = abs(x - .42) > .098 || y > 1.71 || y < 1.29 ? vec3(.12, .08, .05) : mix(vec3(.55, .5, .35), vec3(.2, .34, .42), step(1.5 + .08 * sin(x * 40.), y)); }
    else if (b < .7) { if (x > .56 && x < .86 && y < 1.95) { float s = fract(y / .39); c = s < .08 ? vec3(.24, .16, .1) : mix(vec3(.13, .09, .07), gPal(hsH(vec2(floor(x * 60.), floor(y / .39)))), step(s, .62 + .25 * hsH(vec2(floor(x * 60.), 3.)))); } }
    else { if (x > .3 && x < .58 && y < 2.05) c = vec3(.10, .085, .07); if (abs(x - .77) < .07 && abs(y - 1.5) < .22) c = vec3(.5, .42, .3); }
  } else c *= .84;
  float z = clamp(h.z / D, 0., 1.); vec3 day = c * mix(.30, .045, smoothstep(0., .8, z)) * (cu == 5 ? .3 : 1.);
  // after dark: a shaded lamp in one corner, or the television throwing its flicker on everything
  vec3 lp = vec3(W * (a < .5 ? .2 : .8), 1.35, D * .72); float fall = 1. / (1. + 1.1 * dot(h - lp, h - lp) / 3.); vec3 warm = mix(vec3(1., .63, .32), vec3(1., .80, .56), c3);
  float ta = dot(lp - o, d), near = length(o + d * ta - lp), shade = smoothstep(.2, .15, near) * step(ta, t);
  float fl = .55 + .45 * hsN(vec2(uTime * 2.3 + sd, 1.)) * (.6 + .4 * step(.5, hsN(vec2(uTime * .7, sd))));
  room = mix(day, c * .012, uNight) + (c * fall * 1.15 + shade * 1.6) * warm * lit * (1. - tv) + c * vec3(.36, .55, 1.) * fl * .55 * tv * (1. - .5 * z);
  cloth = cc * sh * cov; thru = cc * sh * cov * ((lit * (1. - tv)) * warm * (cu == 2 ? .55 : .34) * (.6 + .4 * smoothstep(0., w.y, p.y)) + tv * vec3(.3, .48, 1.) * fl * .2); room *= 1. - clamp(cov, 0., 1.);
}
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 gN = normalize(vHn), gV = normalize(vHp - cameraPosition), gT = normalize(vec3(gN.z, 0., -gN.x)), gC, gR, gL; vec3 gd = vec3(dot(gV, gT), gV.y, max(.04, -dot(gV, gN)));
      gLook(vGu, gd, vGw, gC, gR, gL); float gF = 1. - pow(1. - gd.z / length(gd), 5.); diffuseColor.rgb = gC * .5 * gF;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 e = vGu * 1.7 + vGw.z * 40.; float n0 = hsN(e); normal = normalize(normal + (viewMatrix * vec4(gT * (hsN(e + vec2(.2, 0.)) - n0) + vec3(0., 1., 0.) * (hsN(e + vec2(0., .2)) - n0), 0.)).xyz * .05); }   // old glass is never quite flat`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance += (gR + gL) * gF;');
  };
  m.customProgramCacheKey = () => 'houseglass1'; return m;
}
