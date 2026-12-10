// Bay Threads: a clothes shop you walk into, round the corner from Bullseye Arms on the same tower, on Lantern Ave. Stand at
// the mirror and press E: the camera turns to face you and a panel lets you pick a colour for your jacket, shirt,
// trousers and shoes, shown on you as you choose. You pay only for the pieces you change; the outfit is saved.
// The colours are applied to the player model's own garments (separate meshes in player.glb), keeping the fabric's
// folds and shading: the texture's brightness is kept and its colour replaced.
// Like the other walk-in places, the room is built away from the city and uses the S.inside flag.
import { T, std, srgb } from './util.js';
import { S } from './state.js';
import { scene, addBox } from './world.js';
import { person, animate, upgrade, pl } from './people.js';
import { rigTalk, pedModels } from './characters.js';
import { fade, say, toast, money$ } from './hud.js';
import { sfx } from './audio.js';

// the street door, on the tower's east face (x = 55.2), facing Lantern Ave on the Midtown side
export const CLOTHES_DOOR = { x: 55.9, z: -45.9, out: [1, 0] };
const WALL_X = 55.2;
const W = 10, D = 9, H = 3.2, O = new T.Vector3(-1800, 0, 0);
const AT = { door: [0, -3.7], mirror: [-3.2, .6] };
const CLERK = 'Marisol';

// ---------- the clothes ----------
// [name, colour or null for the original, price]
export const PIECES = [
  { key: 'suit', label: 'Jacket', mesh: /suit/i, opts: [['Original black', null, 0], ['Navy', 0x22325a, 120], ['Charcoal', 0x45484e, 120], ['Tan', 0xb08c60, 150], ['Olive', 0x5d6840, 150], ['Burgundy', 0x7a2232, 180], ['Sky blue', 0x77a6d0, 180], ['Cream', 0xeadfc6, 200]] },
  { key: 'shirt', label: 'Shirt', mesh: /shirt/i, opts: [['Original', null, 0], ['White', 0xf4f4f2, 40], ['Black', 0x222225, 40], ['Pale blue', 0xa6c8e8, 50], ['Coral', 0xe2806a, 50], ['Mint', 0xa6dcc0, 50], ['Mustard', 0xd8a93a, 60]] },
  { key: 'pants', label: 'Trousers', mesh: /pants/i, opts: [['Original', null, 0], ['Black', 0x1f1f22, 60], ['Khaki', 0xbaa37a, 60], ['Denim', 0x43608c, 70], ['Grey', 0x7c7d80, 60], ['White', 0xe8e5de, 80]] },
  { key: 'shoes', label: 'Shoes', mesh: /shoes/i, opts: [['Original', null, 0], ['White', 0xf2f2f2, 80], ['Brown', 0x6e4628, 90], ['Red', 0xb8282f, 100]] },
];
const outfit = () => (S.outfit ||= { suit: 0, shirt: 0, pants: 0, shoes: 0 });
// one tint per garment, shared by its material(s) on the player's model
const tints = {}; for (const p of PIECES) tints[p.key] = { uTint: { value: new T.Color(1, 1, 1) }, uOn: { value: 0 } };
let dressedRig = null;
function hookMaterials() {
  const rig = pl.rig; if (!rig || dressedRig === rig) return !!rig;
  dressedRig = rig;
  rig.obj.traverse(o => {
    if (!o.isMesh) return; const p = PIECES.find(q => q.mesh.test(o.name)); if (!p) return;
    const m = o.material.clone(), u = tints[p.key];
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = 'uniform vec3 uTint; uniform float uOn;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        if (uOn > .5) { float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = min(uTint * (.5 + 1.1 * l), vec3(1.)); }`);
    };
    m.customProgramCacheKey = () => 'garment-tint'; o.material = m;
  });
  return true;
}
// show a set of choices on the player (the saved outfit, or a preview)
function wear(sel) {
  for (const p of PIECES) { const [, c] = p.opts[sel[p.key] || 0] || p.opts[0], u = tints[p.key]; u.uOn.value = c === null ? 0 : 1; if (c !== null) u.uTint.value.set(c); }
}

// ---------- textures ----------
const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
};
const FONT = '"DejaVu Sans", Arial, sans-serif';
const signTex = (bg = '#f4efe6', fg = '#1f4e5a') => canvasTex(1024, 180, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `italic bold 92px Georgia, serif`; g.fillText('Bay Threads', w / 2, h / 2 - 12);
  g.font = `600 24px ${FONT}`; g.fillText('MENSWEAR  •  SUNREACH BAY', w / 2, h - 30);
});
const oak = () => canvasTex(256, 256, (g, w) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(34,${34 + (i % 3) * 4}%,${60 + (i * 7) % 9}%)`; g.fillRect(0, i * 32, w, 31); g.fillStyle = 'rgba(80,50,20,.18)'; g.fillRect((i * 97) % w, i * 32, 2, 31); g.fillRect(0, i * 32 + 31, w, 1); }
}, 3, 2.7);

// ---------- the room ----------
let built = false, lamp = null, clerk = null, talkT = 0, visits = 0;
const garmentCols = [0x22325a, 0xeadfc6, 0x7a2232, 0x5d6840, 0xa6c8e8, 0xf4f4f2, 0x45484e, 0xe2806a, 0xb08c60, 0x222225];
function build() {
  built = true; buildFront();
  const g = new T.Group(); g.position.copy(O); scene.add(g);
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (sx, sy, sz, x, y, z, mat, ry) => add(new T.BoxGeometry(sx, sy, sz), mat, x, y, z, ry);
  const solid = (x0, x1, z0, z1, top) => addBox({ x0: O.x + x0, x1: O.x + x1, z0: O.z + z0, z1: O.z + z1, top });
  const col = (c, o = {}) => std(c, { roughness: .7, ...o });
  const lit = (c, k = 2) => std(0xffffff, { emissive: c, emissiveIntensity: k });
  // shell: warm white walls, a teal feature wall with the sign, an oak floor
  const wall = std(0xf1ece3, { roughness: .9, side: T.BackSide }), teal = std(0x1f4e5a, { roughness: .8, side: T.BackSide });
  const room = new T.Mesh(new T.BoxGeometry(W, H, D), [wall, wall, std(0xf6f3ee, { side: T.BackSide }), std(0xffffff, { map: oak(), side: T.BackSide, roughness: .55 }), teal, wall]);
  room.position.y = H / 2; room.receiveShadow = room.castShadow = true; g.add(room); // casting keeps the sun out
  // (the walls reach .25 m into the room, so the camera stops short of them and never sees past)
  const P = .25; for (const [x0, x1, z0, z1] of [[-W / 2 - .5, -W / 2 + P, -D / 2, D / 2], [W / 2 - P, W / 2 + .5, -D / 2, D / 2], [-W / 2, W / 2, -D / 2 - .5, -D / 2 + P], [-W / 2, W / 2, D / 2 - P, D / 2 + .5]]) solid(x0, x1, z0, z1, H + .5);
  const skirt = col(0x2b2622); for (const [sx, sz, x, z] of [[W, .03, 0, -D / 2 + .015], [.03, D, -W / 2 + .015, 0], [.03, D, W / 2 - .015, 0], [W, .03, 0, D / 2 - .015]]) box(sx, .12, sz, x, .06, z, skirt);
  // the door, with daylight under it
  box(1.1, 2.2, .06, AT.door[0], 1.1, -D / 2 + .04, col(0x1f4e5a, { roughness: .45 })); box(.6, 1.2, .02, 0, 1.35, -D / 2 + .08, lit(0xd6e6f2, .7));
  box(1.0, .02, .02, 0, .012, -D / 2 + .08, lit(0xfff0d0, 1.5));
  // the sign on the teal wall, the counter and till below it
  const st = signTex('#1f4e5a', '#f4efe6'); box(3.4, .6, .03, 0, H - .5, D / 2 - .03, std(0xffffff, { map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .35 }));
  box(2.6, .95, .7, 2.6, .475, D / 2 - 1.4, col(0x6b4a33, { roughness: .5 })); box(2.7, .05, .8, 2.6, .975, D / 2 - 1.4, col(0xe9e4da, { roughness: .3 }));
  box(.36, .24, .32, 3.4, 1.12, D / 2 - 1.4, col(0x2b2b2b, { roughness: .4 })); for (let k = 0; k < 3; k++) box(.32, .06, .28, 1.9 + k * .34, 1.03 + k * .0, D / 2 - 1.35, col(garmentCols[k * 3], { roughness: .95 }));
  solid(1.25, 3.95, D / 2 - 1.8, D / 2 - 1.0, 1);
  // two rails of shirts and jackets on hangers down the middle
  const chrome = col(0xc9ccd0, { metalness: .9, roughness: .25 });
  for (const [rx, rz] of [[.6, -1.2], [.6, 1.3]]) {
    box(.04, 1.5, .04, rx - 1.6, .75, rz, chrome); box(.04, 1.5, .04, rx + 1.6, .75, rz, chrome); box(3.3, .03, .03, rx, 1.5, rz, chrome);
    box(.5, .03, .5, rx - 1.6, .015, rz, chrome); box(.5, .03, .5, rx + 1.6, .015, rz, chrome);
    for (let k = 0; k < 14; k++) { const x = rx - 1.45 + k * .22, c = garmentCols[(k * 7 + (rz > 0 ? 3 : 0)) % garmentCols.length];
      box(.05, .78, .5, x, 1.08, rz, col(c, { roughness: .95 })); box(.02, .06, .02, x, 1.48, rz, chrome); }
    solid(rx - 1.8, rx + 1.8, rz - .35, rz + .35, 1.6);
  }
  // the east wall: shelves of folded clothes; the west wall: the long mirror
  for (const y of [.5, 1.1, 1.7, 2.3]) {
    box(.4, .04, 4.6, W / 2 - .2, y, -.2, col(0x6b4a33));
    for (let k = 0; k < 9; k++) for (let s = 0; s < 3; s++) box(.32, .07, .4, W / 2 - .22, y + .055 + s * .075, -2.2 + k * .5, col(garmentCols[(k + s * 3 + Math.round(y * 10)) % garmentCols.length], { roughness: .95 }));
  }
  solid(W / 2 - .5, W / 2, -2.5, 2.1, 2.4);
  box(.06, 2.3, 2.2, -W / 2 + .05, 1.25, .6, col(0xb8934a, { metalness: .7, roughness: .35 }));
  box(.02, 2.1, 2.0, -W / 2 + .09, 1.25, .6, std(0x9aa3a8, { metalness: .9, roughness: .16, envMapIntensity: .3 })).castShadow = false;
  // changing rooms in the back corner, curtains drawn
  for (const z of [2.3, 3.5]) { box(1.2, 2.2, .04, -W / 2 + .6, 1.1, z - .6, col(0xe6e0d6)); box(.04, 2.0, 1.15, -W / 2 + 1.2, 1.15, z, col(0x7a2232, { roughness: 1 })); }
  box(1.2, 2.2, .04, -W / 2 + .6, 1.1, 4.1, col(0xe6e0d6)); solid(-W / 2, -W / 2 + 1.25, 1.65, D / 2, 2.2);
  // mannequins by the door, dressed in this season's colours
  for (const [x, c, pc] of [[-3.6, 0x77a6d0, 0xbaa37a], [3.6, 0x7a2232, 0x1f1f22]]) {
    const m = person(c, pc, 0xe8e4dc, 0xe8e4dc, true); m.g.position.set(O.x + x, .08, O.z - D / 2 + 1.1); scene.add(m.g);
    box(.6, .08, .6, x, .04, -D / 2 + 1.1, col(0x2b2622)); solid(x - .35, x + .35, -D / 2 + .75, -D / 2 + 1.45, 2);
  }
  // lights: panels and a warm point light (on only while you are in)
  for (const [x, z] of [[-2.5, -1.5], [2.5, -1.5], [-2.5, 2], [2.5, 2]]) box(1.1, .04, 1.1, x, H - .02, z, lit(0xfff6e6, 2)).castShadow = false;
  lamp = new T.PointLight(0xfff0dc, 16, 15, 1.5); lamp.position.set(0, H - .5, 0); lamp.visible = false; g.add(lamp);
  // the shop assistant behind the counter
  clerk = person(0x1f4e5a, 0x2a2a2e, 0xc08a62, 0x2a1c14, true); clerk.g.position.set(O.x + 2.6, 0, O.z + D / 2 - .7); clerk.g.rotation.y = Math.PI; scene.add(clerk.g);
  dressClerk();
}
function dressClerk() { const m = pedModels(); if (!clerk.rig && m.length) upgrade(clerk, m.includes('ped-19') ? 'ped-19' : m[0]); }

// the shop front on the tower's glass lobby: a cream panel, the script sign, a big window with two outfits in it
function buildFront() {
  const g = new T.Group(); g.position.set(WALL_X, .18, CLOTHES_DOOR.z + 1.9); g.rotation.y = Math.PI / 2; scene.add(g); // local +z points out, to +x; local x runs to -z
  const m = (geo, mat, x, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const B = (sx, sy, sz, x, y, z, mat) => m(new T.BoxGeometry(sx, sy, sz), mat, x, y, z);
  const panel = std(0xefe8dc, { roughness: .85 }), teal = std(0x1f4e5a, { roughness: .5 }), brass = std(0xb8934a, { metalness: .8, roughness: .3 });
  B(7.2, 3.9, .14, 0, 1.95, .07, panel);
  const st = signTex(); B(5.6, .95, .08, 0, 3.3, .18, std(0xffffff, { map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .3 }));
  B(5.8, .06, .1, 0, 2.78, .18, brass);
  // the shop window: lit from inside, a rail of clothes and two mannequins behind the glass
  const wx = -1.4;
  B(3.4, 2.1, .06, wx, 1.6, .12, std(0x202a2e, { emissive: 0xfff1dc, emissiveIntensity: .18, roughness: .05, metalness: .3 }));
  B(3.6, .1, .14, wx, 2.7, .16, teal); B(3.6, .1, .14, wx, .5, .16, teal); B(.1, 2.3, .14, wx - 1.75, 1.6, .16, teal); B(.1, 2.3, .14, wx + 1.75, 1.6, .16, teal);
  for (const [dx, c] of [[-.8, 0x77a6d0], [.8, 0x7a2232]]) { B(.55, .75, .08, wx + dx, 1.75, .17, std(c, { roughness: .9 })); B(.45, .8, .08, wx + dx, 1.0, .17, std(0x2a2a2e, { roughness: .9 })); B(.22, .24, .08, wx + dx, 2.28, .17, std(0xe8e4dc)); }
  // the door: teal with a brass handle, glass panel, a lamp each side
  B(1.3, 2.4, .16, 1.9, 1.2, .1, teal); B(1.05, 2.2, .06, 1.9, 1.1, .19, std(0x163a43, { roughness: .4 }));
  B(.7, 1.1, .02, 1.9, 1.45, .23, std(0x1a2226, { emissive: 0xfff1dc, emissiveIntensity: .2, roughness: .05 }));
  B(.04, .4, .05, 2.3, 1.1, .25, brass);
  for (const dx of [1.0, 2.8]) m(new T.SphereGeometry(.09, 12, 8), std(0xfff3d6, { emissive: 0xffd28a, emissiveIntensity: 2 }), dx, 2.45, .3);
  B(1.6, .08, .5, 1.9, .04, .4, std(0x8d8a84, { roughness: .9 })); // the step
}

// ---------- the panel: choosing clothes ----------
let ui = null, sel = null, row = 0;
function makeUI() {
  ui = document.createElement('div'); ui.id = 'wardrobe'; ui.hidden = true; ui.setAttribute('role', 'dialog'); ui.setAttribute('aria-label', 'Bay Threads');
  ui.innerHTML = '<h2>Bay Threads</h2><p>Pick a colour for each piece. You only pay for what you change.</p><ul></ul><div class="tot"></div><footer><button type="button" class="buy">Buy</button><button type="button" class="close">Leave</button></footer><small>↑↓ choose · ←→ colour · Enter buy · Esc leave</small>';
  document.body.append(ui);
  ui.querySelector('.buy').addEventListener('click', buy);
  ui.querySelector('.close').addEventListener('click', closeWardrobe);
}
const cost = () => PIECES.reduce((s, p) => s + (sel[p.key] !== outfit()[p.key] ? p.opts[sel[p.key]][2] : 0), 0);
function render() {
  const ul = ui.querySelector('ul'); ul.innerHTML = '';
  PIECES.forEach((p, i) => {
    const li = document.createElement('li'), [name, c, price] = p.opts[sel[p.key]], mine = sel[p.key] === outfit()[p.key];
    li.className = i === row ? 'on' : '';
    const prev = document.createElement('button'), next = document.createElement('button'); prev.type = next.type = 'button'; prev.textContent = '‹'; next.textContent = '›';
    prev.setAttribute('aria-label', 'Previous ' + p.label); next.setAttribute('aria-label', 'Next ' + p.label);
    prev.addEventListener('click', () => { row = i; step(-1); }); next.addEventListener('click', () => { row = i; step(1); });
    const sw = document.createElement('i'); sw.style.background = c === null ? 'linear-gradient(135deg,#888 50%,#ddd 50%)' : '#' + c.toString(16).padStart(6, '0');
    const info = document.createElement('div'); const b = document.createElement('b'); b.textContent = p.label; const s = document.createElement('span'); s.textContent = name + (mine ? ' (wearing)' : price ? '  $' + price : '  free'); info.append(b, s);
    li.append(prev, sw, info, next); ul.append(li);
  });
  const c = cost(); ui.querySelector('.tot').textContent = (c ? 'Total $' + c : 'No changes') + '  •  You have $' + S.money.toLocaleString('en-US');
  const bb = ui.querySelector('.buy'); bb.disabled = !c || S.money < c; bb.textContent = c ? 'Buy for $' + c : 'Buy';
}
function step(d) { const p = PIECES[row], n = p.opts.length; sel[p.key] = (sel[p.key] + d + n) % n; wear(sel); sfx('click'); render(); }
function buy() {
  const c = cost(); if (!c) return; if (S.money < c) { toast('Not enough cash'); return; }
  S.money -= c; money$(); Object.assign(outfit(), sel); sfx('cash'); talkT = 2; say(CLERK, ['Looks sharp on you.', 'Good choice. That colour suits you.', 'Now you look like money.'][Math.random() * 3 | 0], 3); render();
}
function openWardrobe() {
  if (!ui) makeUI(); sel = { ...outfit() }; row = 0;
  S.shopOpen = true; try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  // stand with the mirror behind you, the camera in front
  S.pos.set(O.x + AT.mirror[0], .02, O.z + AT.mirror[1]); S.vel.set(0, 0, 0); S.yaw = Math.PI / 2 - .25; S.face = S.yaw; S.pitch = .12; S.camDist = 2.6;
  ui.hidden = false; render(); ui.querySelector('.buy').focus();
}
function closeWardrobe() { if (!ui || ui.hidden) return; ui.hidden = true; S.shopOpen = false; wear(outfit()); }
export const wardrobeOpen = () => !!ui && !ui.hidden;
// the panel's keys, before the game's own handler sees them
addEventListener('keydown', e => {
  if (!wardrobeOpen()) return;
  const k = e.code; let used = true;
  if (k === 'ArrowUp' || k === 'KeyW') { row = (row + PIECES.length - 1) % PIECES.length; render(); }
  else if (k === 'ArrowDown' || k === 'KeyS') { row = (row + 1) % PIECES.length; render(); }
  else if (k === 'ArrowLeft' || k === 'KeyA') step(-1);
  else if (k === 'ArrowRight' || k === 'KeyD') step(1);
  else if (k === 'Enter') buy();
  else if (k === 'Escape' || k === 'KeyE') closeWardrobe();
  else used = false;
  if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

// ---------- each frame ----------
let busy = 0, promptText = null;
export const clothesPrompt = () => promptText;
const at = k => Math.hypot(S.pos.x - O.x - AT[k][0], S.pos.z - O.z - AT[k][1]);
// Called before the on-foot step each frame. Returns true when it used the E press.
export function clothesTick(dt) {
  if (!built) build();
  // the saved outfit goes on as soon as the player's model has loaded
  if (pl.rig && dressedRig !== pl.rig) { hookMaterials(); if (!wardrobeOpen()) wear(outfit()); }
  promptText = null;
  if (busy > 0) { busy -= dt; return true; }
  if (S.inside === 'clothes') {
    if (S.wanted > 0 || S.dying > 0) { closeWardrobe(); leave(); return true; }
    if (!clerk.rig) dressClerk();
    animate(clerk, 0, false, dt); if (clerk.rig && (talkT -= dt) > 0) rigTalk(clerk.rig, dt, 1);
    if (wardrobeOpen()) { S.face = S.yaw; return false; }
    if (at('door') < 1.3) promptText = 'Press E to leave';
    else if (at('mirror') < 1.6) promptText = 'Press E to try on clothes';
    if (!S.useQ || !promptText) return false;
    if (at('door') < 1.3) leave(); else openWardrobe();
    return true;
  }
  if (S.inside || S.myCar) return false;
  if (Math.hypot(S.pos.x - CLOTHES_DOOR.x, S.pos.z - CLOTHES_DOOR.z) > 1.7) return false;
  promptText = S.wanted > 0 ? 'Bay Threads won’t let you in with the cops on your tail' : 'Press E to go into Bay Threads';
  if (S.useQ && !S.wanted) enter();
  return true;
}
function enter() {
  fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); lamp.visible = true; S.inside = 'clothes'; S.insideName = 'Bay Threads'; S.outside = { x: CLOTHES_DOOR.x + .6, z: CLOTHES_DOOR.z };
  S.pos.set(O.x + AT.door[0], .02, O.z + AT.door[1] + .5); S.vel.set(0, 0, 0); S.face = 0; S.yaw = Math.PI; S.pitch = .2; S.camDist = 3.2;
  talkT = 3; say(CLERK, ['Welcome to Bay Threads. The mirror’s on your right.', 'Back for more? New colours on the rail.', 'Hi! Try anything on, take your time.'][visits++ % 3], 4);
}
function leave() {
  closeWardrobe(); fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); lamp.visible = false; S.inside = null; S.insideName = '';
  const [ox, oz] = CLOTHES_DOOR.out; S.pos.set(CLOTHES_DOOR.x + ox * .8, .2, CLOTHES_DOOR.z + oz * .8); S.vel.set(0, 0, 0); S.face = Math.atan2(ox, oz); S.yaw = Math.atan2(-ox, -oz);
}
