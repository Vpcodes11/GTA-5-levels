// Atmosphere: the air between the camera and the city, tuned toward a hazy Southern California look.
// - Clouds drift across the sky shader; cover wanders slowly between broken and scattered, and closes in for rain
//   or fog.
// - A smog band sits on the horizon, warm in the day, orange at dusk, blue-grey at night.
// - Aerial perspective: the fog starts nearer and reaches further, and its colour follows where you look, warmer
//   and brighter toward the sun, cooler away from it. Runs after the weather, so rain and morning fog still win.
import { T } from './util.js';
import { S } from './state.js';
import { scene, camera, skyU, sunDir, nf } from './world.js';
import { W } from './weather.js';

const HZ = [[0, 0x262a3e, .3], [5.5, 0x2a2e44, .3], [6.8, 0xf0b088, .6], [9, 0xdcc6a0, .5], [15.5, 0xdcc29a, .5], [17.6, 0xf2c08a, .6], [19, 0xf0946a, .65], [20.4, 0x30324a, .32], [24, 0x262a3e, .3]]
  .map(k => [k[0], new T.Color(k[1]), k[2]]);
const warm = new T.Color(), cool = new T.Color(0x9fb6d6), tmp = new T.Color(), fwd = new T.Vector3();
let t = 0;
export const atmoStats = () => ({ cover: +skyU.cover.value.toFixed(2), near: Math.round(scene.fog.near), far: Math.round(scene.fog.far), fog: '#' + scene.fog.color.getHexString() });
export function atmosphereTick(dt) {
  t += dt; skyU.time.value = t;
  const h = S.hour ?? 12; let i = 0; while (HZ[i + 1][0] <= h) i++;
  const a = HZ[i], b = HZ[i + 1], f = (h - a[0]) / (b[0] - a[0]);
  skyU.haze.value.copy(a[1]).lerp(b[1], f); skyU.hazeK.value = (a[2] + (b[2] - a[2]) * f) * (1 - Math.max(W.rain, W.fog) * .6);
  const base = .34 + .14 * Math.sin(t / 240) + .06 * Math.sin(t / 77 + 1.3);
  skyU.cover.value += (Math.max(base, W.rain * .97, W.fog * .75) - skyU.cover.value) * Math.min(1, dt * .5);
  // aerial perspective (the weather has already set this frame's fog; scale from there)
  const clear = 1 - Math.max(W.rain, W.fog);
  scene.fog.near *= 1 - .2 * clear; scene.fog.far *= 1 + .55 * clear;      // clear air: haze from ~110 m, the hills still read at 900
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const sx = sunDir.x, sz = sunDir.z, sl = Math.hypot(sx, sz) || 1, toward = fwd.x * sx / sl + fwd.z * sz / sl, day = Math.max(0, Math.min(1, sunDir.y * 5)) * (1 - nf) * clear;
  tmp.copy(scene.fog.color).lerp(skyU.haze.value, .18 * clear);
  warm.copy(skyU.sunc.value).multiplyScalar(1.05);
  if (toward > 0) tmp.lerp(warm, toward * toward * .3 * day); else tmp.lerp(cool, -toward * .12 * day);
  scene.fog.color.copy(tmp);
}
