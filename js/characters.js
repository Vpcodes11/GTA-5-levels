// Real 3D characters. Drop rigged models (.glb or .fbx, e.g. from Mixamo) into assets/characters and
// animations into assets/animations; any slot without a file keeps the built-in box character.
import { T, R, clamp } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { S } from './state.js';

const CHAR_SLOTS = ['player', 'cop', 'cop-2', 'swat', 'gang', 'gang-2', 'ped-1', 'ped-2', 'ped-3', 'ped-4', 'ped-5', 'ped-6',
  'ped-7', 'ped-8', 'ped-9', 'ped-10', 'ped-11', 'ped-12', 'ped-13', 'ped-14', 'ped-15', 'ped-16', 'ped-17', 'ped-18',
  'ped-19', 'ped-20', 'ped-21', 'ped-22', 'ped-23', 'ped-24', 'ped-25', 'ped-26', 'cop-3'];
// look variants: a cop or gang member wears one of these at random; at 4+ stars cops arrive as SWAT
const VARIANTS = { cop: ['cop', 'cop', 'cop-2', 'cop-3'], gang: ['gang', 'gang-2'] };
function variant(slot) {
  if (slot?.[0] === '=') return slot.slice(1); // '=cop': exactly this model (story characters keep one look)
  if (slot === 'cop' && S.wanted >= 4 && models.swat) return 'swat';
  const v = VARIANTS[slot]?.filter(s => models[s]); return v?.length ? v[Math.floor(Math.random() * v.length)] : slot;
}
const ANIMS = ['idle', 'walk', 'run', 'jump', 'punch', 'fall'];
const MATCH = { idle: /idle/i, walk: /walk/i, run: /run|jog|sprint/i, jump: /jump/i, punch: /punch|jab|hook/i, fall: /fall|death|dying/i };
export const models = {}; // slot -> template
const shared = {};        // animation name -> clip
// models stored as hosted assets (the page host serves .glb only that way); local files are the fallback
const HOSTED = { player: '/_blob/71cd23eed201e88ec96a0a49453996e7' };

// the FBX loader is only fetched if an .fbx file is actually present
let fbx = null;
const fbxLoader = () => fbx || (fbx = import('three/addons/loaders/FBXLoader.js').then(m => new m.FBXLoader()).catch(() => null));
const exists = url => fetch(url, { method: 'HEAD' }).then(r => r.ok, () => false);
async function tryLoad(url, kind) {
  const glb = kind ? kind === 'glb' : url.endsWith('.glb');
  if (!glb && !(await exists(url))) return null;
  const L = glb ? new GLTFLoader() : await fbxLoader();
  if (!L) return null;
  return new Promise(res => L.load(url, d => res(glb ? { scene: d.scene, clips: d.animations } : { scene: d, clips: d.animations }), undefined, () => res(null)));
}
const loadAny = base => tryLoad(base + '.glb').then(r => r || tryLoad(base + '.fbx'));
// keep animations in place: remove sideways drift from the hips track
function inPlace(clip) {
  for (const tr of clip.tracks) if (/hips\.position$/i.test(tr.name)) { const v = tr.values; for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } }
  return clip;
}
// (FBX conversions give each clothing piece its own child copies of shared bones, e.g. Hips > Hips_1; they follow
// the original, so code always turns the original bones: the anchored names in BONES below skip the copies)
// scale to 1.8 m, stand on the ground, face +z like the rest of the game
function prep(d) {
  const s = d.scene; s.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(s), h = box.max.y - box.min.y || 1, k = 1.8 / h;
  let left = null, right = null;
  s.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      // converted models often arrive half-metallic, which renders near-black without reflections: make it cloth and skin
      for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial) { m.metalness = 0; m.roughness = Math.max(m.roughness, .78); if (m.transparent) { m.alphaTest = .35; m.depthWrite = true; } m.needsUpdate = true; }
    }
    if (o.isBone && !left && /left(up)?arm$|leftshoulder$/i.test(o.name)) left = o;
    if (o.isBone && !right && /right(up)?arm$|rightshoulder$/i.test(o.name)) right = o;
  });
  const wrapG = new T.Group(), inner = new T.Group(); inner.add(s); wrapG.add(inner);
  s.scale.multiplyScalar(k); s.position.y -= box.min.y * k; s.position.x -= (box.min.x + box.max.x) / 2 * k; s.position.z -= (box.min.z + box.max.z) / 2 * k;
  if (left && right) { const lp = new T.Vector3().setFromMatrixPosition(left.matrixWorld), rp = new T.Vector3().setFromMatrixPosition(right.matrixWorld); if (lp.x < rp.x) inner.rotation.y = Math.PI; }
  wrapG.userData.clips = (d.clips || []).map(inPlace);
  return wrapG;
}
export async function loadCharacters() {
  const found = [];
  await Promise.all(ANIMS.map(async n => { const d = await loadAny('assets/animations/' + n); if (d && d.clips && d.clips[0]) { shared[n] = inPlace(d.clips[0]); found.push('anim:' + n); } }));
  await Promise.all(CHAR_SLOTS.map(async s => { const d = (HOSTED[s] && await tryLoad(HOSTED[s], 'glb')) || await loadAny('assets/characters/' + s); if (d) { models[s] = prep(d); found.push(s); } }));
  return found;
}
export const pedModels = () => CHAR_SLOTS.filter(s => s.startsWith('ped') && models[s]);

// ---------- one animated instance ----------
// no idle animation supplied: hold the first frame of the jump (Mixamo jumps start standing), else a walk frame
function holdClip(clip, t) {
  const tracks = clip.tracks.map(tr => {
    const n = tr.getValueSize(), i = Math.max(0, tr.times.findIndex(x => x >= t)), v = Array.from(tr.values.slice(i * n, i * n + n));
    return new tr.constructor(tr.name, [0, 1], v.concat(v));
  });
  return new T.AnimationClip('idle', 1, tracks);
}
const idleCache = new WeakMap();
// jump clips include a crouch before takeoff; find the top of the jump from the hips height so the game can start
// at takeoff, then flatten the rise (the game already lifts the body)
function jumpPrep(c) {
  if (c._apex !== undefined) return c;
  const tr = c.tracks.find(t => /hips\.position$/i.test(t.name)); c._apex = c.duration * .5;
  if (tr) { const v = tr.values, base = v[1]; let hi = -1e9; for (let i = 0; i < tr.times.length; i++) if (v[i * 3 + 1] > hi) { hi = v[i * 3 + 1]; c._apex = tr.times[i]; } for (let i = 1; i < v.length; i += 3) v[i] = Math.min(v[i], base); }
  return c;
}
const BONES = {
  hips: /hips$/i, spine: /spine$/i, spine1: /spine1$/i, spine2: /spine2$/i, neck: /neck$/i, head: /head$/i,
  lSh: /leftshoulder$/i, rSh: /rightshoulder$/i, lArm: /leftarm$/i, lFore: /leftforearm$/i, arm: /rightarm$/i, fore: /rightforearm$/i, hand: /righthand$/i,
  lUp: /leftupleg$/i, lLeg: /leftleg$/i, rUp: /rightupleg$/i, rLeg: /rightleg$/i,
};
const v1 = new T.Vector3(), v2 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion();
export function makeRig(slot) {
  slot = variant(slot);
  const tpl = models[slot]; if (!tpl) return null;
  const obj = cloneSkinned(tpl), mixer = new T.AnimationMixer(obj), acts = {}, bones = {};
  for (const n of ANIMS) {
    let c = shared[n] || tpl.userData.clips.find(c => MATCH[n].test(c.name));
    if (!c && n === 'idle') {
      if (!idleCache.has(tpl)) { const src = shared.jump || tpl.userData.clips.find(c => MATCH.jump.test(c.name)), w = shared.walk || tpl.userData.clips.find(c => MATCH.walk.test(c.name)); idleCache.set(tpl, src ? holdClip(src, 0) : w ? holdClip(w, w.duration * .25) : null); }
      c = idleCache.get(tpl); }
    if (c && n === 'jump') jumpPrep(c);
    if (c) { const a = mixer.clipAction(c); if (n === 'jump' || n === 'punch' || n === 'fall') a.setLoop(T.LoopRepeat); a.play(); a.setEffectiveWeight(0); a.time = R(0, c.duration); acts[n] = a; }
  }
  obj.traverse(o => { if (o.isBone) for (const k in BONES) if (!bones[k] && BONES[k].test(o.name)) bones[k] = o; });
  const fingers = [];
  bones.hand?.traverse(bone => {
    const joint = /righthand(index|middle|ring|pinky)([123])$/i.exec(bone.name);
    if (bone.isBone && joint) fingers.push([bone, joint[1].toLowerCase() === 'index' ? .22 : Number(joint[2]) === 1 ? .45 : .62]);
  });
  const synth = !!(acts.idle && acts.idle.getClip() === idleCache.get(tpl));
  return { slot, obj, mixer, acts, bones, fingers, synth, saved: new Map(), t: R(0, 9), air: false, punch: 0, down: null,
    look: { y: 0, p: 0, ty: 0, tp: 0, next: R(1, 4) }, w: { idle: 1, walk: 0, run: 0, jump: 0, punch: 0, fall: 0 } };
}
// Bones turned in code must be put back before the next frame: the mixer only rewrites a bone when its animated
// value changes, so on a held pose the turns would pile up frame after frame.
let cur = null;
function keep(b) { if (!cur.has(b)) cur.set(b, b.quaternion.clone()); else if (!cur.get(b).on) cur.get(b).copy(b.quaternion); cur.get(b).on = true; }
function restore(r) { for (const [b, q] of r.saved) if (q.on) { b.quaternion.copy(q); q.on = false; } cur = r.saved; }
// turn a bone so the line to its child points along dir (world space), blended by k
function aimBone(bone, child, dir, k) {
  if (!bone || !child || !bone.parent) return;
  keep(bone);
  v1.setFromMatrixPosition(bone.matrixWorld); v2.setFromMatrixPosition(child.matrixWorld).sub(v1).normalize();
  q1.setFromUnitVectors(v2, dir); bone.getWorldQuaternion(q2); q1.multiply(q2);
  bone.parent.getWorldQuaternion(q3); q3.invert().multiply(q1);
  bone.quaternion.slerp(q3, k); bone.updateMatrixWorld(true);
}
const dirV = new T.Vector3();
export function rigUpdate(r, dt, hs, air, aim, punch, yaw, armed) {
  restore(r);
  const a = r.acts, tgt = { idle: 0, walk: 0, run: 0, jump: 0, punch: 0, fall: 0 };
  if (r.down) { r.down = null; for (const n in r.w) r.w[n] = n === 'idle' ? 1 : 0; if (a.fall) a.fall.setLoop(T.LoopRepeat); }
  if (air && a.jump) tgt.jump = 1;
  else if (punch > 0 && a.punch) tgt.punch = 1;
  else {
    const wi = clamp(1 - hs / 1.2, 0, 1), wr = a.run ? clamp((hs - 4) / 3, 0, 1) : 0;
    tgt.idle = a.idle ? wi : 0; tgt.run = wr; tgt.walk = a.walk ? clamp(1 - wi - wr, 0, 1) : 0;
    if (!a.walk && a.run) tgt.run = clamp(1 - wi, 0, 1);
  }
  if (a.jump) { const j = a.jump, ap = j.getClip()._apex;
    if (air && !r.air) { j.time = Math.max(0, ap - .3); j.timeScale = 1; }
    if (air && j.time > ap + .2) j.time = ap + .2; }
  if (a.punch && punch > 0 && r.punch <= 0) { const d = a.punch.getClip().duration; a.punch.time = d * .15; a.punch.timeScale = d * .55 / .35; }
  r.air = air; r.punch = punch;
  let sum = 0;
  for (const n in tgt) { r.w[n] = (r.w[n] || 0) + (tgt[n] - (r.w[n] || 0)) * Math.min(1, dt * (n === 'punch' || n === 'jump' ? 22 : 10)); if (a[n]) sum += r.w[n]; }
  // weights always add up to 1, so the bind pose (arms out) never shows through mid-blend
  for (const n in tgt) if (a[n]) a[n].setEffectiveWeight(sum > 1e-3 ? r.w[n] / sum : n === 'idle' ? 1 : 0);
  if (a.walk) a.walk.timeScale = Math.max(.6, hs / 1.7);
  if (a.run) a.run.timeScale = Math.max(.7, hs / 6.5);
  r.mixer.update(dt); r.t += dt;
  const wi = sum > 1e-3 ? r.w.idle / sum : 1;
  if (wi > .02 && !aim) idleLayer(r, dt, wi);
  if (aim || (punch > 0 && !a.punch)) {
    r.obj.updateMatrixWorld(true);
    dirV.set(Math.sin(yaw), aim ? 0 : -.1, Math.cos(yaw)).normalize();
    const k = aim ? 1 : Math.sin(Math.min(1, punch / .35) * Math.PI);
    aimBone(r.bones.arm, r.bones.fore, dirV, k); aimBone(r.bones.fore, r.bones.hand, dirV, k);
    if (aim && armed) {
      axes(r);
      for (const [bone, curl] of r.fingers) rotW(bone, AX.x, curl);
    }
  }
}

// Talking, layered over the idle: nods and head tilts on the stressed words, a slight lean in, and the hands
// coming up to gesture. w fades it in and out. Call it right after rigUpdate for the same rig.
export function rigTalk(r, dt, w = 1) {
  if (!r || w <= 0) return;
  const B = r.bones; axes(r); r.talkT = (r.talkT || R(0, 9)) + dt; const t = r.talkT;
  const beat = Math.max(0, Math.sin(t * 7.1) * Math.sin(t * 2.7 + 1.3)), sway = Math.sin(t * .8);
  rotW(B.head, AX.x, (.07 * beat + .03 * Math.sin(t * 1.9)) * w); rotW(B.head, AX.z, .05 * sway * w); rotW(B.neck, AX.y, .08 * Math.sin(t * .55) * w);
  rotW(B.spine2, AX.x, .035 * w);
  // the right hand does most of the talking; the left joins in now and then
  const g = (.55 + .45 * Math.sin(t * 1.1)) * w, g2 = Math.max(0, Math.sin(t * .7 + 2)) * w, e = beat * w;
  rotW(B.arm, AX.x, -(.22 * g + .1 * e)); rotW(B.arm, AX.z, -.1 * g); rotW(B.fore, AX.x, -(.75 * g + .25 * e)); rotW(B.hand, AX.x, -.25 * e);
  rotW(B.lArm, AX.x, -(.18 * g2)); rotW(B.lArm, AX.z, .08 * g2); rotW(B.lFore, AX.x, -(.6 * g2 + .15 * e * g2));
}

// ---------- procedural motion layered on top of the clips ----------
const qo = new T.Quaternion(), qp = new T.Quaternion(), AX = { x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3() };
// the character's own axes in world space: x = its left, y = up, z = forward
function axes(r) { r.obj.updateWorldMatrix(true, false); r.obj.getWorldQuaternion(qo); AX.x.set(1, 0, 0).applyQuaternion(qo); AX.y.set(0, 1, 0).applyQuaternion(qo); AX.z.set(0, 0, 1).applyQuaternion(qo); }
// turn a bone by ang around a world-space axis, whatever its own local axes are
function rotW(b, ax, ang) {
  if (!b || !b.parent || !ang) return;
  keep(b);
  b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(qp);
  q1.setFromAxisAngle(ax, ang); q2.copy(qp).invert().multiply(q1).multiply(qp); b.quaternion.premultiply(q2);
}
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// standing still: breathing, slow weight shifts from foot to foot, and glancing around
function idleLayer(r, dt, w) {
  const B = r.bones, L = r.look; axes(r);
  L.next -= dt;
  if (L.next < 0) { const away = Math.random() < .6; L.ty = away ? R(-.75, .75) : 0; L.tp = away ? R(-.12, .18) : 0; L.next = R(1.8, 5); }
  const k = 1 - Math.exp(-3.2 * dt); L.y += (L.ty - L.y) * k; L.p += (L.tp - L.p) * k;
  if (r.synth) {
    const br = Math.sin(r.t * Math.PI * 2 / 4.2), sw = Math.sin(r.t * Math.PI * 2 / 7.5), sh = Math.tanh(2.2 * sw) / Math.tanh(2.2);
    const roll = .045 * sh * w;
    rotW(B.hips, AX.z, roll); rotW(B.lUp, AX.z, -roll); rotW(B.rUp, AX.z, -roll); rotW(B.spine, AX.z, -roll * .75);
    // the leg carrying less weight relaxes at the knee
    const relaxL = Math.max(0, sh) * w, relaxR = Math.max(0, -sh) * w;
    rotW(B.lUp, AX.x, -.07 * relaxL); rotW(B.lLeg, AX.x, .14 * relaxL); rotW(B.rUp, AX.x, -.07 * relaxR); rotW(B.rLeg, AX.x, .14 * relaxR);
    rotW(B.spine2, AX.x, -.025 * br * w); rotW(B.neck, AX.x, .018 * br * w);
    rotW(B.lSh, AX.z, .02 * br * w); rotW(B.rSh, AX.z, -.02 * br * w);
    rotW(B.lArm, AX.z, -.03 * sh * w); rotW(B.arm, AX.z, -.03 * sh * w);
  }
  rotW(B.neck, AX.y, L.y * .4 * w); rotW(B.head, AX.y, L.y * .6 * w); rotW(B.head, AX.x, L.p * w);
}
// knocked down or killed: plays a fall/death animation when one is supplied, otherwise the body goes limp
// (arms flung out, knees buckling, head lolling) while the game tips it over. Returns true if a clip did the fall.
export function rigDown(r, dt) {
  restore(r); const a = r.acts;
  if (!r.down) {
    const side = Math.random() < .5 ? -1 : 1;
    r.down = { t: 0, side, arms: [R(.9, 1.5), R(.9, 1.5)], back: [R(.1, .5), R(.1, .5)], elb: [R(-.5, .5), R(-.5, .5)], knee: R(.3, 1), kneeSide: Math.random() < .5 ? 0 : 1, spread: R(.1, .25) };
    for (const n in r.w) r.w[n] = 0;
    for (const n in a) a[n].setEffectiveWeight(0);
    if (a.fall) { a.fall.reset(); a.fall.setLoop(T.LoopOnce, 1); a.fall.clampWhenFinished = true; a.fall.timeScale = 1; a.fall.setEffectiveWeight(1); a.fall.play(); }
    else if (a.idle) a.idle.setEffectiveWeight(1);
  }
  const d = r.down; d.t += dt; r.mixer.update(dt);
  if (a.fall) return true;
  const B = r.bones, f = ease(d.t / .45), buckle = Math.sin(Math.min(1, d.t / .55) * Math.PI) * .7; axes(r);
  rotW(B.spine1, AX.y, d.side * .18 * f); rotW(B.spine, AX.x, .12 * buckle);
  rotW(B.lArm, AX.z, d.arms[0] * f); rotW(B.lArm, AX.x, d.back[0] * f); rotW(B.lFore, AX.y, d.elb[0] * f);
  rotW(B.arm, AX.z, -d.arms[1] * f); rotW(B.arm, AX.x, d.back[1] * f); rotW(B.fore, AX.y, d.elb[1] * f);
  rotW(B.lUp, AX.z, d.spread * f); rotW(B.rUp, AX.z, -d.spread * f);
  const up = [B.lUp, B.rUp], lo = [B.lLeg, B.rLeg];
  for (let i = 0; i < 2; i++) { const kb = (i === d.kneeSide ? d.knee : d.knee * .25) * f + buckle * (i === d.kneeSide ? 1 : .6); rotW(up[i], AX.x, -kb * .5); rotW(lo[i], AX.x, kb); }
  rotW(B.neck, AX.y, d.side * .35 * f); rotW(B.head, AX.y, d.side * .45 * f); rotW(B.head, AX.z, d.side * .2 * f);
  return false;
}
