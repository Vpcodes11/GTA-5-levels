// Old Mission, Cormorant Ave at Strand Blvd (the block at -132, 88): an old fishing street on its way to becoming a
// tourist strip. The Mission Fish Co. still sells the morning catch from a faded shopfront, with crates and fish boxes
// at its delivery door round the corner on Seabright St and the owner's pickup at the kerb; a few doors down, towards
// the beach, the freshly painted Marea Café. Above the corner, the painted-out sign of the 1911 Mission Cannery is
// the street's landmark, with the historical society's plaque at its foot on the beach road. Salt stains at the
// foot of the walls facing the sea, patched asphalt, grime at the drain by the delivery door. At dusk the café and
// the fish shop signs come on.
// Loaded only when the player comes near (world.js), so none of this costs anything elsewhere. Buildings, their
// collision boxes and the city plan are untouched; props get small boxes of their own and leave the pavement passable.
// Shopfronts: the Old Mission Storefront Kit (original to Sunreach Bay, assets/props/old-mission/README.md).
import { T, std, srgb } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, camera, addBox, nf, bldgs } from './world.js';
import { S, plPos } from './state.js';
import { peds, upgrade } from './people.js';
import { cars, makeCar } from './cars.js';
import { sfx } from './audio.js';
import { buildStreetEdge, streetEdgeTick } from './oldMissionCorner.js';

export const BLOCK = { x: -132, z: 88 };
export const omStats = { bays: 0, props: 0, decals: 0, tris: 0, locals: 0 };
const glow = [];          // [material, intensity at night, by day]
const CAFE = { x: -120.25, z: 95.6 }, FISH = { x: -119.8, z: 80.4 }, SERVICE = { x: -122.6, z: 75.25 };

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 4; return t; }
const rnd = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(1911);

// ---------- signs ----------
function fishSign() {
  // same layout as the kit's sign (1280 x 224): sun-faded teal board, chalky lettering, older than the café's
  return canvasTex(1280, 224, (g, w, h) => {
    g.fillStyle = '#3f6f70'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '235,228,205' : '30,50,52'},${rnd() * .08})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 40, 1 + rnd() * 6); }
    g.strokeStyle = '#d9cfb0'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 2; g.strokeRect(28, 28, w - 56, h - 56);
    g.fillStyle = '#eee5c8'; g.textAlign = 'center'; g.font = 'bold 92px "DejaVu Serif", Georgia, serif'; g.fillText('MISSION FISH CO.', w / 2, 118);
    g.font = '30px "DejaVu Sans", Arial, sans-serif'; g.fillText('FRESH CATCH DAILY  ·  SINCE 1934', w / 2, 172);
    // a fish either side
    for (const s of [-1, 1]) { g.save(); g.translate(w / 2 + s * 540, 104); g.scale(s, 1); g.beginPath(); g.ellipse(0, 0, 40, 16, 0, 0, Math.PI * 2); g.moveTo(34, 0); g.lineTo(58, -16); g.lineTo(58, 16); g.closePath(); g.fill(); g.restore(); }
  });
}
function ghostSign() {
  // the painted-out cannery sign: brick-red ground and cream letters, mostly weathered away
  return canvasTex(1024, 640, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(132,64,48,.55)'; g.fillRect(20, 20, w - 40, h - 40);
    g.fillStyle = 'rgba(236,222,190,.7)'; g.textAlign = 'center';
    g.font = 'bold 120px "DejaVu Serif", Georgia, serif'; g.fillText('MISSION', w / 2, 170); g.fillText('CANNERY CO.', w / 2, 300);
    g.font = 'bold 58px "DejaVu Sans", Arial, sans-serif'; g.fillText('SARDINES · TUNA · ANCHOVY', w / 2, 420);
    g.font = '46px "DejaVu Serif", Georgia, serif'; g.fillText('SUNREACH BAY  —  EST. 1911', w / 2, 520);
    // weathering: knock the paint back in blotches and streaks, more towards the bottom
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) { const y = rnd() * h; g.fillStyle = `rgba(0,0,0,${.15 + rnd() * .5 * (y / h)})`; g.beginPath(); g.ellipse(rnd() * w, y, 3 + rnd() * 26, 2 + rnd() * 10, rnd() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 60; i++) { const x = rnd() * w; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, rnd() * h * .5, 2 + rnd() * 4, h); }
    g.globalCompositeOperation = 'source-over';
  });
}
function plaque() {
  return canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#20403a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a85c'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    // the city seal: a sun over three waves
    g.save(); g.translate(w / 2, 82); g.fillStyle = '#c9a85c'; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); g.fillStyle = '#20403a'; g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill();
    g.fillStyle = '#c9a85c'; g.beginPath(); g.arc(0, 6, 15, Math.PI, 0); g.fill(); g.strokeStyle = '#c9a85c'; g.lineWidth = 3;
    for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = -26; x <= 26; x += 2) g.lineTo(x, 14 + k * 7 + Math.sin(x / 4) * 2); g.stroke(); } g.restore();
    g.fillStyle = '#e8dcb8'; g.textAlign = 'center'; g.font = 'bold 34px "DejaVu Serif", Georgia, serif'; g.fillText('MISSION CANNERY BUILDING', w / 2, 175);
    g.font = '24px "DejaVu Sans", Arial, sans-serif'; g.fillText('Built 1911 to pack the sardine catch.', w / 2, 215); g.fillText('Canning ended 1958.', w / 2, 245);
    g.font = 'italic 20px "DejaVu Serif", Georgia, serif'; g.fillText('Sunreach Bay Historical Society', w / 2, 288);
  });
}
function serviceSign() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#e9e4d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#3f6f70'; g.fillRect(0, 0, w, 60);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 34px "DejaVu Sans", Arial, sans-serif'; g.fillText('MISSION FISH CO.', w / 2, 42);
    g.fillStyle = '#222'; g.font = 'bold 40px "DejaVu Sans", Arial, sans-serif'; g.fillText('DELIVERIES', w / 2, 120);
    g.font = '28px "DejaVu Sans", Arial, sans-serif'; g.fillText('5 – 10 AM  ·  RING BELL', w / 2, 170); g.fillText('KEEP DOOR CLEAR', w / 2, 214);
  });
}

// ---------- decals: salt, patches, grime ----------
function decalTex(kind) {
  return canvasTex(256, 256, (g, w, h) => {
    if (kind === 'patch') { g.fillStyle = 'rgba(30,31,34,.9)'; g.beginPath(); for (let a = 0; a < 6.28; a += .5) { const r = 90 + rnd() * 30; g.lineTo(w / 2 + Math.cos(a) * r * 1.2, h / 2 + Math.sin(a) * r * .7); } g.fill(); g.strokeStyle = 'rgba(15,15,16,.9)'; g.lineWidth = 5; g.stroke(); }
    if (kind === 'salt') { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(236,232,220,.75)'); gr.addColorStop(.5, 'rgba(236,232,220,.3)'); gr.addColorStop(1, 'rgba(236,232,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * .6})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 18, 2 + rnd() * 40); } }
    if (kind === 'grime') { const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(28,30,24,.8)'); gr.addColorStop(1, 'rgba(28,30,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 20; i++) { g.strokeStyle = 'rgba(20,22,18,.5)'; g.lineWidth = 2 + rnd() * 4; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(rnd() * w, rnd() * h); g.stroke(); } }
  });
}
function decals() {
  const mats = {}, list = { patch: [], salt: [], grime: [] }, o = new T.Object3D();
  for (const k in list) mats[k] = new T.MeshStandardMaterial({ map: decalTex(k), transparent: true, depthWrite: false, roughness: k === 'grime' ? .5 : .95, polygonOffset: true, polygonOffsetFactor: -2 });
  // patched asphalt along Cormorant Ave by the block, and on Seabright St at the delivery door
  for (const [x, z, sx, sz, r] of [[-106.4, 74, 3.2, 1.8, .2], [-108.2, 86, 2.4, 1.6, 1.1], [-105.5, 97, 4, 2.2, -.3], [-112.6, 80, 1.6, 1.1, .7], [-121, 69.8, 2.6, 1.4, 0], [-113.2, 104, 2.2, 1.5, .5]]) {
    o.position.set(x, .012, z); o.rotation.set(-Math.PI / 2, 0, r); o.scale.set(sx, sz, 1); o.updateMatrix(); list.patch.push(o.matrix.clone());
  }
  // salt stains at the foot of the walls that face the sea (the south faces on Strand Blvd) and the corner
  for (const b of bldgs) {
    if (Math.round(b.x / 44) * 44 !== BLOCK.x || Math.round(b.z / 44) * 44 !== BLOCK.z) continue;
    const south = b.z + b.d / 2; if (south < BLOCK.z + 6) continue;
    for (let x = b.x - b.w / 2 + .6; x < b.x + b.w / 2 - .6; x += 1.6) { o.position.set(x, .18 + .45, south + .04); o.rotation.set(0, 0, 0); o.scale.set(1.7, .9 + rnd() * .5, 1); o.updateMatrix(); list.salt.push(o.matrix.clone()); }
  }
  for (let z = 89; z < 100.5; z += 1.6) { o.position.set(CAFE.x + .04, .18 + .4, z); o.rotation.set(0, Math.PI / 2, 0); o.scale.set(1.7, .8, 1); o.updateMatrix(); list.salt.push(o.matrix.clone()); }
  // grime: where the fish boxes are hosed down, by the drain at the delivery door
  for (const [x, z, s] of [[SERVICE.x + .6, 73.6, 2.2], [SERVICE.x - .9, 73.1, 1.4], [-117.2, 74.2, 1.2]]) { o.position.set(x, .19, z); o.rotation.set(-Math.PI / 2, 0, rnd() * 3); o.scale.set(s, s, 1); o.updateMatrix(); list.grime.push(o.matrix.clone()); }
  const geo = new T.PlaneGeometry(1, 1);
  for (const k in list) { const im = new T.InstancedMesh(geo, mats[k], list[k].length); list[k].forEach((m, i) => im.setMatrixAt(i, m)); im.receiveShadow = true; scene.add(im); omStats.decals += list[k].length; }
}

// ---------- the delivery door on Seabright St ----------
function serviceSide() {
  hideShop('z', SERVICE.z, -131, -119);   // this side of the fish shop is its back: no shop window here
  const B = new Map(), add = (geo, mat, x, y, z, ry = 0) => { const g = geo.clone(); if (ry) g.rotateY(ry); g.translate(x, y, z); (B.get(mat) || B.set(mat, []).get(mat)).push(g.index ? g.toNonIndexed() : g); };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const wood = std(0x8b6a44, { roughness: .9 }), woodDark = std(0x5e4a33, { roughness: .9 }), foam = std(0xf1f2ee, { roughness: .8 }), lid = std(0x2f6fa0, { roughness: .6 }),
    steel = std(0x5d6468, { metalness: .6, roughness: .45 }), rubber = std(0x1c1d1f, { roughness: .85 }), hose = std(0x2c8a4a, { roughness: .6 });
  const zw = SERVICE.z, out = -1;   // the wall is at z = 75.25; the pavement is on its north side (-z)
  // the door, its step and a bell
  add(box(1.2, 2.3, .08), steel, SERVICE.x, .18 + 1.15, zw - .04);
  add(box(1.5, .12, .5), std(0x9a958c, { roughness: .9 }), SERVICE.x, .24, zw - .25);
  add(box(.1, .1, .06), std(0xc9a14a, { metalness: .7, roughness: .3 }), SERVICE.x + .8, 1.45, zw - .06);
  // stacked wooden crates and a pallet, west of the door
  const cx = SERVICE.x - 1.6;
  add(box(1.2, .14, 1.0), woodDark, cx, .25, zw - .6);
  for (const [dx, dy, r] of [[-.3, .5, .05], [.3, .5, -.04], [0, .92, .12]]) add(box(.55, .38, .42), wood, cx + dx, dy, zw - .6, r);
  // white fish boxes with blue lids, east of the door, two stacks
  for (const [dx, n] of [[1.25, 3], [1.95, 2]]) for (let k = 0; k < n; k++) { add(box(.62, .26, .42), foam, SERVICE.x + dx, .31 + k * .27, zw - .32); add(box(.64, .03, .44), lid, SERVICE.x + dx, .45 + k * .27, zw - .32); }
  // a hose reel on the wall
  add(new T.CylinderGeometry(.22, .22, .12, 14).rotateX(Math.PI / 2), hose, SERVICE.x + 2.7, 1.1, zw - .1); add(box(.08, .5, .08), steel, SERVICE.x + 2.7, .85, zw - .06);
  // a grey bin for the trimmings
  add(new T.CylinderGeometry(.3, .27, .8, 14), rubber, SERVICE.x - 3, .58, zw - .4);
  for (const [mat, gs] of B) { const m = new T.Mesh(mergeGeometries(gs), mat); m.castShadow = m.receiveShadow = true; scene.add(m); omStats.props += gs.length; omStats.tris += m.geometry.attributes.position.count / 3; }
  // the sign on the door
  const s = new T.Mesh(new T.PlaneGeometry(.6, .3), std(0xffffff, { map: serviceSign(), roughness: .6 })); s.position.set(SERVICE.x, 1.75, zw - .09); s.rotation.y = Math.PI; scene.add(s);
  // small boxes: crates and fish boxes; the door itself stays clear
  addBox({ x0: cx - .62, x1: cx + .62, z0: zw - 1.12, z1: zw, top: 1.2 });
  addBox({ x0: SERVICE.x + .9, x1: SERVICE.x + 2.3, z0: zw - .56, z1: zw, top: 1.0 });
  addBox({ x0: SERVICE.x - 3.32, x1: SERVICE.x - 2.68, z0: zw - .72, z1: zw - .08, top: 1 });
}

// ---------- landmark ----------
function landmark() {
  // the tall building behind the corner: its east wall shows above the café's roof from Cormorant Ave and the beach
  const b = bldgs.find(q => Math.abs(q.x + 138.5) < 1.5 && Math.abs(q.z - 95.4) < 1.5);
  if (b) {
    const x = b.x + b.w / 2 + .03, y0 = Math.max(6.2, b.base + 6), top = b.top - .8, w = Math.min(b.d - .8, 8.8), h = Math.min(top - y0, 5.4);
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: ghostSign(), transparent: true, roughness: .95, polygonOffset: true, polygonOffsetFactor: -1 }));
    m.position.set(x, y0 + h / 2, b.z); m.rotation.y = Math.PI / 2; scene.add(m);
    // the plaque on its beach-road front, above the shop's ledge
    const pl = new T.Mesh(new T.BoxGeometry(.9, .56, .04), [0, 0, 0, 0, 1, 0].map(i => i ? std(0xffffff, { map: plaque(), roughness: .5, metalness: .2 }) : std(0x1c3631)));
    pl.position.set(b.x + 2.2, 4.5, b.z + b.d / 2 + .03); scene.add(pl);
  }
}

// hide the generic shopfront the detail pass put on a wall (a 3.6 m plane at the wall): axis 'x' for an east or
// west wall at that x (between z0 and z1 along it), 'z' for a north or south wall at that z (between x0 and x1)
function hideShop(axis, at, a0, a1) {
  const other = axis === 'x' ? 'z' : 'x';
  scene.traverse(o => { if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.height === 3.6 && Math.abs(o.position[axis] - at) < .2 && o.position[other] > a0 && o.position[other] < a1) o.visible = false; });
}

// the shop awnings districts.js put on these walls are instances of one mesh: fold away the ones at these points
function hideAwnings(points) {
  const m = new T.Matrix4(), p = new T.Vector3(), zero = new T.Matrix4().makeScale(0, 0, 0);
  scene.traverse(o => {
    if (!o.isInstancedMesh) return; let hit = false;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.abs(p.y - 3.4) < .2 && points.some(([x, z]) => Math.abs(p.x - x) < .4 && Math.abs(p.z - z) < .4)) { o.setMatrixAt(i, zero); hit = true; } }
    if (hit) o.instanceMatrix.needsUpdate = true;
  });
}

// ---------- the two shopfronts ----------
async function storefronts() {
  const b1 = bldgs.find(q => Math.abs(q.x - FISH.x + 5.2) < 1.5 && Math.abs(q.z - 81.2) < 1.5), b2 = bldgs.find(q => Math.abs(q.x + 125.4) < 1.5 && Math.abs(q.z - 95.4) < 1.5);
  const pts = []; if (b1) pts.push([b1.x + b1.w / 2 + .7, b1.z], [b1.x, b1.z - b1.d / 2 - .7]); if (b2) pts.push([b2.x + b2.w / 2 + .7, b2.z]); hideAwnings(pts);
  const L = new GLTFLoader(), load = f => L.loadAsync(new URL('../assets/props/old-mission/' + f, import.meta.url).href).then(d => d.scene, () => null);
  const [cafe, fish] = await Promise.all([load('marea-cafe.glb'), load('coral-laundry.glb')]);
  const place = (root, x, z, ry) => { root.position.set(x, .18, z); root.rotation.y = ry; root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(root); omStats.bays++; root.traverse(o => { if (o.isMesh) omStats.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); };
  // Street-facing glass uses dielectric reflections, with a softer glow from the room behind it.
  const windowFinish = (mat, litColor, atNight) => {
    mat.roughness = .27; mat.metalness = 0; mat.envMapIntensity = 1.05;
    mat.emissive.set(litColor); glow.push([mat, atNight, 0]);
  };
  // hide the generic shopfront the detail pass put on these two walls (only where a kit bay now stands)
  const hide = (x, z0, z1) => hideShop('x', x, z0, z1);
  if (cafe) {
    hide(CAFE.x, 89, 101);
    cafe.traverse(o => { if (!o.isMesh) return; const n = o.material.name;
      if (/sign/i.test(n)) { o.material = o.material.clone(); o.material.emissive.set(0xffffff); o.material.emissiveMap = o.material.map; glow.push([o.material, .9, 0]); }
      if (/glass/i.test(n)) { o.material = o.material.clone(); windowFinish(o.material, 0xffbe7d, .36); } });
    place(cafe, CAFE.x + .05, CAFE.z, Math.PI / 2);
  }
  if (fish) {
    hide(FISH.x, 74, 88);
    const sign = fishSign(); sign.flipY = false;   // the kit's UVs follow glTF's convention
    fish.traverse(o => { if (!o.isMesh) return; const n = o.material.name; o.material = o.material.clone();
      if (/sign/i.test(n)) { o.material.map = sign; o.material.emissiveMap = sign; o.material.emissive.set(0xffffff); glow.push([o.material, .6, 0]); }
      // older and sea-worn: faded teal paint instead of the laundry's blue, chalkier stucco
      if (/enamel/i.test(n)) o.material.color.set(0x4f7d7a);
      if (/stucco/i.test(n)) o.material.color.multiplyScalar(.9).lerp(new T.Color(0xd8d2c0), .35);
      if (/glass/i.test(n)) { windowFinish(o.material, 0xd9e4dd, .15); } });
    place(fish, FISH.x + .05, FISH.z, Math.PI / 2);
  }
}

// ---------- the owner's pickup ----------
function parkedPickup() {
  const x = -124.6, z = 71.0;   // the kerb bay, where tidy parking puts cars (17 m from the block centre)
  if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 6)) return;
  // the traffic mix picks the body from Math.random: steer it to the pickup for this one car
  const r0 = Math.random; Math.random = () => .7; const c = makeCar(x, z, -Math.PI / 2, 'parked', 0xd9d4c3); Math.random = r0;
  c.local = 'old-mission';   // not 'keep': missions look for their own cars by that flag
}

// ---------- locals: a few of the pedestrians round here wear the working-waterfront looks ----------
const LOCAL = ['ped-18', 'ped-15', 'ped-13'], V = new T.Vector3();
let localT = 0;
function locals(dt) {
  if ((localT -= dt) > 0) return; localT = 2;
  const P = plPos(); let n = 0;
  for (const p of peds) {
    if (p.local) { n++; continue; }
    const dB = Math.hypot(p.x - BLOCK.x, p.z - BLOCK.z), dP = Math.hypot(p.x - P.x, p.z - P.z);
    if (dB > 70 || dP < 25 || n >= 4 || p.state !== 'walk') continue;
    // only while out of the camera's view, so nobody is seen to change
    V.set(p.x, 1, p.z).project(camera); if (Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1 && V.z < 1) continue;
    // swap the look while nobody is close enough to see it change
    const old = p.rig; if (old) { p.g.remove(old.obj); p.rig = null; }
    if (upgrade(p, LOCAL[n % LOCAL.length])) { p.local = true; n++; } else if (old) { p.g.add(old.obj); p.rig = old; }
  }
  omStats.locals = n;
}

// ---------- sound: the fish shop's crates, the café's cups ----------
let crateT = 3, cafeT = 1;
function sounds(dt) {
  const P = plPos();
  if ((crateT -= dt) < 0) { crateT = 6 + rnd() * 10; if (Math.hypot(P.x - SERVICE.x, P.z - SERVICE.z) < 45 && S.hour > 5 && S.hour < 15) sfx('crates', SERVICE.x - 1.6, SERVICE.z - .8, .6); }
  if ((cafeT -= dt) < 0) { cafeT = 2.5 + rnd() * 4; if (Math.hypot(P.x - CAFE.x, P.z - CAFE.z) < 30 && S.hour > 7 && S.hour < 22.5) sfx('cafe', CAFE.x + 1.5, CAFE.z, 1); }
}

// shop signs and windows come on as the light goes, ahead of the street lamps (nf), and go off after dawn
export const shopLights = () => { const h = S.hour; return Math.max(nf, h > 17.4 && h < 23.5 ? Math.min(1, (h - 17.4) / 1.4) : 0); };
let ready = false;
export async function initOldMission() {
  decals(); serviceSide(); landmark(); parkedPickup();
  buildStreetEdge(scene, bldgs);
  await storefronts();
  ready = true;
}
export function oldMissionTick(dt) {
  if (!ready) return;
  const l = shopLights(); for (const [m, night, day] of glow) m.emissiveIntensity = day + (night - day) * l;
  streetEdgeTick(camera.position, l);
  locals(dt); sounds(dt);
}
