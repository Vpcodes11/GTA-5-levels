// Carpentry for the houses: walls with real openings, sash windows, panelled doors, porches, steps, chimneys, and gable,
// hip, flat and clay-tile roofs. Everything is laid out in metres in the kit's current frame (js/houseKit.js).
// A plot B holds what a house is built into: K the solid parts, G the panes, lamps, collision boxes, a random stream r.
import { SURF as S } from './houseSurfaces.js';

export const GROUND = .2;                                  // a lot's ground, just above the pavement slab (0.18)
export const pickR = (B, a) => a[Math.floor(B.r() * a.length)];
const shade = (c, k) => { const f = v => Math.max(0, Math.min(255, v * k | 0)); return f(c >> 16 & 255) << 16 | f(c >> 8 & 255) << 8 | f(c & 255); };
export { shade };
// a collision box, given in the current frame (frames only turn by quarter turns); big: blocks the line of sight
export function solid(B, x, z, w, d, top, big = false) {
  const a = B.K.world(x - w / 2, 0, z - d / 2), b = B.K.world(x + w / 2, 0, z + d / 2);
  B.solids.push({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), top, big });
}
// run f in the frame of each outside wall of a box: x along the wall as seen from outside, z = 0 on its face
export function sides(B, x0, x1, z0, z1, f) {
  const K = B.K, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, w = (x1 - x0) / 2, d = (z1 - z0) / 2, q = Math.PI / 2;
  for (const [k, x, z, ry, l] of [['front', xm, z1, 0, w], ['right', x1, zm, q, d], ['back', xm, z0, q * 2, w], ['left', x0, zm, -q, d]]) { K.at(x, 0, z, ry); f(k, l); K.end(); }
}

// ---------------------------------------------------------------- walls
// the thickness of the wall seen round an opening
function reveal(K, q) {
  const r = -(q.rec ?? .1), js = q.js || S.paint, jc = q.jamb ?? 0xe8e4da, a = .62, { x0: l, x1: rt, y0: b, y1: t } = q, sp = q.arch ? t - q.arch : t;
  K.face([[l, b, 0], [l, b, r], [l, sp, r], [l, sp, 0]], js, jc, { ao: a }); K.face([[rt, b, r], [rt, b, 0], [rt, sp, 0], [rt, sp, r]], js, jc, { ao: a }); if (!q.sill) K.face([[l, b, 0], [rt, b, 0], [rt, b, r], [l, b, r]], js, jc, { ao: .8 });
  if (!q.arch) { K.face([[l, t, r], [rt, t, r], [rt, t, 0], [l, t, 0]], js, jc, { ao: .45 }); return; }
  const n = 14, w = (rt - l) / 2, m = (l + rt) / 2, P = k => { const g = Math.PI * (1 - k / n); return [m + Math.cos(g) * w, sp + Math.sin(g) * q.arch]; }; for (let k = 0; k < n; k++) { const [ax, ay] = P(k), [bx, by] = P(k + 1); K.face([[ax, ay, r], [bx, by, r], [bx, by, 0], [ax, ay, 0]], js, jc, { ao: .5 }); }
}
// ops: openings { x0, x1, y0, y1, arch: rise of a round head, rec: depth, jamb: colour, js: surface of the reveal }
// o.shade: [[x0, x1, k]]: stretches under a porch see only k of the sky. o.eave: false when nothing overhangs the top
export function wall(B, x0, x1, y0, y1, ops, sf, col, o = {}) {
  const K = B.K, uniq = a => [...new Set(a.map(v => +v.toFixed(4)))].sort((a, b) => a - b), sh = o.shade || [], top = o.eave === false ? 0 : .5, foot = o.foot === false ? 0 : .42;
  const xs = uniq([x0, x1, ...ops.flatMap(q => [q.x0, q.x1]), ...sh.flatMap(q => [q[0], q[1]])].filter(v => v >= x0 && v <= x1)), ys = uniq([y0, y1, ...(foot ? [y0 + .3] : []), ...(top ? [y1 - .7, y1 - .22] : []), ...ops.flatMap(q => [q.y0, q.y1])].filter(v => v >= y0 && v <= y1));
  const ao = (x, y, xc) => (1 - top * Math.exp(-(y1 - y) / .3)) * (1 - foot * Math.exp(-(y - y0) / .22)) * sh.reduce((k, q) => xc > q[0] && xc < q[1] ? k * q[2] : k, 1);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const a = xs[i], b = xs[i + 1], c = ys[j], d = ys[j + 1], xc = (a + b) / 2, yc = (c + d) / 2; if (ops.some(q => xc > q.x0 && xc < q.x1 && yc > q.y0 && yc < q.y1)) continue;
    K.face([[a, c, 0], [b, c, 0], [b, d, 0], [a, d, 0]], sf, col, { ao: [ao(a, c, xc), ao(b, c, xc), ao(b, d, xc), ao(a, d, xc)] });
  }
  if (!o.plain) for (const q of ops) reveal(K, q);
  for (const q of ops) if (q.arch) { const n = 14, w = (q.x1 - q.x0) / 2, m = (q.x0 + q.x1) / 2, sp = q.y1 - q.arch, P = k => { const g = Math.PI * (1 - k / n); return [m + Math.cos(g) * w, sp + Math.sin(g) * q.arch]; }; for (let k = 0; k < n; k++) { const [ax, ay] = P(k), [bx, by] = P(k + 1); K.face([[ax, ay, 0], [bx, by, 0], [bx, q.y1, 0], [ax, q.y1, 0]], sf, col, { ao: ao(m, q.y1, m) }); } }
}
// the inside of a recessed porch: its two side walls and ceiling
export function recess(B, x0, x1, z0, z1, y0, y1, sf, col, ceil) { const K = B.K, a = [.55, .8, .75, .45]; K.face([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], sf, col, { ao: [.8, .55, .45, .75] }); K.face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], sf, col, { ao: a }); K.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], S.board, ceil ?? col, { ao: [.4, .4, .65, .65] }); }
// the triangle of wall under a gable, with a window in the middle if o.op is given
export function gableWall(B, x0, x1, y, m, sf, col, o = {}) {
  const K = B.K, xm = (x0 + x1) / 2, h = (x1 - x0) / 2 * m, q = o.op, a = o.ao || [.55, .55, .6], F = (p, k) => K.face(p.map(v => [...v, 0]), sf, col, { ao: k }); if (!q) return F([[x0, y], [x1, y], [xm, y + h]], a);
  const L = v => x0 + (v - y) / m, R = v => x1 - (v - y) / m, { x0: l, x1: r, y0: b, y1: t } = q, k = a[0]; F([[x0, y], [x1, y], [R(b), b], [L(b), b]], k); F([[L(b), b], [l, b], [l, t], [L(t), t]], k); F([[r, b], [R(b), b], [R(t), t], [r, t]], k); F([[L(t), t], [R(t), t], [xm, y + h]], k); reveal(K, q);
}

// ---------------------------------------------------------------- windows and doors
const flat = (K, x, y, z, w, h, d, sf, col, o) => K.box(x, y, z, w, h, d, sf, col, { skip: 'k', ...o });
// boards round an opening. head: how far the top board runs past the sides
export function casing(B, q, c) {
  const K = B.K, { x0, x1, y0, y1 } = q, t = c.w ?? .1, h = c.head ?? .13, e = c.ears ?? .05, col = c.col, p = S.paint, w = x1 - x0, d = c.d ?? .03;
  flat(K, x0 - t / 2, y0, d / 2, t, y1 - y0, d, p, col); flat(K, x1 + t / 2, y0, d / 2, t, y1 - y0, d, p, col); flat(K, (x0 + x1) / 2, y1, d / 2 + .004, w + 2 * t + 2 * e, h, d + .008, p, col);
  if (c.cap !== false) flat(K, (x0 + x1) / 2, y1 + h, .035, w + 2 * t + 2 * e + .05, .03, .07, p, col); if (c.sill !== false) { K.box((x0 + x1) / 2, y0 - .045, .02, w + 2 * t + .08, .045, .12, p, col); if (c.apron !== false) flat(K, (x0 + x1) / 2, y0 - .13, .012, w + 2 * t - .02, .085, .024, p, col); }
}
// a glazed frame: stiles and rails f wide, glazing bars, and its pane
export function sash(B, x0, x1, y0, y1, z, o) {
  const K = B.K, f = o.f ?? .045, c = o.col ?? 0xefeae0, g = o.gloss ?? 90, w = x1 - x0, h = y1 - y0, xm = (x0 + x1) / 2, d = o.d ?? .035, p = S.paint, q = { gloss: g, ao: .8 };
  flat(K, x0 + f / 2, y0, z, f, h, d, p, c, q); flat(K, x1 - f / 2, y0, z, f, h, d, p, c, q); flat(K, xm, y0, z, w - 2 * f, o.rail ?? f, d, p, c, q); flat(K, xm, y1 - f, z, w - 2 * f, f, d, p, c, q);
  const [nx, ny] = o.grid || [1, 1], X0 = x0 + f, X1 = x1 - f, Y0 = y0 + (o.rail ?? f), Y1 = y1 - f; for (let i = 1; i < nx; i++) flat(K, X0 + (X1 - X0) * i / nx, Y0, z - .004, .02, Y1 - Y0, .022, p, c, q); for (let i = 1; i < ny; i++) flat(K, xm, Y0 + (Y1 - Y0) * i / ny - .01, z - .004, X1 - X0, .02, .022, p, c, q);
  B.G.add(K, X0, X1, Y0, Y1, z - .006, o.win);
}
const CURT = [1, 1, 2, 2, 3, 3, 4, 5];
export const lookIn = (B, x, y, w, h, o = {}) => ({ x: x - w / 2, y, w, h, seed: B.r(), kind: (o.cloth ?? pickR(B, B.cloth || CURT)) + (o.dark ? 0 : B.r() < (o.lit ?? .5) ? 8 + (o.tv ? 16 : 0) : 0) });
// style: dh (two sashes, one above the other), slide (aluminium slider), pic (one fixed pane), case (a pair of casements),
// tri (a fixed pane between two narrow sashes). Returns the opening for wall()
export function win(B, x, y, w, h, style, o = {}) {
  const st = { ...B.st, ...o }, K = B.K, x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, v = lookIn(B, x, y, w, h, o), z = -(st.rec ?? .07), c = { col: st.sash, win: v, gloss: st.sashGloss }, op = { x0, x1, y0: y, y1, rec: -z + .05, jamb: st.jamb ?? st.trimCol, js: st.js, arch: o.arch };
  if (style === 'dh') { const ym = y + h * .5; sash(B, x0, x1, ym - .02, y1, z + .02, { ...c, grid: o.grid || st.grid || [1, 1] }); sash(B, x0, x1, y, ym + .02, z - .018, { ...c, grid: st.both ? o.grid || st.grid : [1, 1], rail: .065 }); }
  else if (style === 'slide') { const k = { ...c, f: .032, col: st.alu ?? 0xb9bcbd, gloss: 45, d: .03 }; sash(B, x0, x + .016, y, y1, z + .012, k); sash(B, x - .016, x1, y, y1, z - .02, k); }
  else if (style === 'case') { sash(B, x0, x, y, y1, z, { ...c, grid: o.grid || [1, 3], f: .05 }); sash(B, x, x1, y, y1, z, { ...c, grid: o.grid || [1, 3], f: .05 }); }
  else if (style === 'tri') { const s = o.side ?? .52; for (const k of [-1, 1]) { const a = k < 0 ? x0 : x1 - s, b = a + s, ym = y + h * .5; sash(B, a, b, ym - .02, y1, z + .02, { ...c, grid: st.grid }); sash(B, a, b, y, ym + .02, z - .018, { ...c, rail: .065 }); flat(K, k < 0 ? b + .035 : a - .035, y, z + .02, .07, h, .06, S.paint, st.trimCol); } sash(B, x0 + s + .07, x1 - s - .07, y, y1, z, { ...c, grid: o.mid || [1, 1], f: .055 }); }
  else if (o.arch) { archSash(B, x, y, w, h, o.arch, z, c, o.grid || [3, 3]); }
  else sash(B, x0, x1, y, y1, z, { ...c, grid: o.grid || [1, 1], f: o.f ?? .05 });
  if (st.trim) casing(B, op, { col: st.trimCol, ...st.trim }); else if (st.sill !== false) { K.box(x, y - .06, .015, w + .16, .06, .13, st.sillS || S.stucco, st.sillCol ?? st.trimCol, { ao: .9 }); op.sill = false; }
  if (o.bars) bars(B, x, y, w, h, o.bars); if (o.awning) awning(B, x, y1 + .14, w + .36, o.awning); if (o.shut) for (const k of [-1, 1]) shutter(B, x + k * (w / 2 + (st.trim ? .12 : .02) + .2), y - .02, .38, h + .04, o.shut); if (o.ac) windowAC(B, x, y, w);
  return op;
}
// a fixed window with a round head and radiating bars
function archSash(B, x, y, w, h, rise, z, c, [nx, ny]) {
  const K = B.K, f = .055, n = 14, sp = y + h - rise, hw = w / 2, P = (k, r) => { const g = Math.PI * (1 - k / n); return [x + Math.cos(g) * (hw - r), sp + Math.sin(g) * (rise - r)]; }, q = { gloss: 90, ao: .8 }, col = c.col ?? 0xefeae0;
  for (const s of [-1, 1]) flat(K, x + s * (hw - f / 2), y, z, f, sp - y, .04, S.paint, col, q); flat(K, x, y, z, w, .07, .04, S.paint, col, q);
  for (let k = 0; k < n; k++) { const [ax, ay] = P(k, 0), [bx, by] = P(k + 1, 0), [cx, cy] = P(k + 1, f), [dx, dy] = P(k, f); K.face([[dx, dy, z + .02], [cx, cy, z + .02], [bx, by, z + .02], [ax, ay, z + .02]], S.paint, col, q); }
  const pts = [[x - hw + f, y + .07], [x + hw - f, y + .07]]; for (let k = n; k >= 0; k--) pts.push(P(k, f)); B.G.poly(K, pts, z - .004, c.win);
  for (let i = 1; i < nx; i++) flat(K, x - hw + w * i / nx, y + .07, z, .022, sp - y - .07 + rise * Math.sqrt(Math.max(0, 1 - (2 * i / nx - 1) ** 2)) - f, .024, S.paint, col, q); for (let i = 1; i <= ny - 1; i++) flat(K, x, y + (sp - y) * i / (ny - 1) - .011, z, w - 2 * f, .022, .024, S.paint, col, q);
}
export function bars(B, x, y, w, h, o) { const K = B.K, c = o.col ?? 0x24241f, z = .075, W = w + .1, H = h + .1, Y = y - .05, q = { gloss: 80, skip: 'b' }, n = Math.round(W / .12);
  for (const yy of [Y, Y + H * .5, Y + H]) K.box(x, yy - .01, z, W, .022, .012, S.paint, c, q); for (let i = 0; i <= n; i++) K.box(x - W / 2 + W * i / n, Y, z + .004, .014, H, .014, S.paint, c, q); for (const s of [-1, 1]) for (const yy of [Y + .06, Y + H - .06]) K.box(x + s * W / 2, yy, z / 2, .02, .02, z, S.paint, c, q); }
// a striped metal awning over a window
export function awning(B, x, y, w, o) { const K = B.K, n = Math.max(4, Math.round(w / .16)), out = o.out ?? .62, drop = o.drop ?? .42; for (let i = 0; i < n; i++) { const a = x - w / 2 + w * i / n, b = x - w / 2 + w * (i + 1) / n, c = i % 2 ? o.a : o.b, z = i % 2 ? .012 : 0; K.face([[a, y - drop, out + z], [b, y - drop, out + z], [b, y + z, 0], [a, y + z, 0]], S.paint, c, { gloss: 70 }); K.face([[a, y - .02, 0], [b, y - .02, 0], [b, y - drop - .02, out], [a, y - drop - .02, out]], S.paint, c, { gloss: 70, ao: .5 }); K.face([[a, y - drop - .13, out + z], [b, y - drop - .13, out + z], [b, y - drop, out + z], [a, y - drop, out + z]], S.paint, c, { gloss: 70 }); K.face([[b, y - drop - .13, out - .01], [a, y - drop - .13, out - .01], [a, y - drop, out - .01], [b, y - drop, out - .01]], S.paint, c, { gloss: 70, ao: .5 }); }
  for (const s of [-1, 1]) K.beam([x + s * w / 2, y - drop - .05, out], [x + s * w / 2, y - drop - .05, 0], .02, .02, S.paint, 0x8c8f90, { skip: 'e' }); }
export function shutter(B, x, y, w, h, col) { const K = B.K; flat(K, x, y, .018, w, h, .036, S.paint, col); const n = Math.floor((h - .24) / .055); for (let i = 0; i < n; i++) { const yy = y + .11 + i * .055; if (Math.abs(yy - y - h / 2) < .05) continue; K.face([[x - w / 2 + .05, yy, .052], [x + w / 2 - .05, yy, .052], [x + w / 2 - .05, yy + .045, .037], [x - w / 2 + .05, yy + .045, .037]], S.paint, shade(col, .93), { ao: .85 }); K.face([[x - w / 2 + .05, yy, .037], [x + w / 2 - .05, yy, .037], [x + w / 2 - .05, yy, .052], [x - w / 2 + .05, yy, .052]].reverse(), S.paint, shade(col, .5), { ao: .3 }); } }
export function windowAC(B, x, y, w) { const K = B.K, W = Math.min(.62, w - .1), c = 0xcdc8ba; K.box(x, y, .16, W, .4, .5, S.paint, c, { gloss: 75, wear: 150 }); K.box(x, y - .03, .1, W + .04, .03, .36, S.paint, 0x8f8c84); for (let i = 0; i < 7; i++) flat(K, x, y + .05 + i * .045, .412, W - .08, .018, .01, S.paint, 0x55544f, { ao: .7 }); for (const s of [-1, 1]) K.beam([x + s * W * .4, y - .02, .36], [x + s * W * .4, y - .36, .01], .03, .03, S.paint, 0x77756d); }

// style: craft (three small lights over tall panels), panel (six panels), plank (studded boards), slab (flush, with a row of square lights), glass
export function door(B, x, y, w, h, style, o = {}) {
  const st = { ...B.st, ...o }, K = B.K, z = -.07, y1 = y + h, sf = o.sf || (style === 'plank' || style === 'craft' ? S.wood : S.paint), col = o.col ?? 0x7a4a2e, x0 = x - w / 2, d = .045, op = { x0, x1: x + w / 2, y0: y, y1: y1, rec: .12, jamb: st.jamb ?? st.trimCol, js: st.js, arch: o.arch }, P = (px, py, pw, ph, t = .012) => flat(K, px, py, z + d / 2 + t / 2, pw, ph, t, sf, shade(col, .94)), lite = (px, py, pw, ph) => { flat(K, px, py - .02, z + d / 2 + .008, pw + .05, ph + .05, .016, sf, col); B.G.add(K, px - pw / 2, px + pw / 2, py + .005, py + ph + .005, z + d / 2 + .019, lookIn(B, px, py, pw, ph, { cloth: 6, lit: .6 })); };
  if (o.arch) { const n = 14, sp = y1 - o.arch, pts = [[x0, y, z + d / 2], [x0 + w, y, z + d / 2]]; for (let k = n; k >= 0; k--) { const g = Math.PI * (1 - k / n); pts.push([x + Math.cos(g) * w / 2, sp + Math.sin(g) * o.arch, z + d / 2]); } K.face(pts, sf, col, { ao: .75 }); }
  else flat(K, x, y, z, w, h, d, sf, col, { ao: .8 });
  if (style === 'craft') { for (const s of [-1, 0, 1]) lite(x + s * w * .27, y1 - .52, w * .19, .3); P(x, y1 - .66, w - .1, .05, .03); for (const s of [-1, 1]) P(x + s * w * .22, y + .16, w * .34, h - .96); }
  else if (style === 'panel') { for (const s of [-1, 1]) { P(x + s * w * .22, y + .14, w * .32, h * .26); P(x + s * w * .22, y + .14 + h * .31, w * .32, h * .33); P(x + s * w * .22, y1 - .1 - h * .16, w * .32, h * .16); } }
  else if (style === 'plank') { for (let i = 1; i < 6; i++) flat(K, x0 + w * i / 6, y, z + d / 2 + .001, .008, h - (o.arch ? o.arch : 0), .004, sf, shade(col, .3)); for (const yy of [y + .3, y + h * .62]) { flat(K, x, yy, z + d / 2 + .004, w * .9, .05, .008, S.paint, 0x26231f, { gloss: 70 }); for (let i = 0; i < 6; i++) K.ball(x - w * .38 + i * w * .152, yy + .012, z + d / 2 + .008, .013, S.paint, 0x1e1c19, { gloss: 55, seg: 6, rings: 3 }); } if (!o.blind) lite(x, y + h * .7, .18, .22); }
  else if (style === 'slab') for (let i = 0; i < 4; i++) lite(x + (o.off ?? .22) * w, y + .42 + i * .4, .19, .19);
  else if (style === 'glass') lite(x, y + .3, w - .3, h - .5);
  // handle, letter plate, threshold
  const hx = x + (o.hand ?? 1) * (w / 2 - .075); flat(K, hx, y + .92, z + d / 2 + .006, .045, .16, .012, S.paint, 0xa88a4c, { gloss: 38 }); K.ball(hx, y + .94, z + d / 2 + .045, .028, S.paint, 0xb0924f, { gloss: 30, seg: 8, rings: 5 }); K.box(x, y - .02, -.02, w + .02, .035, .16, S.paint, 0x6d675d, { gloss: 80 });
  if (o.screen) { const c = o.screen, zz = .012, q = { gloss: 80 }; for (const s of [-1, 1]) flat(K, x + s * (w / 2 - .03), y, zz, .06, h, .03, S.paint, c, q); for (const yy of [y, y + h * .42, y + h - .07]) flat(K, x, yy, zz, w, .07, .03, S.paint, c, q); const n = 7; for (let i = 1; i < n; i++) flat(K, x - w / 2 + w * i / n, y, zz, .014, h, .014, S.paint, c, q); for (const s of [-1, 1]) K.beam([x - s * w * .42, y + h * .5, zz], [x + s * w * .42, y + h * .92, zz], .014, .014, S.paint, c, { ...q, skip: 'e' }); }
  if (st.trim) casing(B, op, { col: st.trimCol, ...st.trim, sill: false }); return op;
}
// a wall lantern; when it is on, it lights the wall and ground round it after dark
export function lantern(B, x, y, o = {}) {
  const K = B.K, c = o.col ?? 0x1f1f1d, on = o.on ?? B.r() < .8, s = o.s ?? 1; flat(K, x, y, .01, .1 * s, .16 * s, .02, S.paint, c, { gloss: 60 }); K.beam([x, y + .12 * s, .01], [x, y + .16 * s, .12 * s], .016, .016, S.paint, c, { gloss: 60 });
  if (o.globe) K.ball(x, y - .02, .13, .085 * s, S.paint, on ? 0xffe2b4 : 0xd8d4c8, { glow: on ? 1 : 0, gloss: 40, seg: 10, rings: 7 }); else { const L = [x, y - .1 * s, .12 * s]; K.box(L[0], L[1], L[2], .1 * s, .2 * s, .1 * s, S.paint, on ? 0xffcf8c : 0xc9c2ae, { glow: on ? 1 : 0, gloss: 40 }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(L[0] + a * .055 * s, L[1] - .01, L[2] + b * .055 * s, .012, .22 * s, .012, S.paint, c, { gloss: 60 }); K.lathe(L[0], L[1] + .2 * s, L[2], [[.095 * s, 0], [.03 * s, .06 * s], [.008, .09 * s]], 4, S.paint, c, { gloss: 60 }); K.box(L[0], L[1] - .02, L[2], .12 * s, .015, .12 * s, S.paint, c, { gloss: 60 }); }
  if (on) { const q = K.world(x, y, .45); B.lamps.push([q[0], q[1], q[2], o.power ?? 1.5]); }
}
// a lamp hanging from a porch ceiling
export function ceilingLamp(B, x, y, z, o = {}) { const K = B.K, on = o.on ?? B.r() < .8; K.beam([x, y, z], [x, y - .18, z], .012, .012, S.paint, 0x1f1f1d); K.ball(x, y - .36, z, .09, S.paint, on ? 0xffd9a0 : 0xd8d4c8, { glow: on ? 1 : 0, gloss: 40, seg: 10, rings: 7 }); if (on) { const q = K.world(x, y - .42, z); B.lamps.push([q[0], q[1], q[2], o.power ?? 1.7]); } }

// ---------------------------------------------------------------- porches and steps
// glazed tiles on the face of a step: a small diamond on each
function riser(B, x, w, y0, y1, z, col) { const K = B.K, n = Math.max(2, Math.round(w / (y1 - y0))), a = w / n, b = y1 - y0, g = { gloss: 26, wear: 30 }; for (let i = 0; i < n; i++) { const cx = x - w / 2 + a * (i + .5), cy = (y0 + y1) / 2; K.face([[cx - a / 2 + .003, y0 + .003, z], [cx + a / 2 - .003, y0 + .003, z], [cx + a / 2 - .003, y1 - .003, z], [cx - a / 2 + .003, y1 - .003, z]], S.paint, i % 2 ? 0xe9e0c8 : col, g); K.face([[cx - a * .34, cy, z + .002], [cx, cy - b * .34, z + .002], [cx + a * .34, cy, z + .002], [cx, cy + b * .34, z + .002]], S.paint, i % 2 ? col : 0xd79a34, g); } }
// what feet stand on along a flight of steps: many small rises along the line of the nosings, from (z0, y0) at the top to
// (z1, y1) at the foot. People are half a metre across, and whole steps would stop them at the bottom one.
export function slope(B, x, w, z0, y0, z1, y1, d = .055) { const m = Math.ceil((y0 - y1) / d); for (let i = 0; i < m; i++) { const a = z1 + (z0 - z1) * i / m, b = z1 + (z0 - z1) * (i + 1) / m; solid(B, x, (a + b) / 2, w, Math.abs(b - a), y1 + (y0 - y1) * (i + 1) / m); } }
// steps down towards the viewer from (z, y) to the ground; n risers
export function steps(B, x, w, z, y, n, sf, col, o = {}) {
  const K = B.K, run = o.run ?? .3, rise = (y - GROUND) / n; for (let i = 1; i < n; i++) { const yt = y - rise * i, zc = z + run * (i - .5); K.box(x, GROUND - .02, zc, w, yt - GROUND + .02, run, sf, col, { skip: 'bk', ao: .92 }); if (o.nose) K.box(x, yt - .035, zc + .012, w + .04, .035, run + .024, o.nose, o.noseCol ?? col); if (o.riser) riser(B, x, w, yt - rise, yt - .02, zc + run / 2 + .004, o.riser); }
  slope(B, x, w, z, y - rise * .3, z + run * (n - .3), GROUND);
  if (o.riser) riser(B, x, w, y - rise, y - .02, z + .004, o.riser);
  if (o.cheek) for (const s of [-1, 1]) { const cw = .26; K.box(x + s * (w / 2 + cw / 2), GROUND - .02, z + run * (n - 1) / 2, cw, y - GROUND + .02, run * (n - 1), o.cheek, o.cheekCol ?? col, { skip: 'bk' }); K.box(x + s * (w / 2 + cw / 2), y, z + run * (n - 1) / 2, cw + .06, .06, run * (n - 1) + .04, S.concrete, 0xd8d3c8); solid(B, x + s * (w / 2 + cw / 2), z + run * (n - 1) / 2, cw, run * (n - 1), y + .06); }
}
export function railing(B, p, q, y, h, col, o = {}) {   // from p to q ([x, z]), balusters between two rails
  const K = B.K, l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.round(l / (o.gap ?? .13))), t = o.t ?? .03, sf = S.paint, g = { gloss: o.gloss ?? 95, skip: 'e' }; K.beam([p[0], y + h, p[1]], [q[0], y + h, q[1]], o.rail ?? .07, .045, sf, col, g); K.beam([p[0], y + .1, p[1]], [q[0], y + .1, q[1]], .04, .04, sf, col, g);
  for (let i = 1; i < n; i++) { const u = i / n; K.box(p[0] + (q[0] - p[0]) * u, y + .1, p[1] + (q[1] - p[1]) * u, t, h - .1, t, sf, col, { skip: 'tb', gloss: g.gloss }); } const cx = (p[0] + q[0]) / 2, cz = (p[1] + q[1]) / 2; solid(B, cx, cz, Math.abs(q[0] - p[0]) + .06, Math.abs(q[1] - p[1]) + .06, y + h);
}
// a square post tapering upwards, with base and cap blocks
export function taper(B, x, z, y0, y1, w0, w1, col) { const K = B.K, a = w0 / 2, b = w1 / 2, ya = y0 + .1, yb = y1 - .1; K.box(x, y0, z, w0 + .06, .1, w0 + .06, S.paint, col); K.box(x, yb, z, w1 + .1, .1, w1 + .1, S.paint, col); for (const [c, s] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const R = (u, v) => [x + u * c + v * s, 0, z - u * s + v * c], P = (u, v, y) => { const r = R(u, v); r[1] = y; return r; }; K.face([P(-a, a, ya), P(a, a, ya), P(b, b, yb), P(-b, b, yb)], S.paint, col, { ao: .92, j: .3 }); } }

// ---------------------------------------------------------------- roofs
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function gutter(B, p, q, col, o = {}) {   // along an eave from p to q, with a downpipe at the far end
  const K = B.K, n = o.n || [0, 1]; K.beam([p[0] + n[0] * .06, p[1] - .05, p[2] + n[1] * .06], [q[0] + n[0] * .06, q[1] - .05, q[2] + n[1] * .06], .11, .1, S.paint, col, { gloss: 60 });
  if (o.pipe) { const [bx, bz] = o.pipe, top = [q[0] + n[0] * .05, q[1] - .1, q[2] + n[1] * .05], el = [bx, q[1] - .1 - (o.fall ?? .34), bz]; K.beam(top, el, .06, .05, S.paint, col, { gloss: 60, skip: 'e' }); K.box(bx, GROUND + .08, bz, .07, el[1] - GROUND - .06, .055, S.paint, col, { gloss: 60 }); K.beam([bx, GROUND + .1, bz], [bx + n[0] * .3, GROUND + .03, bz + n[1] * .3], .06, .05, S.paint, col, { gloss: 60 }); }
}
// two slopes with the ridge along z. y: height where the roof plane crosses the wall line; m: pitch; e, r: overhang at the
// eaves and the gable ends. o: col, under (soffit colour), trim, tails (open rafters), gut (gutter colour), braces (knee braces at the front)
export function gable(B, x0, x1, z0, z1, y, m, e, r, o = {}) {
  const K = B.K, xm = (x0 + x1) / 2, hw = (x1 - x0) / 2, yr = y + hw * m, ye = y - e * m, zb = z0 - (o.back ?? r), zf = z1 + r, t = o.t ?? .11, sf = o.sf || S.shingle, tr = o.trim ?? 0xe8e4da, un = o.under ?? 0xd9d3c4;
  for (const s of [-1, 1]) {
    const xe = xm + s * (hw + e), a = [xe, ye, zf], b = [xe, ye, zb], c = [xm, yr, zb], d = [xm, yr, zf], dn = p => [p[0], p[1] - t, p[2]], Q = s > 0 ? [a, b, c, d] : [b, a, d, c];
    if (!o.bare) K.face(Q, sf, o.col); K.face(Q.map(dn).reverse(), S.board, un, { ao: .5, rot: true });
    K.beam([xe + s * .012, ye - t * .55, zb], [xe + s * .012, ye - t * .55, zf], .028, t * 1.35, S.paint, tr);                                        // fascia
    for (const [z, k] of [[zf, 1], ...(o.back === 0 ? [] : [[zb, -1]])]) { K.beam([xe + s * .02, ye - .075, z + k * .016], [xm, yr - .075, z + k * .016], .04, .19, S.paint, tr); if (!o.bare) K.beam([xe, ye + .012, z + k * .02], [xm, yr + .012, z + k * .02], .07, .02, S.paint, shade(tr, .8)); }   // barge boards and drip edge
    if (o.tails) { const n = Math.round((zf - zb) / .62); for (let i = 0; i <= n; i++) { const z = zb + .1 + (zf - zb - .2) * i / n; K.beam([xe - s * .05, ye - t - .05 + .05 * m, z], [xm + s * (hw - .12), y - t - .05 + .12 * m, z], .05, .1, S.paint, tr, { ao: .6, skip: 't' }); } }
    const gz = o.gutZ && s in o.gutZ ? o.gutZ[s] : [zb, zf]; if (o.gut && gz) gutter(B, [xe, ye, gz[0]], [xe, ye, gz[1]], o.gut, { n: [s, 0], pipe: o.pipe === s || o.pipe === 2 ? [xm + s * (hw + .05), z1 - .12] : null });
    if (!o.bare) K.face(s > 0 ? [[xm + .15, yr - .15 * m + .018, zf], [xm + .15, yr - .15 * m + .018, zb], [xm, yr + .022, zb], [xm, yr + .022, zf]] : [[xm - .15, yr - .15 * m + .018, zb], [xm - .15, yr - .15 * m + .018, zf], [xm, yr + .022, zf], [xm, yr + .022, zb]], sf, shade(o.col, .88), { rot: true });
  }
  if (o.braces) for (const u of o.braces) { const x = xm + u * (hw - .06), yy = y + (hw - Math.abs(u) * (hw - .06)) * m - t - .1; K.beam([x, yy, z1 - .02], [x, yy, zf - .03], .1, .12, S.paint, tr, { ao: .7 }); K.beam([x, yy - .5, z1 + .04], [x, yy - .04, zf - .16], .08, .09, S.paint, tr, { ao: .7 }); K.box(x, yy - .58, z1 + .03, .1, .56, .06, S.paint, tr, { ao: .7 }); }
  return { y: x => yr - Math.abs(x - xm) * m, ridge: yr };
}
export function gableX(B, x0, x1, z0, z1, y, m, e, r, o = {}) { B.K.at(0, 0, 0, Math.PI / 2); gable(B, -z1, -z0, x0, x1, y, m, e, r, o); B.K.end(); const zm = (z0 + z1) / 2, hw = (z1 - z0) / 2; return { y: z => y + (hw - Math.abs(z - zm)) * m, ridge: y + hw * m }; }
// four slopes; boxed eaves
export function hip(B, x0, x1, z0, z1, y, m, e, o = {}) {
  const K = B.K, w = x1 - x0, d = z1 - z0, h = Math.min(w, d) / 2, ye = y - e * m, yr = y + h * m, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, X0 = x0 - e, X1 = x1 + e, Z0 = z0 - e, Z1 = z1 + e, R1 = w >= d ? [x0 + h, yr, zm] : [xm, yr, z1 - h], R2 = w >= d ? [x1 - h, yr, zm] : [xm, yr, z0 + h], sf = o.sf || S.shingle, tr = o.trim ?? 0xe8e4da, A = [X0, ye, Z1], C = [X1, ye, Z1], D = [X1, ye, Z0], E = [X0, ye, Z0];
  const F = w >= d ? [[A, C, R2, R1], [C, D, R2], [D, E, R1, R2], [E, A, R1]] : [[A, C, R1], [C, D, R2, R1], [D, E, R2], [E, A, R1, R2]]; if (!o.bare) for (const f of F) K.face(f, sf, o.col);
  const un = o.under ?? 0xd9d3c4, t = .17, yu = ye - t + .02; for (const q of [[[X0, Z1], [X1, Z1], [x1, z1], [x0, z1]], [[X1, Z1], [X1, Z0], [x1, z0], [x1, z1]], [[X1, Z0], [X0, Z0], [x0, z0], [x1, z0]], [[X0, Z0], [X0, Z1], [x0, z1], [x0, z0]]]) K.face(q.map(([a, b]) => [a, yu, b]).reverse(), S.board, un, { ao: .5 });
  const ring = [A, C, D, E]; ring.forEach((p, i) => { const q = ring[(i + 1) % 4], n = [[0, 1], [1, 0], [0, -1], [-1, 0]][i], g = [n[0] * .012, 0, n[1] * .012]; K.beam([p[0] + g[0], ye - t / 2 + .01, p[2] + g[2]], [q[0] + g[0], ye - t / 2 + .01, q[2] + g[2]], .026, t, S.paint, tr); if (o.gut && i !== 2) gutter(B, p, q, o.gut, { n, pipe: i === 0 ? null : [n[0] > 0 ? x1 + .05 : x0 - .05, i === 1 ? z1 - .15 : z0 + .15], fall: .3 }); });
  if (!o.bare) for (const [p, q] of w >= d ? [[A, R1], [E, R1], [C, R2], [D, R2], [R1, R2]] : [[A, R1], [C, R1], [D, R2], [E, R2], [R1, R2]]) { const l = Math.hypot(...[0, 1, 2].map(i => q[i] - p[i])), n = Math.max(1, Math.round(l / .28)); for (let i = 0; i < n; i++) { const a = lerp(p, q, i / n), b = lerp(p, q, (i + 1.12) / n); a[1] += .035; b[1] += .015; K.beam(a, b, .26, .018, sf, shade(o.col, .8 + .14 * B.r()), { skip: 'b' }); } }
  return { y: (x, z) => y + Math.min(x - x0, x1 - x, z - z0, z1 - z) * m, ridge: yr, R1, R2 };
}
// clay barrel tiles over a sloping plane. O: the corner at the eave, left as seen from outside; U along the eave; V up the slope
const CLAY = [0xb0603c, 0xb86a45, 0xa65535, 0xc07a52, 0x9c4d32, 0xb4643f, 0x8a4a34, 0xc48a62];
export function tiles(B, O, U, V, w, len, o = {}) {
  const K = B.K, N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], cw = .235, nc = Math.round(w / cw), rl = .37, sg = 4, at = (u, v, n) => [O[0] + U[0] * u + V[0] * v + N[0] * n, O[1] + U[1] * u + V[1] * v + N[1] * n, O[2] + U[2] * u + V[2] * v + N[2] * n], L = typeof len === 'function' ? len : () => len, sf = S.stucco;
  for (let c = 0; c < nc; c++) { const u = (c + .5) * w / nc, l = L(u); if (l < .1) continue; const s0 = o.from ? o.from(u) : 0, nr = Math.max(1, Math.round((l - s0) / rl));
    K.face([at(u - cw * .55, s0, .004), at(u + cw * .55, s0, .004), at(u + cw * .55, l, .004), at(u - cw * .55, l, .004)], sf, 0x7a4430, { ao: .5, wear: 60 }); K.farFace([at(u - cw * .5, s0, .07), at(u + cw * .5, s0, .07), at(u + cw * .5, l, .07), at(u - cw * .5, l, .07)], sf, shade(CLAY[c * 5 % 8], .86), { ao: .86, wear: 90, gloss: 88 });
    for (let r = 0; r < nr; r++) { const a = s0 + (l - s0) * r / nr - (r ? .05 : .02), b = s0 + (l - s0) * (r + 1) / nr, col = shade(pickR(B, CLAY), .82 + B.r() * .3), first = K.p.length / 3, R0 = .098, R1 = .078, ji = (B.r() - .5) * .01, l0 = .03, l1 = .006, j = B.r() * 3;
      for (const [v, R, lift] of [[a, R0, l0], [b, R1, l1]]) for (let k = 0; k <= sg; k++) { const g = Math.PI * k / sg, cs = -Math.cos(g), sn = Math.sin(g), nn = [U[0] * cs + N[0] * sn, U[1] * cs + N[1] * sn, U[2] * cs + N[2] * sn]; K.vert(at(u + ji + cs * R, v, lift + sn * R * .82), nn, (k * .06 + j), v / 2 + j, col, .45 + .55 * sn, sf, { wear: 90, gloss: 88 }); }
      for (let k = 0; k < sg; k++) { const p = first + k, q = p + sg + 1; K.i.push(p, p + 1, q, q, p + 1, q + 1); }
      if (r === 0) { const f = []; for (let k = 0; k <= sg; k++) { const g = Math.PI * k / sg; f.push(at(u + ji - Math.cos(g) * R0 * .97, a + .004, l0 + Math.sin(g) * R0 * .8)); } K.face(f, sf, 0x3c241b, { ao: .35, n: [-V[0], -V[1], -V[2]] }); } } }
}
// a row of the same tiles capping a ridge, a hip or a parapet
export function tileCap(B, p, q, o = {}) { const K = B.K, d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), dir = d.map(v => v / l), side = (() => { const a = [-dir[2], 0, dir[0]], h = Math.hypot(...a) || 1; return a.map(v => v / h); })(), up = [side[1] * dir[2] - side[2] * dir[1], side[2] * dir[0] - side[0] * dir[2], side[0] * dir[1] - side[1] * dir[0]].map(v => -v), n = Math.max(1, Math.round(l / .34)), R = o.r ?? .125, sg = 5, U = up[1] < 0 ? up.map(v => -v) : up;
  for (let i = 0; i < n; i++) { const col = shade(pickR(B, CLAY), .84 + B.r() * .28), first = K.p.length / 3, j = B.r() * 3; for (const [t, r, lf] of [[l * i / n - (i ? .04 : 0), R, .02], [l * (i + 1) / n, R * .84, .004]]) for (let k = 0; k <= sg; k++) { const g = Math.PI * k / sg, cs = Math.cos(g), sn = Math.sin(g), nn = [0, 1, 2].map(a => side[a] * cs + U[a] * sn), c = [0, 1, 2].map(a => p[a] + dir[a] * t + side[a] * cs * r + U[a] * (sn * r * .8 + lf)); K.vert(c, nn, k * .07 + j, t / 2 + j, col, .55 + .45 * sn, S.stucco, { gloss: 88 }); }
    for (let k = 0; k < sg; k++) { const a = first + k, b = a + sg + 1; K.i.push(a, b, a + 1, a + 1, b, b + 1); } }
  for (const [e, t, r] of [[p, -1, R], [q, 1, R * .84]]) { const f = []; for (let k = 0; k <= sg; k++) { const g = Math.PI * k / sg, cs = Math.cos(g), sn = Math.sin(g); f.push([0, 1, 2].map(a => e[a] + dir[a] * t * -.004 + side[a] * cs * r + U[a] * (sn * r * .8 + .004))); } K.face(t < 0 ? f : f.reverse(), S.stucco, 0x4a2c20, { ao: .4, n: dir.map(v => v * t) }); } }

// ---------------------------------------------------------------- things on roofs and walls
export function chimney(B, x, z, w, d, y0, y1, sf, col, o = {}) { const K = B.K; K.box(x, y0, z, w, y1 - y0, d, sf, col, { skip: 'b', ao: .95 }); if (o.breast) { K.box(x + o.breast[0], y0, z + o.breast[1], o.breast[2], o.breast[4] - y0, o.breast[3], sf, col, { skip: 'b' }); }
  K.box(x, y1 - .2, z, w + .08, .07, d + .08, sf, shade(col, .92)); K.box(x, y1, z, w + .1, .08, d + .1, S.concrete, 0xcfcac0); for (const s of w > .75 ? [-1, 1] : [0]) K.lathe(x + s * w * .22, y1 + .08, z, [[.1, 0], [.09, .2], [.115, .22], [.115, .26], [.075, .26]], 8, S.stucco, 0xb0633f); }
export function stackPipe(B, x, y, z, h = .42, r = .035, col = 0x8b8c88) { B.K.cyl(x, y - .1, z, r, r, h + .1, 7, S.paint, col, { gloss: 70 }); B.K.lathe(x, y - .02, z, [[r + .07, 0], [r + .02, .05]], 8, S.paint, 0x55524c); }
export function turbine(B, x, y, z) { const K = B.K, c = 0xa9adad; K.cyl(x, y - .12, z, .13, .13, .3, 9, S.paint, c, { gloss: 45 }); K.lathe(x, y + .18, z, [[.13, 0], [.2, .06], [.22, .14], [.18, .22], [.05, .27]], 14, S.paint, c, { gloss: 42 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; K.beam([x + Math.sin(a) * .2, y + .21, z + Math.cos(a) * .2], [x + Math.sin(a + .5) * .2, y + .39, z + Math.cos(a + .5) * .2], .012, .05, S.paint, 0x7d8283, { gloss: 45, skip: 'e' }); } }
export function dish(B, x, y, z, yaw = .6) {   // a satellite dish on a bent arm
  const K = B.K, c = [Math.sin(yaw), .55, Math.cos(yaw)], l = Math.hypot(...c), D = c.map(v => v / l), sd = [D[2], 0, -D[0]].map(v => v / Math.hypot(D[0], D[2])), up = [D[1] * sd[2] - D[2] * sd[1], D[2] * sd[0] - D[0] * sd[2], D[0] * sd[1] - D[1] * sd[0]], C = [x + D[0] * .1, y + .5, z + D[2] * .1], n = 12, ringAt = (r, h) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283; return [0, 1, 2].map(k => C[k] + sd[k] * Math.cos(a) * r + up[k] * Math.sin(a) * r * 1.08 + D[k] * h); }), R0 = ringAt(.3, .07), R1 = ringAt(.17, .02), o = { gloss: 70 }, bk = v => v.map((c, k) => c - D[k] * .03);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; K.face([R1[i], R0[i], R0[j], R1[j]], S.paint, 0xc4c6c4, o); K.face([R1[j], R0[j], R0[i], R1[i]].map(bk), S.paint, 0x9b9e9d, o); K.face([C, R1[i], R1[j]], S.paint, 0xc4c6c4, o); K.face([C, R1[j], R1[i]].map(bk), S.paint, 0x9b9e9d, o); }
  K.tube([[x, y - .05, z], [x, y + .3, z], C], .02, 6, S.paint, 0x6c6f70); const F = [0, 1, 2].map(k => C[k] + D[k] * .42 - up[k] * .06); K.tube([[0, 1, 2].map(k => C[k] - up[k] * .28 + D[k] * .06), [0, 1, 2].map(k => C[k] - up[k] * .22 + D[k] * .3), F], .012, 5, S.paint, 0x77797a); K.box(F[0], F[1] - .03, F[2], .06, .08, .06, S.paint, 0xd0d0cc); }
export function aerial(B, x, y, z, h = 1.9) { const K = B.K, c = 0x8f9394, o = { gloss: 50, skip: 'e' }; K.beam([x, y - .1, z], [x, y + h, z], .03, .03, S.paint, c, o); K.beam([x - .75, y + h - .08, z], [x + .75, y + h - .08, z], .02, .02, S.paint, c, o); for (let i = 0; i < 8; i++) { const l = .62 - i * .055; K.beam([x - .7 + i * .2, y + h - .07, z - l], [x - .7 + i * .2, y + h - .07, z + l], .01, .01, S.paint, c, o); } }
export function condenser(B, x, z) { const K = B.K, y = GROUND; K.box(x, y - .02, z, .95, .09, .95, S.concrete, 0xffffff); K.box(x, y + .07, z, .74, .78, .74, S.paint, 0xb9b6a8, { gloss: 80, wear: 140 }); for (const [c, s] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let i = 0; i < 9; i++) { const yy = y + .16 + i * .07, R = (u, v, h) => [x + u * c + v * s, h, z - u * s + v * c]; K.face([R(-.32, .376, yy), R(.32, .376, yy), R(.32, .376, yy + .03), R(-.32, .376, yy + .03)], S.paint, 0x46453f, { ao: .6 }); } K.cyl(x, y + .85, z, .3, .3, .03, 14, S.paint, 0x3a3a36, { gloss: 70 }); solid(B, x, z, .8, .8, y + .9); }
// where the power comes in: meter box, conduit up through the eave, weatherhead. In a wall's frame; returns the head
export function service(B, x, yTop) { const K = B.K; flat(K, x, 1.35, .06, .3, .46, .12, S.paint, 0x9a9a92, { gloss: 80, wear: 140 }); K.cyl(x, 1.62, .14, .075, .075, .05, 10, S.paint, 0xb9c0c2, { gloss: 30 }); K.tube([[x, 1.8, .06], [x, yTop, .06]], .025, 6, S.paint, 0x8a8c88, { gloss: 70 }); K.tube([[x, yTop, .06], [x, yTop + .08, .1], [x, yTop + .04, .2]], .035, 6, S.paint, 0x77797a); B.drops.push(K.world(x, yTop + .05, .18)); }
export function gableVent(B, x, y, w, h, col, o = {}) { const K = B.K; flat(K, x, y, .012, w, h, .024, S.paint, shade(col, .45), { ao: .5 }); const n = Math.floor(h / .07); for (let i = 0; i < n; i++) { const yy = y + .02 + i * (h - .04) / n; K.face([[x - w / 2, yy, .045], [x + w / 2, yy, .045], [x + w / 2, yy + .05, .024], [x - w / 2, yy + .05, .024]], S.paint, col, { ao: .85 }); } const t = o.t ?? .07; for (const s of [-1, 1]) flat(K, x + s * (w / 2 + t / 2), y - t, .025, t, h + 2 * t, .05, S.paint, col); for (const yy of [y - t, y + h]) flat(K, x, yy, .025, w, t, .05, S.paint, col); }

// a garage door: roll (rows of raised panels), or an older tilting one with braced boards
export function garageDoor(B, x, y, w, h, style, col, o = {}) {
  const st = { ...B.st, ...o }, K = B.K, z = -.09, op = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, rec: .13, jamb: st.jamb ?? st.trimCol, js: st.js }; flat(K, x, y, z, w, h, .04, S.paint, col, { ao: .85 });
  if (style === 'roll') { const n = Math.max(3, Math.round(w / .72)), pw = w / n, ph = h / 4; for (let r = 0; r < 4; r++) { flat(K, x, y + r * ph, z + .021, w, .012, .004, S.paint, shade(col, .35)); for (let i = 0; i < n; i++) { const cx = x - w / 2 + pw * (i + .5); if (r === 3 && o.lites) { flat(K, cx, y + r * ph + .1, z + .026, pw - .12, ph - .2, .014, S.paint, shade(col, .8)); B.G.add(K, cx - pw / 2 + .1, cx + pw / 2 - .1, y + r * ph + .14, y + (r + 1) * ph - .14, z + .035, lookIn(B, cx, y + r * ph, pw, ph, { cloth: 6, lit: .1 })); } else { flat(K, cx, y + r * ph + .07, z + .024, pw - .12, ph - .14, .01, S.paint, shade(col, .9)); flat(K, cx, y + r * ph + .11, z + .032, pw - .2, ph - .22, .012, S.paint, col); } } } }
  else { flat(K, x, y, z + .022, w, h, .004, S.board, col, { ao: .85 }); for (const s of [-1, 1]) { flat(K, x + s * (w / 2 - .08), y, z + .036, .16, h, .024, S.paint, col); } for (const yy of [y, y + h * .5 - .07, y + h - .16]) flat(K, x, yy, z + .036, w - .32, .15, .024, S.paint, col); for (const s of [-1, 1]) K.beam([x, y + .1, z + .035], [x + s * (w / 2 - .16), y + h * .5, z + .035], .14, .022, S.paint, col, { skip: 'e' }); }
  flat(K, x, y + .42, z + .05, .22, .035, .03, S.paint, 0x3a3a38, { gloss: 60 }); K.box(x, y - .015, z + .02, w, .03, .06, S.paint, 0x2a2a28);
  if (st.trim) casing(B, op, { col: st.trimCol, ...st.trim, sill: false }); return op;
}
// posts: turned (Victorian), iron (a pair of bars with rings between them), or a plain square timber with braces
export function turnedPost(B, x, z, y0, y1, col) { const K = B.K, h = y1 - y0; K.box(x, y0, z, .15, .5, .15, S.paint, col); K.box(x, y1 - .42, z, .15, .42, .15, S.paint, col); K.lathe(x, y0 + .5, z, [[.075, 0], [.05, .05], [.07, .1], [.045, .16], [.062, .5], [.058, h - 1.3], [.045, h - 1.12], [.07, h - 1.06], [.05, h - 1], [.075, h - .92]], 10, S.paint, col); }
export function ironPost(B, x, z, y0, y1, col, o = {}) { const K = B.K, c = col, w = o.w ?? .22, g = { gloss: 70 }; for (const s of [-1, 1]) K.box(x + s * w / 2, y0, z, .025, y1 - y0, .025, S.paint, c, g); K.box(x, y0, z, w + .06, .03, .1, S.paint, c, g); K.box(x, y1 - .03, z, w + .06, .03, .1, S.paint, c, g);
  for (let y = y0 + .18; y < y1 - .12; y += .3) { const p = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * 6.283; p.push([x + Math.sin(a) * (w / 2 - .02), y + Math.cos(a) * .1, z]); } K.tube(p, .008, 4, S.paint, c, g); } }
// a screen of pierced concrete blocks
export function breeze(B, x0, x1, y0, y1, col) { const K = B.K, n = Math.round((x1 - x0) / .3), m = Math.round((y1 - y0) / .3), a = (x1 - x0) / n, b = (y1 - y0) / m, d = .1; for (let i = 0; i <= n; i++) K.box(x0 + a * i, y0, 0, .04, y1 - y0, d, S.block, col, { skip: 'tb' }); for (let j = 0; j <= m; j++) K.box((x0 + x1) / 2, y0 + b * j - .02, 0, x1 - x0 + .04, .04, d, S.block, col);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const cx = x0 + a * (i + .5), cy = y0 + b * (j + .5), P = [[cx - a / 2, cy], [cx, cy - b / 2], [cx + a / 2, cy], [cx, cy + b / 2]]; P.forEach((p, k) => { const q = P[(k + 1) % 4]; K.beam([p[0], p[1], 0], [q[0], q[1], 0], d, .03, S.block, col, { skip: 'e' }); }); } }
// three clay pipes set in a wall to let the roof breathe
export function pipeVents(B, x, y, s = .17) { const K = B.K; for (const [dx, dy] of [[-s, 0], [s, 0], [0, s * 1.5]]) { const n = 10, ring = (r, z) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283; return [x + dx + Math.cos(a) * r, y + dy + Math.sin(a) * r, z]; }), A = ring(.085, .035), C = ring(.06, .035), D = ring(.06, -.05); K.face(ring(.06, .002), S.paint, 0x17110e, { ao: .3 }); for (let i = 0; i < n; i++) { const j = (i + 1) % n; K.face([C[i], A[i], A[j], C[j]], S.stucco, 0xa85c3c); K.face([[A[i][0], A[i][1], 0], [A[j][0], A[j][1], 0], A[j], A[i]], S.stucco, 0xa85c3c); } } }

// ---------------------------------------------------------------- more roofs
// a lean-to: high at the back (z0, y0), low at the front (z1, y1). o.clay: barrel tiles
export function shed(B, x0, x1, z0, z1, y0, y1, o = {}) {
  const K = B.K, t = o.t ?? .1, tr = o.trim ?? 0xe8e4da, Q = [[x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]], l = Math.hypot(z1 - z0, y0 - y1);
  if (o.clay) tiles(B, Q[0], [1, 0, 0], [0, (y0 - y1) / l, (z0 - z1) / l], x1 - x0, l); else K.face(Q, o.sf || S.shingle, o.col); K.face(Q.map(p => [p[0], p[1] - t, p[2]]).reverse(), o.clay ? S.plank : S.board, o.under ?? 0xd9d3c4, { ao: .55, rot: !o.clay });
  K.beam([x0, y1 - t * .6, z1 + .012], [x1, y1 - t * .6, z1 + .012], .028, t * 1.3, S.paint, tr); for (const x of [x0, x1]) K.beam([x, y1 - t * .6, z1], [x, y0 - t * .6, z0], .03, t * 1.4, S.paint, tr); if (o.gut) gutter(B, [x0, y1, z1], [x1, y1, z1], o.gut, { n: [0, 1] });
}
// clay-tile roofs. clayGable: ridge along z. clayHip: over the rectangle its eaves draw, all at height ye
export function clayGable(B, x0, x1, z0, z1, y, m, e, r, o = {}) {
  const K = B.K, xm = (x0 + x1) / 2, hw = (x1 - x0) / 2, ye = y - e * m, yr = y + hw * m, sl = Math.hypot(hw + e, (hw + e) * m), zb = z0 - (o.back ?? r), zf = z1 + r, tr = o.trim ?? 0x6a4630;
  for (const s of [-1, 1]) { const xe = xm + s * (hw + e), a = [xe, ye - .03, zf], b = [xe, ye - .03, zb], c = [xm, yr - .03, zb], d = [xm, yr - .03, zf]; tiles(B, [xe, ye, s > 0 ? zf : zb], s > 0 ? [0, 0, -1] : [0, 0, 1], [-s * (hw + e) / sl, (yr - ye) / sl, 0], zf - zb, sl);
    K.face((s > 0 ? [a, b, c, d] : [b, a, d, c]).reverse(), S.plank, 0xd8c8b4, { ao: .5 }); K.beam([xe - s * .02, ye - .08, zb], [xe - s * .02, ye - .08, zf], .04, .1, S.wood, tr);
    for (const [z, k] of o.back === 0 ? [[zf, 1]] : [[zf, 1], [zb, -1]]) { K.beam([xe, ye - .09, z - k * .035], [xm, yr - .09, z - k * .035], .07, .15, o.rake || S.wood, o.rakeCol ?? tr); tileCap(B, [xe, ye + .03, z - k * .07], [xm, yr + .03, z - k * .07], { r: .115 }); }
    if (o.tails !== false) { const n = Math.max(2, Math.round((zf - zb - .3) / .55)); for (let i = 0; i <= n; i++) { const z = zb + .15 + (zf - zb - .3) * i / n; K.beam([xe - s * .05, ye - .1 + .05 * m, z], [xm + s * (hw - .08), y - .1 + .08 * m, z], .08, .11, S.wood, tr, { ao: .6, skip: 't' }); } } }
  tileCap(B, [xm, yr + .04, zb], [xm, yr + .04, zf], { r: .15 }); return { y: x => yr - Math.abs(x - xm) * m, ridge: yr };
}
export const clayGableX = (B, x0, x1, z0, z1, y, m, e, r, o) => { B.K.at(0, 0, 0, Math.PI / 2); clayGable(B, -z1, -z0, x0, x1, y, m, e, r, o); B.K.end(); const zm = (z0 + z1) / 2, hw = (z1 - z0) / 2; return { y: z => y + (hw - Math.abs(z - zm)) * m, ridge: y + hw * m }; };
export function clayHip(B, X0, X1, Z0, Z1, ye, m, o = {}) {
  const K = B.K, W = X1 - X0, D = Z1 - Z0, run = Math.min(W, D) / 2, c = 1 / Math.hypot(1, m), s = m * c, yr = ye + run * m, xm = (X0 + X1) / 2, zm = (Z0 + Z1) / 2, tr = o.trim ?? 0x6a4630, R1 = W >= D ? [X0 + run, yr, zm] : [xm, yr, Z1 - run], R2 = W >= D ? [X1 - run, yr, zm] : [xm, yr, Z0 + run], skip = o.skip || '', len = w => u => Math.min(u, w - u, run) / c;
  if (!skip.includes('f')) tiles(B, [X0, ye, Z1], [1, 0, 0], [0, s, -c], W, len(W)); tiles(B, [X1, ye, Z1], [0, 0, -1], [-c, s, 0], D, len(D)); tiles(B, [X0, ye, Z0], [0, 0, 1], [c, s, 0], D, len(D)); if (!skip.includes('k')) tiles(B, [X1, ye, Z0], [-1, 0, 0], [0, s, c], W, len(W));
  const A = [X0, ye, Z1], C = [X1, ye, Z1], E = [X1, ye, Z0], G = [X0, ye, Z0], up = p => [p[0], p[1] + .05, p[2]]; for (const [p, q] of W >= D ? [[A, R1], [G, R1], [C, R2], [E, R2], [R1, R2]] : [[A, R1], [C, R1], [E, R2], [G, R2], [R1, R2]]) if (Math.hypot(p[0] - q[0], p[2] - q[2]) > .2) tileCap(B, up(p), up(q), { r: .14 });
  const e = o.e ?? .5, un = 0xd8c8b4, yu = ye - .06; for (const q of [[[X0, Z1], [X1, Z1], [X1 - e, Z1 - e], [X0 + e, Z1 - e]], [[X1, Z1], [X1, Z0], [X1 - e, Z0 + e], [X1 - e, Z1 - e]], [[X1, Z0], [X0, Z0], [X0 + e, Z0 + e], [X1 - e, Z0 + e]], [[X0, Z0], [X0, Z1], [X0 + e, Z1 - e], [X0 + e, Z0 + e]]]) K.face(q.map(([a, b], i) => [a, i > 1 ? yu + e * m : yu, b]).reverse(), S.plank, un, { ao: .5 });
  [A, C, E, G].forEach((p, i, a) => { const q = a[(i + 1) % 4]; K.beam([p[0], ye - .07, p[2]], [q[0], ye - .07, q[2]], .04, .12, S.wood, tr); }); return { ridge: yr, R1, R2 };
}
// a wall top drawn by a function of x: the curved gables of the missions. y0 + h(x), t thick, capped with a moulding
export function skyline(B, x0, x1, y0, h, t, sf, col, cap, n = 40) {
  const K = B.K, X = i => x0 + (x1 - x0) * i / n; for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1), ha = h(a + 1e-4), hb = h(b - 1e-4); K.face([[a, y0, 0], [b, y0, 0], [b, y0 + hb, 0], [a, y0 + ha, 0]], sf, col); K.face([[b, y0, -t], [a, y0, -t], [a, y0 + ha, -t], [b, y0 + hb, -t]], sf, col); K.beam([a, y0 + ha + .02, -t / 2], [b, y0 + hb + .02, -t / 2], t + .14, .075, S.stucco, cap, { skip: i && i < n - 1 ? 'e' : '' }); }
  for (const [x, k] of [[x0, -1], [x1, 1]]) { const H = h(x - k * 1e-4); K.face(k < 0 ? [[x, y0, -t], [x, y0, 0], [x, y0 + H, 0], [x, y0 + H, -t]] : [[x, y0, 0], [x, y0, -t], [x, y0 + H, -t], [x, y0 + H, 0]], sf, col); }
}
// a canted bay: a wide face and two at 45 degrees, each drawn by fn(side, half length) in its own frame
export function bay(B, x, z, w, out, fn) { const K = B.K, l = out * Math.SQRT2 / 2; K.at(x, 0, z + out); fn('c', w / 2); K.end(); for (const s of [-1, 1]) { K.at(x + s * (w / 2 + out / 2), 0, z + out / 2, s * Math.PI / 4); fn(s < 0 ? 'l' : 'r', l); K.end(); } }
export const bayPlan = (x, z, w, out, g = 0) => [[x - w / 2 - out - g * 1.41, z], [x - w / 2 - g * .41, z + out + g], [x + w / 2 + g * .41, z + out + g], [x + w / 2 + out + g * 1.41, z]];
// spindlework between two posts, and the fretted brackets under it
export function frieze(B, p, q, y, h, col) { const K = B.K, l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / .105), at = u => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; for (const yy of [y, y + h]) K.beam([p[0], yy, p[1]], [q[0], yy, q[1]], .05, .045, S.paint, col, { skip: 'e' }); for (let i = 1; i < n; i++) { const [x, z] = at(i / n); K.lathe(x, y + .02, z, [[.01, 0], [.018, h * .3], [.009, h * .5], [.018, h * .7], [.01, h - .04]], 5, S.paint, col); }
  for (const [u, s] of [[0, 1], [1, -1]]) { const d = [(q[0] - p[0]) / l * s, (q[1] - p[1]) / l * s], [x, z] = at(u), P = (a, b) => [x + d[0] * a, y - b, z + d[1] * a]; let o = P(.06, .46); for (let k = 1; k <= 6; k++) { const g = k / 6 * Math.PI / 2, e = P(.06 + .4 * (1 - Math.cos(g)), .46 - .44 * Math.sin(g)); K.beam(o, e, .035, .05, S.paint, col, { skip: 'e' }); o = e; } K.ball(P(.15, .2)[0], P(.15, .2)[1], P(.15, .2)[2], .05, S.paint, col, { seg: 8, rings: 5 }); K.beam(P(.05, .05), P(.3, .3), .025, .03, S.paint, col, { skip: 'e' }); } }
export function column(B, x, z, y0, y1, r, col) { const K = B.K, h = y1 - y0; K.box(x, y0, z, r * 2.7, .08, r * 2.7, S.paint, col); K.box(x, y1 - .07, z, r * 2.6, .07, r * 2.6, S.paint, col); K.lathe(x, y0 + .08, z, [[r * 1.25, 0], [r * 1.25, .05], [r * 1.02, .09], [r, .14], [r, h * .35], [r * .82, h - .3], [r * .95, h - .26], [r * .85, h - .22], [r * 1.2, h - .15]], 14, S.paint, col); }
// lettering, house numbers and small signs, all cut from one sheet (js/yards.js): cell = [u0, v0, u1, v1, width / height]
export function sign(B, x, y, h, cell, z = .02, col = 0xffffff) { const K = B.K, [u0, v0, u1, v1, asp] = cell, w = h * asp, q = B.signs, o = q.p.length / 3; for (const [a, b, u, v] of [[-.5, 0, u0, v0], [.5, 0, u1, v0], [.5, 1, u1, v1], [-.5, 1, u0, v1]]) { q.p.push(...K.world(x + a * w, y + b * h, z)); q.n.push(...K.world(0, 0, 1).map((c, i) => c - K.world(0, 0, 0)[i])); q.u.push(u, v); q.c.push((col >> 16) / 255, (col >> 8 & 255) / 255, (col & 255) / 255); } q.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
