// Lighter passes on one short stretch each of Midtown and Downtown, in the same spirit as the Old Mission block
// (oldMission.js) but each with its own character, so the three districts read differently without the minimap:
//   - Midtown (the block at -88, 44): where people live and shop. Coral Laundry (the storefront kit's laundromat,
//     unchanged), Palma Market with produce crates out front, and Seabright Auto Repair with its roll-up door
//     and tyres stacked by it. A radio playing in the repair shop and the odd impact wrench.
//   - Downtown: the city side. Transit maps of the 12 Loop with the city seal on the bus shelters, a civic
//     wayfinding sign at Sunreach Ave and Coral St, and a loading bay with its sign at the bank's back door.
// Each stretch is built the first time the player comes within 260 m of it (world.js). Buildings, collision and the
// city plan are unchanged; props get small boxes of their own.
import { T, std, srgb } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, addBox, nf, bldgs, P, HB } from './world.js';
import { spots } from './districts.js';
import { S, plPos } from './state.js';
import { sfx } from './audio.js';

export const STRETCH = { midtown: { x: -88, z: 44 }, downtown: { x: 0, z: -22 } };
export const lsStats = { midtown: null, downtown: null };
const glow = [];
const rnd = (s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(4404);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 4; return t; }
function seal(g, x, y, r, col = '#c9a85c', bg = '#20403a') {   // the city seal: a sun over three waves (as on the Old Mission plaque)
  g.save(); g.translate(x, y); g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, r * .82, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); g.arc(0, r * .14, r * .34, Math.PI, 0); g.fill(); g.strokeStyle = col; g.lineWidth = Math.max(2, r * .07);
  for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = -r * .6; x <= r * .6; x += 2) g.lineTo(x, r * (.32 + k * .16) + Math.sin(x / (r * .09)) * r * .04); g.stroke(); } g.restore();
}
// the street-facing walls of a block's buildings: [building, nx, nz, wall x, wall z, length], longest first
function walls(cx, cz, masonry = true) {
  const out = [];
  for (const b of bldgs) {
    if (Math.round(b.x / P) * P !== cx || Math.round(b.z / P) * P !== cz || (masonry && b.glass) || (b.base ?? .18) > .3) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const wx = b.x + nx * b.w / 2, wz = b.z + nz * b.d / 2, edge = nx ? cx + nx * HB : cz + nz * HB;
      if (Math.abs((nx ? wx : wz) - edge) <= 4.5) out.push([b, nx, nz, wx, wz, nx ? b.d : b.w]);
    }
  }
  return out.sort((a, b) => b[5] - a[5]);
}
function hideShopAt(wx, wz, nx) {   // the generic shopfront plane on that wall
  scene.traverse(o => { if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.height === 3.6 && (nx ? Math.abs(o.position.x - wx) < .2 && Math.abs(o.position.z - wz) < 6 : Math.abs(o.position.z - wz) < .2 && Math.abs(o.position.x - wx) < 6)) o.visible = false; });
}
function merged(B) { let n = 0; for (const [mat, gs] of B) { const m = new T.Mesh(mergeGeometries(gs), mat); m.castShadow = m.receiveShadow = true; scene.add(m); n += gs.length; } return n; }

// ---------- Midtown ----------
function marketSign() {
  return canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#c8452f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6e7c1'; g.textAlign = 'center';
    g.font = 'bold 96px "DejaVu Sans", Arial, sans-serif'; g.fillText('PALMA MARKET', w / 2, 104);
    g.font = '32px "DejaVu Sans", Arial, sans-serif'; g.fillText('GROCERIES · PRODUCE · BAKERY · LOTTO', w / 2, 160);
  });
}
function repairSign() {
  return canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#1d2b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2b22b'; g.fillRect(0, h - 18, w, 18); g.fillStyle = '#ffffff'; g.textAlign = 'center';
    g.font = 'bold 84px "DejaVu Sans", Arial, sans-serif'; g.fillText('SEABRIGHT AUTO REPAIR', w / 2, 96);
    g.fillStyle = '#f2b22b'; g.font = 'bold 34px "DejaVu Sans", Arial, sans-serif'; g.fillText('TIRES  ·  BRAKES  ·  SMOG  ·  OIL', w / 2, 148);
  });
}
function rollDoor() {
  return canvasTex(256, 256, (g, w, h) => { for (let y = 0; y < h; y += 8) { g.fillStyle = y % 16 ? '#8e9396' : '#a3a8ab'; g.fillRect(0, y, w, 8); } g.fillStyle = 'rgba(40,36,30,.35)'; g.fillRect(0, h - 40, w, 40); });
}
async function midtown() {
  const { x: cx, z: cz } = STRETCH.midtown, W = walls(cx, cz), st = { bays: 0, props: 0, walls: W.length };
  if (W.length < 3) { lsStats.midtown = st; return; }
  const [laund, market, repair] = W;
  // Coral Laundry: the kit's bay as it comes
  const kit = await new GLTFLoader().loadAsync(new URL('../assets/props/old-mission/coral-laundry.glb', import.meta.url).href).then(d => d.scene, () => null);
  if (kit) {
    const [, nx, nz, wx, wz] = laund; hideShopAt(wx, wz, nx);
    kit.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (/sign/i.test(o.material.name)) { o.material = o.material.clone(); o.material.emissive.set(0xffffff); o.material.emissiveMap = o.material.map; glow.push([o.material, .8, 0]); }
      if (/glass/i.test(o.material.name)) { o.material = o.material.clone(); o.material.emissive.set(0xdff0ff); glow.push([o.material, .5, 0]); } });   // laundromats stay lit late
    kit.position.set(wx + nx * .05, .18, wz + nz * .05); kit.rotation.y = Math.atan2(nx, nz); scene.add(kit); st.bays++;
  }
  const B = new Map(), add = (geo, mat, x, y, z, ry = 0) => { const g = geo.clone(); if (ry) g.rotateY(ry); g.translate(x, y, z); (B.get(mat) || B.set(mat, []).get(mat)).push(g.index ? g.toNonIndexed() : g); };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), at = (wx, wz, nx, nz, u, d) => [wx + nx * d + nz * u, wz + nz * d - nx * u];
  // Palma Market: a lit sign band, and produce crates under it either side of the door
  {
    const [, nx, nz, wx, wz, len] = market, ry = Math.atan2(nx, nz);
    const sm = std(0xffffff, { map: marketSign(), emissive: 0xffffff, emissiveIntensity: 0, roughness: .5 }); sm.emissiveMap = sm.map; glow.push([sm, .8, .05]);
    const s = new T.Mesh(new T.PlaneGeometry(Math.min(len - 1, 7), 1.3), sm); const [sx, sz] = at(wx, wz, nx, nz, 0, .16); s.position.set(sx, 4.4, sz); s.rotation.y = ry; scene.add(s);
    const crate = std(0x9b7a4e, { roughness: .9 }), fruit = [std(0xe08a1e, { roughness: .6 }), std(0x7cae3a, { roughness: .6 }), std(0xc4302b, { roughness: .6 }), std(0xf0d24a, { roughness: .6 })];
    for (const u of [-2.4, -1.6, 1.6, 2.4]) {
      const [x, z] = at(wx, wz, nx, nz, u, .45); add(box(.7, .5, .5), crate, x, .43, z, ry);
      const [x2, z2] = at(wx, wz, nx, nz, u, .4); add(box(.62, .12, .42), fruit[Math.floor(rnd() * 4)], x2, .74, z2, ry);
      st.props += 2;
    }
    for (const s of [-1, 1]) { const [x, z] = at(wx, wz, nx, nz, s * 2, .45); const hx = Math.abs(nx) ? .25 : 1.2, hz = Math.abs(nx) ? 1.2 : .25; addBox({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top: .9 }); }
  }
  // Seabright Auto Repair: roll-up door, sign, a stack of tyres and an oil drum
  {
    const [, nx, nz, wx, wz] = repair, ry = Math.atan2(nx, nz); hideShopAt(wx, wz, nx);
    const door = new T.Mesh(new T.PlaneGeometry(3.4, 3), std(0xffffff, { map: rollDoor(), metalness: .4, roughness: .55 })); const [dx, dz] = at(wx, wz, nx, nz, 0, .03); door.position.set(dx, .18 + 1.5, dz); door.rotation.y = ry; scene.add(door);
    const sm = std(0xffffff, { map: repairSign(), emissive: 0xffffff, emissiveIntensity: 0, roughness: .5 }); sm.emissiveMap = sm.map; glow.push([sm, .5, 0]);
    const s = new T.Mesh(new T.PlaneGeometry(5.2, 1), sm); const [sx, sz] = at(wx, wz, nx, nz, 0, .05); s.position.set(sx, 4.1, sz); s.rotation.y = ry; scene.add(s);
    const tyre = std(0x18191b, { roughness: .9 }), drum = std(0x2f5d8a, { metalness: .4, roughness: .5 });
    const [tx, tz] = at(wx, wz, nx, nz, 2.6, .45); for (let k = 0; k < 4; k++) add(new T.TorusGeometry(.3, .11, 8, 16).rotateX(Math.PI / 2), tyre, tx, .29 + k * .2, tz);
    const [ox, oz] = at(wx, wz, nx, nz, -2.6, .42); add(new T.CylinderGeometry(.29, .29, .88, 14), drum, ox, .62, oz);
    addBox({ x0: tx - .42, x1: tx + .42, z0: tz - .42, z1: tz + .42, top: 1.1 }); addBox({ x0: ox - .3, x1: ox + .3, z0: oz - .3, z1: oz + .3, top: 1.06 });
    st.props += 5; lsStats.repairAt = [tx, tz];
  }
  merged(B);
  lsStats.midtown = st;
}

// ---------- Downtown ----------
function transitMap() {
  return canvasTex(512, 768, (g, w, h) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#16807a'; g.fillRect(0, 0, w, 120);
    seal(g, 66, 60, 42, '#f0b429', '#16807a');
    g.fillStyle = '#fff'; g.font = 'bold 44px "DejaVu Sans", Arial, sans-serif'; g.fillText('SUNREACH', 124, 54); g.font = '30px "DejaVu Sans", Arial, sans-serif'; g.fillText('TRANSIT', 124, 96);
    g.fillStyle = '#16807a'; g.font = 'bold 52px "DejaVu Sans", Arial, sans-serif'; g.fillText('12 LOOP', 40, 190);
    g.fillStyle = '#333'; g.font = '24px "DejaVu Sans", Arial, sans-serif'; g.fillText('Every 6 min · 5 AM – 1 AM', 40, 228);
    // the loop, as on the map: Bayfront Ave, Coral St, Sunreach Ave, Marigold St
    const X0 = 120, X1 = 400, Y0 = 290, Y1 = 620; g.strokeStyle = '#16807a'; g.lineWidth = 14; g.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
    g.fillStyle = '#222'; g.font = '20px "DejaVu Sans", Arial, sans-serif';
    g.save(); g.translate(X0 - 18, (Y0 + Y1) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('BAYFRONT AVE', 0, 0); g.restore();
    g.save(); g.translate(X1 + 30, (Y0 + Y1) / 2); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillText('SUNREACH AVE', 0, 0); g.restore();
    g.textAlign = 'center'; g.fillText('MARIGOLD ST', (X0 + X1) / 2, Y0 - 16); g.fillText('CORAL ST', (X0 + X1) / 2, Y1 + 30);
    g.fillStyle = '#f0b429'; g.fillRect(X0 + 70, Y0 + 70, 80, 90); g.fillStyle = '#555'; g.fillRect(X0 + 150, Y0 + 190, 110, 100);
    g.fillStyle = '#222'; g.font = 'bold 18px "DejaVu Sans", Arial, sans-serif'; g.fillText('TOWER', X0 + 110, Y0 + 120); g.fillStyle = '#fff'; g.fillText('BANK', X0 + 205, Y0 + 245);
    for (const [x, y] of [[X1, Y0 + 90], [X1, Y1 - 80], [(X0 + X1) / 2, Y0]]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); g.strokeStyle = '#16807a'; g.lineWidth = 5; g.stroke(); }
    g.fillStyle = '#c8452f'; g.beginPath(); g.arc(X1, Y0 + 90, 9, 0, 7); g.fill(); g.fillStyle = '#c8452f'; g.font = 'bold 20px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'right'; g.fillText('YOU ARE HERE', X1 - 18, Y0 + 96);
    g.fillStyle = '#666'; g.font = '18px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('City of Sunreach Bay · Department of Transportation', w / 2, h - 30);
  });
}
function wayfinding() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#1f3d36'; g.fillRect(0, 0, w, h); seal(g, w / 2, 70, 46);
    g.fillStyle = '#f2ead6'; g.font = 'bold 36px "DejaVu Sans", Arial, sans-serif'; g.textAlign = 'left';
    [['↑', 'CITY HALL ANNEX'], ['↑', 'Sunreach Tower'], ['←', 'Bayfront Clinic'], ['↓', 'Coral Strand · Beach'], ['→', 'Port Sunreach']].forEach(([a, t], i) => { g.fillText(a, 34, 180 + i * 66); g.font = i ? '32px "DejaVu Sans", Arial, sans-serif' : 'bold 34px "DejaVu Sans", Arial, sans-serif'; g.fillText(t, 92, 180 + i * 66); });
  });
}
function loadingSign() {
  return canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b3261e'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#b3261e'; g.textAlign = 'center'; g.font = 'bold 44px "DejaVu Sans", Arial, sans-serif'; g.fillText('LOADING', w / 2, 74); g.fillText('ZONE', w / 2, 122);
    g.fillStyle = '#222'; g.font = 'bold 30px "DejaVu Sans", Arial, sans-serif'; g.fillText('6 AM – 10 AM', w / 2, 180); g.font = '24px "DejaVu Sans", Arial, sans-serif'; g.fillText('COMMERCIAL', w / 2, 220); g.fillText('VEHICLES ONLY', w / 2, 252);
    g.font = '18px "DejaVu Sans", Arial, sans-serif'; g.fillText('Tow-away · City of Sunreach Bay', w / 2, 296);
  });
}
function downtown() {
  const st = { maps: 0, signs: 0 }, pole = std(0x3a3f44, { metalness: .6, roughness: .4 });
  // a transit map at the end of each Downtown bus shelter (one per shelter, at its first spot)
  const mapMat = std(0xffffff, { map: transitMap(), emissive: 0xffffff, emissiveIntensity: 0, roughness: .4 }); mapMat.emissiveMap = mapMat.map; glow.push([mapMat, .6, .04]);
  const seen = new Set();
  for (const sp of spots) {
    if (sp.kind !== 'stop' || Math.hypot(sp.cx, sp.cz + 22) > 70) continue;
    const key = sp.cx + ',' + sp.cz + ',' + sp.side; if (seen.has(key)) continue; seen.add(key);
    const same = spots.filter(o => o.kind === 'stop' && o.cx === sp.cx && o.cz === sp.cz && o.side === sp.side);
    const [nx, nz] = [[0, -1], [0, 1], [-1, 0], [1, 0]][sp.side], fx = -nz, fz = nx;   // along the kerb
    const mx = same.reduce((a, o) => a + o.x, 0) / same.length, mz = same.reduce((a, o) => a + o.z, 0) / same.length;
    const x = mx + fx * 3.2 + nx * .2, z = mz + fz * 3.2 + nz * .2;
    const m = new T.Mesh(new T.BoxGeometry(.9, 1.35, .06), [pole, pole, pole, pole, mapMat, mapMat]); m.position.set(x, .18 + 1.25, z); m.rotation.y = Math.atan2(fx, fz) + Math.PI / 2; m.castShadow = true; scene.add(m);
    const leg = new T.Mesh(new T.BoxGeometry(.08, .6, .08), pole); leg.position.set(x, .18 + .3, z); scene.add(leg);
    addBox({ x0: x - .45, x1: x + .45, z0: z - .45, z1: z + .45, top: 2 }); st.maps++;
  }
  // civic wayfinding at Sunreach Ave and Coral St (the bank's south-east corner), facing the avenue
  { const x = 14.6, z = 12.6, wm = std(0xffffff, { map: wayfinding(), roughness: .5 });
    const p = new T.Mesh(new T.CylinderGeometry(.06, .06, 3.2, 8), pole); p.position.set(x, .18 + 1.6, z); scene.add(p);
    const s = new T.Mesh(new T.BoxGeometry(1.1, 1.1, .05), [pole, pole, pole, pole, wm, wm]); s.position.set(x, 2.55, z); s.rotation.y = -Math.PI / 4; s.castShadow = true; scene.add(s);
    addBox({ x0: x - .12, x1: x + .12, z0: z - .12, z1: z + .12, top: 3.3 }); st.signs++; }
  // a loading bay at the bank's back door, on Sunreach Ave (its front faces Bayfront Ave): the sign, and 12 m of yellow kerb
  { const x = 15.4, z = -6, ls = std(0xffffff, { map: loadingSign(), roughness: .5 });
    const p = new T.Mesh(new T.CylinderGeometry(.05, .05, 2.8, 8), pole); p.position.set(x, .18 + 1.4, z); scene.add(p);
    const s = new T.Mesh(new T.BoxGeometry(.5, .62, .03), [pole, pole, pole, pole, ls, ls]); s.position.set(x, 2.5, z); s.rotation.y = Math.PI / 2; scene.add(s);
    const kerb = new T.Mesh(new T.BoxGeometry(.06, .17, 12), std(0xe3b52a, { roughness: .7 })); kerb.position.set(16.02, .09, -2); scene.add(kerb);
    addBox({ x0: x - .1, x1: x + .1, z0: z - .1, z1: z + .1, top: 3 }); st.signs++; }
  lsStats.downtown = st;
}

// ---------- per frame ----------
const built = {}; let wrenchT = 4, radioT = 0, ambT = 0;
export function stretchesTick(dt) {
  const Pl = plPos();
  for (const k in STRETCH) if (!built[k] && Math.hypot(Pl.x - STRETCH[k].x, Pl.z - STRETCH[k].z) < 260) { built[k] = true; k === 'midtown' ? midtown() : downtown(); }
  if ((ambT -= dt) > 0) return; ambT = .25;
  const h = S.hour, l = Math.max(nf, h > 17.4 && h < 23.5 ? Math.min(1, (h - 17.4) / 1.4) : 0); for (const [m, night, day] of glow) m.emissiveIntensity = day + (night - day) * l;
  // Midtown's sound: the repair shop's radio, and an impact wrench now and then, by day
  const r = lsStats.repairAt; if (!r) return;
  const d = Math.hypot(Pl.x - r[0], Pl.z - r[1]), open = S.hour > 7.5 && S.hour < 18.5;
  if (open && d < 45 && (wrenchT -= .25) < 0) { wrenchT = 5 + rnd() * 12; sfx('wrench', r[0], r[1], .8); }
  if (open && d < 30 && (radioT -= .25) < 0) { radioT = 3.2; sfx('shopRadio', r[0], r[1], 1.5); }
}
