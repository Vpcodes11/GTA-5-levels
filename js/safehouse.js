// The safehouse: a flat above Coral Laundry on the Coral Strand block. Walk to its street door and press E: the
// screen fades and you are inside. The bed saves the game and sleeps you through to the morning, the TV runs the
// local news (the headlines follow the story you have played), the fridge has a snack, and the cash you have
// earned piles up on the table. E at the door takes you back out.
// Like the walk-in shops (shops.js), the room is built away from the city, past its western edge, and uses the same
// S.inside flag, so the city, its collision boxes and its plan are untouched.
import { T, std, srgb } from './util.js';
import { S } from './state.js';
import { scene, addBox } from './world.js';
import { fade, toast, say, money$ } from './hud.js';
import { sfx } from './audio.js';
import { save } from './save.js';

// the street door: on the laundry's front wall, at its east end; out is the way you face when you step outside
export const SAFE_DOOR = { x: -45.95, z: 100.75, out: [0, 1] };
const W = 10, D = 8, H = 3.1, O = new T.Vector3(-1720, 0, 0);
// points inside the room (room coordinates: x across, z from the door wall at -D/2 to the window wall at +D/2)
const AT = { door: [3.2, -3.1], bed: [-2.2, 1.4], tv: [3.3, 1.2], fridge: [-3.9, -2.6] };

const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; t.userData.canvas = c; return t;
};
const planks = () => canvasTex(256, 256, (g, w) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(30,${30 + (i % 3) * 5}%,${38 + (i * 5) % 11}%)`; g.fillRect(0, i * 32, w, 31); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect((i * 83) % w, i * 32, 2, 31); g.fillRect(0, i * 32 + 31, w, 1); }
}, 3, 2.5);
const brick = () => canvasTex(256, 256, (g, w) => {
  g.fillStyle = '#d9d2c6'; g.fillRect(0, 0, w, w);
  for (let r = 0; r < 16; r++) for (let k = -1; k < 5; k++) { g.fillStyle = `hsl(${12 + (r * 7 + k * 3) % 10},${38 + (r + k) % 4 * 4}%,${42 + (r * 3 + k * 5) % 9}%)`; g.fillRect(k * 64 + (r % 2) * 32 + 2, r * 16 + 2, 60, 12); }
}, 2.5, 1.6);

// ---------- the news ----------
// The headline after each job (index: jobs done). The ticker carries the older ones.
const NEWS = [
  ['Heatwave packs Coral Strand', 'Ferris wheel open late all week'],
  ['Car thefts on the boardwalk', 'Police urge drivers to lock up'],
  ['Tower St bank robbed in broad daylight', 'Getaway car still missing'],
  ['Shots fired near Old Mission', 'Saltdogs gang blamed for turf war'],
  ['Street racers tear through the docks', 'Harbor patrol stretched thin'],
  ['Who is feeding the police?', 'Sources say a crew is turning on itself'],
  ['Break-in at a Port office', 'Records missing, nothing else taken'],
  ['Armored van hit, cash gone', 'Bank won’t say how much'],
  ['Beach shootout ends a crime boss', 'Coral Strand closed overnight'],
  ['Police van turns up at Ironworks', 'Officers deny any knowledge'],
  ['Chase on foot from the Ferris wheel', 'Witnesses describe a man with a bag'],
  ['Raid on a villa in Palmera Heights', 'Owner said to be a police officer'],
  ['Corrupt officer’s payoffs exposed', 'Captain Ortega promises a clean bay'],
];
let tv = null, tvIdx = -1, tick = 0;
function drawTV() {
  const c = tv.userData.canvas, g = c.getContext('2d'), w = c.width, h = c.height, n = Math.min(S.missionIdx, NEWS.length - 1), [head, sub] = NEWS[n];
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#0d2a4a'); grd.addColorStop(1, '#061424'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8102e'; g.fillRect(0, 22, 150, 44); g.fillStyle = '#fff'; g.font = 'bold 30px "DejaVu Sans", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('SBN', 22, 45);
  g.fillStyle = '#f2c14e'; g.font = 'bold 18px "DejaVu Sans", Arial, sans-serif'; g.fillText('SUNREACH TONIGHT', 168, 45);
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(24, 88, w - 48, 120);
  g.fillStyle = '#fff'; g.font = 'bold 34px "DejaVu Sans", Arial, sans-serif';
  // wrap the headline onto two lines if it needs them
  const words = head.toUpperCase().split(' '), lines = ['']; for (const wd of words) { const t = (lines.at(-1) + ' ' + wd).trim(); if (g.measureText(t).width > w - 80) lines.push(wd); else lines[lines.length - 1] = t; }
  lines.slice(0, 2).forEach((l, i) => g.fillText(l, 40, 124 + i * 42));
  g.fillStyle = '#cfd8e3'; g.font = '20px "DejaVu Sans", Arial, sans-serif'; g.fillText(sub, 40, 232);
  // the ticker: older stories scrolling along the bottom
  g.fillStyle = '#f2c14e'; g.fillRect(0, h - 40, w, 40); g.fillStyle = '#111'; g.font = 'bold 18px "DejaVu Sans", Arial, sans-serif';
  const older = NEWS.slice(0, n).reverse().map(s => s[0]).join('   •   ') || 'Weather: sunny, 31°C on the coast   •   Traffic: slow on Strand Blvd';
  const tw = g.measureText(older + '   •   ').width, x = 20 - (tick * 60) % tw; g.fillText(older + '   •   ' + older, x, h - 20);
  tv.needsUpdate = true;
}

// ---------- the room ----------
let built = false, lamp = null, win = null, winMat = null, cash = [];
function build() {
  built = true; buildSafeDoor();
  const g = new T.Group(); g.position.copy(O); scene.add(g);
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (sx, sy, sz, x, y, z, mat, ry) => add(new T.BoxGeometry(sx, sy, sz), mat, x, y, z, ry);
  const solid = (x0, x1, z0, z1, top) => addBox({ x0: O.x + x0, x1: O.x + x1, z0: O.z + z0, z1: O.z + z1, top });
  const col = (c, o = {}) => std(c, { roughness: .7, ...o });
  // shell: plaster walls, a brick feature wall behind the bed, plank floor, plain ceiling
  const plaster = std(0xe9e1d3, { roughness: .92, side: T.BackSide }), brickW = std(0xffffff, { map: brick(), roughness: .95, side: T.BackSide });
  const room = new T.Mesh(new T.BoxGeometry(W, H, D), [plaster, brickW, std(0xf3f0ea, { side: T.BackSide }), std(0xffffff, { map: planks(), side: T.BackSide, roughness: .65 }), plaster, plaster]);
  room.position.y = H / 2; room.receiveShadow = room.castShadow = true; g.add(room); // casting keeps the sun out
  // (the walls reach .25 m into the room, so the camera stops short of them and never sees past)
  const P = .25; for (const [x0, x1, z0, z1] of [[-W / 2 - .5, -W / 2 + P, -D / 2, D / 2], [W / 2 - P, W / 2 + .5, -D / 2, D / 2], [-W / 2, W / 2, -D / 2 - .5, -D / 2 + P], [-W / 2, W / 2, D / 2 - P, D / 2 + .5]]) solid(x0, x1, z0, z1, H + .5);
  // skirting
  const skirt = col(0x3b3530); for (const [sx, sz, x, z] of [[W, .04, 0, -D / 2 + .02], [W, .04, 0, D / 2 - .02], [.04, D, -W / 2 + .02, 0], [.04, D, W / 2 - .02, 0]]) box(sx, .12, sz, x, .06, z, skirt);
  // the door you came in by, with the stairwell light under it
  box(1.05, 2.15, .06, AT.door[0], 1.075, -D / 2 + .04, col(0x23423a, { roughness: .5 })); box(.06, .04, .06, AT.door[0] + .38, 1.05, -D / 2 + .09, col(0xc9a24a, { metalness: .8, roughness: .3 }));
  box(1.0, .02, .02, AT.door[0], .012, -D / 2 + .08, std(0xffffff, { emissive: 0xffe2b0, emissiveIntensity: 1.5 }));
  // the window on the far wall: the view outside follows the time of day (see safehouseTick)
  winMat = new T.MeshBasicMaterial({ map: canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1b22';
    for (let x = 0; x < w;) { const bw = 20 + (x * 37) % 50, bh = 50 + (x * 53) % 140; c.fillRect(x, h - bh, bw, bh); for (let wy = h - bh + 8; wy < h - 6; wy += 14) for (let wx = x + 4; wx < x + bw - 6; wx += 10) if ((wx * 13 + wy * 7) % 5 < 2) { c.fillStyle = '#ffd98a'; c.fillRect(wx, wy, 5, 7); c.fillStyle = '#1b1b22'; } x += bw + 2; }
  }), toneMapped: false });
  win = add(new T.PlaneGeometry(3.2, 1.6), winMat, .6, 1.75, D / 2 - .03, Math.PI); win.castShadow = false;
  const frame = col(0xf4f2ee); box(3.4, .1, .12, .6, 2.6, D / 2 - .06, frame); box(3.4, .1, .12, .6, .9, D / 2 - .06, frame); box(.1, 1.8, .12, -1.05, 1.75, D / 2 - .06, frame); box(.1, 1.8, .12, 2.25, 1.75, D / 2 - .06, frame); box(.06, 1.6, .08, .6, 1.75, D / 2 - .06, frame);
  // bed against the brick wall, a nightstand with a lamp
  const bx = -W / 2 + 1.25, bz = 1.4;
  box(2.2, .32, 1.7, bx, .16, bz, col(0x4a3426)); box(2.0, .22, 1.55, bx, .43, bz, col(0xf2efe8, { roughness: .95 })); box(1.3, .08, 1.6, bx + .45, .58, bz, col(0x2e4d6b, { roughness: .95 }));
  box(.45, .14, .65, bx - .7, .62, bz - .38, col(0xffffff, { roughness: 1 })); box(.45, .14, .65, bx - .7, .62, bz + .38, col(0xffffff, { roughness: 1 }));
  box(.1, .9, 1.75, -W / 2 + .1, .75, bz, col(0x3a2a20)); solid(-W / 2, -W / 2 + 2.4, bz - .9, bz + .9, .55);
  box(.5, .55, .45, -W / 2 + .3, .28, bz + 1.3, col(0x5a4030)); add(new T.CylinderGeometry(.12, .16, .3, 16), std(0xfff3d6, { emissive: 0xffd9a0, emissiveIntensity: 1.6 }), -W / 2 + .3, .72, bz + 1.3);
  // living corner: rug, sofa facing the TV on the east wall, coffee table with your cash
  box(3.2, .01, 2.4, 2.3, .006, 1.1, col(0x8c3b2e, { roughness: 1 }));
  const sofa = col(0x56606b, { roughness: .95 }); box(.9, .42, 2.3, 1.1, .21, 1.2, sofa); box(.25, .5, 2.3, .75, .65, 1.2, sofa); box(.9, .25, .2, 1.1, .55, .1, sofa); box(.9, .25, .2, 1.1, .55, 2.3, sofa);
  solid(.6, 1.6, 0, 2.4, .6);
  box(.7, .05, 1.1, 2.3, .42, 1.2, col(0x3a2c22, { roughness: .4 })); for (const [x, z] of [[2.0, .7], [2.6, .7], [2.0, 1.7], [2.6, 1.7]]) box(.05, .4, .05, x, .2, z, col(0x222222));
  solid(1.9, 2.7, .6, 1.8, .45);
  const bills = col(0x5e8f4e, { roughness: .9 }), band = col(0xe8e1c8);
  for (let k = 0; k < 14; k++) { const m = box(.16, .045, .07, 2.12 + (k % 3) * .17, .47 + Math.floor(k / 6) * .05, .95 + (k % 2) * .1 + Math.floor(k / 3) % 2 * .12, bills, (k % 4) * .2); const b = box(.03, .05, .075, 0, 0, 0, band); m.add(b); b.position.set(0, 0, 0); m.visible = false; cash.push(m); }
  // TV on a low cabinet
  box(.45, .5, 1.8, W / 2 - .3, .25, 1.2, col(0x2a2a2e, { roughness: .4 })); solid(W / 2 - .55, W / 2, .3, 2.1, .5);
  box(.08, .82, 1.42, W / 2 - .2, 1.05, 1.2, col(0x0c0c0e, { roughness: .3 }));
  tv = canvasTex(512, 288, () => {}); const screen = add(new T.PlaneGeometry(1.32, .74), new T.MeshBasicMaterial({ map: tv, toneMapped: false }), W / 2 - .25, 1.05, 1.2, -Math.PI / 2); screen.castShadow = false;
  // kitchen along the door wall: counter, sink, cooker, fridge
  box(3.6, .9, .65, -2.4, .45, -D / 2 + .35, col(0xe4e0d8)); box(3.7, .05, .7, -2.4, .925, -D / 2 + .35, col(0x2c2c2c, { roughness: .3 }));
  box(.5, .04, .4, -2.0, .955, -D / 2 + .35, col(0xbfc5ca, { metalness: .8, roughness: .25 })); for (const x of [-3.3, -2.95]) add(new T.CylinderGeometry(.11, .11, .015, 18), col(0x111111), x, .96, -D / 2 + .35);
  box(.75, 1.85, .7, -W / 2 + .4, .925, -D / 2 + .35, col(0xd7dbde, { roughness: .35 })); box(.02, .5, .03, -W / 2 + .75, 1.2, -D / 2 + .72, col(0x777777, { metalness: .7 }));
  solid(-W / 2, -.5, -D / 2, -D / 2 + .7, .95);
  // wardrobe, a plant and a framed picture
  box(1.4, 2.1, .6, -W / 2 + 3.2, 1.05, D / 2 - .32, col(0x6d5240)); solid(-W / 2 + 2.5, -W / 2 + 3.9, D / 2 - .65, D / 2, 2.1);
  add(new T.CylinderGeometry(.2, .16, .35, 16), col(0xb56a3e), W / 2 - .45, .18, D / 2 - .45); add(new T.IcosahedronGeometry(.42, 1), col(0x3f7a3a, { roughness: 1 }), W / 2 - .45, .7, D / 2 - .45);
  box(.9, .65, .03, -.4, 1.7, -D / 2 + .02, col(0x1c2833)); box(.8, .55, .01, -.4, 1.7, -D / 2 + .04, std(0xffffff, { emissive: 0xd08a4a, emissiveIntensity: .35, roughness: .6 }));
  // light: a ceiling lamp and a warm point light (on only while you are in)
  add(new T.CylinderGeometry(.35, .35, .06, 24), std(0xffffff, { emissive: 0xfff0d8, emissiveIntensity: 1.2 }), 0, H - .03, .3).castShadow = false;
  lamp = new T.PointLight(0xffe2bd, 11, 13, 1.6); lamp.position.set(0, H - .8, .3); lamp.visible = false; g.add(lamp);
}

// ---------- each frame ----------
let busy = 0, promptText = null;
export const safehousePrompt = () => promptText;
const at = k => Math.hypot(S.pos.x - O.x - AT[k][0], S.pos.z - O.z - AT[k][1]);
// Called before the on-foot step each frame. Returns true when it used the E press.
export function safehouseTick(dt) {
  if (!built) build();
  promptText = null;
  if (busy > 0) { busy -= dt; return true; }
  if (S.inside === 'safe') {
    if (S.wanted > 0 || S.dying > 0) { leave(); return true; }
    tick += dt; if (tvIdx !== S.missionIdx || tick % .1 < dt) { tvIdx = S.missionIdx; drawTV(); }
    // the view through the window: day blue, sunset orange, night dark with the city's lit windows
    const h = S.hour, day = Math.max(0, Math.min(1, (h - 6) / 1.5, (19.5 - h) / 1.5)), dusk = Math.max(0, 1 - Math.min(Math.abs(h - 19), Math.abs(h - 6.5)) / 1.2);
    winMat.color.setRGB(.16 + day * .34 + dusk * .7, .2 + day * .5 + dusk * .22, .36 + day * .58 - dusk * .2);
    const piles = Math.min(cash.length, Math.floor(S.money / 4000)); cash.forEach((m, i) => { m.visible = i < piles; });
    if (at('door') < 1.3) promptText = 'Press E to leave';
    else if (at('bed') < 1.4) promptText = 'Press E to sleep (saves the game)';
    else if (at('tv') < 1.5) promptText = 'Press E to watch the news';
    else if (at('fridge') < 1.3) promptText = 'Press E to grab something from the fridge';
    if (!S.useQ || !promptText) return false;
    if (at('door') < 1.3) leave();
    else if (at('bed') < 1.4) sleep();
    else if (at('tv') < 1.5) { const n = Math.min(S.missionIdx, NEWS.length - 1); say('SBN News', NEWS[n][0] + '. ' + NEWS[n][1] + '.', 6); }
    else { S.health = Math.min(100, S.health + 25); sfx('click'); toast('Leftover pizza: +25 health'); }
    return true;
  }
  if (S.inside || S.myCar) return false;
  if (Math.hypot(S.pos.x - SAFE_DOOR.x, S.pos.z - SAFE_DOOR.z) > 1.6) return false;
  promptText = S.wanted > 0 ? 'Lose the cops before you go home' : 'Press E to go into your safehouse';
  if (S.useQ && !S.wanted) enter();
  return true; // the door takes the E key here, not a nearby car
}
function enter() {
  fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); lamp.visible = true; S.inside = 'safe'; S.insideName = 'Safehouse'; S.outside = { x: SAFE_DOOR.x, z: SAFE_DOOR.z + 1 };
  S.pos.set(O.x + AT.door[0], .02, O.z + AT.door[1] + .6); S.vel.set(0, 0, 0); S.face = 0; S.yaw = Math.PI - .5; S.pitch = .2;
}
function leave() {
  fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); lamp.visible = false; S.inside = null; S.insideName = '';
  const [ox, oz] = SAFE_DOOR.out; S.pos.set(SAFE_DOOR.x + ox * 1.0, .2, SAFE_DOOR.z + oz * 1.0); S.vel.set(0, 0, 0); S.face = Math.atan2(ox, oz); S.yaw = Math.atan2(-ox, -oz);
}
// Sleep until the morning: full health, the game saved.
function sleep() {
  const wake = 8, slept = ((wake - S.hour) % 24 + 24) % 24;
  S.hour = wake; S.health = 100; fade(); busy = 1;
  const ok = save(); sfx('cash');
  toast((slept > 1 ? `You slept ${Math.round(slept)} hours. ` : '') + (ok ? 'Game saved.' : 'Could not save in this browser.'));
}
// the street door, drawn on the laundry's front wall: a green door, a lamp and a house number
function buildSafeDoor() {
  const g = new T.Group(); g.position.set(SAFE_DOOR.x, .18, SAFE_DOOR.z - .52); scene.add(g); // on the pavement
  const m = (geo, mat, x, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  m(new T.BoxGeometry(1.3, 2.45, .12), std(0x2b2722, { roughness: .8 }), 0, 1.4, 0);
  m(new T.BoxGeometry(1.05, 2.2, .1), std(0x23423a, { roughness: .45 }), 0, 1.28, .04);
  m(new T.BoxGeometry(.06, .06, .08), std(0xc9a24a, { metalness: .8, roughness: .3 }), .38, 1.22, .12);
  m(new T.BoxGeometry(.28, .16, .02), std(0xf1ece0, { roughness: .6 }), 0, 2.15, .1);
  m(new T.SphereGeometry(.09, 12, 8), std(0xfff3d6, { emissive: 0xffd28a, emissiveIntensity: 2 }), .62, 2.55, .14);
  m(new T.BoxGeometry(1.3, .08, .45), std(0x8d8a84, { roughness: .9 }), 0, .04, .26); // the step
}
