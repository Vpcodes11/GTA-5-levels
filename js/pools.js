// Swimming pools. The water is a flat sheet, but its shader looks down through it: the view bends at the surface, meets
// the tiled floor or a side wall, and gets bluer the further it travels. Sunlight ripples over the tiles by day and the
// pool's own lamps light it after dark. Shared by Palmera Heights (js/villas.js) and the homes on the hills (js/hillHomes.js).
import { T } from './util.js';
import { interiorU } from './interiors.js';
import { houseU } from './houseKit.js';

export class Water {
  constructor() { this.p = []; this.u = []; this.w = []; this.a = []; this.i = []; }
  // pts: the outline [x, z], anticlockwise seen from above, in the kit's frame; y: the surface; depth in metres
  add(K, pts, y, depth = 1.6) {
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0, o = this.p.length / 3, [, , , c, s] = K.f;
    for (const [x, z] of pts) { this.p.push(...K.world(x, y, z)); this.u.push(x - x0, z - z0); this.w.push(w, d, depth); this.a.push(c, s); }
    for (let k = 2; k < pts.length; k++) this.i.push(o, o + k - 1, o + k);
  }
  mesh() {
    const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.p.map((_, i) => i % 3 === 1 ? 1 : 0), 3], ['aU', this.u, 2], ['aW', this.w, 3], ['aA', this.a, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(this.i);
    const m = new T.Mesh(g, waterMaterial()); m.matrixAutoUpdate = false; m.receiveShadow = true; return m;
  }
}
// the outline of an ellipse, or of a kidney when bean is above 0
export const oval = (x, z, rx, rz, bean = 0, n = 36) => Array.from({ length: n }, (_, k) => { const a = -k / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 1 - bean * Math.exp(-((s - 1) ** 2) * 3.2 - c * c * 3); return [x + c * rx * (1 + bean * .12 * c), z + s * rz * q]; });
export const rect = (x0, x1, z0, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];

let mat = null;
export function waterMaterial() {
  if (mat) return mat; const m = mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .06, metalness: 0, envMapIntensity: 1.1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNight: interiorU.uNight, uTime: houseU.uTime });
    sh.vertexShader = 'attribute vec2 aU, aA; attribute vec3 aW; varying vec2 vPu, vPa; varying vec3 vPw, vPp;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPu = aU; vPa = aA; vPw = aW; vPp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = `varying vec2 vPu, vPa; varying vec3 vPw, vPp; uniform float uNight, uTime; vec3 pCol;
float ph(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float pn(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
float rip(vec2 p) { return pn(p * 1.7 + uTime * vec2(.5, .3)) + .5 * pn(p * 3.9 - uTime * vec2(.4, .7)); }
float net(vec2 p) { float a = abs(pn(p * 1.5 + uTime * .35) - .5) + abs(pn(p * 1.9 - uTime * .28 + 7.) - .5) * .8; return pow(1. - smoothstep(0., .34, a), 3.); }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
      { vec3 v = normalize(vPp - cameraPosition); float px = max(fwidth(vPu.x), fwidth(vPu.y)), nr = 1. - smoothstep(.03, .25, px); vec2 bend = (vec2(rip(vPu + .1) - rip(vPu), rip(vPu + vec2(-.1, .1)) - rip(vPu))) * .9 * nr;
        vec3 d = normalize(vec3(v.x * vPa.x - v.z * vPa.y, v.y * 1.33 - .55, v.x * vPa.y + v.z * vPa.x)); d.xz += bend; float tf = vPw.z / max(.05, -d.y);
        vec2 tw = (step(vec2(0.), d.xz) * vPw.xy - vPu) / (abs(d.xz) + 1e-4) * sign(d.xz + 1e-5); float t = min(tf, min(abs(tw.x), abs(tw.y))); vec3 h = vec3(vPu.x + d.x * t, d.y * t, vPu.y + d.z * t);
        bool fl = t == tf; vec2 g = fl ? h.xz : abs(tw.x) < abs(tw.y) ? h.zy : h.xy; vec2 e = abs(fract(g / .3) - .5); float line = smoothstep(.47, .5, max(e.x, e.y)) * (1. - smoothstep(.02, .1, px)), one = mix(1., .9 + .2 * ph(floor(g / .3)), nr);
        vec3 c = vec3(.72, .86, .88) * one * (1. - .25 * line) * (fl ? 1. : .82); c *= 1. + .75 * net(g) * nr * (1. - uNight * .6); c *= exp(-t * vec3(.62, .115, .055)); pCol = c; diffuseColor.rgb = c * .62; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float r0 = rip(vPu * 1.6), k = 1. - smoothstep(.02, .3, max(fwidth(vPu.x), fwidth(vPu.y))); vec2 q = vec2(rip(vPu * 1.6 + vec2(.12, 0.)) - r0, rip(vPu * 1.6 + vec2(0., .12)) - r0) * .22 * k; normal = normalize(normal + (viewMatrix * vec4(q.x, 0., q.y, 0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance += pCol * uNight * .34;');
  };
  m.customProgramCacheKey = () => 'poolwater1'; return m;
}
