// Bullseye Arms: a gun shop you walk into. Its front is set into the glass lobby of a Downtown tower on Sunreach Ave;
// walk to the door and press E. Inside: a glass counter with pistols under it, the clerk behind
// it, a pegboard of guns on the back wall, ammo and armor on the side wall, and a window onto the firing range, where
// someone is always shooting. E at the counter opens the shop (the list in missions.js); E at the door takes you out.
// Like the safehouse and the walk-in shops, the room is built away from the city and uses the S.inside flag.
import { T, std, srgb } from './util.js';
import { S } from './state.js';
import { scene, addBox } from './world.js';
import { person, animate, upgrade } from './people.js';
import { rigTalk, pedModels } from './characters.js';
import { makeHandheld } from './handheldModels.js';
import { fade, say } from './hud.js';
import { sfx } from './audio.js';
import { openShop } from './missions.js';

// the street door, on the tower's south face (z = -31.9); out is the way you face when you step outside
export const GUN_DOOR = { x: 44, z: -31.2, out: [0, 1] };
const WALL_Z = -31.9;
const W = 9, D = 9, H = 3.2, O = new T.Vector3(-1760, 0, 0);
// points inside (room coordinates: the door wall is at z = -D/2, the gun wall behind the counter at +D/2)
const AT = { door: [0, -3.7], counter: [0, .1] };
const CLERK = 'Walt';
const GREET = [
  'Welcome to Bullseye. Look all you like, buy what you need.',
  'Back again. Range is busy today, you can hear it.',
  'What’ll it be? Pistols under the glass, the rest on the wall.',
  'Keep it pointed at the floor in here, friend.',
];
const BYE = ['Stay safe out there.', 'Come back when you run dry.', 'Don’t tell them where you got it.'];

const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
};
const FONT = '"DejaVu Sans", Arial, sans-serif';
// the target logo: red and white rings
function target(g, x, y, r) { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f4f1ea' : '#c8102e'; g.beginPath(); g.arc(x, y, r * (1 - i * .24), 0, 7); g.fill(); } }
const signTex = () => canvasTex(1024, 160, (g, w, h) => {
  g.fillStyle = '#16181b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8102e'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  target(g, 92, h / 2, 52);
  g.fillStyle = '#f4f1ea'; g.font = `bold 84px ${FONT}`; g.textBaseline = 'middle'; g.fillText('BULLSEYE ARMS', 170, h / 2 + 4);
});
const bandTex = () => canvasTex(512, 64, (g, w, h) => {
  g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `bold 30px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText('GUNS  •  AMMO  •  ARMOR', w / 2, h / 2 + 2);
});
const openTex = () => canvasTex(256, 96, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3aa0ff'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = '#ff3b4e'; g.font = `bold 56px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('OPEN', w / 2, h / 2 + 3);
});
const pegboard = () => canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#7a5f45'; g.fillRect(0, 0, w, w); g.fillStyle = '#3e2f22';
  for (let y = 8; y < w; y += 16) for (let x = 8; x < w; x += 16) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
}, 4, 1.4);
const concrete = () => canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#5d5f62'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .06})`; g.fillRect(Math.random() * w, Math.random() * w, 3, 3); }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, w);
}, 4, 4);
// the range seen through the window: lanes running away, paper targets, bright lights at the far end
const rangeTex = () => canvasTex(512, 256, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#2b2e33'); grd.addColorStop(.55, '#4a4d52'); grd.addColorStop(1, '#2a2b2d'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e9e2c8'; g.fillRect(0, 96, w, 26); // the lit back wall
  for (let i = 0; i <= 6; i++) { const x = i * w / 6; g.strokeStyle = '#1c1d1f'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, h); g.lineTo(w / 2 + (x - w / 2) * .35, 122); g.stroke(); }
  for (let i = 0; i < 6; i++) { const x = w / 2 + ((i + .5) * w / 6 - w / 2) * .35; g.fillStyle = '#f4f1ea'; g.fillRect(x - 9, 98, 18, 22); g.fillStyle = '#111'; g.beginPath(); g.arc(x, 106, 4, 0, 7); g.fill(); g.fillRect(x - 6, 110, 12, 9); }
  for (let i = 0; i < 6; i++) { g.fillStyle = '#fff8e0'; g.fillRect(20 + i * 84, 8, 50, 6); }
  for (const x of [w * .22, w * .7]) { g.fillStyle = '#121212'; g.fillRect(x, 150, 26, 80); g.fillStyle = '#c96'; g.fillRect(x + 6, 136, 14, 16); } // two shooters in their booths
});

let built = false, lamp = null, clerk = null, talkT = 0, shotT = 3, visits = 0;
function build() {
  built = true; buildFront();
  const g = new T.Group(); g.position.copy(O); scene.add(g);
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (sx, sy, sz, x, y, z, mat, ry) => add(new T.BoxGeometry(sx, sy, sz), mat, x, y, z, ry);
  const solid = (x0, x1, z0, z1, top) => addBox({ x0: O.x + x0, x1: O.x + x1, z0: O.z + z0, z1: O.z + z1, top });
  const col = (c, o = {}) => std(c, { roughness: .7, ...o });
  const lit = (c, k = 2) => std(0xffffff, { emissive: c, emissiveIntensity: k });
  // shell: grey walls, a pegboard wall behind the counter, a concrete floor
  const wall = std(0xb9bcbf, { roughness: .9, side: T.BackSide });
  const room = new T.Mesh(new T.BoxGeometry(W, H, D), [wall, wall, std(0x9a9da0, { side: T.BackSide }), std(0xffffff, { map: concrete(), side: T.BackSide, roughness: .8 }), std(0xffffff, { map: pegboard(), side: T.BackSide, roughness: .9 }), wall]);
  room.position.y = H / 2; room.receiveShadow = room.castShadow = true; g.add(room); // casting keeps the sun out
  // (the walls reach .25 m into the room, so the camera stops short of them and never sees past)
  const P = .25; for (const [x0, x1, z0, z1] of [[-W / 2 - .5, -W / 2 + P, -D / 2, D / 2], [W / 2 - P, W / 2 + .5, -D / 2, D / 2], [-W / 2, W / 2, -D / 2 - .5, -D / 2 + P], [-W / 2, W / 2, D / 2 - P, D / 2 + .5]]) solid(x0, x1, z0, z1, H + .5);
  // a red stripe round the walls at waist height, dark skirting
  const red = col(0xa3162a, { roughness: .5 }), dark = col(0x1e2023);
  for (const [sx, sz, x, z] of [[W, .03, 0, -D / 2 + .015], [.03, D, -W / 2 + .015, 0], [.03, D, W / 2 - .015, 0]]) { box(sx, .14, sz, x, 1.05, z, red); box(sx, .12, sz, x, .06, z, dark); }
  // the door you came in by, a rubber mat, and the rule sign over it
  box(1.1, 2.2, .06, AT.door[0], 1.1, -D / 2 + .04, col(0x2a2d31, { metalness: .4, roughness: .45 })); box(.5, .3, .02, 0, 1.6, -D / 2 + .08, lit(0xbcd4e8, .6));
  box(1.0, .02, .02, 0, .012, -D / 2 + .08, lit(0xfff0d0, 1.5));
  box(1.6, .012, 1.0, 0, .006, -D / 2 + .7, col(0x141414, { roughness: 1 }));
  const rule = canvasTex(512, 96, (c, w, h) => { c.fillStyle = '#f2c14e'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = `bold 28px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NO LOADED WEAPONS PAST THIS DOOR', w / 2, h / 2); });
  add(new T.PlaneGeometry(1.8, .34), std(0xffffff, { map: rule, roughness: .6 }), 0, 2.55, -D / 2 + .03).castShadow = false;

  // the counter: a dark base and a glass case on top, pistols lying under the glass, the till at one end
  const cz = 1.0;
  box(6.0, .85, .8, 0, .425, cz, col(0x2a2c30, { roughness: .5 }));
  box(6.0, .3, .8, 0, 1.0, cz, new T.MeshPhysicalMaterial({ color: 0xdfeef0, transparent: true, opacity: .18, roughness: .05, metalness: 0, depthWrite: false })).castShadow = false;
  box(6.02, .03, .82, 0, 1.165, cz, col(0x9aa0a6, { metalness: .8, roughness: .3 }));
  box(5.9, .02, .74, 0, .86, cz, col(0x5a1520, { roughness: 1 })); // red felt under the guns
  for (let i = 0; i < 7; i++) { // lying on their sides, angled a little this way and that
    const p = makeHandheld(i % 3 === 2, i % 3 === 1 ? 'revolver' : undefined), h = new T.Group(); h.add(p); p.rotation.z = Math.PI / 2; p.scale.setScalar(1.5);
    h.position.set(-2.4 + i * .8, .9, cz); h.rotation.y = Math.PI / 2 + (i % 2 ? .35 : -.25); g.add(h); }
  box(.42, .28, .38, 2.4, 1.32, cz + .05, col(0x2b2b2b, { roughness: .4 })); box(.36, .14, .02, 2.4, 1.38, cz - .145, lit(0x58d68d, .9));
  solid(-3.1, 3.1, cz - .45, cz + .45, 1.2);
  // the gun wall behind the counter: pistols, revolvers and SMGs on hooks, a price strip under each row
  const gz = D / 2 - .06;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) {
    const kind = r === 0 ? 'smg' : r === 1 ? (i % 2 ? 'revolver' : 'pistol') : 'pistol';
    const p = makeHandheld(kind === 'smg', kind === 'revolver' ? 'revolver' : undefined);
    p.scale.setScalar(kind === 'smg' ? 1.6 : 1.8); p.position.set(-3.4 + i * .85, 2.45 - r * .55, gz - .05); p.rotation.set(0, -Math.PI / 2, 0); g.add(p);
  }
  for (let r = 0; r < 3; r++) box(7.6, .06, .03, 0, 2.2 - r * .55, gz - .02, lit(0xf4f1ea, .25));
  box(3.2, .55, .03, 0, H - .32, gz - .02, std(0xffffff, { map: signTex(), emissive: 0xffffff, emissiveMap: signTex(), emissiveIntensity: .5 }));
  // the side wall (west): ammo boxes on steel shelves, armor vests on a rail
  for (const y of [.3, .8, 1.3, 1.8]) {
    box(.45, .03, 3.4, -W / 2 + .25, y, -1.5, col(0x8f969c, { metalness: .6, roughness: .4 }));
    for (let k = 0; k < 10; k++) box(.18, .14, .26, -W / 2 + .22, y + .085, -3.0 + k * .33, col([0x2b5d8a, 0xb8862a, 0x3c7a3c, 0x8a2b2b][(k + y * 10 | 0) % 4], { roughness: .6 }));
  }
  solid(-W / 2, -W / 2 + .5, -3.3, .3, 2);
  box(.04, .04, 2.6, -W / 2 + .25, 2.3, 2.6, col(0x8f969c, { metalness: .7 }));
  for (let k = 0; k < 4; k++) { box(.22, .62, .5, -W / 2 + .3, 1.95, 1.6 + k * .62, col(k % 2 ? 0x2f3a2e : 0x1d1f22, { roughness: .85 })); box(.04, .14, .04, -W / 2 + .27, 2.33, 1.6 + k * .62, col(0x55595e)); }
  solid(-W / 2, -W / 2 + .5, 1.2, 4.0, 2.4);
  // the east wall: the window onto the range, a gun-safety poster, a bench
  const rw = add(new T.PlaneGeometry(3.6, 1.4), new T.MeshBasicMaterial({ map: rangeTex(), toneMapped: false, color: 0xcfcfcf }), W / 2 - .03, 1.65, -1.2, -Math.PI / 2); rw.castShadow = false;
  const fr = col(0x1e2023, { metalness: .5, roughness: .4 }); box(.1, .1, 3.8, W / 2 - .05, 2.4, -1.2, fr); box(.1, .1, 3.8, W / 2 - .05, .9, -1.2, fr); box(.1, 1.6, .1, W / 2 - .05, 1.65, -3.1, fr); box(.1, 1.6, .1, W / 2 - .05, 1.65, .7, fr);
  const rangeSign = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff3b4e'; c.font = `bold 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('RANGE', w / 2, h / 2 + 2); });
  add(new T.PlaneGeometry(.9, .22), std(0xffffff, { map: rangeSign, emissive: 0xffffff, emissiveMap: rangeSign, emissiveIntensity: 1 }), W / 2 - .03, 2.7, -1.2, -Math.PI / 2).castShadow = false;
  const poster = canvasTex(256, 360, (c, w, h) => {
    c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h); target(c, w / 2, 110, 80); c.fillStyle = '#111'; c.font = `bold 26px ${FONT}`; c.textAlign = 'center';
    ['TREAT EVERY GUN', 'AS IF IT IS', 'LOADED'].forEach((l, i) => c.fillText(l, w / 2, 236 + i * 34));
  });
  add(new T.PlaneGeometry(.7, 1.0), std(0xffffff, { map: poster, roughness: .7 }), W / 2 - .03, 1.7, 2.4, -Math.PI / 2).castShadow = false;
  box(.45, .45, 1.6, W / 2 - .4, .225, -1.2, col(0x3a2c22)); solid(W / 2 - .65, W / 2, -2.0, -.4, .45);
  // a camera in the corner
  add(new T.SphereGeometry(.12, 12, 8), col(0x111111, { roughness: .2 }), W / 2 - .25, H - .2, -D / 2 + .25).castShadow = false;
  // lights: two long tubes and a point light (on only while you are in)
  for (const x of [-1.8, 1.8]) box(.18, .05, 5.5, x, H - .03, 0, lit(0xf2f6ff, 2.2)).castShadow = false;
  lamp = new T.PointLight(0xf4f0e6, 16, 14, 1.5); lamp.position.set(0, H - .5, 0); lamp.visible = false; g.add(lamp);
  // the clerk behind the counter
  clerk = person(0x3b3f45, 0x2a2a2e, 0xc08a62, 0x3b2a1e, true); clerk.g.position.set(O.x + .4, 0, O.z + cz + 1.2); clerk.g.rotation.y = Math.PI; scene.add(clerk.g);
  dressClerk();
}
function dressClerk() { const m = pedModels(); if (!clerk.rig && m.length) upgrade(clerk, m.includes('ped-12') ? 'ped-12' : m[m.length - 1]); }

// the shop front, on the tower's glass lobby: a dark panel, the sign, two barred windows and the door
function buildFront() {
  const g = new T.Group(); g.position.set(GUN_DOOR.x, .18, WALL_Z); scene.add(g);
  const m = (geo, mat, x, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const B = (sx, sy, sz, x, y, z, mat) => m(new T.BoxGeometry(sx, sy, sz), mat, x, y, z);
  const panel = std(0x1b1d20, { roughness: .6, metalness: .3 }), steel = std(0x6d7378, { metalness: .8, roughness: .35 }), red = std(0xa3162a, { roughness: .45 });
  B(7.4, 3.9, .14, 0, 1.95, .07, panel);
  const st = signTex(); B(6.2, .95, .1, 0, 3.35, .2, std(0xffffff, { map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .55 }));
  B(6.5, .08, .14, 0, 2.84, .2, red);
  // the windows: warm light behind dark glass, an OPEN sign in one, security bars over both
  for (const s of [-1, 1]) {
    const x = s * 2.15;
    B(2.3, 1.7, .04, x, 1.55, .16, std(0x15110e, { emissive: 0xffb877, emissiveIntensity: .1, roughness: .06, metalness: .4 }));
    for (let k = 0; k < 9; k++) B(.035, 1.75, .035, x - 1.05 + k * .2625, 1.55, .22, steel);
    B(2.4, .06, .06, x, 2.42, .2, steel); B(2.4, .06, .06, x, .68, .2, steel);
    const bt = bandTex(); B(2.3, .28, .03, x, .45, .16, std(0xffffff, { map: bt, roughness: .5 }));
  }
  const ot = openTex(); B(.62, .24, .02, 2.6, 2.05, .19, std(0xffffff, { map: ot, emissive: 0xffffff, emissiveMap: ot, emissiveIntensity: 1.6 }));
  // the door: a red frame, a steel door with a small window, a lamp above
  B(1.36, 2.42, .16, 0, 1.21, .12, red);
  B(1.1, 2.2, .08, 0, 1.1, .2, std(0x2a2d31, { metalness: .5, roughness: .4 }));
  B(.45, .32, .02, 0, 1.6, .25, std(0x10161c, { emissive: 0xffd9a0, emissiveIntensity: .3, roughness: .1 }));
  B(.05, .3, .06, .4, 1.1, .27, steel);
  m(new T.SphereGeometry(.1, 12, 8), std(0xfff3d6, { emissive: 0xffd28a, emissiveIntensity: 2 }), 0, 2.62, .3);
  B(1.6, .08, .5, 0, .04, .4, std(0x8d8a84, { roughness: .9 })); // the step
}

// ---------- each frame ----------
let busy = 0, promptText = null;
export const gunshopPrompt = () => promptText;
const at = k => Math.hypot(S.pos.x - O.x - AT[k][0], S.pos.z - O.z - AT[k][1]);
// Called before the on-foot step each frame. Returns true when it used the E press.
export function gunshopTick(dt) {
  if (!built) build();
  promptText = null;
  if (busy > 0) { busy -= dt; return true; }
  if (S.inside === 'gun') {
    if (S.wanted > 0 || S.dying > 0) { leave(); return true; }
    if (!clerk.rig) dressClerk();
    animate(clerk, 0, false, dt); if (clerk.rig && (talkT -= dt) > 0) rigTalk(clerk.rig, dt, 1);
    // the range: a few muffled shots now and then
    if ((shotT -= dt) < 0) { shotT = 2.5 + Math.random() * 5; const n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) setTimeout(() => { if (S.inside === 'gun') sfx('hit', O.x + W / 2 + 4, O.z - 1.2); }, i * 220); }
    if (S.shopOpen) return false;
    if (at('door') < 1.3) promptText = 'Press E to leave';
    else if (at('counter') < 1.8) promptText = 'Press E to buy from ' + CLERK;
    if (!S.useQ || !promptText) return false;
    if (at('door') < 1.3) leave();
    else { talkT = 1.5; openShop(); }
    return true;
  }
  if (S.inside || S.myCar) return false;
  if (Math.hypot(S.pos.x - GUN_DOOR.x, S.pos.z - GUN_DOOR.z) > 1.7) return false;
  promptText = S.wanted > 0 ? 'Bullseye Arms is closed to you with the cops on your tail' : 'Press E to go into Bullseye Arms';
  if (S.useQ && !S.wanted) enter();
  return true; // the door takes the E key here, not a nearby car
}
function enter() {
  fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); lamp.visible = true; S.inside = 'gun'; S.insideName = 'Bullseye Arms'; S.outside = { x: GUN_DOOR.x, z: GUN_DOOR.z + .6 };
  S.pos.set(O.x + AT.door[0], .02, O.z + AT.door[1] + .5); S.vel.set(0, 0, 0); S.face = 0; S.yaw = Math.PI; S.pitch = .2; S.camDist = 3.2;
  talkT = 3; shotT = 1.5; say(CLERK, GREET[visits++ % GREET.length], 4);
}
function leave() {
  fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); lamp.visible = false; S.inside = null; S.insideName = '';
  if (!(S.wanted > 0 || S.dying > 0)) say(CLERK, BYE[Math.random() * BYE.length | 0], 2.5);
  const [ox, oz] = GUN_DOOR.out; S.pos.set(GUN_DOOR.x + ox * .8, .2, GUN_DOOR.z + oz * .8); S.vel.set(0, 0, 0); S.face = Math.atan2(ox, oz); S.yaw = Math.atan2(-ox, -oz);
}
