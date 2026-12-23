// Night lighting without extra lights: a warm pool of light on the ground under every street lamp and
// a faint shaft of light hanging below each lamp head. Additive, instanced (two draw calls), no shadows,
// faded in with the night factor. The eight nearest lamps still get their real point lights; traffic
// headlight pools live in weather.js.
import { T, srgb } from './util.js';
import { scene, lampHeads, nf } from './world.js';
import { W } from './weather.js';

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return srgb(new T.CanvasTexture(c)); };
const add = map => new T.MeshBasicMaterial({ map, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

// lamp pool: a hot core under the lamp, a soft sodium falloff
const poolMat = add(tex(128, 128, (g, w) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,234,200,.8)'); r.addColorStop(.25, 'rgba(255,214,165,.42)'); r.addColorStop(.6, 'rgba(255,190,130,.14)'); r.addColorStop(1, 'rgba(255,170,110,0)');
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

export const nightLightsOn = v => { on = v; };
export const nightStats = () => ({ lamps: built, night: nf, pool: poolMat.opacity });

export function nightLightsTick(dt) {
  if ((checkT -= dt) < 0) { checkT = 2; if (lampHeads.length !== built) buildLamps(); }
  const k = on ? Math.min(1, Math.max(0, (nf - .15) / .6)) : 0;
  poolMat.opacity = (.55 + .4 * W.rain) * k; shaftMat.uniforms.uO.value = (.14 + .16 * W.rain) * k;   // wet streets glare, rain catches the light
  if (pools) pools.visible = shafts.visible = k > 0;
}
