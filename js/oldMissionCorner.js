// The return wall on Strand Blvd and the edge where the road gives way to Mission Cove.
// All geometry is static and decorative; the café still has one playable door on Cormorant.
import { T, std, srgb } from './util.js';

const CORNER = { x: -125.4, z: 95.4 };
const BEACH_EDGE = 116; // CITY.z1: the last metre of asphalt is on the city side
const UNIT = new T.BoxGeometry(1, 1, 1);
let batch = null, panes = null;
export const streetEdgeStats = { returnWall: false, replaced: 0, slabs: 0, batches: 0, triangles: 0 };

// Small fixed-seed aggregate; this never consumes the city's layout/random stream.
function aggregate() {
  const size = 128, c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d'), data = ctx.createImageData(size, size);
  let s = 8201;
  for (let i = 0; i < data.data.length; i += 4) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const n = (s >>> 24) / 255, v = 220 + Math.round(n * 29) - (n < .022 ? 27 : 0);
    data.data.set([v, v, v, 255], i);
  }
  ctx.putImageData(data, 0, 0);
  const map = srgb(new T.CanvasTexture(c)); map.anisotropy = 4;
  return map;
}
function plaque() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d6c9ad'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#4f5a55'; g.lineWidth = 3; g.strokeRect(8, 8, 496, 112);
  g.textAlign = 'center'; g.fillStyle = '#233e36'; g.font = 'bold 44px Georgia, serif'; g.fillText('MAREA CAFÉ', 256, 62);
  g.font = '22px sans-serif'; g.fillText('ENTRANCE ON CORMORANT AVE', 256, 98);
  return srgb(new T.CanvasTexture(c));
}

export function buildStreetEdge(scene, buildings) {
  if (batch) return streetEdgeStats;
  batch = new T.Group(); batch.name = 'Old Mission • Strand street edge';
  const draw = new Map(), xf = new T.Object3D(), grit = aggregate();
  const box = (mat, x, y, z, w, h, d, shade) => {
    xf.position.set(x, y, z); xf.scale.set(w, h, d); xf.updateMatrix();
    if (!draw.has(mat)) draw.set(mat, []);
    draw.get(mat).push([xf.matrix.clone(), shade]);
  };

  // Replace only the café's beach-facing generic plane, never the playable east frontage.
  const cafe = buildings.find(b => !b.glass && Math.abs(b.x - CORNER.x) < 1.5 && Math.abs(b.z - CORNER.z) < 1.5);
  if (cafe && cafe.top - (cafe.base ?? .18) > 4.5) {
    const z = cafe.z + cafe.d / 2, x = cafe.x, y = cafe.base ?? .18, w = cafe.w - .12;
    for (const o of scene.children) {
      if (!o.isMesh || o.geometry.type !== 'PlaneGeometry' || o.geometry.parameters.height !== 3.6) continue;
      if (Math.abs(o.position.x - x) < .05 && Math.abs(o.position.z - z - .03) < .02 && Math.abs(o.rotation.y) < .01) {
        o.visible = false; streetEdgeStats.replaced++;
      }
    }
    const lime = std(0xcbb99b, { map: grit, roughness: .89 });
    const sill = std(0xaea18b, { map: grit, roughness: .88 });
    const joinery = std(0x344d41, { roughness: .55 });
    const shade = std(0x44423a, { roughness: .95 });
    panes = std(0x243737, { roughness: .28, metalness: 0, envMapIntensity: .75, emissive: 0xa7895e, emissiveIntensity: 0 });
    const lo = y + .89, hi = y + 2.89, band = w / 3;
    box(lime, x, y + .425, z + .11, w, .85, .22);                // low plinth
    box(sill, x, y + .12, z + .16, w, .24, .32);                 // battered stone at walking level
    box(lime, x, y + 3.33, z + .11, w, .87, .22);                // sign fascia
    for (let i = 0; i <= 3; i++) {
      const cx = x - w / 2 + i * band + (i === 0 ? .14 : i === 3 ? -.14 : 0);
      box(lime, cx, (lo + hi) / 2, z + .11, i === 0 || i === 3 ? .28 : .43, hi - lo + .1, .22);
    }
    for (let i = 0; i < 3; i++) {
      const cx = x - w / 2 + (i + .5) * band, width = band - .43;
      box(shade, cx, (lo + hi) / 2, z + .038, width + .035, hi - lo, .045);
      box(panes, cx, (lo + hi) / 2, z + .07, width - .14, hi - lo - .12, .024);
      box(sill, cx, lo + .017, z + .13, width + .1, .12, .28);
      for (const off of [-width / 2 + .06, 0, width / 2 - .06]) {
        box(joinery, cx + off, (lo + hi) / 2, z + .097, .055, hi - lo - .08, .075);
      }
      box(joinery, cx, hi - .5, z + .098, width, .065, .075);
      box(joinery, cx, hi - .04, z + .098, width, .07, .075);
    }
    const sign = new T.Mesh(new T.PlaneGeometry(2.96, .74), std(0xffffff, { map: plaque(), roughness: .86 }));
    sign.position.set(x, y + 3.3, z + .229); sign.receiveShadow = true; batch.add(sign);
    streetEdgeStats.returnWall = true;
  }

  // A narrow flush promenade, not a new road or a raised platform. Stops before cove picnic furniture.
  const concrete = std(0xd7c9b1, { map: grit, roughness: .94 });
  const edging = std(0xb0a48f, { map: grit, roughness: .91 });
  const colours = [0xe4e0d8, 0xf7f2e7, 0xebe3d5, 0xdedbd3, 0xf2eee7].map(c => new T.Color(c));
  const x0 = -149, x1 = -110, bays = 20, spacing = (x1 - x0) / bays;
  for (let i = 0; i < bays; i++) for (let j = 0; j < 2; j++) {
    const cx = x0 + (i + .5) * spacing, cz = BEACH_EDGE + .6 + j * 1.1;
    box(concrete, cx, 0, cz, spacing - .016, .044, 1.082, colours[(i * 3 + j * 2) % colours.length]);
    streetEdgeStats.slabs++;
  }
  // An interrupted sand-side curb, with two broad, flush openings.
  for (const [a, b] of [[x0, -141.6], [-138.5, -123.9], [-120.7, x1]]) {
    box(edging, (a + b) / 2, .024, BEACH_EDGE + 2.28, b - a, .085, .17);
  }

  for (const [mat, items] of draw) {
    const inst = new T.InstancedMesh(UNIT, mat, items.length);
    items.forEach(([m, tint], i) => { inst.setMatrixAt(i, m); if (tint) inst.setColorAt(i, tint); });
    inst.receiveShadow = true; // the local art doesn't add a second set of shadow casters
    inst.computeBoundingSphere(); batch.add(inst);
    streetEdgeStats.triangles += 12 * items.length;
  }
  streetEdgeStats.batches = batch.children.length;
  if (streetEdgeStats.returnWall) streetEdgeStats.triangles += 2;
  scene.add(batch);
  return streetEdgeStats;
}

export function streetEdgeTick(cam, twilight) {
  if (!batch) return;
  batch.visible = (cam.x - CORNER.x) ** 2 + (cam.z - 108) ** 2 < 230 ** 2;
  if (panes) panes.emissiveIntensity = .14 * twilight;
}
