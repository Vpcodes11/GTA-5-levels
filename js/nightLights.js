// Night lighting without extra lights: a warm pool of light on the ground under every street lamp,
// a faint shaft of light hanging below each lamp head, and the headlight beams of the traffic
// sweeping the road ahead of each car. All additive, instanced (three draw calls), no shadows,
// faded in with the night factor. The eight nearest lamps still get their real point lights.
import { T, srgb } from './util.js';
import { scene, lampHeads, nf, slabAt } from './world.js';
import { cars } from './cars.js';

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return srgb(new T.CanvasTexture(c)); };
const add = map => new T.MeshBasicMaterial({ map, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

// lamp pool: a hot core under the lamp, a soft sodium falloff
const poolMat = add(tex(128, 128, (g, w) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,226,170,1)'); r.addColorStop(.25, 'rgba(255,200,130,.6)'); r.addColorStop(.6, 'rgba(255,170,95,.18)'); r.addColorStop(1, 'rgba(255,150,80,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
}));
const poolGeo = new T.PlaneGeometry(15, 15).rotateX(-Math.PI / 2);

// shaft: an open cone under the head, bright at the top and fading toward the ground and toward its silhouette
const shaftMat = new T.ShaderMaterial({
  uniforms: { uO: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  vertexShader: `varying float vY; varying float vF; void main(){ vY = uv.y; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.); vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal); vF = abs(dot(n, normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uO; varying float vY; varying float vF; void main(){ float a = uO * pow(vY, 1.6) * vF * vF; gl_FragColor = vec4(vec3(1.,.82,.55) * a, a); }`,
});
const shaftGeo = new T.CylinderGeometry(.22, 2.6, 6, 16, 1, true).translate(0, -3, 0);

// headlight beams: two overlapping lobes on the road ahead of the car, brightest close in (canvas top = near end)
const beamMat = add(tex(64, 128, (g, w, h) => {
  const im = g.createImageData(w, h), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = y / (h - 1), u = (x + .5) / w * 2 - 1, half = .3 + .62 * v;                 // the beam widens with distance
    const lobes = Math.max(Math.exp(-(((u + .32 * (1 - v)) / half) ** 2) * 3), Math.exp(-(((u - .32 * (1 - v)) / half) ** 2) * 3));
    const a = sm(0, .08, v) * (1 - v) ** 1.4 * lobes * sm(1, .8, Math.abs(u)), o = (y * w + x) * 4;
    im.data[o] = 255; im.data[o + 1] = 244; im.data[o + 2] = 218; im.data[o + 3] = 255 * a;
  }
  g.putImageData(im, 0, 0);
}));
const BEAM_L = 15, beamGeo = new T.PlaneGeometry(4.6, BEAM_L).rotateX(-Math.PI / 2).translate(0, 0, BEAM_L / 2 + 1.6);

let on = true, pools = null, shafts = null, built = -1, checkT = 0;
const o = new T.Object3D();
function buildLamps() {
  if (pools) { scene.remove(pools, shafts); pools.dispose(); shafts.dispose(); }
  const n = lampHeads.length; built = n; if (!n) { pools = shafts = null; return; }
  pools = new T.InstancedMesh(poolGeo, poolMat, n); shafts = new T.InstancedMesh(shaftGeo, shaftMat, n);
  lampHeads.forEach((h, i) => {
    o.position.set(h.x, .2, h.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); pools.setMatrixAt(i, o.matrix);
    o.position.set(h.x, 6.2, h.z); o.updateMatrix(); shafts.setMatrixAt(i, o.matrix);
  });
  for (const m of [pools, shafts]) { m.frustumCulled = false; m.renderOrder = 3; m.castShadow = m.receiveShadow = false; scene.add(m); }
}

const MAXB = 48, beams = new T.InstancedMesh(beamGeo, beamMat, MAXB);
beams.frustumCulled = false; beams.renderOrder = 3; beams.count = 0; scene.add(beams);

export const nightLightsOn = v => { on = v; };
export const nightStats = () => ({ lamps: built, beams: beams.count, night: nf, pool: poolMat.opacity });

export function nightLightsTick(dt, cam) {
  if ((checkT -= dt) < 0) { checkT = 2; if (lampHeads.length !== built) buildLamps(); }
  const k = on ? Math.min(1, Math.max(0, (nf - .15) / .6)) : 0;
  poolMat.opacity = .85 * k; shaftMat.uniforms.uO.value = .14 * k; beamMat.opacity = .8 * k;
  if (pools) pools.visible = shafts.visible = k > 0;
  let n = 0;
  if (k > 0 && cam) {
    const cx = cam.position.x, cz = cam.position.z;
    for (const c of cars) {
      if (n >= MAXB) break;
      if (c.dead || !c.driver || !c.g.visible || (c.x - cx) ** 2 + (c.z - cz) ** 2 > 140 * 140) continue;
      o.position.set(c.x, slabAt(c.x + Math.sin(c.h) * 8, c.z + Math.cos(c.h) * 8) ? .21 : .035, c.z);
      o.rotation.set(0, c.h, 0); o.scale.set(c.style === 'suv' || c.style === 'van' ? 1.12 : 1, 1, 1); o.updateMatrix(); beams.setMatrixAt(n++, o.matrix);
    }
  }
  beams.count = n; beams.instanceMatrix.needsUpdate = true;
}
