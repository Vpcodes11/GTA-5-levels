// Skid marks and tyre smoke. Marks are one instanced mesh of flat quads in a ring buffer: each quad remembers
// when it was laid and the shader fades it out, so nothing is updated per frame except the newly laid quads.
import { T, R } from './util.js';
import { scene } from './world.js';
import { emit } from './fx.js';

const CAP = 900, LIFE = 30, W = .24;
let mesh, born, head = 0, time = 0;
const uTime = { value: 0 }, m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pos = new T.Vector3(), scl = new T.Vector3();

export function initSkids() {
  const geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  born = new T.InstancedBufferAttribute(new Float32Array(CAP).fill(-1e4), 1);
  geo.setAttribute('aBorn', born);
  const mat = new T.MeshBasicMaterial({ color: 0x0c0c0c, transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aBorn;\nuniform float uTime;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvFade = clamp(1.0 - (uTime - aBorn) / ${LIFE.toFixed(1)}, 0.0, 1.0);`);
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= vFade;');
  };
  mesh = new T.InstancedMesh(geo, mat, CAP);
  m4.makeScale(0, 0, 0); for (let i = 0; i < CAP; i++) mesh.setMatrixAt(i, m4);
  mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
}
export const skidCount = () => head;

function lay(ax, az, bx, bz, y) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
  q.setFromAxisAngle(up, Math.atan2(dx, dz)); pos.set((ax + bx) / 2, y, (az + bz) / 2); scl.set(W, 1, l + .05);
  const i = head++ % CAP; mesh.setMatrixAt(i, m4.compose(pos, q, scl)); born.array[i] = time;
  mesh.instanceMatrix.addUpdateRange(i * 16, 16); mesh.instanceMatrix.needsUpdate = true;
  born.addUpdateRange(i, 1); born.needsUpdate = true;
}
// Rear wheel positions of a car (local x = ±0.8, z = -1.35).
function wheel(c, s, out) { const fx = Math.sin(c.h), fz = Math.cos(c.h); out[0] = c.x + fz * .8 * s - fx * 1.35; out[1] = c.z - fx * .8 * s - fz * 1.35; }
const wp = [0, 0];
// Called once per frame for every car near the player: lays marks while the tyres slide, puffs smoke.
export function skidTick(c, dt) {
  const k = c._sk || (c._sk = { on: false, p: [0, 0, 0, 0], smoke: 0 });
  const sliding = c.slip > .32 && !c.dead && Math.abs(c.v) > 1.5;
  if (!sliding) { k.on = false; return; }
  const y = c.g.position.y + .025;
  for (let s = 0; s < 2; s++) {
    wheel(c, s ? 1 : -1, wp); const o = s * 2;
    if (k.on) { const d = Math.hypot(wp[0] - k.p[o], wp[1] - k.p[o + 1]); if (d < .7) continue; if (d < 4) lay(k.p[o], k.p[o + 1], wp[0], wp[1], y); }
    k.p[o] = wp[0]; k.p[o + 1] = wp[1];
  }
  k.on = true;
  k.smoke += dt * c.slip * 26;
  while (k.smoke > 1) {
    k.smoke--; wheel(c, R(0, 1) < .5 ? 1 : -1, wp);
    emit(wp[0] + R(-.2, .2), .35, wp[1] + R(-.2, .2), 0xd8d8d4, R(.5, .9), R(.9, 1.6), R(-.6, .6), R(.4, 1.2), R(-.6, .6), 2.6, .4);   // thin tyre smoke, not white balls
  }
}
export function skidsFrame(dt) { time += dt; uTime.value = time; }
