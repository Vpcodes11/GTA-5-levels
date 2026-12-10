// Optional photographic-material benchmark. Only the opt-in review build requests these assets.
// Keep the normal day/night sky, city lights and wet-road simulation as the fallback.
import { T } from './util.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const asset = name => new URL('../assets/daylight-fidelity/' + name, import.meta.url).href;
export const daylightStats = { maps: 0, ready: false, sky: false, failed: false };
let hdr = null, state = null;

export async function initDaylightFidelity({ renderer, scene, sky, mats, roadSize }) {
  const loader = new T.TextureLoader();
  const tiers = [
    [mats.road, 'road', roadSize[0] / 4.5, roadSize[1] / 4.5, .53, 1.0, 0x9fa4a8],
    [mats.sand, 'sand', 2400 / 20, 64 / 20, .46, 1.0, 0xf9e8cc],
    [mats.promenade, 'paving', roadSize[0] / 1.8, 6 / 1.8, .7, 1.0, 0xe5e2da],
  ];
  // Never leave the view half swapped on a failed download.
  const staged = [];
  try {
    const loads = await Promise.allSettled([
      ...tiers.flatMap(([, stem]) => ['color', 'normal', 'rough'].map(key => loader.loadAsync(asset(stem + '-' + key + '.jpg')))),
      new HDRLoader().loadAsync(asset('sky.hdr')),
    ]);
    for (const job of loads) if (job.status === 'fulfilled') staged.push(job.value);
    const miss = loads.find(job => job.status === 'rejected');
    if (miss) throw miss.reason;
    const textures = loads.map(job => job.value);
    tiers.forEach(([mat, , u, v, relief, rough, tint], i) => {
      const tex = textures.slice(i * 3, i * 3 + 3);
      for (const t of tex) {
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.repeat.set(u, v); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }
      tex[0].colorSpace = T.SRGBColorSpace;
      [mat.map, mat.normalMap, mat.roughnessMap] = tex;
      mat.normalScale.setScalar(relief); mat.roughness = rough;
      mat.color.setHex(tint); mat.needsUpdate = true;
    });
    hdr = textures[9]; hdr.mapping = T.EquirectangularReflectionMapping;
    state = { scene, sky, exposure: scene.backgroundIntensity, rotation: scene.backgroundRotation.clone() };
    daylightStats.maps = 9; daylightStats.ready = true;
  } catch (err) {
    for (const t of staged) t.dispose();
    daylightStats.failed = true;
    console.warn('Optional daylight benchmark assets not installed. Run tools/graphics/fetch_daylight.py.');
  }
}

export function daylightFidelityTick(hour, clear) {
  if (!state) return;
  // The sky photograph depicts one time of day. Restore the original sky outside its supported lighting window.
  const on = hour >= 11.75 && hour <= 14.25 && clear;
  if (on === daylightStats.sky) return;
  daylightStats.sky = on;
  state.sky.visible = !on;
  state.scene.background = on ? hdr : null;
  state.scene.backgroundIntensity = on ? 1.6 : state.exposure;
  // Reuse the game's directional sun, not a second sun from the panorama.
  if (on) state.scene.backgroundRotation.set(0, -1.55, 0);
  else state.scene.backgroundRotation.copy(state.rotation);
}
