// Neon: vertical blade signs over the shopfronts (HOTEL, BAR, LIQUOR, DINER, PAWN, OPEN 24 HRS...) in glass tube
// colours, with the tube light spilling onto the pavement below in the same colour after dark. By day the tubes
// read as unlit glass on a painted board; a few signs buzz and flicker. One sign per shop wall at most, about a
// third of them; instanced boards, one material per word, additive pools. No real lights.
import { T, std, srgb } from './util.js';
import { scene, shopfronts, nf } from './world.js';

let seed = 52741;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const WORDS = [['HOTEL', '#ff3b6b'], ['BAR', '#3bd1ff'], ['LIQUOR', '#ff5a2a'], ['DINER', '#ff3bd4'], ['PAWN', '#ffd23b'], ['OPEN 24 HRS', '#5aff7a'], ['MOTEL', '#ff3b3b'], ['COCKTAILS', '#c77dff'], ['TATTOO', '#3bffd8'], ['DONUTS', '#ff9f3b']];
function signTex(word, col) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#16181c'; g.fillRect(0, 0, 128, 512); g.strokeStyle = col; g.lineWidth = 5; g.globalAlpha = .9; g.strokeRect(10, 10, 108, 492); g.globalAlpha = 1;
  const letters = word.replace(/ /g, '').split(''), step = Math.min(84, 470 / letters.length);
  g.font = `700 ${Math.floor(step * .86)}px "Arial Rounded MT Bold", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  letters.forEach((ch, i) => {
    const y = 256 - (letters.length - 1) * step / 2 + i * step;
    g.shadowColor = col; g.shadowBlur = 14; g.lineWidth = 5; g.strokeStyle = col; g.strokeText(ch, 64, y);
    g.shadowBlur = 0; g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.strokeText(ch, 64, y);
  });
  return srgb(new T.CanvasTexture(c));
}
function poolTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.55)'); gr.addColorStop(.65, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return srgb(new T.CanvasTexture(c));
}
const signs = [];
let poolMat = null, pools = null, t = 0;
export const neonStats = () => ({ signs: signs.length, at: signs.map(s => s.at) });
export function buildNeon() {
  if (signs.length || !shopfronts.length) return;
  const board = new T.BoxGeometry(.22, 3.6, 1.0), bracket = new T.BoxGeometry(.08, .08, .9), mats = WORDS.map(([w, col]) => std(0xffffff, { map: signTex(w, col), emissiveMap: signTex(w, col), emissive: 0xffffff, emissiveIntensity: .15, roughness: .4 }));
  const bracketMat = std(0x222326, { metalness: .6 }), poolAt = [];
  const pc = new T.Color();
  for (const s of shopfronts) {
    if (fr() > .36 || s.len < 6) continue;
    const k = Math.floor(fr() * WORDS.length), side = fr() < .5 ? -1 : 1, tx = s.nz, tz = -s.nx, u = side * (s.len / 2 - .6);
    const x = s.x + tx * u + s.nx * .75, z = s.z + tz * u + s.nz * .75, y = 6.4, ry = Math.atan2(s.nx, s.nz);
    const m = new T.Mesh(board, mats[k]); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
    for (const dy of [-1.2, 1.2]) { const b = new T.Mesh(bracket, bracketMat); b.position.set(s.x + tx * u + s.nx * .3, y + dy, s.z + tz * u + s.nz * .3); b.rotation.y = ry; scene.add(b); }
    signs.push({ mat: mats[k], flick: fr() < .15, ph: fr() * 10, at: [x, y, z, s.nx, s.nz] });
    pc.set(WORDS[k][1]); poolAt.push([x + s.nx * 1.4, z + s.nz * 1.4, pc.clone()]);
  }
  poolMat = new T.MeshBasicMaterial({ map: poolTex(), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  pools = new T.InstancedMesh(new T.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), poolMat, poolAt.length);
  const o = new T.Object3D(); poolAt.forEach(([x, z, c], i) => { o.position.set(x, .2, z); o.updateMatrix(); pools.setMatrixAt(i, o.matrix); pools.setColorAt(i, c.lerp(new T.Color(1, .85, .7), .25).multiplyScalar(.7)); });
  pools.frustumCulled = false; scene.add(pools);
}
export function neonTick(dt) {
  if (!signs.length) return;
  t += dt;
  const glow = .15 + nf * 2.6;
  for (const s of new Set(signs.map(x => x.mat))) s.emissiveIntensity = glow;
  for (const s of signs) if (s.flick && nf > .2) { const f = Math.sin(t * 23 + s.ph) > .82 || Math.sin(t * 1.7 + s.ph) > .97; if (f) s.mat.emissiveIntensity = .2; }
  poolMat.opacity = Math.max(0, nf - .1) * .32;
}
