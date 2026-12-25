// What the houses are made of: fifteen building surfaces drawn once by the graphics card at start-up into a pair of
// texture arrays, so a whole block of houses is one material and one draw call. One array holds colour (and where paint
// or tint applies), the other the normal, roughness and shading in the joints, worked out from the same height field.
// Every pattern repeats without a seam. Sizes are in metres, so a brick is a brick on every wall.
import { T } from './util.js';

// k: layer; s: metres one repeat covers, across and up; grain: runs along the longest side of a part
export const SURF = {
  paint: { k: 0, s: [1, 1], grain: true },        // painted wood or metal: trim, doors, posts, gutters
  stucco: { k: 1, s: [2, 2] },                    // sand-finished stucco
  lap: { k: 2, s: [2.4, 1.2] },                   // clapboard, boards showing 15 cm
  shake: { k: 3, s: [1.6, 1.6] },                 // wood-shingle wall
  board: { k: 4, s: [1.2, 1.2] },                 // vertical grooved boards; also soffits and porch ceilings
  brick: { k: 5, s: [1.2, 1.2] },                 // red brick, running bond
  brickp: { k: 6, s: [1.2, 1.2] },                // the same, painted over
  block: { k: 7, s: [1.6, 1.6] },                 // concrete block
  shingle: { k: 8, s: [1.8, 1.04] },              // laminated asphalt roof shingles
  roll: { k: 9, s: [3, 3] },                      // flat roofs: mineral cap sheet
  concrete: { k: 10, s: [3, 3] },                 // paths and drives, with joints every 1.5 m
  plank: { k: 11, s: [1.4, 2.8], grain: true },   // weathered bare boards: fences, decks
  stone: { k: 12, s: [1.6, 1.6] },                // river stone set in mortar
  tile: { k: 13, s: [1.2, 1.2] },                 // terracotta floor tiles
  wood: { k: 14, s: [1, 1], grain: true },        // stained wood: front doors, beams
};
const N = 15, SIZE = 512;

const GLSL = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform int uK, uPass; uniform vec2 uS; in vec2 vUv; out vec4 o;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// value noise that repeats every 'per' cells
float pn(vec2 x, vec2 per) { vec2 i = floor(x), f = x - i; f = f * f * (3. - 2. * f); vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
float fb(vec2 x, vec2 per, int n) { float s = 0., a = .5, t = 0.; for (int i = 0; i < n; i++) { s += a * pn(x, per); t += a; x = x * 2. + 17.; per *= 2.; a *= .5; } return s / t; }
// cracks: thin lines where two noise fields meet
float crack(vec2 u, float f, float w) { vec2 q = u * f + (vec2(fb(u * f * 3., vec2(f * 3.), 3), fb(u * f * 3. + 9., vec2(f * 3.), 3)) - .5) * 1.1; vec2 i = floor(q), c = fract(q); float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + h2(mod(i + g, f) + 3.) - c; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return 1. - smoothstep(0., w, sqrt(b) - sqrt(a)); }

// a: colour; m: how much paint or tint applies (for painted surfaces: how firmly the paint holds); h: height, metres; r: roughness; s: shading in joints
void surf(int k, vec2 u, out vec3 a, out float m, out float h, out float r, out float s) {
  a = vec3(1.); m = 1.; h = 0.; r = .7; s = 1.; vec2 p = u * uS;
  if (k == 0) {            // brushed paint
    float b = pn(vec2(u.x * 150., u.y * 5.), vec2(150., 5.)), n = fb(u * 9., vec2(9.), 4);
    a = vec3(.96 + .05 * b - .05 * n); h = b * .00022 + n * .0002; r = .5 + .12 * n; m = fb(vec2(u.x * 40., u.y * 14.), vec2(40., 14.), 4);
  } else if (k == 1) {     // stucco: sand grain over trowelled patches
    float g = fb(u * 128., vec2(128.), 2), t = smoothstep(.36, .62, fb(u * 26., vec2(26.), 3)), b = fb(u * 5., vec2(5.), 3);
    h = g * .0021 + t * .0013 + b * .002; a = vec3(.93 + .08 * t - .1 * (1. - g) * .6 + .05 * (b - .5)); r = .93; s = .82 + .18 * smoothstep(.25, .55, g); m = fb(u * 11., vec2(11.), 4);
  } else if (k == 2) {     // clapboard: each board leans out over the one below
    float y = u.y * 8., row = floor(y), f = y - row, j = h1(vec2(row, 4.)), g = pn(vec2(u.x * 7., u.y * 260. + j * 9.), vec2(7., 260.)), n = fb(vec2(u.x * 10., u.y * 40.), vec2(10., 40.), 3);
    float joint = min(abs(fract(u.x + j) - .5), 1.) * uS.x; float jt = 1. - smoothstep(.0, .004, joint);
    h = mix(.0135, .003, f) + g * .0004 - jt * .004; a = vec3(.95 + .05 * g - .05 * n + .035 * (h1(vec2(row, 9.)) - .5)); s = 1. - .62 * smoothstep(.86, 1., f) - .4 * jt; r = .58 + .1 * n;
    m = fb(vec2(u.x * 30., u.y * 60.), vec2(30., 60.), 4) * (.72 + .28 * smoothstep(.0, .3, f));
  } else if (k == 3) {     // wood shingles: ragged widths and butts
    float ry = u.y * 8., row = floor(ry), sx = 11., x = u.x * sx + h1(vec2(row, 2.)) * sx, i = floor(x), c0 = mod(i, sx), c1 = mod(i + 1., sx);
    float e0 = i + (h1(vec2(c0, row)) - .5) * .7, e1 = i + 1. + (h1(vec2(c1, row)) - .5) * .7, id = c0, l = e0, rt = e1;
    if (x < e0) { id = mod(i - 1., sx); rt = e0; l = i - 1. + (h1(vec2(id, row)) - .5) * .7; } else if (x > e1) { id = c1; l = e1; rt = i + 2. + (h1(vec2(mod(i + 2., sx), row)) - .5) * .7; }
    float q = h1(vec2(id + 31., row)), f = ry - row - (q - .5) * .09; float up = step(f, 0.); f = f + up;
    float gap = min(x - l, rt - x) / sx * uS.x, gp = 1. - smoothstep(.0015, .005, gap), g = pn(vec2(u.x * 210., u.y * 6. + q * 7.), vec2(210., 6.));
    h = mix(.014, .003, f) + q * .003 + g * .0007 - gp * .006; a = vec3(.86 + .2 * (q - .5) + .1 * (g - .5)); s = 1. - .6 * smoothstep(.84, 1., f) - .55 * gp; r = .82; m = fb(vec2(u.x * 40., u.y * 24.), vec2(40., 24.), 3) * .4 + .6 * g;
  } else if (k == 4) {     // vertical boards
    float x = u.x * 6., i = floor(x), f = abs(fract(x) - .5), gr = smoothstep(.465, .485, f), g = pn(vec2(u.x * 180., u.y * 5. + h1(vec2(i, 3.)) * 5.), vec2(180., 5.));
    h = -gr * .008 + g * .0005; a = vec3(.95 + .05 * g + .04 * (h1(vec2(i, 1.)) - .5)); s = 1. - .6 * gr; r = .6; m = fb(vec2(u.x * 50., u.y * 16.), vec2(50., 16.), 4);
  } else if (k == 5 || k == 6) {   // brick
    float ry = u.y * 18., row = floor(ry), x = u.x * 6. + .5 * mod(row, 2.), c = mod(floor(x), 6.); vec2 f = vec2(fract(x) * .2, (ry - row) * .0667);
    float e = min(min(f.x, .2 - f.x), min(f.y, .0667 - f.y)) + (fb(u * 90., vec2(90.), 2) - .5) * .003, b = smoothstep(.0038, .0068, e), q = h1(vec2(c, row)), w = h1(vec2(c + 17., row)), n = fb(u * 60., vec2(60.), 3);
    vec3 br = mix(vec3(.62, .31, .22), vec3(.50, .23, .17), q); br = mix(br, vec3(.33, .17, .14), step(.86, w)); br = mix(br, vec3(.70, .42, .30), step(w, .12)); br *= (.82 + .36 * n) * vec3(.80, .72, .70);
    h = b * .006 + n * .0014 + q * .0012 * b; r = .9; s = mix(.62, 1., b);
    if (k == 5) { a = mix(vec3(.60, .565, .51) * (.85 + .3 * n), br, b); m = b; } else { a = vec3(.95 - .05 * (1. - b) + .05 * (n - .5)); m = fb(u * 22., vec2(22.), 4) * .6 + .4 * b; r = .72; }
  } else if (k == 7) {     // concrete block
    float ry = u.y * 8., row = floor(ry), x = u.x * 4. + .5 * mod(row, 2.); vec2 f = vec2(fract(x) * .4, (ry - row) * .2); float e = min(min(f.x, .4 - f.x), min(f.y, .2 - f.y)), b = smoothstep(.004, .008, e), n = fb(u * 110., vec2(110.), 2), q = h1(vec2(mod(floor(x), 4.), row));
    h = b * .005 + n * .0022; a = vec3(.93 + .08 * (q - .5) + .1 * (n - .5)) * mix(.86, 1., b); s = mix(.6, 1., b) * (.86 + .14 * smoothstep(.2, .5, n)); r = .92; m = fb(u * 9., vec2(9.), 4);
  } else if (k == 8) {     // laminated asphalt shingles: courses 13 cm high, thicker tabs of random width on top
    float ry = u.y * 8., row = floor(ry), f = ry - row, sx = 14., x = u.x * sx + h1(vec2(row, 5.)) * sx, i = floor(x), fx = x - i, id = mod(i, sx), q = h1(vec2(id, row)), q0 = h1(vec2(mod(i - 1., sx), row)), q1 = h1(vec2(mod(i + 1., sx), row));
    float on = step(.45, q), tab = on; tab *= (q0 < .45 ? smoothstep(.0, .06, fx - .06) : 1.) * (q1 < .45 ? smoothstep(.0, .06, .94 - fx) : 1.);
    float grit = h1(floor(u * vec2(512.))), g2 = fb(u * 64., vec2(64.), 2), dip = mix(.004, .001, f);
    h = dip + tab * .0035 + grit * .0008; float tone = .78 + .22 * (h1(vec2(id * 3. + 1., row)) - .5) + (tab - .5) * -.1 + (g2 - .5) * .22; a = vec3(tone) * (.86 + .28 * grit); a *= mix(vec3(1.), vec3(1.05, .98, .9), h1(vec2(id + 40., row)));
    s = 1. - .5 * smoothstep(.84, 1., f) * (1. - .5 * tab); r = .95; m = 1.;
  } else if (k == 9) {     // cap sheet: strips a metre wide, stains where water stands
    float x = u.x * 3., f = fract(x), seam = 1. - smoothstep(.0, .02, min(f, 1. - f)), grit = h1(floor(u * 512.)), n = fb(u * 6., vec2(6.), 5);
    h = grit * .001 + seam * .003 + n * .004; a = vec3(.74 + .2 * (n - .5) + .16 * (grit - .5)) * (1. - .22 * seam); a *= mix(vec3(1.), vec3(.82, .78, .70), smoothstep(.56, .7, n)); r = .95; m = 1.;
  } else if (k == 10) {    // concrete
    vec2 e = abs(fract(u * 2.) - .5) * 1.5; float j = smoothstep(.742, .747, max(e.x, e.y)), n = fb(u * 7., vec2(7.), 5), g = h1(floor(u * 512.)), b = pn(vec2(u.x * 240., u.y * 4.), vec2(240., 4.)), c = max(crack(u + .13, 3., .016), 0.) * smoothstep(.5, .62, fb(u * 3. + 5., vec2(3.), 2));
    h = b * .0006 + n * .003 - j * .009 - c * .004; a = vec3(.66, .64, .60) * (.86 + .34 * (n - .3) + .1 * (g - .5) + .05 * (b - .5)); a = mix(a, vec3(.16, .15, .13), max(j * .7, c * .75)); a *= mix(vec3(1.), vec3(.80, .77, .72), smoothstep(.55, .72, fb(u * 4. + 3., vec2(4.), 4)) * .7); s = 1. - .5 * j; r = .9; m = 1.;
  } else if (k == 11) {    // weathered bare boards
    float x = u.x * 10., i = floor(x), f = abs(fract(x) - .5), gap = smoothstep(.472, .488, f), q = h1(vec2(i, 7.)), g = fb(vec2(u.x * 220., u.y * 7. + q * 7.), vec2(220., 7.), 3), n = fb(vec2(u.x * 20., u.y * 9.), vec2(20., 9.), 3);
    vec2 kn = vec2(fract(x) - .3 - .4 * h1(vec2(i, 2.)), (fract(u.y + h1(vec2(i, 5.))) - .5) * 26.); float kt = exp(-dot(kn, kn) * 26.) * step(.45, h1(vec2(i, 11.)));
    h = -gap * .012 + g * .0016 + q * .002; a = mix(vec3(.52, .44, .35), vec3(.50, .47, .43), n) * (.72 + .5 * g) * (.86 + .28 * q); a = mix(a, vec3(.2, .13, .08), kt * .8); a *= 1. - .8 * gap; s = 1. - .6 * gap; r = .92; m = 1.;
  } else if (k == 12) {    // river stone
    vec2 q = u * 9., i = floor(q), c = q - i; float a1 = 9., b1 = 9.; vec2 id = vec2(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), w = mod(i + g, 9.), z = g + .5 + (h2(w) - .5) * .74 - c; float d = dot(z, z); if (d < a1) { b1 = a1; a1 = d; id = w; } else if (d < b1) b1 = d; }
    float e = sqrt(b1) - sqrt(a1), dome = smoothstep(.02, .42, e), q1 = h1(id + 5.), n = fb(u * 48., vec2(48.), 3);
    vec3 st = mix(vec3(.52, .47, .40), vec3(.60, .51, .39), q1); st = mix(st, vec3(.41, .38, .35), step(.74, h1(id + 9.))); st *= .82 + .36 * n;
    float b = smoothstep(.03, .1, e); h = dome * .022 + n * .002; a = mix(vec3(.46, .42, .36) * (.8 + .4 * n), st, b); s = mix(.45, 1., dome); r = .85; m = b;
  } else if (k == 13) {    // terracotta tiles
    vec2 x = u * 4., i = floor(x), f = abs(fract(x) - .5); float e = .5 - max(f.x, f.y) + (fb(u * 20., vec2(20.), 2) - .5) * .02, b = smoothstep(.018, .04, e), q = h1(i), n = fb(u * 24., vec2(24.), 4);
    a = mix(vec3(.60, .56, .50), mix(vec3(.52, .23, .13), vec3(.60, .33, .20), q) * (.78 + .44 * n), b); h = b * .004 + n * .001; r = mix(.95, .62, b); s = mix(.7, 1., b); m = b;
  } else {                 // stained wood
    float w = fb(vec2(u.x * 9., u.y * 2.), vec2(9., 2.), 3), g = pn(vec2(u.x * 200. , u.y * 7.), vec2(200., 7.)), rg = .5 + .5 * sin((u.x * 14. + w * 3.2) * 6.2831853);
    a = mix(vec3(.52, .33, .20), vec3(.34, .20, .11), rg * .55 + g * .45); h = g * .0004; r = .46 + .15 * g; m = 1.;
  }
}
void main() {
  vec3 a; float m, h, r, s; surf(uK, vUv, a, m, h, r, s);
  if (uPass == 0) { o = vec4(pow(clamp(a, 0., 1.), vec3(1. / 2.2)), clamp(m, 0., 1.)); return; }
  float e = 1. / ${SIZE}., hx, hy; vec3 q; float w, x, y; surf(uK, vUv + vec2(e, 0.), q, w, hx, x, y); surf(uK, vUv + vec2(0., e), q, w, hy, x, y);
  vec3 n = normalize(vec3(-(hx - h) / (e * uS.x), -(hy - h) / (e * uS.y), 1.));
  o = vec4(n.xy * .5 + .5, r, s);
}`;

let made = null;
export function houseSurfaces(renderer) {
  if (made) return made;
  const rt = () => { const t = new T.WebGLArrayRenderTarget(SIZE, SIZE, N, { depthBuffer: false, type: T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }); t.texture.wrapS = t.texture.wrapT = T.RepeatWrapping; t.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { uK: { value: 0 }, uPass: { value: 0 }, uS: { value: new T.Vector2() } }, depthTest: false, depthWrite: false,
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: GLSL.replace(/precision highp float;.*\n/, 'precision highp float;\n') });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const sc = new T.Scene(); sc.add(quad); const cam = new T.Camera(), prev = renderer.getRenderTarget(), auto = renderer.autoClear;
  const out = [rt(), rt()], list = Object.values(SURF);
  renderer.autoClear = false;
  out.forEach((t, pass) => { mat.uniforms.uPass.value = pass; list.forEach((d, i) => { mat.uniforms.uK.value = d.k; mat.uniforms.uS.value.set(...d.s); if (i === list.length - 1) t.texture.generateMipmaps = true; renderer.setRenderTarget(t, d.k); renderer.render(sc, cam); }); });
  renderer.setRenderTarget(prev); renderer.autoClear = auto; mat.dispose(); quad.geometry.dispose();
  return made = { color: out[0].texture, detail: out[1].texture };
}
