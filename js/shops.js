// Walk-in shops. Three doors open into furnished rooms: Marea Café and Mission Fish Co. on the Old Mission block
// (oldMission.js's storefronts) and a 24 HR MART Downtown. Walk up to the door and press E: the screen fades and you
// are inside; E at the door takes you back out. The rooms are built away from the city (past its western edge), so
// the buildings, their collision boxes and the city plan stay as they are; this is how open-world games usually do
// small interiors. Each room has a shopkeeper and a counter: buy a snack or a coffee for a little health.
import { T, std, srgb } from './util.js';
import { S } from './state.js';
import { scene, addBox, shopfronts } from './world.js';
import { person, animate, upgrade } from './people.js';
import { rigTalk, pedModels } from './characters.js';
import { fade, toast, say, money$ } from './hud.js';
import { sfx } from './audio.js';

const ROOM = { w: 8, d: 10, h: 3.4 };
const canvasTex = (w, h, draw, rx = 1, ry = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };
const tiles = (a, b, n = 8) => canvasTex(256, 256, (g, w) => { const s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s); } g.strokeStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); } }, 4, 5);
const planks = () => canvasTex(256, 256, (g, w) => { for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(28,${35 + (i % 3) * 6}%,${30 + (i * 7) % 12}%)`; g.fillRect(0, i * 32, w, 31); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect((i * 97) % w, i * 32, 2, 31); } }, 2, 3);
const board = (lines, bg, fg) => canvasTex(512, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.font = 'bold 44px "DejaVu Sans", Arial, sans-serif'; g.fillText(lines[0], w / 2, 60); g.font = '30px "DejaVu Sans", Arial, sans-serif'; lines.slice(1).forEach((l, i) => g.fillText(l, w / 2, 120 + i * 44)); });

const SHOPS = [
  { key: 'cafe', name: 'Marea Café', door: { x: -119.0, z: 95.6, out: [1, 0] }, look: 'ped-16', floor: planks(), wall: 0xe9dcc6, buy: ['coffee', 5, 12],
    greet: 'Morning! Coffee’s fresh, sit anywhere.', sign: board(['MAREA CAFÉ', 'Espresso  $3', 'Flat white  $5', 'Fish taco  $8'], '#2c2420', '#f3e6cf') },
  { key: 'fish', name: 'Mission Fish Co.', door: { x: -118.6, z: 80.4, out: [1, 0] }, look: 'ped-18', floor: tiles('#e8ece9', '#cfd8d4'), wall: 0xd7e3df, buy: ['fish taco', 8, 20],
    greet: 'Caught this morning. What can I get you?', sign: board(['TODAY’S CATCH', 'Snapper  $14/lb', 'Rock cod  $9/lb', 'Fish taco  $8'], '#1f3a3a', '#eef2e6') },
  { key: 'mart', name: '24 HR MART', door: null, look: 'ped-13', floor: tiles('#d9d7d0', '#c4c2ba', 10), wall: 0xf1efe8, buy: ['snack', 4, 10],
    greet: 'Hey. Let me know if you need anything.', sign: board(['24 HR MART', 'Hot dogs  $2', 'Lottery inside', 'No loitering'], '#c4561c', '#ffffff') },
];
export const inside = { shop: null };
let built = false;

function buildRoom(shop, i) {
  const O = new T.Vector3(-1500 - i * 40, 0, 0), g = new T.Group(); g.position.copy(O); scene.add(g); shop.O = O;
  const { w, d, h } = ROOM, wall = std(shop.wall, { roughness: .9, side: T.BackSide });
  const room = new T.Mesh(new T.BoxGeometry(w, h, d), [wall, wall, std(0xf4f2ee, { side: T.BackSide, emissive: 0xfff4e0, emissiveIntensity: .35 }), std(0xffffff, { map: shop.floor, side: T.BackSide, roughness: .7 }), wall, wall]);
  room.position.y = h / 2; room.receiveShadow = room.castShadow = true; g.add(room); // casting: the sun stays outside
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const box = (sx, sy, sz, x, y, z, mat) => add(new T.BoxGeometry(sx, sy, sz), mat, x, y, z);
  // ceiling lights and a warm point light
  for (const z of [-2.5, 2.5]) box(1.6, .05, .5, 0, h - .03, z, std(0xffffff, { emissive: 0xfff2d8, emissiveIntensity: 2.4 }));
  const lamp = new T.PointLight(0xffe7c4, 18, 14, 1.6); lamp.position.set(0, h - .4, 0); g.add(lamp); shop.lamp = lamp; lamp.visible = false;
  // the door you came in by (the -z wall), with the street's light behind it
  box(1.4, 2.4, .06, 0, 1.2, -d / 2 + .04, std(0x2b2f33, { emissive: 0xbfd4e6, emissiveIntensity: .5 }));
  // counter across the back, the shopkeeper behind it, the menu board above
  const wood = std(0x6b4a33, { roughness: .6 }), top = std(0xcfc8bb, { roughness: .35 });
  box(4.6, 1.0, .7, 0, .5, d / 2 - 2.1, wood); box(4.8, .06, .8, 0, 1.03, d / 2 - 2.1, top);
  const sign = add(new T.PlaneGeometry(2.6, 1.3), std(0xffffff, { map: shop.sign, emissive: 0xffffff, emissiveMap: shop.sign, emissiveIntensity: .45 }), 0, 2.4, d / 2 - .02, Math.PI);
  sign.castShadow = false;
  addBox({ x0: O.x - 2.4, x1: O.x + 2.4, z0: O.z + d / 2 - 2.5, z1: O.z + d / 2 - 1.7, top: 1.05 });
  // walls for walking and the camera
  for (const [x0, x1, z0, z1] of [[-w / 2 - .5, -w / 2, -d / 2, d / 2], [w / 2, w / 2 + .5, -d / 2, d / 2], [-w / 2, w / 2, -d / 2 - .5, -d / 2], [-w / 2, w / 2, d / 2, d / 2 + .5]])
    addBox({ x0: O.x + x0, x1: O.x + x1, z0: O.z + z0, z1: O.z + z1, top: h + .5 });
  // the shop's own furniture
  const col = c => std(c, { roughness: .6 });
  if (shop.key === 'cafe') {
    box(.7, .6, .5, -1.4, 1.36, d / 2 - 2.0, std(0x9aa0a6, { metalness: .7, roughness: .3 })); // coffee machine
    for (const [x, z] of [[-2.4, -1.5], [2.4, -1.5], [-2.4, 1.2], [2.4, 1.2]]) {
      add(new T.CylinderGeometry(.45, .45, .04, 20), col(0x3a2a20), x, .76, z); add(new T.CylinderGeometry(.05, .05, .74, 8), col(0x222222), x, .37, z);
      for (const s of [-1, 1]) box(.38, .45, .38, x + s * .72, .23, z, col(0x5a3a26));
      addBox({ x0: O.x + x - .5, x1: O.x + x + .5, z0: O.z + z - .5, z1: O.z + z + .5, top: .8 });
    }
  } else if (shop.key === 'fish') {
    const ice = std(0xf4fbff, { roughness: .25, emissive: 0xdff2ff, emissiveIntensity: .15 }); box(3.6, .9, 1.1, 0, .45, d / 2 - 3.2, col(0xb8c4c2)); box(3.5, .1, 1.0, 0, .95, d / 2 - 3.2, ice);
    const fishG = new T.SphereGeometry(.12, 10, 6).scale(2.6, .7, 1), silver = std(0xb7c3c8, { metalness: .6, roughness: .3 });
    for (let k = 0; k < 14; k++) { const f = add(fishG, k % 4 ? silver : std(0xd06a4e, { roughness: .4 }), -1.5 + (k % 7) * .5, 1.04, d / 2 - 3.45 + Math.floor(k / 7) * .45, (k % 3) * .3); f.castShadow = false; }
    addBox({ x0: O.x - 1.9, x1: O.x + 1.9, z0: O.z + d / 2 - 3.8, z1: O.z + d / 2 - 2.6, top: 1 });
    for (const [x, z] of [[-3.2, -3.5], [-3.2, -2.6], [3.2, -3.4]]) box(.6, .4, .45, x, .2, z, col(0x7a5a3a)); // crates
  } else {
    const prods = [0xd23b2b, 0x2b6cb0, 0xf2c94c, 0x27ae60, 0xffffff, 0xe67e22, 0x8e44ad];
    for (const x of [-2.4, 0, 2.4]) {
      box(.5, 1.7, 5, x, .85, -.8, col(0xe3e3e0)); addBox({ x0: O.x + x - .35, x1: O.x + x + .35, z0: O.z - 3.4, z1: O.z + 1.8, top: 1.8 });
      for (const y of [.225, .725, 1.225]) box(.95, .03, 5, x, y, -.8, col(0xbfc3c6));
      for (let k = 0; k < 30; k++) { const s = k % 2 ? 1 : -1; box(.16, .22, .3, x + s * .33, .35 + Math.floor(k / 10) * .5, -3 + (k % 10) * .45, col(prods[(k + i) % prods.length])); }
    }
    box(1.2, 2.1, .7, -w / 2 + .7, 1.05, d / 2 - .5, std(0x1e2a33, { emissive: 0xaad8ff, emissiveIntensity: .6, roughness: .1 })); // drinks fridge
  }
  // the shopkeeper
  const k = person(0xe9e4da, 0x2f3a48, 0xb97c55, 0x2a1c14, true); k.g.position.set(O.x, 0, O.z + d / 2 - 1.3); k.g.rotation.y = Math.PI; shop.keeper = k;
  if (pedModels().includes(shop.look)) upgrade(k, shop.look); else if (pedModels().length) upgrade(k, pedModels()[i % pedModels().length]);
}
function build() {
  if (built) return; built = true;
  // the Downtown mart: the 24 HR MART shopfront nearest to the bank, at its door nearest the wall's middle
  const marts = shopfronts.filter(f => f.name === '24 HR MART').sort((a, b) => Math.hypot(a.x, a.z + 22) - Math.hypot(b.x, b.z + 22));
  const m = marts[0], mart = SHOPS[2];
  if (m) { const t = m.tiles, u = (t % 2 ? 0 : .5) * m.len / t; mart.door = { x: m.x + m.nx * 1.1 + m.nz * u, z: m.z + m.nz * 1.1 - m.nx * u, out: [m.nx, m.nz] }; }
  SHOPS.forEach((s, i) => { if (s.door) buildRoom(s, i); });
  // pot plants, and the fisherman's hat and compass on the fish counter (coast.js, Poly Haven models)
  import('./coast.js').then(m => m.decorateShops(SHOPS.filter(s => s.O))).catch(() => {});
}
export const doors = () => SHOPS.filter(s => s.door).map(s => ({ name: s.name, x: s.door.x, z: s.door.z }));

let busy = 0, talkT = 0, promptText = null;
export const interiorPrompt = () => promptText;
// Called before the on-foot step each frame. Returns true when it used the E press.
export function interiorTick(dt) {
  if (!built) build();
  promptText = null;
  if (busy > 0) { busy -= dt; return true; }
  const prompt = { set textContent(t) { promptText = t; }, hidden: true };
  if (inside.shop) {
    if (S.wanted > 0 || S.dying > 0) { leave(); return true; } // trouble outside: back on the street, not off the map
    const sh = inside.shop, O = sh.O, near = (x, z, r) => Math.hypot(S.pos.x - x, S.pos.z - z) < r;
    animate(sh.keeper, 0, false, dt); if (sh.keeper.rig && (talkT -= dt) > 0) rigTalk(sh.keeper.rig, dt, 1);
    const atDoor = near(O.x, O.z - ROOM.d / 2 + .9, 1.4), atCounter = near(O.x, O.z + ROOM.d / 2 - 3.1, 1.6);
    if (atDoor) { prompt.hidden = false; prompt.textContent = 'Press E to leave'; }
    else if (atCounter) { const [what, price, heal] = sh.buy; prompt.hidden = false; prompt.textContent = `Press E to buy a ${what} ($${price})`; }
    if (S.useQ && atDoor) { leave(); return true; }
    if (S.useQ && atCounter) {
      const [what, price, heal] = sh.buy;
      if (S.money < price) toast('Not enough cash');
      else { S.money -= price; money$(); S.health = Math.min(100, S.health + heal); sfx('cash'); toast(`A ${what}: +${heal} health`); talkT = 2; }
      return true;
    }
    return false;
  }
  if (S.myCar || S.wanted > 2) return false;
  for (const sh of SHOPS) {
    if (!sh.door || Math.hypot(S.pos.x - sh.door.x, S.pos.z - sh.door.z) > 1.8) continue;
    prompt.hidden = false; prompt.textContent = 'Press E to go into ' + sh.name;
    if (S.useQ) { enter(sh); return true; }
    return true; // the door takes the E key here, not a nearby car
  }
  return false;
}
function enter(sh) {
  fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); inside.shop = sh; sh.lamp.visible = true; S.inside = sh.key; S.insideName = sh.name;
  S.pos.set(sh.O.x, .02, sh.O.z - ROOM.d / 2 + 1.2); S.vel.set(0, 0, 0); S.face = 0; S.yaw = Math.PI; S.pitch = .15; S.camDist = 3.2;
  talkT = 3; say(sh.name, sh.greet, 4);
}
function leave() {
  const sh = inside.shop; fade(); busy = .25; sfx('door', S.pos.x, S.pos.z); inside.shop = null; sh.lamp.visible = false; S.inside = null;
  const [ox, oz] = sh.door.out; S.pos.set(sh.door.x + ox * .9, .2, sh.door.z + oz * .9); S.vel.set(0, 0, 0); S.face = Math.atan2(ox, oz); S.yaw = Math.atan2(-ox, -oz);
}
