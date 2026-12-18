// The outer districts and the city's details: Palm Grove houses, Palmera Heights villas, the Ironworks factories,
// the Port Sunreach warehouses, container yards and docks, the two landmarks, and street furniture on every block.
// Repeated parts are stamped into instanced meshes by world.js, so thousands of props cost a handful of draw calls.
import { T, R, pick, std, rnd, srgb } from './util.js';
import { leafy } from './foliage.js';

const ub = new T.BoxGeometry(1, 1, 1);
// Bench seats and bus stops, filled in by the street furniture: { kind: 'sit' | 'stop', x, z, f (facing), cx, cz (block) }
export const spots = [];
// the Ferris wheel's centre, radius and spin, for boarding it (boardwalk.js)
export const WHEEL = { spin: .07, cabs: 16, x: 0, z: 0, hub: 0, R: 0 };
const cyl = new T.CylinderGeometry(.5, .5, 1, 14), cyl8 = new T.CylinderGeometry(.5, .5, 1, 8);
const roofGeo = (() => { const s = new T.Shape([new T.Vector2(-.5, 0), new T.Vector2(.5, 0), new T.Vector2(0, 1)]); return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5); })();
const C = h => new T.Color(h);

// Canvas textures: a house front, corrugated metal and a container side.
function canvasTex(w, h, draw, color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (color) srgb(t); t.anisotropy = 8; return t;
}
const houseMap = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4ddd2'; g.fillRect(0, h - 10, w, 10);
  for (const x of [22, 176]) { g.fillStyle = '#efe9df'; g.fillRect(x - 4, 34, 66, 56); const gr = g.createLinearGradient(0, 38, 0, 86); gr.addColorStop(0, '#93b1c6'); gr.addColorStop(1, '#40586c'); g.fillStyle = gr; g.fillRect(x, 38, 58, 48); g.fillStyle = '#efe9df'; g.fillRect(x + 27, 38, 4, 48); }
  g.fillStyle = '#6b4a33'; g.fillRect(108, 46, 40, 82); g.fillStyle = '#c9a15a'; g.fillRect(140, 88, 4, 4);
});
const houseGlow = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffcf86'; g.fillRect(22, 38, 58, 48); });
const ribMap = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 8, 0, 2, h); }
  g.fillStyle = 'rgba(70,40,20,.08)'; for (let i = 0; i < 40; i++) g.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 30, 2 + rnd() * 8);
});
ribMap.wrapS = ribMap.wrapT = T.RepeatWrapping; ribMap.repeat.set(3, 1);
const boxMap = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let x = 4; x < w; x += 12) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, 6, 4, h - 12); }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
});

const M_ = {
  house: std(0xffffff, { map: houseMap, emissiveMap: houseGlow, emissive: 0xffffff, emissiveIntensity: 0, roughness: .85 }),
  roof: std(0xffffff, { roughness: .8 }), hedge: leafy(std(0x4d6e3e, { roughness: .9 }), 4.2, .45, { contrast: .55, ground: .45 }), white: std(0xf4f1ea, { roughness: .6 }),
  villa: std(0xd6cdbd, { roughness: .9 }), villaGlass: std(0x1c2c38, { roughness: .08, metalness: .6, envMapIntensity: 1.6 }), pool: std(0x39b4d6, { roughness: .05, metalness: .1, emissive: 0x0d4a5c, emissiveIntensity: .3 }),
  deck: std(0xd8cfbf, { roughness: .8 }), rib: std(0xffffff, { map: ribMap, roughness: .6, metalness: .35 }), dark: std(0x2a2d33, { roughness: .7 }),
  box: std(0xffffff, { map: boxMap, roughness: .55, metalness: .3 }), brick: std(0x9a4a36, { roughness: .9 }), tank: std(0xdedad2, { roughness: .4, metalness: .5 }),
  concrete: std(0xa9a49b, { roughness: .9 }), yellow: std(0xf2b51c, { roughness: .5, metalness: .3 }), red: std(0xc8312b, { roughness: .6 }),
  pole: std(0x3c3f44, { roughness: .5, metalness: .4 }), wood: std(0x8a6a48, { roughness: .9 }), green: std(0x2e5d3a, { roughness: .6 }),
  hydrant: std(0xd23a2a, { roughness: .5 }), glassP: std(0x9fc4d8, { roughness: .1, metalness: .2, transparent: true, opacity: .45 }),
  white2: std(0xffffff, { roughness: .7 }), zebra: std(0xd6d3cb, { roughness: .9 }),   // road paint: worn off-white, not glowing awning: std(0xffffff, { roughness: .8 }), hull: std(0x22304a, { roughness: .6, metalness: .3 }), hullRed: std(0x8a2a22, { roughness: .7 }),
};
// traffic lights swap between these two lit materials, so the whole city changes in step
export const litA = std(0x220000, { emissive: 0xff2a1a, emissiveIntensity: 1.5 }), litB = std(0x002200, { emissive: 0x2aff5a, emissiveIntensity: 1.5 });
export const districtMats = { house: M_.house, pool: M_.pool };
const PASTEL = [0xf4e3c3, 0xe9c2b0, 0xcfe3d4, 0xd8e2f0, 0xf6efe0, 0xf0d6a8, 0xe3d0e8].map(C), ROOFS = [0x9a4a36, 0x5a5f66, 0x7a5a40, 0x3e4a5a].map(C);
const METAL = [0x8fa3b3, 0xb5643e, 0xd9d2c0, 0x5d8a8a, 0x9aa0a6, 0x7a8b6a].map(C), BOXES = [0xc8312b, 0x2f6db3, 0xe07b22, 0x2e7d5b, 0x8a8f96, 0x1d7a8a, 0xb8a032, 0x6e3a8a].map(C);
const VILLA = [0xece4d4, 0xd9cbb2, 0xc9c2b8, 0xe6d8c8].map(C);
const AWN = [0xc8312b, 0x2f6db3, 0x2e7d5b, 0xe6b422, 0xf2f2ee, 0xd96a26].map(C);

export function makeDistricts(ctx) {
  const { M, stamp, addBox, mapB, palm, tree, building } = ctx;
  // one stamped box: unit geometry scaled, with an optional instance colour
  const put = (g, k, mat, x, y, z, w, h, d, col, ry = 0, geo = ub) => { const m = M(k, geo, mat, x, y, z, col); m.scale.set(w, h, d); m.rotation.y = ry; g.add(m); return m; };
  const solidBox = (x, z, w, d, top, big = true) => addBox({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top, big });
  const group = () => new T.Group();

  // ---------- Palm Grove: family houses ----------
  function houses(cx, cz) {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const g = group(), w = R(8, 10), d = R(7, 9), h = R(0, 1) < .45 ? R(5.8, 6.6) : R(3.4, 4), x = cx + lx * 6.4, z = cz + lz * 6.4;
      put(g, 'hwall', M_.house, x, .18 + h / 2, z, w, h, d, pick(PASTEL));
      const ridgeX = w > d, rh = R(1.6, 2.4);
      put(g, 'hroof', M_.roof, x, .18 + h, z, (ridgeX ? d : w) + .7, rh, (ridgeX ? w : d) + .7, pick(ROOFS), ridgeX ? Math.PI / 2 : 0, roofGeo);
      // hedges along the two street sides of the lot, with a gap for the path
      put(g, 'hedge', M_.hedge, cx + lx * 8.5, .62, cz + lz * 13.4, 7, .9, .7); put(g, 'hedge', M_.hedge, cx + lx * 13.4, .62, cz + lz * 8.5, .7, .9, 7);
      stamp(g);
      solidBox(x, z, w, d, .18 + h + rh); solidBox(cx + lx * 8.5, cz + lz * 13.4, 7, .7, 1.1, false); solidBox(cx + lx * 13.4, cz + lz * 8.5, .7, 7, 1.1, false);
      mapB.push([x, z, w, d, '#b4a490']);
      if (rnd() < .7) (rnd() < .5 ? tree : palm)(cx + lx * R(11, 12.5), cz + lz * R(2, 4) * (rnd() < .5 ? 1 : -1) + lz * 1, .18);
    }
  }
  // ---------- Palmera Heights: villas with pools ----------
  function villa(x, z, s) {
    const g = group(), w = 14 * s, d = 10 * s;
    const tone = pick(VILLA);
    put(g, 'vwall', M_.villa, x, .18 + 2.4, z - 2, w, 4.8, d, tone);
    put(g, 'vwall', M_.villa, x - w * .15, .18 + 4.8 + 2, z - 3, w * .6, 4, d * .7, tone);
    put(g, 'vcap', M_.dark, x, .18 + 4.8 + .12, z - 2, w + .5, .24, d + .5);
    put(g, 'vcap', M_.dark, x - w * .15, .18 + 8.8 + .12, z - 3, w * .6 + .5, .24, d * .7 + .5);
    put(g, 'vglass', M_.villaGlass, x + w / 2 + .05, .18 + 2.4, z - 2, .12, 2.6, d * .6);
    put(g, 'vglass', M_.villaGlass, x - w / 2 - .05, .18 + 2.4, z - 2, .12, 2.6, d * .6);
    put(g, 'vglass', M_.villaGlass, x, .18 + 2.2, z - 2 + d / 2 + .05, w * .8, 3, .12);
    put(g, 'vglass', M_.villaGlass, x - w * .15, .18 + 6.6, z - 3 + d * .35 + .05, w * .5, 2.4, .12);
    put(g, 'deck', M_.deck, x, .24, z + d / 2 + 2, w * .9, .12, 5);
    put(g, 'pool', M_.pool, x + w * .12, .31, z + d / 2 + 2, w * .5, .04, 3.2);
    stamp(g); solidBox(x, z - 2, w, d, .18 + 4.8); solidBox(x - w * .15, z - 3, w * .6, d * .7, .18 + 8.8);
    mapB.push([x, z - 2, w, d, '#d9d4cc'], [x + w * .12, z + d / 2 + 2, w * .5, 3.2, '#5fc0dc']);
  }
  function villas(cx, cz) {
    if (rnd() < .5) villa(cx, cz, 1.35);
    else { villa(cx - 7.5, cz, .85); villa(cx + 7.5, cz, .85); }
    const g = group();
    for (const s of [-1, 1]) { put(g, 'hedge', M_.hedge, cx + s * 14.4, .95, cz, .8, 1.5, 28); put(g, 'hedge', M_.hedge, cx - 8 * s, .95, cz + 14.4, 11, 1.5, .8); put(g, 'hedge', M_.hedge, cx, .95, cz - 14.4, 28, 1.5, .8); }
    stamp(g);
    for (const s of [-1, 1]) { solidBox(cx + s * 14.4, cz, .8, 28, 1.7, false); solidBox(cx - 8 * s, cz + 14.4, 11, .8, 1.7, false); }
    solidBox(cx, cz - 14.4, 28, .8, 1.7, false);
    for (let n = 0; n < 3; n++) palm(cx + R(-12, 12), cz + pick([-11, 11]), .18);
  }
  // ---------- Port Sunreach: warehouses and container stacks ----------
  function containers(x, z, rows, cols, rot = 0) {
    const g = group();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const n = 1 + Math.floor(rnd() * 3), px = x + (rot ? r * 3 : c * 6.6), pz = z + (rot ? c * 6.6 : r * 3);
      for (let k = 0; k < n; k++) put(g, 'box', M_.box, px, .18 + 1.3 + k * 2.6, pz, rot ? 2.44 : 6.1, 2.6, rot ? 6.1 : 2.44, pick(BOXES));
      solidBox(px, pz, rot ? 2.44 : 6.1, rot ? 6.1 : 2.44, .18 + n * 2.6); mapB.push([px, pz, rot ? 2.44 : 6.1, rot ? 6.1 : 2.44, '#8d7f6c']);
    }
    stamp(g);
  }
  function warehouse(x, z, w, d, h) {
    const g = group(), col = pick(METAL);
    put(g, 'shed', M_.rib, x, .18 + h / 2, z, w, h, d, col);
    put(g, 'shedRoof', M_.dark, x, .18 + h + .2, z, w + .6, .4, d + .6);
    for (const s of [-1, 1]) for (let k = -1; k <= 1; k += 2) put(g, 'door', M_.dark, x + k * w * .22, .18 + 2.4, z + s * (d / 2 + .05), w * .22, 4.6, .15);
    stamp(g); solidBox(x, z, w, d, .18 + h + .4); mapB.push([x, z, w, d, '#7d8791']);
  }
  function port(cx, cz) {
    if (rnd() < .45) { warehouse(cx, cz - 3, 26, 16, R(8, 11)); containers(cx - 9, cz + 9.5, 1, 3); }
    else if (rnd() < .5) { warehouse(cx - 6, cz, 13, 26, R(8, 10)); containers(cx + 6.5, cz - 9, 6, 1, 1); }
    else containers(cx - 6.6, cz - 9, 6, 3);
  }
  // ---------- Ironworks: factories ----------
  function works(cx, cz) {
    const g = group(), h = R(9, 13), sx = rnd() < .5 ? -1 : 1;
    warehouse(cx - sx * 3, cz - 2, 20, 20, h);
    const stH = R(24, 34), px = cx + sx * 9.4, pz = cz - 9;
    put(g, 'stack', M_.brick, px, .18 + stH / 2, pz, 2.6, stH, 2.6, null, 0, cyl);
    put(g, 'stackBand', M_.white2, px, .18 + stH - 1.5, pz, 2.75, 1.2, 2.75, null, 0, cyl);
    for (const tz of [3, 10]) put(g, 'tank', M_.tank, cx + sx * 10.5, .18 + 3.5, cz + tz, 6, 7, 6, null, 0, cyl);
    put(g, 'pipe', M_.tank, cx + sx * 6.5, 6.5, cz + 6.5, .6, 9, .6, null, 0, cyl8).rotation.z = Math.PI / 2;
    stamp(g); solidBox(px, pz, 2.6, 2.6, stH); for (const tz of [3, 10]) solidBox(cx + sx * 10.5, cz + tz, 5.6, 5.6, 7.2);
    smokeStacks.push({ x: px, y: stH + .5, z: pz });
  }
  const smokeStacks = [];

  // ---------- the docks: concrete apron, cranes, piers, a cargo ship and a lighthouse ----------
  function docks(x0, x1) {
    const apron = new T.Mesh(new T.BoxGeometry(x1 - x0, .1, 56), M_.concrete); apron.position.set((x0 + x1) / 2, .02, 144); apron.receiveShadow = true; ctx.scene.add(apron);
    const edge = new T.Mesh(new T.BoxGeometry(x1 - x0, .12, .5), M_.yellow); edge.position.set((x0 + x1) / 2, .08, 171.6); ctx.scene.add(edge);
    mapB.push([(x0 + x1) / 2, 144, x1 - x0, 56, '#a9a49b']);
    const g = group();
    // gantry cranes along the quay
    for (const x of [x0 + 26, x0 + 70, x0 + 114]) if (x < x1 - 10) {
      for (const lx of [-6, 6]) for (const lz of [158, 170]) { put(g, 'craneLeg', M_.yellow, x + lx, 15, lz, 1, 30, 1); solidBox(x + lx, lz, 1, 1, 30); }
      put(g, 'craneBeam', M_.yellow, x, 30.5, 164, 14, 1.4, 14);
      put(g, 'craneBoom', M_.yellow, x, 31.6, 186, 3, 1.2, 62);
      put(g, 'craneCab', M_.red, x + 2, 29, 175, 3, 2.4, 3);
      for (const lz of [158, 170]) put(g, 'craneTie', M_.yellow, x, 22, lz, 13, .8, .8);
    }
    containers(x0 + 36, 128, 3, 4); containers(x0 + 84, 132, 2, 5);
    // two piers out into the bay, walkable on foot
    for (const px of [x0 + 40, x0 + 130]) if (px < x1 - 6) {
      put(g, 'pier', M_.concrete, px, .05, 211, 12, .5, 80);
      for (let pz = 176; pz <= 248; pz += 8) for (const s of [-1, 1]) put(g, 'bollard', M_.dark, px + s * 5.4, .55, pz, .5, .5, .5, null, 0, cyl8);
      ctx.piers.push({ x0: px - 6, x1: px + 6, z0: 168, z1: 251 }); addBox({ x0: px - 6, x1: px + 6, z0: 171, z1: 251, top: .3 });
      mapB.push([px, 211, 12, 80, '#a9a49b']);
    }
    // a cargo ship moored between the piers
    const sx = x0 + 85;
    put(g, 'hull', M_.hullRed, sx, 1, 220, 15, 4, 74); put(g, 'hullTop', M_.hull, sx, 5, 220, 15.2, 4, 74.2);
    put(g, 'bridge', M_.white, sx, 11, 250, 13, 8, 9); put(g, 'bridgeWin', M_.villaGlass, sx, 13.2, 245.4, 12, 1.4, .12);
    put(g, 'funnel', M_.red, sx, 17.5, 252, 3, 5, 3);
    stamp(g);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) { const gg = group(), n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) put(gg, 'box', M_.box, sx - 4.5 + r * 3, 7 + 1.3 + k * 2.6, 192 + c * 7, 2.44, 2.6, 6.1, pick(BOXES)); stamp(gg); }
    mapB.push([sx, 220, 15, 74, '#3a4a66']);
    // the lighthouse at the end of the far pier
    const lx = x0 + 130 < x1 - 6 ? x0 + 130 : x0 + 40, lz = 246, lg = group();
    for (let k = 0; k < 5; k++) put(lg, k % 2 ? 'lhRed' : 'lhWhite', k % 2 ? M_.red : M_.white2, lx, .3 + 2 + k * 4, lz, 4.2 - k * .3, 4, 4.2 - k * .3, null, 0, cyl);
    stamp(lg); solidBox(lx, lz, 4, 4, 20);
    const lamp = new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 2.2, 12), ctx.lampMat); lamp.position.set(lx, 21.6, lz); ctx.scene.add(lamp);
    const cap = new T.Mesh(new T.ConeGeometry(1.8, 1.6, 12), M_.dark); cap.position.set(lx, 23.5, lz); ctx.scene.add(cap);
    // the beam fades from the lamp to nothing: vertex colours under additive blending, black = invisible
    const bg = new T.ConeGeometry(4, 60, 16, 4, true); bg.translate(0, -30, 0);
    const bp = bg.attributes.position, bc = new Float32Array(bp.count * 3);
    for (let i = 0; i < bp.count; i++) { const f = Math.pow(1 + bp.getY(i) / 60, 1.6); bc[i * 3] = f; bc[i * 3 + 1] = f * .94; bc[i * 3 + 2] = f * .78; }
    bg.setAttribute('color', new T.BufferAttribute(bc, 3));
    const beam = new T.Mesh(bg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false, toneMapped: false })); beam.rotation.z = Math.PI / 2; const pivot = new T.Group(); pivot.position.set(lx, 21.6, lz); pivot.add(beam); ctx.scene.add(pivot);
    anim.lighthouse = { pivot, beam };
  }

  // ---------- landmarks ----------
  // Sunreach Tower: stacked glass sections and a spire with a warning light
  function tower(cx, cz) {
    const secs = [[26, 58], [21, 46], [16, 36], [11, 24]]; let base = .18;
    for (const [s, h] of secs) base = building(cx, cz, s, s, h, true, base);
    const spire = new T.Mesh(new T.CylinderGeometry(.25, .9, 34, 8), M_.pole); spire.position.set(cx, base + 17, cz); spire.castShadow = true; ctx.scene.add(spire);
    const beacon = new T.Mesh(new T.SphereGeometry(.6, 10, 8), std(0x400000, { emissive: 0xff2010, emissiveIntensity: 2 })); beacon.position.set(cx, base + 34.4, cz); ctx.scene.add(beacon);
    anim.beacon = beacon;
  }
  // a Ferris wheel on the beach: the wheel turns, the cars hang level, the rim lights up at night
  function ferris(x, z) {
    const R0 = 17, hub = 20.5, legs = group();
    for (const s of [-1, 1]) for (const k of [-1, 1]) { const m = put(legs, 'fwLeg', M_.white2, x + k * 5.5, hub / 2, z + s * 2.4, .7, hub / Math.cos(.26) + 1, .7); m.rotation.z = -k * .26; }
    stamp(legs); for (const k of [-1, 1]) solidBox(x + k * 8, z, 1.2, 6, 3);
    const wheel = new T.Group(); wheel.position.set(x, hub, z);
    const rimMat = std(0xf4f1ea, { emissive: 0xffd890, emissiveIntensity: 0, roughness: .5 });
    for (const s of [-1, 1]) { const rim = new T.Mesh(new T.TorusGeometry(R0, .3, 6, 64), rimMat); rim.position.z = s * 1.3; wheel.add(rim); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const s of [-1, 1]) { const sp = new T.Mesh(new T.BoxGeometry(.18, R0, .18), M_.white2); sp.position.set(Math.cos(a) * R0 / 2, Math.sin(a) * R0 / 2, s * 1.3); sp.rotation.z = a - Math.PI / 2; wheel.add(sp); } }
    const hubM = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 4, 16), M_.dark); hubM.rotation.x = Math.PI / 2; wheel.add(hubM);
    ctx.scene.add(wheel);
    const cars = [], cabGeo = new T.CylinderGeometry(1.1, 1.1, 1.8, 10), roofG = new T.ConeGeometry(1.3, .7, 10);
    for (let i = 0; i < 16; i++) { const c = new T.Group(), body = new T.Mesh(cabGeo, std(AWN[i % AWN.length].getHex(), { roughness: .5 })), top = new T.Mesh(roofG, M_.white2); top.position.y = 1.25; body.castShadow = true; c.add(body, top); ctx.scene.add(c); cars.push(c); }
    anim.wheel = { wheel, cars, x, z, hub, R: R0, rimMat }; Object.assign(WHEEL, { x, z, hub, R: R0, cabs: cars.length });
    mapB.push([x, z, 36, 6, '#f4f1ea']);
  }

  // ---------- street furniture ----------
  function furniture(cx, cz, kind) {
    const g = group(), side = (s, u, f) => { const o = 15.3; return s === 0 ? [cx + u, cz - o, 0] : s === 1 ? [cx + u, cz + o, Math.PI] : s === 2 ? [cx - o, cz + u, Math.PI / 2] : [cx + o, cz + u, -Math.PI / 2]; };
    for (let s = 0; s < 4; s++) {
      const items = kind === 'port' || kind === 'works' ? ['hydrant'] : kind === 'houses' || kind === 'villas' ? ['hydrant', 'tree'] : ['bench', 'bin', 'hydrant', rnd() < .25 ? 'bus' : 'bin'];
      items.forEach((it, n) => {
        const u = -9 + n * 6 + R(-1, 1), [x, z, ry] = side(s, u), dx = Math.sin(ry), dz = Math.cos(ry);
        // benches and bus stops are places for pedestrians to sit and wait (people.js); f faces the road
        if (it === 'bench') spots.push({ kind: 'sit', x, z, f: ry + Math.PI, cx, cz, side: s });
        else if (it === 'bus') for (const k of [-1, 1]) spots.push({ kind: 'stop', x: x + Math.cos(ry) * k * 2.4 - dx * .1, z: z - Math.sin(ry) * k * 2.4 - dz * .1, f: ry + Math.PI, cx, cz, side: s });
        // detailed models from streetProps.js when they loaded; the same spots and random draws either way
        if (ctx.detail && it !== 'tree') {
          if (it === 'hydrant') { ctx.detail('hydrant', x, z, ry); solidBox(x, z, .35, .35, .9, false); }
          else if (it === 'bin') { ctx.detail('bin', x, z, ry); solidBox(x, z, .6, .6, 1.1, false); }
          else if (it === 'bench') { ctx.detail('bench', x, z, ry + Math.PI); solidBox(x, z, Math.abs(dz) > .5 ? 1.8 : .6, Math.abs(dz) > .5 ? .6 : 1.8, .9, false); }
          else if (it === 'bus') { const bx = x - dx * .5, bz = z - dz * .5; ctx.detail('shelter', bx, bz, ry + Math.PI); solidBox(bx + dx * .62, bz + dz * .62, Math.abs(dz) > .5 ? 3.4 : .2, Math.abs(dz) > .5 ? .2 : 3.4, 2.4, false); }
          return;
        }
        if (it === 'hydrant') { put(g, 'hydrant', M_.hydrant, x, .5, z, .32, .65, .32, null, 0, cyl8); put(g, 'hydrantCap', M_.hydrant, x, .86, z, .22, .14, .22, null, 0, cyl8); solidBox(x, z, .35, .35, .9, false); }
        else if (it === 'bin') { put(g, 'bin', M_.green, x, .65, z, .6, .95, .6, null, 0, cyl8); solidBox(x, z, .6, .6, 1.1, false); }
        else if (it === 'bench') { put(g, 'benchSeat', M_.wood, x, .62, z, 1.8, .1, .5, null, ry); put(g, 'benchBack', M_.wood, x - dx * .22, .95, z - dz * .22, 1.8, .45, .08, null, ry); put(g, 'benchLeg', M_.pole, x, .4, z, 1.6, .4, .4, null, ry); solidBox(x, z, Math.abs(dz) > .5 ? 1.8 : .6, Math.abs(dz) > .5 ? .6 : 1.8, .7, false); }
        else if (it === 'tree') ctx.tree(x - dx * .3, z - dz * .3, .18);
        else if (it === 'bus') {
          const w = 4, bx = x - dx * .5, bz = z - dz * .5;
          put(g, 'busRoof', M_.white2, bx, 2.7, bz, w, .12, 1.6, null, ry); put(g, 'busBack', M_.glassP, bx - dx * .75, 1.55, bz - dz * .75, w, 2.2, .05, null, ry);
          for (const k of [-1, 1]) put(g, 'busPost', M_.pole, bx - dx * .75 + Math.cos(ry) * k * w / 2, 1.45, bz - dz * .75 - Math.sin(ry) * k * w / 2, .1, 2.5, .1, null, ry);
          put(g, 'benchSeat', M_.wood, bx - dx * .4, .6, bz - dz * .4, 2.6, .1, .45, null, ry);
          put(g, 'busSign', M_.yellow, bx + Math.cos(ry) * 2.6, 2.4, bz - Math.sin(ry) * 2.6, .6, .6, .06, null, ry);
          solidBox(bx - dx * .75, bz - dz * .75, Math.abs(dz) > .5 ? w : .2, Math.abs(dz) > .5 ? .2 : w, 2.8, false);
        }
      });
    }
    stamp(g);
  }
  // Traffic lights at two corners of every crossing, and zebra crossings on all four sides.
  function crossing(x, z) {
    const g = group();
    for (const [sx, sz] of [[1, -1], [-1, 1]]) {
      const px = x + sx * 6.9, pz = z + sz * 9.4;
      put(g, 'tlPole', M_.pole, px, 2.4, pz, .14, 4.8, .14, null, 0, cyl8);
      for (const [ry, mat] of [[sz > 0 ? 0 : Math.PI, litA], [sx > 0 ? -Math.PI / 2 : Math.PI / 2, litB]]) {
        const fx = Math.sin(ry), fz = Math.cos(ry);
        put(g, 'tlHead', M_.dark, px + fx * .2, 4.3, pz + fz * .2, .36, .9, .3, null, ry);
        const lit = M(mat === litA ? 'tlLitA' : 'tlLitB', ub, mat, px + fx * .37, 4.3, pz + fz * .37); lit.scale.set(.22, .22, .04); lit.rotation.y = ry; g.add(lit);
      }
      solidBox(px, pz, .2, .2, 4.8, false);
      // mast arms (the Southern California kind): the pole rises to 6.6 m and two arms reach out over the roads,
      // each with a signal head over the lanes, lit with the head below it
      put(g, 'tlPole', M_.pole, px, 5.7, pz, .12, 1.8, .12, null, 0, cyl8);
      put(g, 'tlArm', M_.pole, px - sx * 2.7, 6.45, pz, 5.4, .12, .12);
      put(g, 'tlArm', M_.pole, px, 6.3, pz - sz * 2.7, .12, .12, 5.4);
      for (const [ax, az, ry, mat] of [[px - sx * 4.9, pz, sz > 0 ? 0 : Math.PI, litA], [px, pz - sz * 4.9, sx > 0 ? -Math.PI / 2 : Math.PI / 2, litB]]) {
        const fx = Math.sin(ry), fz = Math.cos(ry);
        put(g, 'tlHead', M_.dark, ax, 5.85, az, .36, .9, .3, null, ry);
        put(g, 'tlBack', M_.dark, ax - fx * .17, 5.85, az - fz * .17, .62, 1.1, .03, null, ry);
        const lit = M(mat === litA ? 'tlLitA' : 'tlLitB', ub, mat, ax + fx * .17, 5.85, az + fz * .17); lit.scale.set(.22, .22, .04); lit.rotation.y = ry; g.add(lit);
      }
    }
    for (const [ax, az] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let k = -4; k <= 4; k++) {
      const along = 8.6, a = ax !== 0; // a: crossing on a road running along x
      const stripeZ = z + (a ? k * 1.25 : az * along), stripeDepth = a ? .55 : 2.4;
      // On Strand the south leg is a promenade, not a continuation of the road onto sand.
      if (stripeZ - stripeDepth / 2 >= (ctx.roadSouth ?? Infinity)) continue;
      put(g, 'zebra', M_.zebra, x + (a ? ax * along : k * 1.25), .012, stripeZ, a ? 2.4 : .55, .02, stripeDepth);
    }
    stamp(g);
  }
  // Shop awnings on the street faces of low buildings, and water tanks on some roofs.
  function dressBuilding(b) {
    const g = group(), bx = Math.round(b.x / 44) * 44, bz = Math.round(b.z / 44) * 44, base = b.top - b.h;
    if (base < 1 && b.h < 45 && rnd() < .6 && !b.glass) {   // not on glass office blocks: a thin slab on a curtain wall reads as a floating bar
      const fx = b.x >= bx ? 1 : -1, fz = b.z >= bz ? 1 : -1, col = pick(AWN);
      put(g, 'awning', M_.awning, b.x + fx * (b.w / 2 + .7), 3.4, b.z, 1.4, .14, b.d * .7, col);
      put(g, 'awning', M_.awning, b.x, 3.4, b.z + fz * (b.d / 2 + .7), b.w * .7, .14, 1.4, col);
    }
    if (b.h > 9 && b.h < 40 && rnd() < .35) {
      const x = b.x + R(-b.w / 4, b.w / 4), z = b.z + R(-b.d / 4, b.d / 4);
      for (const lx of [-.9, .9]) for (const lz of [-.9, .9]) put(g, 'tankLeg', M_.pole, x + lx, b.top + 1, z + lz, .15, 2, .15);
      put(g, 'wTank', M_.wood, x, b.top + 3.3, z, 2.6, 2.6, 2.6, null, 0, cyl);
      put(g, 'wTankTop', M_.wood, x, b.top + 4.9, z, 2.8, .8, 2.8, null, 0, new T.ConeGeometry(.5, 1, 14));
    }
    stamp(g);
  }

  return { houses, villas, port, works, docks, tower, ferris, furniture, crossing, dressBuilding, smokeStacks, yardMat: M_.concrete };
}

// ---------- traffic light cycle ----------
// Every junction runs the same 12 s cycle. Roads along z (litA heads) get green first, then roads along x
// (litB heads), each with an amber second and a short all-red gap before the other direction goes.
// axis: 'x' for traffic moving along x, 'z' for traffic moving along z. Returns 'green', 'amber' or 'red'.
export const CYCLE = 12;
let clock = 0;
const LAMP = { green: 0x2aff5a, amber: 0xffa21a, red: 0xff2a1a };
export function lightState(axis, t = clock) {
  const p = ((t % CYCLE) + CYCLE) % CYCLE - (axis === 'x' ? 6 : 0);
  return p >= 0 && p < 4.5 ? 'green' : p >= 4.5 && p < 5.5 ? 'amber' : 'red';
}
// Seconds the current phase of an axis has been running (for "don't start crossing late").
export function phaseTime(axis, t = clock) {
  const p = ((t % CYCLE) + CYCLE) % CYCLE - (axis === 'x' ? 6 : 0), q = (p + CYCLE) % CYCLE;
  return q < 4.5 ? q : q < 5.5 ? q - 4.5 : q - 5.5;
}

// ---------- animation: Ferris wheel, traffic lights, lighthouse, tower beacon ----------
const anim = {};
export function districtsTick(t, nf) {
  const w = anim.wheel;
  if (w) {
    const a = t * WHEEL.spin; w.wheel.rotation.z = a;
    w.cars.forEach((c, i) => { const b = a + i / w.cars.length * Math.PI * 2; c.position.set(w.x + Math.cos(b) * w.R, w.hub + Math.sin(b) * w.R - 1.4, w.z); });
    w.rimMat.emissiveIntensity = nf * (1.6 + Math.sin(t * 3) * .4);
  }
  // traffic lights: one 12 s cycle for the whole city (see lightState)
  clock = t; litA.emissive.setHex(LAMP[lightState('z', t)]); litB.emissive.setHex(LAMP[lightState('x', t)]);
  litA.emissiveIntensity = litB.emissiveIntensity = 1.2 + nf * 1.5;
  if (anim.lighthouse) { anim.lighthouse.pivot.rotation.y = t * .8; anim.lighthouse.beam.material.opacity = nf * .1; }
  if (anim.beacon) anim.beacon.material.emissiveIntensity = (Math.sin(t * 3) > .6 ? 3 : .2) * (.3 + nf);
}
