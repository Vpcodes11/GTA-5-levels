// City reflections (High and Ultra): a cube camera at the player's eye captures the real street around them, one
// face per frame, and the finished cube becomes the reflection map of everything shiny: glass towers, car paint,
// chrome, the sea and the road (which matters most when the weather makes it wet). Without it those surfaces
// mirror only the sky and a ring of grey boxes. Diffuse light still comes from the sky environment (world.js),
// so the overall exposure does not change, only what the shiny things show.
import { T } from './util.js';
import { renderer, scene, camera, mats } from './world.js';
import { QS, onQuality } from './quality.js';

let size = 0, rt = null, cams = null, pm = null, envRT = null, face = 0, wait = 0, built = false;
const pos = new T.Vector3(), last = new T.Vector3(1e9, 0, 0);
const shiny = new Set();
export const reflStats = () => ({ size, materials: shiny.size, live: !!envRT });
function setup(q) {
  const s = q.refl || 0;
  if (s === size) return; size = s;
  if (rt) { rt.dispose(); rt = null; } if (envRT) { envRT.dispose(); envRT = null; }
  for (const m of shiny) { m.envMap = null; m.needsUpdate = true; } shiny.clear();
  if (!s) return;
  rt = new T.WebGLCubeRenderTarget(s, { type: T.HalfFloatType, generateMipmaps: false });
  const cc = new T.CubeCamera(.5, 700, rt); cams = cc.children; cc.updateMatrixWorld();
  pm ||= new T.PMREMGenerator(renderer);
  face = 0; wait = 0; built = false;
}
// shiny = metallic or glossy standard materials, plus the road and the sea
function collect(tex) {
  scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.isMeshStandardMaterial || shiny.has(m)) continue;
      if (m.metalness >= .25 || m.roughness <= .32 || m === mats.road || (m.color && m.color.getHex() === 0x15607e)) { shiny.add(m); m.envMap = tex; m.needsUpdate = true; }
    }
  });
  if (mats.glass) for (const m of mats.glass) if (!shiny.has(m)) { shiny.add(m); m.envMap = tex; m.needsUpdate = true; }
}
let collectT = 0;
export function reflectionsTick(dt) {
  if (!built) { setup(QS()); onQuality(setup); built = true; }
  if (!rt) return;
  if ((wait -= dt) > 0 && face === 0) return;
  if (face === 0) {
    pos.copy(camera.position); pos.y = Math.max(1.6, pos.y);
    if (pos.distanceTo(last) < 6 && envRT && wait > -4) return;     // stood still: refresh every few seconds anyway
    last.copy(pos); cams[0].parent.position.copy(pos); cams[0].parent.updateMatrixWorld(true);
  }
  // one face per frame, without shadows or the shiny surfaces mirroring a stale map of themselves
  const prevT = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  const fog = scene.fog, xr = renderer.xr.enabled; renderer.xr.enabled = false;
  renderer.setRenderTarget(rt, face); renderer.render(scene, cams[face]);
  renderer.setRenderTarget(prevT); renderer.shadowMap.autoUpdate = auto; renderer.xr.enabled = xr; scene.fog = fog;
  if (++face < 6) return;
  face = 0; wait = 1.2;
  const next = pm.fromCubemap(rt.texture);
  const tex = next.texture;
  for (const m of shiny) { m.envMap = tex; }
  if (envRT) envRT.dispose(); envRT = next;
  if ((collectT -= 1) <= 0) { collectT = 5; collect(tex); }
}
