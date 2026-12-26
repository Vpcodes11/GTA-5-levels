// The parts the estates of Palmera Heights (js/villas.js) are put together from, on top of the house parts Palm Grove uses.
// An estate's frame has its origin in the middle of the block: x to the east, z to the south (the street towards town).
import { SURF as S } from './houseSurfaces.js';
import { GROUND, solid, sides, wall, sash, lookIn, shade, slope } from './houseParts.js';
import { CELL as C } from './yardPlants.js';
import * as Y from './yards.js';
import { Water, oval, rect } from './pools.js';

const P = S.paint, { TOP } = Y;
export const EDGE = 13.2;                    // from the middle of the block to the pavement
const flat = (K, x, y, z, w, h, d, sf, col, o) => K.box(x, y, z, w, h, d, sf, col, { skip: 'k', ...o });

// four walls. ops[side](at, half): the openings of that side; at() turns a place in the estate (x for front and back, z for
// the ends) into one along the wall. o: open (sides left out), solid: false (it hangs over something), eave
export function vol(B, x0, x1, z0, z1, y0, y1, ops, sf, col, o = {}) {
  const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, AT = { front: v => v - xm, back: v => xm - v, right: v => zm - v, left: v => v - zm };
  sides(B, x0, x1, z0, z1, (k, l) => { if (o.open && o.open.includes(k)) return; wall(B, -l, l, y0, y1, ops[k] ? ops[k](AT[k], l) : [], sf, col, { eave: o.eave ?? false, foot: y0 < .5, shade: o.shade && o.shade[k] }); });
  if (o.solid !== false) solid(B, xm, zm, x1 - x0, z1 - z0, o.top ?? y1, true);
}
// a wall of tall glass in n leaves; returns the opening for wall()
export function glaze(B, x, y, w, h, n, o = {}) {
  const x0 = x - w / 2, c = o.col ?? 0x24262a, win = lookIn(B, x, y, w, h, { cloth: o.cloth ?? 0, lit: o.lit ?? .85, tv: o.tv });
  for (let i = 0; i < n; i++) sash(B, x0 + w * i / n - (i ? .03 : 0), x0 + w * (i + 1) / n, y, y + h, (o.z ?? -.12) - (i % 2) * .045, { f: o.f ?? .05, col: c, gloss: 45, win, grid: o.grid });
  return { x0, x1: x0 + w, y0: y, y1: y + h, rec: o.rec ?? .2, jamb: o.jamb ?? c, js: o.js || P };
}
// a flat roof: a slab t thick running out past the walls
export function slab(B, x0, x1, z0, z1, y, e, t, col, o = {}) {
  const K = B.K, [n, s, w, r] = Array.isArray(e) ? e : [e, e, e, e], a = x0 - w, b = x1 + r, c = z0 - n, d = z1 + s; K.box((a + b) / 2, y, (c + d) / 2, b - a, t, d - c, o.sf || S.stucco, col, { skip: 'tb' });
  K.face([[a, y + t, d], [b, y + t, d], [b, y + t, c], [a, y + t, c]], o.top || S.roll, o.topCol ?? 0xe4e0d6); K.face([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], o.under || S.plank, o.underCol ?? 0xc79a6c, { ao: .62 });
}
// a flat roof behind a raised edge
export function parapet(B, x0, x1, z0, z1, y, h, sf, col, o = {}) {
  const K = B.K, t = .22; K.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], o.top || S.roll, o.topCol ?? 0xe4e0d6);
  for (const [x, z, w, d] of [[(x0 + x1) / 2, z1 - t / 2, x1 - x0, t], [(x0 + x1) / 2, z0 + t / 2, x1 - x0, t], [x0 + t / 2, (z0 + z1) / 2, t, z1 - z0 - 2 * t], [x1 - t / 2, (z0 + z1) / 2, t, z1 - z0 - 2 * t]]) { K.box(x, y - .02, z, w, h, d, sf, col, { skip: 'b' }); K.box(x, y + h - .02, z, w + (w > t ? .06 : .06), .05, d + .06, S.concrete, o.cap ?? shade(col, .96)); }
}
// a rail of thin horizontal bars between posts, from p to q ([x, z]) on a floor at y
export function wires(B, p, q, y, col = 0x2a2c2e, o = {}) {
  const K = B.K, l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 1.5)), h = o.h ?? 1; for (let i = 0; i <= n; i++) K.box(p[0] + (q[0] - p[0]) * i / n, y, p[1] + (q[1] - p[1]) * i / n, .045, h, .045, P, col, { gloss: 45, skip: 'b' });
  for (let k = 1; k <= (o.n ?? 5); k++) { const v = y + h * k / (o.n ?? 5); K.beam([p[0], v, p[1]], [q[0], v, q[1]], k === (o.n ?? 5) ? .06 : .018, k === (o.n ?? 5) ? .04 : .018, P, col, { gloss: 40, skip: 'e' }); }
}
// paving without a step: tiles or boards laid level with the lawn
export function pave(B, x0, x1, z0, z1, sf = S.concrete, col = 0xe2ddd0, s = 1.5) {
  const K = B.K, nx = Math.max(1, Math.round((x1 - x0) / s)), nz = Math.max(1, Math.round((z1 - z0) / s)), g = sf === S.concrete ? .008 : 0; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + (x1 - x0) * i / nx + g, b = x0 + (x1 - x0) * (i + 1) / nx - g, c = z0 + (z1 - z0) * j / nz + g, d = z0 + (z1 - z0) * (j + 1) / nz - g, y = TOP + (g ? (B.r() - .5) * .004 : 0); K.face([[a, y, d], [b, y, d], [b, y, c], [a, y, c]], sf, shade(col, g ? .93 + B.r() * .1 : 1), { wear: 70 }); }
  Y.keep(B, x0, x1, z0, z1);
}
// a pool set in paving. shape: ['rect', x0, x1, z0, z1] or ['oval', x, z, rx, rz, bean]; deck: the paved rectangle round it
export function pool(B, shape, deck, o = {}) {
  const K = B.K, ov = shape[0] === 'oval', pts = ov ? oval(...shape.slice(1)) : rect(...shape.slice(1)), xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), c = [(x0 + x1) / 2, (z0 + z1) / 2], [dx0, dx1, dz0, dz1] = deck, yc = .275, w = o.cw ?? .32;
  B.water.add(K, pts, .232, o.depth ?? 1.7);
  const cross = (poly, a) => { const d = [Math.cos(a), Math.sin(a)]; let best = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], e = [q[0] - p[0], q[1] - p[1]], k = d[0] * e[1] - d[1] * e[0]; if (Math.abs(k) < 1e-9) continue; const u = ((p[0] - c[0]) * e[1] - (p[1] - c[1]) * e[0]) / k, v = ((p[0] - c[0]) * d[1] - (p[1] - c[1]) * d[0]) / k; if (u > 0 && v > -1e-6 && v < 1 + 1e-6) best = Math.max(best, u); } return [c[0] + d[0] * best, c[1] + d[1] * best]; };
  const D = rect(dx0, dx1, dz0, dz1), O = ov ? pts.map(([x, z]) => { const l = Math.hypot(x - c[0], z - c[1]); return [x + (x - c[0]) / l * w, z + (z - c[1]) / l * w]; }) : rect(x0 - w, x1 + w, z0 - w, z1 + w);
  const ang = [...new Set([...pts, ...O, ...D].map(p => +Math.atan2(p[1] - c[1], p[0] - c[0]).toFixed(5)))].sort((a, b) => b - a), I = ang.map(a => cross(pts, a)), M = ang.map(a => cross(O, a)), U = ang.map(a => cross(D, a)), V = (p, y) => [p[0], y, p[1]], cs = o.cop || S.concrete, cc = o.copCol ?? 0xece6da;
  for (let i = 0; i < ang.length; i++) { const j = (i + 1) % ang.length; K.face([V(M[i], yc), V(M[j], yc), V(I[j], yc), V(I[i], yc)], cs, cc); K.face([V(I[j], .16), V(I[i], .16), V(I[i], yc), V(I[j], yc)], P, o.band ?? 0x3f8fae, { gloss: 30 }); K.face([V(M[i], .16), V(M[j], .16), V(M[j], yc), V(M[i], yc)], cs, cc, { ao: .8 }); K.face([V(U[i], TOP), V(U[j], TOP), V(M[j], TOP), V(M[i], TOP)], o.deck || S.concrete, o.deckCol ?? 0xe6e0d2, { wear: 60 }); }
  Y.keep(B, dx0, dx1, dz0, dz1); const a = K.world(x0, 0, z0), b = K.world(x1, 0, z1); B.pools.push({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), r: ov });
  B.map.push([...mid(K, dx0, dx1, dz0, dz1), dx1 - dx0, dz1 - dz0, '#ddd6c6'], [...mid(K, x0, x1, z0, z1), x1 - x0, z1 - z0, '#5fc0dc']);
  if (o.ladder) { const [x, z, ry] = o.ladder; K.at(x, 0, z, ry); for (const s of [-1, 1]) K.tube([[s * .24, .05, .22], [s * .24, .85, .16], [s * .24, 1.02, -.02], [s * .24, .9, -.24], [s * .24, .2, -.34]], .022, 7, P, 0xcfd4d6, { gloss: 18 }); K.end(); }
}
const mid = (K, x0, x1, z0, z1) => { const q = K.world((x0 + x1) / 2, 0, (z0 + z1) / 2); return [q[0], q[2]]; };
export const onMap = (B, x0, x1, z0, z1, col) => B.map.push([...mid(B.K, x0, x1, z0, z1), x1 - x0, z1 - z0, col]);

// ---------------------------------------------------------------- getting in
const SIDE = { E: u => [EDGE, 0, u, Math.PI / 2], W: u => [-EDGE, 0, u, -Math.PI / 2], S: u => [u, 0, EDGE, 0], N: u => [u, 0, -EDGE, Math.PI] };
// run f in a frame at the pavement's edge: z = 0 there, the estate behind it (negative z)
export function edge(B, side, u, f) { B.K.at(...SIDE[side](u)); f(); B.K.end(); }
// a drive from the road on the east or west; car: [colour, style, how far in]
export function drive(B, side, u, w, len, o = {}) { edge(B, side, u, () => { const K = B.K; Y.slabs(B, -w / 2, w / 2, -len, 0, { nx: Math.max(1, Math.round(w / 1.7)), bay: o.bay ?? 1.8, sf: o.sf, col: o.col ?? 0xd6d1c5 }); Y.apron(B, 0, Math.min(w, 5)); for (const [c, st, z, x = 0, nose = -1] of o.cars || []) Y.park(B, x, z, nose, c, st); const q = K.world(0, 0, -len / 2); B.map.push([q[0], q[2], len, w, '#c4beb2']); }); }
export function path(B, side, u, w, len, sf, col) { edge(B, side, u, () => { Y.slabs(B, -w / 2, w / 2, -len, 0, { nx: w > 1.6 ? 2 : 1, bay: 1.1, sf, col }); B.cuts.push([B.K.world(0, 0, 2.1), Math.max(.62, w / 2), 0]); }); }
// the boundary: [kind, options] on each side, broken at the gaps [middle, width]; piers: [width, height, surface, colour, lamp]
const FENCE = { iron: Y.iron, wall: Y.blockWall, hedge: Y.hedgeRow, boards: Y.boards };
export function bounds(B, kind, o, gaps = {}, piers = null, only = 'NSEW', d = 12.86) {
  const K = B.K; for (const s of only) { let run = [[-d, d]]; for (const [m, w] of gaps[s] || []) run = run.flatMap(([a, b]) => m + w / 2 <= a || m - w / 2 >= b ? [[a, b]] : [[a, m - w / 2], [m + w / 2, b]].filter(([p, q]) => q - p > .3)); const at = v => s === 'N' ? [v, -d] : s === 'S' ? [v, d] : s === 'E' ? [d, v] : [-d, v]; for (const [a, b] of run) FENCE[kind](B, at(a), at(b), o);
    if (piers) for (const [m, w] of gaps[s] || []) for (const e of [-1, 1]) { const [x, z] = at(m + e * (w / 2 + piers[0] / 2 - .06)); K.box(x, GROUND - .06, z, piers[0], piers[1] + .06, piers[0], piers[2], piers[3], { skip: 'b' }); K.box(x, GROUND + piers[1], z, piers[0] + .14, .1, piers[0] + .14, S.concrete, shade(piers[3], .97)); solid(B, x, z, piers[0], piers[0], GROUND + piers[1], piers[1] > 1.5);
      if (piers[4]) { const y = GROUND + piers[1] + .1; if (piers[4] === 'ball') K.ball(x, y - .02, z, .2, S.stucco, piers[3], { seg: 14, rings: 9 }); else { K.box(x, y, z, .2, .3, .2, P, 0xffcf8c, { glow: 1, gloss: 40 }); K.box(x, y + .3, z, .28, .04, .28, P, 0x26262a); const q = K.world(x, y + .2, z); B.lamps.push([q[0], q[1], q[2], 1.6]); } } } }
}
// a pair of iron gates standing open at a gap: hinges at x = -w/2 and w/2 in an edge() frame
export function gates(B, w, h, col = 0x1f2022, solidPanel = false) { const K = B.K; for (const s of [-1, 1]) { K.at(s * w / 2, 0, -.34, s > 0 ? 1.75 : Math.PI - 1.75); const l = w / 2 - .06; if (solidPanel) { K.box(l / 2, .26, 0, l, h - .1, .05, P, col, { gloss: 55 }); for (let i = 1; i < 5; i++) K.box(l / 2, .26 + (h - .1) * i / 5, .03, l, .015, .01, P, 0x0d0d0e); } else { for (const y of [.3, h * .5, h]) K.box(l / 2, y, 0, l, .04, .035, P, col, { gloss: 60 }); const n = Math.round(l / .13); for (let i = 0; i <= n; i++) K.box(l * i / n, .28, 0, .02, h - .02 + Math.sin(i / n * Math.PI / 2) * .35, .02, P, col, { gloss: 60, skip: 'b' }); } K.end(); } }

// ---------------------------------------------------------------- by the pool
export function lounger(B, x, z, ry, cloth = 0xf4f1e8, frame = 0x8a6242) { const K = B.K, w = .64, sf = S.wood; K.at(x, TOP, z, ry); for (const s of [-1, 1]) { K.box(s * w / 2, .24, .1, .05, .06, 1.9, sf, frame); for (const v of [-.7, .85]) K.box(s * w / 2, 0, v, .05, .24, .05, sf, frame, { skip: 'b' }); } K.box(0, .28, .38, w - .02, .1, 1.3, P, cloth, { gloss: 100 }); K.beam([0, .33, -.26], [0, .74, -.86], w - .02, .1, P, cloth, { gloss: 100 }); K.beam([0, .63, -.68], [0, .77, -.84], w - .16, .13, P, shade(cloth, .86), { gloss: 100 }); K.end(); solid(B, x, z, .8, .8, TOP + .5); }
export function parasol(B, x, z, r, col, col2 = null) { const K = B.K, n = 8, y = TOP + 2.35, V = (k, q, h) => [x + Math.cos(k / n * 6.2832) * q, h, z + Math.sin(k / n * 6.2832) * q]; K.cyl(x, TOP, z, .24, .24, .07, 12, S.concrete, 0xbdb8ac); K.cyl(x, TOP, z, .025, .025, 2.85, 7, S.wood, 0xb98f62); for (let k = 0; k < n; k++) { const a = V(k, r, y), b = V(k + 1, r, y), t = [x, y + r * .32, z], c = col2 !== null && k % 2 ? col2 : col; K.face([a, t, b], P, c, { gloss: 100 }); K.face([b, t, a].map(p => [p[0], p[1] - .015, p[2]]), P, shade(c, .8), { gloss: 100, ao: .7 }); K.face([b, [b[0], y - .14, b[2]], [a[0], y - .14, a[2]], a], P, c, { gloss: 100 }); } solid(B, x, z, .2, .2, 2); }
export function table(B, x, z, r, n, col = 0x8a6242, seat = 0xe8e2d4) { const K = B.K; K.cyl(x, TOP, z, .3, .06, .7, 10, P, 0x2a2a2a, { open: true }); K.cyl(x, TOP + .7, z, r, r, .05, 18, S.wood, col); for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + .4; K.at(x + Math.sin(a) * (r + .32), TOP, z + Math.cos(a) * (r + .32), a); K.box(0, .4, 0, .46, .07, .46, P, seat); K.box(0, .47, .21, .46, .42, .05, P, seat); for (const [u, v] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) K.box(u, 0, v, .03, .4, .03, P, 0x2a2a2a, { skip: 'tb' }); K.end(); } solid(B, x, z, r * 2, r * 2, TOP + .75); }
export function sofa(B, x, z, ry, l, col = 0xe6e0d2, base = 0x6f5138) { const K = B.K; K.at(x, TOP, z, ry); K.box(0, .08, 0, l, .2, .85, S.wood, base); const n = Math.max(1, Math.round(l / .8)); for (let i = 0; i < n; i++) { const u = -l / 2 + l * (i + .5) / n; K.box(u, .28, .05, l / n - .03, .16, .74, P, col); K.box(u, .42, -.32, l / n - .04, .36, .18, P, shade(col, .95)); } K.end(); const q = Math.abs(Math.sin(ry)) > .7; solid(B, x, z, q ? .85 : l, q ? l : .85, TOP + .5); }
export function firepit(B, x, z, r = .62) { const K = B.K; K.lathe(x, TOP - .02, z, [[r, 0], [r, .42], [r - .16, .42], [r - .16, .3]], 20, S.stone, 0xffffff); K.cyl(x, TOP + .26, z, r - .15, r - .15, .02, 14, P, 0x2b2622); for (let i = 0; i < 6; i++) { const a = i * 1.05; K.lathe(x + Math.cos(a) * .16, TOP + .27, z + Math.sin(a) * .16, [[.07, 0], [.05, .14], [.004, .32]], 6, P, 0xff9a3c, { glow: 1 }); } const q = K.world(x, TOP + .8, z); B.lamps.push([q[0], q[1], q[2], 3]); solid(B, x, z, 2 * r, 2 * r, TOP + .42); }
export function fountain(B, x, z, r = 1.5, col = 0xe2d6c0, tiers = 2) { const K = B.K, sf = S.stucco, f = [[r, 0], [r, .42], [r + .08, .44], [r + .08, .52], [r - .16, .52], [r - .16, .2]]; K.lathe(x, GROUND - .04, z, f, 28, sf, col); B.water.add(K, oval(x, z, r - .16, r - .16, 0, 24), GROUND + .4, .5); let y = GROUND, q = r * .5; K.lathe(x, y, z, [[.26, 0], [.2, .3], [.13, .8], [.2, 1.0]], 12, sf, col); y += 1; for (let i = 0; i < tiers; i++) { K.lathe(x, y - .06, z, [[.1, 0], [q * .7, .06], [q, .2], [q + .03, .24], [q - .06, .24], [q - .1, .17]], 20, sf, col); B.water.add(K, oval(x, z, q - .08, q - .08, 0, 18), y + .13, .15); K.lathe(x, y + .1, z, [[.1, 0], [.07, .3], [.12, .55]], 9, sf, col); y += .58; q *= .55; } K.ball(x, y - .02, z, .11, sf, col); solid(B, x, z, r * 1.75, r * 1.75, GROUND + .55); Y.keep(B, x - r, x + r, z - r, z + r); }
export function pots(B, list, col = 0xb8643f) { for (const [x, z, r, kind, y = TOP] of list) { B.Q.pot(B.K, x, y - .01, z, r, kind, col); solid(B, x, z, r * 1.6, r * 1.6, y + r * 1.75); } }
// low lamps along a path
export function bollards(B, list) { const K = B.K; for (const [x, z] of list) { K.cyl(x, GROUND - .03, z, .05, .05, .5, 8, P, 0x2a2c2e, { gloss: 55 }); K.cyl(x, GROUND + .47, z, .055, .055, .12, 8, P, 0xffd9a0, { glow: 1, gloss: 40 }); K.cyl(x, GROUND + .59, z, .08, .08, .03, 10, P, 0x2a2c2e, { gloss: 55 }); const q = K.world(x, GROUND + .6, z); B.lamps.push([q[0], q[1], q[2], .7]); } }
// a line of shrubs with bare soil under them
export function bed(B, x0, x1, z0, z1, kinds, step = .85) { const K = B.K, l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / step)); let i = 0; for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n + (B.r() - .5) * .12, z = z0 + (z1 - z0) * k / n + (B.r() - .5) * .12; if (!Y.free(B, x, z, .18)) { i++; continue; } B.M.disc(K, x, z, .6, Y.SOIL); const [c, s] = kinds[i++ % kinds.length]; Y.plant(B, x, z, c, s); } }
// a clipped hedge that people walk round
export function hedge(B, x0, x1, z0, z1, h) { const along = x1 - x0 >= z1 - z0; Y.hedgeRow(B, along ? [x0, (z0 + z1) / 2] : [(x0 + x1) / 2, z0], along ? [x1, (z0 + z1) / 2] : [(x0 + x1) / 2, z1], { w: along ? z1 - z0 : x1 - x0, h }); }
export function cypresses(B, list) { for (const [x, z, h = 6, r = .6] of list) { B.Q.cypress(B.K, x, z, h, r); B.M.disc(B.K, x, z, .7, Y.SOIL); solid(B, x, z, .5, .5, 2.2); } }
// broad steps up to a floor y above the ground, over the whole front or part of it (towards +z)
export function rise(B, x, w, z, y, n, sf, col, run = .36) { const K = B.K, h = (y - GROUND) / n; for (let i = 1; i < n; i++) K.box(x, GROUND - .03, z + run * (i - .5), w, y - h * i - GROUND + .03, run, sf, col, { skip: 'bk' }); slope(B, x, w, z, y - h * .3, z + run * (n - .4), GROUND); }
export { flat, S, C };
