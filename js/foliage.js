// Foliage that reads as leaves rather than painted shapes. leafy() patches a material so its colour and surface follow
// a clumpy leaf pattern in world space: darker gaps between clumps, sun-bleached tips, a bumpy normal. Being in
// world space it never stretches, however a hedge box or a tree crown is scaled. lumpyCrown() is a tree crown that is
// round overall but lumpy at the edge, smooth-shaded, instead of a faceted ball.
import { T } from './util.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const NOISE = /* glsl */`
varying vec3 vLfPos;
float lfH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lfN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lfH(i), lfH(i + vec3(1, 0, 0)), f.x), mix(lfH(i + vec3(0, 1, 0)), lfH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(lfH(i + vec3(0, 0, 1)), lfH(i + vec3(1, 0, 1)), f.x), mix(lfH(i + vec3(0, 1, 1)), lfH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
// scale: leaf clumps per metre; tips: how much the outer leaves are bleached by the sun
// contrast: how dark the gaps between clumps are (1: deep crowns; less for a clipped hedge); ground: darken the
// lowest metre, which the leaves above keep in shade (hedges)
export function leafy(m, scale = 2.4, tips = .5, { contrast = 1, ground = 0 } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.vertexShader = 'varying vec3 vLfPos;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 lp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        lp = instanceMatrix * lp;
        #endif
        vLfPos = (modelMatrix * lp).xyz; }`);
    sh.fragmentShader = NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float lf1 = lfN(vLfPos * ${scale.toFixed(2)}), lf2 = lfN(vLfPos * ${(scale * 3.3).toFixed(2)} + 7.0), lf3 = lfN(vLfPos * ${(scale * .35).toFixed(2)} + 3.0);
      { float fw = length(fwidth(vLfPos));   // leaf detail smaller than a pixel turns to sparkle: fade it out with distance
        lf2 = mix(.5, lf2, 1.0 - smoothstep(.15, .45, fw * ${(scale * 3.3).toFixed(2)})); lf1 = mix(.5, lf1, 1.0 - smoothstep(.2, .6, fw * ${scale.toFixed(2)})); }
      float leaf = lf1 * .55 + lf2 * .45;
      diffuseColor.rgb *= mix(${(1 - .62 * contrast).toFixed(3)}, ${(1 + .22 * contrast).toFixed(3)}, smoothstep(.2, .85, leaf)) * mix(.85, 1.12, lf3);
      ${ground ? `diffuseColor.rgb *= mix(${(1 - ground).toFixed(2)}, 1.0, smoothstep(.15, 1.1, vLfPos.y));` : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 1.18, .62), smoothstep(.72, .95, lf2) * ${tips.toFixed(2)});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + (vec3(lf2, lf1, lf2 * lf1) - .45) * .9);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .62, smoothstep(.75, .95, lf2));`);   // the odd glossy leaf catching the sun
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + 'leafy' + scale + tips + contrast + ground;
  m.needsUpdate = true;
  return m;
}
export function lumpyCrown(detail = 2, seed = 3) {
  let g = new T.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);   // shared vertices: smooth shading
  const p = g.attributes.position, v = new T.Vector3();
  const h = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = .82 + .3 * h(Math.round(v.x * 3), Math.round(v.y * 3), Math.round(v.z * 3)) + .08 * Math.sin(v.x * 7 + v.z * 5);
    v.multiplyScalar(k); v.y *= v.y < 0 ? .7 : 1;   // a flatter underside
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
