// Graphics quality: low, medium or high. Picked from ?q= in the address, the player's saved choice, or the device.
const KEY = 'sunreach-bay-quality';
const LEVELS = ['low', 'medium', 'high'];
const auto = () => matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700 ? 'low' : 'high';
const pickLevel = () => {
  const asked = new URLSearchParams(location.search).get('q'); if (LEVELS.includes(asked)) return asked;
  let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) { }
  return LEVELS.includes(saved) ? saved : auto();
};
// pr: pixel ratio cap, shadow: shadow map size, lamps: street lamps that cast real light at night,
// bloom: glow around bright lights, ao: shading in corners and under objects, aa: edge smoothing
export const PRESETS = {
  low: { pr: 1, shadow: 1024, lamps: 2, bloom: false, ao: false, aa: 'none' },
  medium: { pr: 1.25, shadow: 2048, lamps: 4, bloom: true, ao: false, aa: 'smaa' },
  high: { pr: 1.5, shadow: 4096, lamps: 8, bloom: true, ao: true, aa: 'smaa' },
};
export const Q = { level: pickLevel() };
export const QS = () => PRESETS[Q.level];
const listeners = [];
export const onQuality = f => listeners.push(f);
export function setQuality(level) {
  if (!LEVELS.includes(level)) return;
  Q.level = level; try { localStorage.setItem(KEY, level); } catch (e) { }
  for (const f of listeners) f(QS());
}
export const nextQuality = () => setQuality(LEVELS[(LEVELS.indexOf(Q.level) + 1) % LEVELS.length]);
