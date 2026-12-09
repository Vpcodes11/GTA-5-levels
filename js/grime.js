// City-wide grime: the lived-in dirt that makes a street look used. Pavements get gum spots, stains, dried puddle
// marks, cracks, dead leaves and dropped flyers; gutters collect leaves and litter; the feet of walls are darkened
// by splash-back; alley walls and the yards of Ironworks and the port carry graffiti (original tags, drawn here);
// crushed cans, cups, bottles and paper lie about and black bags pile up at alley mouths.
// Everything is static and merged per texture: six draw calls for the whole city, no shadows. Its own random
// stream, so the seeded city plan is untouched.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';
import { scene, blocks, bldgs, parks, HB, P } from './world.js';

let seed = 90417;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FR = (a, b) => a + fr() * (b - a), PK = a => a[Math.floor(fr() * a.length)];
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = c => { const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 8; return t; };

// ---------------------------------------------------------------- pavement and gutter decals: a 4 x 2 atlas
function decalAtlas() {
  const [c, g] = cnv(1024, 512), cell = (i, f) => { g.save(); g.translate((i % 4) * 256, Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); f(); g.restore(); };
  const blob = (x, y, r, n = 14, j = .35) => { g.beginPath(); for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, rr = r * (1 + FR(-j, j)); k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + rr, y); } g.closePath(); };
  cell(0, () => { for (let k = 0; k < 70; k++) { const x = FR(20, 236), y = FR(20, 236), r = FR(4, 10); g.fillStyle = `rgba(${PK([40, 55, 70])},${PK([40, 52, 66])},${PK([40, 50, 62])},${FR(.5, .85)})`; blob(x, y, r, 9, .2); g.fill(); } });  // gum
  cell(1, () => { for (let k = 0; k < 3; k++) { g.fillStyle = `rgba(${PK([42, 30, 58])},${PK([34, 26, 44])},${PK([26, 20, 30])},${FR(.35, .6)})`; blob(128 + FR(-30, 30), 128 + FR(-30, 30), FR(50, 95), 20, .3); g.fill(); } });        // oil / coffee
  cell(2, () => { g.lineWidth = 7; for (let k = 0; k < 2; k++) { g.strokeStyle = `rgba(30,28,24,${FR(.3, .5)})`; blob(128, 128, FR(70, 105), 24, .18); g.stroke(); } g.fillStyle = 'rgba(30,28,24,.22)'; blob(128, 128, 90, 24, .18); g.fill(); }); // dried puddle
  cell(3, () => { g.strokeStyle = 'rgba(18,18,18,.75)'; g.lineCap = 'round'; for (let b = 0; b < 3; b++) { let x = FR(10, 60), y = FR(40, 216), a = FR(-.4, .4); g.lineWidth = FR(1.5, 3.5); g.beginPath(); g.moveTo(x, y); while (x < 246) { a += FR(-.5, .5); x += Math.cos(a) * 12; y += Math.sin(a) * 12; g.lineTo(x, y); } g.stroke(); } }); // crack
  cell(4, () => { for (let k = 0; k < 26; k++) { const x = FR(30, 226), y = FR(30, 226), a = FR(0, 6.3), s = FR(9, 18); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = PK(['#8a5a22', '#a8742e', '#6e4a1e', '#b5862e', '#5d5a22']); g.beginPath(); g.ellipse(0, 0, s, s * .45, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(40,25,10,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore(); } }); // leaves
  cell(5, () => { // flyers and receipts, trodden flat
    for (let k = 0; k < 3; k++) { g.save(); g.translate(FR(60, 196), FR(60, 196)); g.rotate(FR(0, 6.3)); const w = FR(40, 80), h = FR(55, 100); g.fillStyle = PK(['#efece2', '#f4f0e0', '#e8e2f0', '#f6e9a8', '#d8ecf4']); g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(40,40,40,.55)'; for (let y = -h / 2 + 8; y < h / 2 - 6; y += 7) g.fillRect(-w / 2 + 6, y, FR(w * .3, w - 12), 2.4); g.fillStyle = 'rgba(80,70,50,.25)'; blob(FR(-10, 10), FR(-10, 10), 14, 10, .4); g.fill(); g.restore(); } });
  cell(6, () => { for (let k = 0; k < 12; k++) { g.save(); g.translate(FR(30, 226), FR(30, 226)); g.rotate(FR(0, 6.3)); if (fr() < .7) { g.fillStyle = '#e9e2cc'; g.fillRect(-11, -2.6, 15, 5.2); g.fillStyle = '#c98a3e'; g.fillRect(4, -2.6, 6, 5.2); } else { g.fillStyle = PK(['#b8bcc2', '#c4382e', '#2f6db3']); g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); } g.restore(); } }); // butts, caps
  cell(7, () => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(22,20,16,0)'); gr.addColorStop(.5, 'rgba(22,20,16,.55)'); gr.addColorStop(1, 'rgba(22,20,16,0)'); g.fillStyle = gr; for (let k = 0; k < 4; k++) { blob(128, 128, 120, 30, .08); g.fill(); } }); // gutter grime
  return tex(c);
}
// ---------------------------------------------------------------- graffiti: a 2 x 8 atlas of original tags and pieces
const WORDS = ['ZEKO', 'MURK', 'DRIP', 'SOLE', 'VEXA', 'KRUZ', 'BAYS', 'NOVA', 'RIFT', 'OKAY', 'TEMO', 'LUXE', 'PYRO', 'SKIM', 'HAZE', 'FUNK', 'ROXI', 'GLOW'];
function graffitiAtlas() {
  const [c, g] = cnv(1024, 2048);
  const palettes = [['#f2387a', '#ffd23f', '#111'], ['#2fd5ff', '#1d2b53', '#fff'], ['#9be22d', '#173d12', '#fff'], ['#ff7a1a', '#3a1608', '#ffe9c4'], ['#ffffff', '#202020', '#e8452c'], ['#c792ff', '#2a0f45', '#9ff']];
  for (let i = 0; i < 16; i++) {
    const x0 = (i % 2) * 512, y0 = Math.floor(i / 2) * 256, word = PK(WORDS), [fill, line, hi] = PK(palettes);
    g.save(); g.translate(x0, y0); g.beginPath(); g.rect(0, 0, 512, 256); g.clip();
    if (i % 3 === 0) {
      // a piece: fat letters, outline, 3D shadow, shine and drips
      g.translate(256, 140); g.rotate(FR(-.12, .08)); g.transform(1, 0, FR(-.3, .1), 1, 0, 0);
      g.font = `900 ${FR(120, 150)}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(word, 10, 10);
      g.lineWidth = 22; g.strokeStyle = line; g.strokeText(word, 0, 0);
      const gr = g.createLinearGradient(0, -60, 0, 60); gr.addColorStop(0, hi); gr.addColorStop(.35, fill); gr.addColorStop(1, line); g.fillStyle = gr; g.fillText(word, 0, 0);
      g.lineWidth = 3; g.strokeStyle = hi; g.strokeText(word, -3, -3);
      g.fillStyle = fill; for (let d = 0; d < 6; d++) g.fillRect(FR(-180, 180), 40, 4, FR(15, 60));
    } else if (i % 3 === 1) {
      // a tag: one marker or spray stroke, quick and slanted, with a flourish under it
      g.translate(256, 128); g.rotate(FR(-.25, .1)); g.transform(1, 0, FR(-.6, -.25), 1, 0, 0);
      g.font = `italic 700 ${FR(90, 120)}px "Brush Script MT", "Segoe Script", cursive`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = FR(5, 9); g.strokeStyle = fr() < .6 ? '#101010' : fill; g.strokeText(word.toLowerCase(), 0, 0); g.fillStyle = g.strokeStyle; g.fillText(word.toLowerCase(), 0, 0);
      g.lineWidth = 6; g.beginPath(); g.moveTo(-170, 60); g.bezierCurveTo(-60, 90, 60, 30, 190, 58); g.stroke();
      for (let d = 0; d < 4; d++) g.fillRect(FR(-150, 150), FR(10, 40), 3, FR(10, 40));
    } else {
      // a throw-up: bubble outline, flat fill, quick
      g.translate(256, 135); g.rotate(FR(-.1, .1));
      g.font = `900 ${FR(105, 130)}px "Arial Rounded MT Bold", "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const w2 = word.slice(0, 3 + Math.floor(fr() * 2));
      g.lineWidth = 30; g.strokeStyle = line; g.strokeText(w2, 0, 0); g.lineWidth = 16; g.strokeStyle = hi; g.strokeText(w2, 0, 0); g.fillStyle = fill; g.fillText(w2, 0, 0);
    }
    g.restore();
    // overspray haze
    g.fillStyle = 'rgba(0,0,0,.025)'; for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(x0 + FR(60, 452), y0 + FR(40, 216), FR(10, 40), 0, 7); g.fill(); }
  }
  return tex(c);
}
function footTexture() {
  const [c, g] = cnv(16, 128), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(26,24,20,0)'); gr.addColorStop(.6, 'rgba(26,24,20,.18)'); gr.addColorStop(.92, 'rgba(26,24,20,.5)'); gr.addColorStop(1, 'rgba(26,24,20,.6)');
  g.fillStyle = gr; g.fillRect(0, 0, 16, 128); return tex(c);
}

// ---------------------------------------------------------------- geometry helpers
const o = new T.Object3D();
function quad(list, w, h, x, y, z, ry, rx, u0, v0, du, dv) {
  const q = new T.PlaneGeometry(w, h); const uv = q.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
  o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.scale.set(1, 1, 1); o.updateMatrix(); q.applyMatrix4(o.matrix); list.push(q);
}
const merged = (list, mat, order = 2) => { if (!list.length) return null; const m = new T.Mesh(mergeGeometries(list), mat); m.renderOrder = order; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return m; };
const decalMat = map => new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const inBldg = (x, z, pad = 0) => bldgs.some(b => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);

export const grimeStats = { decals: 0, graffiti: 0, foot: 0, litter: 0, bags: 0, tagAt: [] };
let built = false;
export function buildGrime() {
  if (built) return; built = true;
  const isPark = b => parks.some(([x, z]) => x === b.cx && z === b.cz);
  const core = blocks.filter(b => !b.kind && !isPark(b)), gritty = blocks.filter(b => b.kind === 'works' || b.kind === 'port');
  const cellUV = i => [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 2, 1 / 4, 1 / 2];
  // ---- pavement decals: in the ring of pavement between the building line and the kerb
  const dec = [];
  const pave = (b, n, cells) => {
    for (let k = 0; k < n; k++) {
      const side = Math.floor(fr() * 4), along = FR(-HB + .6, HB - .6), inn = FR(.5, 4.2), [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side];
      const x = b.cx + nx * (HB - inn) + nz * along, z = b.cz + nz * (HB - inn) - nx * along; if (inBldg(x, z, .2)) continue;
      const i = PK(cells), s = i === 3 ? FR(1.4, 2.8) : i === 1 || i === 2 ? FR(1, 2.2) : i === 0 ? FR(1.4, 2.6) : FR(.6, 1.2), [u0, v0, du, dv] = cellUV(i);
      quad(dec, s, s, x, .186 + k * 1e-5, z, FR(0, 6.3), -Math.PI / 2, u0, v0, du, dv);
    }
  };
  // ---- gutters: along the kerb on the road side, leaves, litter and a grime strip
  const gutter = (b, n) => {
    for (let k = 0; k < n; k++) {
      const side = Math.floor(fr() * 4), along = FR(-HB + 2, HB - 2), [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side];
      const off = HB + FR(.15, .45), x = b.cx + nx * off + nz * along, z = b.cz + nz * off - nx * along, i = fr() < .45 ? 7 : PK([4, 4, 5, 6]), [u0, v0, du, dv] = cellUV(i);
      const ry = Math.atan2(nx, nz) + (i === 7 ? Math.PI / 2 : FR(0, 6.3));
      quad(dec, i === 7 ? FR(3, 6) : FR(.6, 1.1), i === 7 ? .7 : FR(.6, 1.1), x, .012 + k * 1e-5, z, ry, -Math.PI / 2, u0, v0, du, dv);
    }
  };
  for (const b of core) { pave(b, 70, [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 6, 6]); gutter(b, 22); }
  for (const b of gritty) { pave(b, 24, [1, 1, 2, 3, 3, 5]); gutter(b, 8); }
  for (const b of blocks.filter(b => b.kind === 'houses' || b.kind === 'villas')) gutter(b, 5);
  grimeStats.decals = dec.length;
  merged(dec, decalMat(decalAtlas()));

  // ---- graffiti on alley walls (core) and on any low wall in Ironworks and the port; wall-foot grime everywhere low
  const tags = [], foot = [];
  const blockOf = (x, z) => blocks.find(b => Math.abs(x - b.cx) <= HB + .5 && Math.abs(z - b.cz) <= HB + .5);
  for (const b of bldgs) {
    const blk = blockOf(b.x, b.z); if (!blk || isPark(blk)) continue;
    const low = (b.base ?? .18) <= .3; if (!low) continue;
    const grit = blk.kind === 'works' || blk.kind === 'port', home = blk.kind === 'houses' || blk.kind === 'villas';
    for (const [nx, nz, off, len] of [[1, 0, b.w / 2, b.d], [-1, 0, b.w / 2, b.d], [0, 1, b.d / 2, b.w], [0, -1, b.d / 2, b.w]]) {
      const px = b.x + nx * off, pz = b.z + nz * off, edge = nx ? blk.cx + nx * HB : blk.cz + nz * HB, street = Math.abs((nx ? px : pz) - edge) < 4.5;
      const ry = Math.atan2(nx, nz), y0 = .18;
      // foot grime: the whole wall length, a band at the bottom
      if (!home) for (let u = -len / 2; u < len / 2 - .5; u += 4) { const w = Math.min(4, len / 2 - u); const cx = px + nz * (u + w / 2) + nx * .025, cz = pz - nx * (u + w / 2) + nz * .025; if (!inBldg(cx + nx * .3, cz + nz * .3)) quad(foot, w, FR(.6, 1.1), cx, y0 + .4, cz, ry, 0, 0, 0, 1, 1); }
      if (home || (street && !grit) || b.glass) continue;
      const nTag = fr() < (grit ? .55 : .5) ? (fr() < .35 ? 2 : 1) : 0;
      for (let t = 0; t < nTag; t++) {
        const w = FR(2.4, Math.min(4.6, len - .6)), u = FR(-len / 2 + w / 2 + .2, len / 2 - w / 2 - .2); if (!(w > 1.6)) continue;
        const x = px + nz * u + nx * .03, z = pz - nx * u + nz * .03; if (inBldg(x + nx * .5, z + nz * .5)) continue;
        const i = Math.floor(fr() * 16), h = w / 2, y = y0 + FR(.1, .5) + h / 2;
        grimeStats.tagAt.push([+x.toFixed(1), +y.toFixed(1), +z.toFixed(1), nx, nz]);
        quad(tags, w, h, x, y + t * .01, z, ry, 0, (i % 2) / 2, 1 - (Math.floor(i / 2) + 1) / 8, 1 / 2, 1 / 8);
      }
    }
  }
  grimeStats.graffiti = tags.length; grimeStats.foot = foot.length;
  merged(tags, new T.MeshStandardMaterial({ map: graffitiAtlas(), transparent: true, depthWrite: false, roughness: .82, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 3);
  merged(foot, new T.MeshBasicMaterial({ map: footTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 2);

  // ---- litter: cans, cups, bottles, paper balls, lying about on the pavement and in the gutter
  const kinds = [
    [new T.CylinderGeometry(.033, .033, .12, 8).rotateZ(Math.PI / 2), [0xc8312b, 0x2f6db3, 0xb9bec4, 0x2e7d5b, 0xe6b422], .025, .4, .05],
    [new T.CylinderGeometry(.042, .03, .11, 8).rotateZ(Math.PI / 2), [0xf2efe6, 0xffffff, 0xe8452c], .03, .3, .1],
    [new T.CylinderGeometry(.035, .035, .24, 8).rotateZ(Math.PI / 2), [0x2d5a2a, 0x5a3a18, 0xcfe6e0], .035, .25, .3],
    [new T.IcosahedronGeometry(.05, 0), [0xf4f1e8, 0xe9e4d6, 0xd8d2c0], .03, .9, .05],
  ];
  const lit = [];
  const col = new T.Color();
  const drop = (x, y, z) => {
    const [g0, cols, lift, rough, met] = PK(kinds), g = g0.clone(); o.position.set(x, y + lift, z); o.rotation.set(0, FR(0, 6.3), fr() < .3 ? FR(-.3, .3) : 0); o.scale.setScalar(FR(.85, 1.15)); o.updateMatrix(); g.applyMatrix4(o.matrix);
    col.setHex(PK(cols)); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3));
    lit.push(g.index ? g.toNonIndexed() : g);
  };
  for (const b of core) for (let k = 0; k < 30; k++) {
    const side = Math.floor(fr() * 4), along = FR(-HB + .6, HB - .6), [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side], gut = fr() < .45;
    const inn = gut ? -FR(.15, .5) : FR(.4, 4), x = b.cx + nx * (HB - inn) + nz * along, z = b.cz + nz * (HB - inn) - nx * along;
    if (!gut && inBldg(x, z, .2)) continue; drop(x, gut ? 0 : .18, z);
  }
  for (const b of gritty) for (let k = 0; k < 6; k++) { const x = b.cx + FR(-HB + 1, HB - 1), z = b.cz + (fr() < .5 ? -1 : 1) * FR(HB - 3, HB - .5); if (!inBldg(x, z, .2)) drop(x, .18, z); }
  grimeStats.litter = lit.length;
  if (lit.length) { const m = new T.Mesh(mergeGeometries(lit), std(0xffffff, { vertexColors: true, roughness: .45, metalness: .3 })); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }

  // ---- bin bags piled at alley mouths: where a gap between two buildings meets the pavement
  const bags = [], bagGeo = (() => { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 5.1 + p.getZ(i) * 3.7) * .08 + Math.sin(p.getY(i) * 7.3) * .05; p.setXYZ(i, p.getX(i) * k, Math.max(-.6, p.getY(i)) * k, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
  for (const b of core.concat(gritty)) {
    const piles = fr() < .7 ? 2 : 1;
    for (let k = 0; k < piles; k++) {
      // try spots by a building corner, on the pavement, outside every building
      for (let t = 0; t < 12; t++) {
        const bd = bldgs[Math.floor(fr() * bldgs.length)]; if (Math.abs(bd.x - b.cx) > HB || Math.abs(bd.z - b.cz) > HB) continue;
        const sx = fr() < .5 ? -1 : 1, sz = fr() < .5 ? -1 : 1, x = bd.x + sx * (bd.w / 2 + .5), z = bd.z + sz * (bd.d / 2 - .6);
        if (inBldg(x, z, .35) || Math.abs(x - b.cx) > HB - 1 || Math.abs(z - b.cz) > HB - 1) continue;
        const n = 2 + Math.floor(fr() * 4);
        for (let j = 0; j < n; j++) {
          const g = bagGeo.clone(), s = FR(.26, .4); o.position.set(x + FR(-.45, .45), .18 + s * .55 + (j > 2 ? s * .8 : 0), z + FR(-.45, .45)); o.rotation.set(FR(-.3, .3), FR(0, 6.3), FR(-.3, .3)); o.scale.set(s * FR(.9, 1.1), s * FR(.75, .95), s * FR(.9, 1.1)); o.updateMatrix(); g.applyMatrix4(o.matrix);
          col.setHex(fr() < .75 ? 0x111214 : PK([0x23331f, 0x4d5257, 0xd8d6cf])); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set([col.r, col.g, col.b], i); g.setAttribute('color', new T.BufferAttribute(c, 3)); bags.push(g);
        }
        break;
      }
    }
  }
  grimeStats.bags = bags.length;
  if (bags.length) { const m = new T.Mesh(mergeGeometries(bags), std(0xffffff, { vertexColors: true, roughness: .18, metalness: .1 })); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }
}
