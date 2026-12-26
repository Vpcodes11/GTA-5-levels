// Palm Grove, street by street: which house stands on which lot, how its garden is kept and what is left out in the yard.
// Six blocks of four lots, the houses facing the two avenues. The parts come from js/houses.js and js/yards.js; here a
// whole block goes into a handful of meshes: walls and everything solid, window panes, plants, lawn, grass tufts.
// Its own random stream, so the seeded city plan is untouched.
import { T, std } from './util.js';
import { Kit, Panes, LAMPS, houseU, houseMaterial, glassMaterial, porchLit, lampUniform } from './houseKit.js';
import { DESIGNS, PALS } from './houses.js';
import { SURF as S } from './houseSurfaces.js';
import { GROUND, sign } from './houseParts.js';
import { Flora, CELL as C, floraMaterial } from './yardPlants.js';
import * as Y from './yards.js';
import { grassTuft } from './parks.js';

export const IN = 13.2; const HB = 16, LAWN = Y.LAWN, STRIP = [14.98, 15.69];   // half a block; where the pavement ends and the yards begin; the grass strip by the kerb
let seed = 71993;
const fr = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const homes = [], homeCars = [], homeDrops = [], groveStats = { blocks: 0, tris: 0, plants: 0, panes: 0, ms: 0 };

// k: kind of house, p: its paint, d: which side the drive is on (1: next to the neighbour, -1: the corner side, 0: none),
// o: options for the house, y: how the garden is kept (dry: how thirsty the grass is), f: front fence, s: fence down the
// side street, g: garage at the back, ribbon: a drive of two strips, path: what the path is made of, mail: a mailbox's colour,
// bins: how many are out, t: where the yard's tree goes, x: whatever else is lying about
const TURN = Math.PI / 2;
const PLAN = {
  [-132]: { E: [
    { k: 'craftsman', p: 0, d: 1, y: 'green', dry: .2, f: ['picket'], g: {}, ribbon: true, bins: 2, x: (B, H) => { Y.flag(B, H.x + H.dir * 2.25, H.F + 1.5, H.porchZ - .2, .75, 0xe88a3a, 0x2f7f8a); Y.chair(B, H.x + H.dir * 1.2, H.porchZ - 1.0, .3, 0xe9e2d0, H.F); Y.park(B, H.dx, -3.1, 1, 0x7d1a1c); } },
    { k: 'spanish', p: 0, d: 1, o: { gate: false }, y: 'lush', f: ['hedge', { h: .6, w: .5 }], g: { flat: true, sf: S.stucco, door: 'swing', doorCol: 0x7a5238 }, path: 'tile', pcol: 0xf0d8c8, bins: 1, x: (B, H) => { vineOn(B, H.x + H.dir * 3.9, H.zf, 1.4, 1.2, 3.5, 90); B.Q.citrus(B.K, H.x - H.dir * 3.6, -1.7, 1.15); B.Q.pot(B.K, H.wx + H.dir * 1.1, GROUND, H.wz - .4, .2, C.agave); } }],
  W: [
    { k: 'ranch', p: 0, d: 1, y: 'green', dry: .25, mail: 0x2f5d50, bins: 2, x: (B, H) => { Y.hoop(B, H.dx + H.dir * 1.75, -3.4, -H.dir * .35); Y.park(B, H.dx, -2.1, 1, 0xe9e9e4, 'suv'); } },
    { k: 'stuccoBox', p: 3, d: 1, o: { bars: 0xe9e6dc }, y: 'dry', f: ['chain'], s: ['chain', { h: 1.5 }], bins: 3, x: (B, H) => { Y.chair(B, H.x - H.dir * 2.6, -2.2, .5, 0xe4e2da); Y.yardSign(B, H.x - H.dir * 4.4, -.6, 0, Y.SIGN.dog); Y.pool(B, H.x - H.dir * 3.9, -1.9, .75); Y.park(B, H.dx, -3.1, -1, 0x5b6066, 'pickup'); } }] },
  [-88]: { E: [
    { k: 'victorian', p: 0, d: 1, y: 'lush', f: ['iron', { h: 1.15, base: S.brick }], g: { door: 'swing', gs: S.shake }, path: 'brick', pcol: 0xffffff, x: (B, H) => { B.Q.bush(B.K, H.x + H.dir * 3.6, .55, -1.3, .55, .5, .5, C.rose, 40, { col: [1.05, .72, .78] }); B.Q.bush(B.K, H.x + H.dir * 2.2, .5, -1.2, .5, .45, .5, C.rose, 38); B.Q.bush(B.K, H.x + H.dir * .8, .5, -1.25, .5, .45, .5, C.rose, 38, { col: [1.1, .95, .6] }); } },
    { k: 'craftsman', p: 1, d: 1, y: 'green', dry: .35, f: ['hedge', { h: .55, w: .45 }], g: { door: 'roll', lites: true }, bins: 2, mail: 0x26282a, x: (B, H) => { Y.forSale(B, H.x - H.dir * 3.2, -1.3, 0, Y.SIGN.realty); } }],
  W: [
    { k: 'modern', p: 0, d: 1, y: 'desert', pw: 1.5, bins: 0, mail: 0x26282a, x: (B, H) => { Y.rocks(B, [[H.dir * -2.2, -2.2, .5], [H.dir * -3.1, -2.6, .34], [H.dir * -5.4, -1.3, .42], [H.dir * .9, -1.2, .3]]); for (const [x, z, r] of [[-2.7, -1.4, .7], [-4.1, -1.9, .62], [-5.2, -2.3, .5], [-3.6, -2.9, .45]]) B.Q.agave(B.K, H.dir * x, z, r); B.Q.prickly(B.K, H.dir * -5.7, -3, .9); B.Q.clump(B.K, H.dir * 1.5, -1.7, .9, .9, C.grass); Y.park(B, H.dx, -5.4, 1, 0xd39a1e); } },
    { k: 'mission', p: 1, d: 1, y: 'lush', f: ['block', { h: .62, sf: S.stucco, col: 0xe9c795, cap: 0xe2c49a }], g: { flat: true, sf: S.stucco, doorCol: 0x6a4a34 }, path: 'tile', pcol: 0xf0d8c8, bins: 2, x: (B, H) => { vineOn(B, H.x + H.dir * 3.7, H.zf, 1.5, 1.0, 3.6, 120); for (const u of [-1.6, 1.6]) B.Q.pot(B.K, H.wx + u, GROUND, H.wz - .3, .24, C.hib); } }] },
  [-44]: { E: [
    { k: 'spanish', p: 1, d: 0, m: -1, y: 'desert', f: ['iron', { h: 1.25, base: S.stucco, baseCol: 0xe9c9a4 }], path: 'tile', pcol: 0xf0d8c8, x: (B, H) => { B.Q.cypress(B.K, H.wx - 1.53, H.wz - .35, 3.7, .36); B.Q.cypress(B.K, 5.5, -3.2, 4.3, .4); B.Q.agave(B.K, H.dir * -3.4, -1.6, .85); B.Q.agave(B.K, H.dir * 3.9, -1.7, .6); B.Q.prickly(B.K, H.dir * 5.2, -1.9, 1); Y.rocks(B, [[H.dir * -4.3, -1.2, .36], [H.dir * 3.2, -1.1, .3]]); } },
    { k: 'stuccoBox', p: 0, d: 1, o: { awn: true }, y: 'green', dry: .5, f: ['picket', { h: .8 }], bins: 2, mail: 0xe87a92, x: (B, H) => { Y.flamingo(B, H.x - H.dir * 3.4, -1.5, .7); Y.flamingo(B, H.x - H.dir * 2.7, -1.9, -.5); Y.park(B, H.dx, -3.1, 1, 0x2a5f9e, 'pickup'); } }],
  W: [
    { k: 'craftsman', p: 3, d: 1, y: 'dry', dry: .6, f: ['chain', { h: 1 }], g: { door: 'swing' }, ribbon: true, bins: 3, x: (B, H) => { Y.bike(B, H.x - H.dir * 3.4, -1.7, .5, 0xb3261f, 1.2); Y.chair(B, H.x + H.dir * 1.3, H.porchZ - 1.0, -.2, 0x6a8a7a, H.F); } },
    { k: 'ranch', p: 1, d: 1, y: 'neat', dry: .1, f: ['hedge', { h: .5, w: .5 }], bins: 0, mail: 0xf0ece0, x: (B, H) => { Y.yardSign(B, H.dir * -.6, -.55, 0, Y.SIGN.lease); } }] },
  0: { E: [
    { k: 'ranch', p: 2, d: -1, y: 'neat', dry: .3, mail: 0x5a3a28, bins: 2, x: (B, H) => { Y.yardSign(B, H.x - H.dir * 2.1, -.7, 0, Y.SIGN.sale, .42); Y.park(B, H.dx, -2.1, 1, 0xa9adb0, 'suv'); } },
    { k: 'craftsman', p: 2, d: 1, y: 'lush', dry: .3, f: ['boards', { h: .95, col: 0xf0e4d4 }], g: { door: 'swing' }, path: 'brick', pcol: 0xffffff, bins: 2, x: (B, H) => { B.Q.citrus(B.K, H.x - H.dir * 3.3, -1.6, 1.05); Y.surfboard(B, H.x - H.dir * 3.0, H.zf + .55, 0, 0xf2efe4, 0xd8542a, GROUND); Y.chair(B, H.x + H.dir * 1.2, H.porchZ - 1.0, .3, 0x3f6f80, H.F); Y.bike(B, H.dx - H.dir * 1.7, -4.6, TURN, 0x2f7f8a, .16); } }],
  W: [
    { k: 'foursquare', p: 0, d: -1, y: 'green', dry: .2, f: ['picket'], g: { door: 'roll', gs: S.shake }, bins: 2, x: (B, H) => { Y.flag(B, H.wx + H.dir * 1.0, H.F + 1.5, H.porchZ - .25, -.7, 0xe88a3a, 0x2f7f8a); Y.chair(B, H.x - H.dir * 1.2, H.porchZ - 1.2, .2, 0xf0ece0, H.F); Y.chair(B, H.x - H.dir * 2.4, H.porchZ - 1.2, -.2, 0xf0ece0, H.F); Y.park(B, H.dx, -3.2, 1, 0x1f3358); } },
    { k: 'spanish', p: 2, d: 1, o: { gate: false }, y: 'green', dry: .55, f: ['hedge', { h: .7, w: .55, cell: C.leaf, card: .26 }], bins: 3, path: 'stones', x: (B, H) => { B.Q.fronds(B.K, H.x + H.dir * 3.4, .35, -2.4, 1.5, 16); } }] },
  44: { E: [
    { k: 'dingbat', p: 0, d: 0, y: 'green', x: (B, H) => { Y.park(B, 3.65, -5.6, 1, 0x34383d, 'hatch'); Y.park(B, -3.65, -5.5, 1, 0xb3261f); for (const s of [-1, 1]) { B.Q.fronds(B.K, s * 6.1, .3, -1.6, 1.0, 13); B.Q.agave(B.K, s * 6.1, -.6, .42); } } },
    { k: 'mission', p: 0, d: -1, m: -1, y: 'lush', f: ['block', { h: .55, sf: S.stucco, col: 0xf1e9da, cap: 0xe6dccb }], g: { flat: true, sf: S.stucco, doorCol: 0x5d6f62 }, path: 'tile', pcol: 0xf0d8c8, bins: 1, x: (B, H) => { vineOn(B, H.x - 3.5, H.zf, 1.5, 1.2, 3.6, 120); vineOn(B, H.x + 3.8, H.zf, 1.1, .8, 3.4, 80); B.Q.citrus(B.K, H.x - H.dir * 3.4, -1.7, 1.1); } }],
  W: [
    { k: 'stuccoBox', p: 2, d: 1, o: { awn: true, dish: false }, y: 'dry', dry: .8, f: ['chain'], bins: 3, x: (B, H) => { Y.yardSign(B, H.x + H.dir * 2, -.6, 0, Y.SIGN.sale, .42); Y.kettle(B, H.dx - H.dir * 1.9, -5.0); Y.chair(B, H.x - H.dir * 3, -2.3, .4, 0xd9d4c4); Y.chair(B, H.x - H.dir * 3.9, -2.0, -.3, 0x4d86ab); } },
    { k: 'craftsman', p: 4, d: 1, y: 'green', dry: .4, f: ['hedge', { h: .8, w: .55 }], g: { door: 'roll', lites: true }, bins: 2, mail: 0x26282a }] },
  88: { E: [
    { k: 'stuccoBox', p: 1, d: 1, o: { awn: true }, y: 'desert', f: ['block', { h: .85 }], path: 'stones', bins: 2, x: (B, H) => { Y.surfboard(B, H.x - H.dir * 3.85, H.zf + .5, 0, 0xf4efe2, 0x2f7f8a, GROUND); Y.surfboard(B, H.x - H.dir * 3.2, H.zf + .52, .1, 0xe9b44a, 0xf4efe2, GROUND); B.Q.agave(B.K, H.x - H.dir * 3.1, -1.6, .8); B.Q.clump(B.K, H.x - H.dir * 4.3, -1.5, 1, 1, C.grass); Y.bike(B, H.dx - H.dir * 1.75, -4.4, TURN, 0xe07b22, .16); Y.park(B, H.dx, -3, 1, 0x9c8f78, 'hatch'); } },
    { k: 'monterey', p: 0, d: -1, y: 'lush', f: ['hedge', { h: .75, w: .6 }], g: { flat: true, sf: S.stucco, doorCol: 0x5d4333 }, path: 'tile', pcol: 0xf0d8c8, x: (B, H) => { vineOn(B, H.x + H.dir * 1.6, H.zf, 1.1, .4, 4.6, 110); for (const u of [-1.3, 1.3]) B.Q.pot(B.K, H.wx + u, H.F, H.zf + 1.0, .24, C.frond, 0x3f6f86); } }],
  W: [
    { k: 'ranch', p: 3, d: 1, y: 'green', dry: .45, f: ['picket', { h: .75 }], bins: 2, mail: 0x26282a, x: (B, H) => { Y.hoop(B, H.dx - H.dir * 1.8, -3.5, H.dir * .3); Y.bike(B, H.dir * -1.6, -1.4, .3, 0x6e3a8a, 1.25); } },
    { k: 'modern', p: 1, d: 1, y: 'desert', pw: 1.5, mail: 0x3f8f9a, x: (B, H) => { Y.rocks(B, [[H.dir * -3.4, -2.1, .44], [H.dir * -.9, -1.5, .32]]); for (const [x, z, r] of [[-2.4, -1.5, .6], [-4.6, -2.0, .75], [-5.6, -1.2, .5]]) B.Q.agave(B.K, H.dir * x, z, r); for (const x of [-1.6, -5.2]) B.Q.clump(B.K, H.dir * x, -2.5, .95, .9, C.grass); } }] },
};
// a climber up the front wall, w wide, from y0 to y1
function vineOn(B, x, z, w, y0, y1, n) { B.K.at(x, 0, z); B.Q.vine(B.K, -w / 2, w / 2, .2, y1, n * 1.5, C.boug); B.K.end(); B.M.disc(B.K, x, z + .3, .5, Y.SOIL); }
// how far a house reaches to its left and right, chimneys and stairs included (none: it has its own garage or carport),
// and the kinds that are turned the other way to leave room for a drive
const REACH = { craftsman: [4.15, 4.8], spanish: [4.95, 4.45], mission: [4.45, 4.45], stuccoBox: [4.25, 4.25], victorian: [3.95, 3.95], monterey: [4.65, 5.25], foursquare: [4.65, 4.05] }, MIRROR = { craftsman: -1, monterey: -1, modern: -1 };
const ROOF = { spanish: '#cfc6b6', mission: '#b8694a', monterey: '#b8694a', dingbat: '#d6d2c6', modern: '#d9d5ca' };   // what the minimap shows
const hex = c => '#' + c.toString(16).padStart(6, '0');

const plots = [], signs = { p: [], n: [], u: [], c: [], i: [] }, wire = { p: [], u: [], i: [] };
// what one block is built into: K everything solid, G the panes, Q plants, M the lawn map, and lists of lamps, collision boxes and so on
export function openPlot(cx, cz, mapB, r = fr) {
  Y.signSheet(); mapB.push([cx, cz, 2 * IN, 2 * IN, '#93a869']);
  return { K: new Kit(), G: new Panes(), Q: new Flora(), M: new Y.LawnMap(cx, cz), signs, wire, lamps: [], solids: [], keep: [], cuts: [], aprons: [], cars: homeCars, map: mapB, drops: [], beds: [], r, st: {}, cx, cz, spots: {}, taken: [] };
}
// the side of the block a point by the kerb belongs to: 0 north, 1 south, 2 west, 3 east
const edge = (B, p) => { const x = p[0] - B.cx, z = p[2] - B.cz; return Math.abs(x) > Math.abs(z) ? x > 0 ? 3 : 2 : z > 0 ? 1 : 0; };
export function closePlot(B, { addBox, ramps }) {
  const { cx, cz } = B;
  Y.ramps(B, IN); for (const s of B.solids) addBox(s); homeDrops.push(...B.drops); plots.push(B);
  for (const [p, h, ramp] of B.cuts) if (ramp) { const d = Math.sign(p[0] - cx), c = p[2] - cz; ramps.push({ cx: B.cx, cz: B.cz, d, k0: c - h, k1: c + h, z0: p[2] - h + Y.RAMP.flare * .6, z1: p[2] + h - Y.RAMP.flare * .6, x: B.cx + d * HB }); }
  // where the city may put its trees and hydrants: one spot a yard; along the kerb, clear of the drives
  const cutsOn = side => B.cuts.filter(([p]) => edge(B, p) === side).map(([p, w]) => [side > 1 ? p[2] - cz : p[0] - cx, w]);
  return {
    yard: (lx, lz) => B.spots[lx + ',' + lz](),
    kerb(side, u, what) {
      const cuts = cutsOn(side), need = what === 'tree' ? 1.1 : .55, ok = v => cuts.every(([c, w]) => Math.abs(v - c) > w + need) && B.taken.every(([s, c]) => s !== side || Math.abs(v - c) > 1.6), a = Math.sin(cx + cz * 3 + side) > 0 ? 1 : -1;
      const list = what === 'tree' && side > 1 ? [11.3 * a, -11.3 * a, 9.8 * a, -9.8 * a, 8.4 * a, -8.4 * a, 4.6 * a, -4.6 * a, 6.6 * a, -6.6 * a, 0] : Array.from({ length: 60 }, (_, k) => u + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .4), v = list.find(ok) ?? u; B.taken.push([side, v]);
      if (what === 'tree') B.M.at0(side < 2 ? cx + v : cx + (side === 3 ? 15.3 : -15.3), side < 2 ? cz + (side ? 15.3 : -15.3) : cz + v, .62, Y.SOIL); return v; } };
}
export function plotBlock(cx, cz, { addBox, mapB, ramps }) {
  const t0 = performance.now(), plan = PLAN[cz], B = openPlot(cx, cz, mapB), K = B.K;
  for (const [side, f] of [['E', 1], ['W', -1]]) plan[side].forEach((q, i) => {
    // n: on which side the neighbour is; s: the drive's side; turn: which way round the house is built
    const n = (i ? 1 : -1) * f, s = q.d * n, turn = (s ? s * (MIRROR[q.k] || 1) : 1) * (q.m || 1), R = REACH[q.k], pal = PALS[q.k][q.p], off = R && s ? -s * Math.min(1.9, 6 - R[-s * turn > 0 ? 1 : 0]) : 0;   // moved to one side of the lot, so a drive fits down the other
    K.at(cx + f * IN, 0, cz + (i ? 6.6 : -6.6), f * TURN); Object.assign(B, { inner: n, north: !i, back: f > 0, no: 1800 + (cz + 132) / 44 * 100 + (i ? 24 : 12) + (f > 0 ? 1 : 0), cloth: null }); K.wear = q.y === 'dry' ? 135 : q.y === 'neat' ? 35 : 75;
    K.at(off, 0, 0); const H = DESIGNS[q.k](B, { pal, flip: turn, ...q.o }), [nx, ny, nz, nh, nc] = H.num; Y.number(B, nx, ny, nh, B.no, nz, nc); if (H.name) sign(B, H.name[0], H.name[1], H.name[3], Y.SIGN.palms, H.name[2], H.name[4]); for (const [x, y, z, w] of B.beds.splice(0)) B.Q.hedge(K, x - w / 2, x + w / 2, z, .26, .26, C.daisy, { y, card: .15, dense: 34 }); K.end();
    Object.assign(H, { off, pal, x: off, dir: s || turn, zf: H.z1, dx: H.drive ? H.drive.x : s * 5.05, wx: H.walk ? H.walk[0] + off : 0, wz: H.walk ? H.walk[1] : 0, porchZ: H.porch ? H.porch[1] : H.z1 });
    { const [x, , z] = K.world(H.wx, 0, 0); homes.push({ no: B.no, kind: q.k, x, z, f, floor: H.F, path: -H.wz, path0: !!H.walk }); }   // where the front path starts, and the way to the door
    const [mx, , mz] = K.world(off + (H.x0 + H.x1) / 2, 0, (H.z0 + H.z1) / 2); mapB.push([mx, mz, H.z1 - H.z0, H.x1 - H.x0, ROOF[q.k] || hex(pal.roof)]);
    B.spots[f + ',' + (i ? 1 : -1)] = Y.yard(B, H, q); q.x && q.x(B, H); K.end();
  });
  groveStats.ms += performance.now() - t0; return closePlot(B, { addBox, ramps });
}

// ---------------------------------------------------------------- the lawn: green where it is watered, straw where it is not, with bare soil, beds and gravel
const lawnU = { uGr: { value: null }, uDr: { value: null }, uTx: { value: 0 } };
function lawnMaterial(mask, lamps) {
  const m = std(0xffffff, { roughness: 1, envMapIntensity: .6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, lawnU, { uMask: { value: mask } }); sh.vertexShader = 'attribute vec2 aM; varying vec2 vLm; varying vec3 vLw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLm = aM; vLw = position;');
    sh.fragmentShader = `varying vec2 vLm; varying vec3 vLw; uniform sampler2D uMask, uGr, uDr; uniform float uTx;
float lh(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ln(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <map_fragment>', `
    { vec2 p = vLw.xz + 700.; vec3 mk = texture2D(uMask, vLm).rgb; float n1 = ln(p * .55), n2 = ln(p * 2.7), n3 = ln(p * 12.), n4 = ln(p * 38.), px = max(fwidth(p.x), fwidth(p.y));
      vec3 g = uTx > .5 ? (texture2D(uGr, p / 2.3).rgb * .62 + texture2D(uGr, p.yx / 6.1).rgb * .38) * vec3(1.02, .93, .86) : vec3(.10, .15, .045) * (.7 + .6 * n4), d = uTx > .5 ? texture2D(uDr, p / 2.9).rgb * vec3(.86, .82, .74) : vec3(.36, .29, .15) * (.7 + .6 * n4);
      float dry = smoothstep(.3, .82, mk.r + (n1 - .5) * .8 + (n2 - .5) * .34); vec3 c = mix(g, mix(g * vec3(1.5, 1.22, .9), d, dry), dry) * (.84 + .3 * n2);
      float so = smoothstep(.36, .62, mk.g + (n2 - .5) * .42 + (n3 - .5) * .4), gv = smoothstep(.42, .58, mk.b + (n3 - .5) * .3);
      vec3 earth = mix(vec3(.085, .055, .034), vec3(.20, .135, .085), n3 * .55 + n4 * .45); earth = mix(earth, vec3(.26, .19, .11), step(.8, n4) * .6);
      c = mix(c, earth, max(so, smoothstep(.93, 1.05, mk.r + n2 * .42) * .8));
      if (gv > .01) { vec2 q = p * 24., i = floor(q), f = q - i; float a = 9.; vec2 id = i; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), z = o + .5 + (vec2(lh(i + o), lh(i + o + 7.3)) - .5) * .8 - f; float e = dot(z, z); if (e < a) { a = e; id = i + o; } }
        float fade = smoothstep(.05, .012, px); vec3 st = mix(vec3(.36, .29, .21), vec3(.58, .50, .39), lh(id + 3.)); st = mix(st, vec3(.29, .22, .17), step(.86, lh(id + 9.))); c = mix(c, mix(vec3(.45, .37, .28), st * (1.12 - .62 * smoothstep(.1, .55, a)), fade) * (.86 + .26 * n1), gv); }
      diffuseColor.rgb = c; }`); };
  m.customProgramCacheKey = () => 'yardlawn'; return porchLit(m, lamps);
}
// the grass strip along the kerb, broken where a path or a drive crosses it: [x0, x1, z0, z1] from the block's centre
function strips(B) {
  const out = []; for (let s = 0; s < 4; s++) { let run = [[-12.4, 12.4]]; for (const [w, h] of B.cuts) if (edge(B, w) === s) { const c = s > 1 ? w[2] - B.cz : w[0] - B.cx; run = run.flatMap(([a, b]) => c + h <= a || c - h >= b ? [[a, b]] : [[a, c - h], [c + h, b]].filter(([i, j]) => j - i > .25)); }
    const k = s % 2 ? 1 : -1, lo = Math.min(k * STRIP[0], k * STRIP[1]), hi = Math.max(k * STRIP[0], k * STRIP[1]); for (const [a, b] of run) out.push(s < 2 ? [a, b, lo, hi] : [lo, hi, a, b]); } return out;
}
const sheet = (cx, cz, y, rects, uv) => { const p = [], u = [], n = [], x = []; for (const [x0, x1, z0, z1] of rects) { const o = p.length / 3; for (const [a, b] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { p.push(cx + a, y, cz + b); n.push(0, 1, 0); u.push(a / 32 + .5, uv * b / 32 + .5); } x.push(o, o + 1, o + 2, o, o + 2, o + 3); } return { p, u, n, i: x }; };
const lawnGeometry = B => { const o = sheet(B.cx, B.cz, LAWN, [[-IN - .03, IN + .03, -IN - .03, IN + .03], ...strips(B)], 1); return flatGeo(o, [['normal', o.n, 3], ['aM', o.u, 2]]); };
// the pavement round the block, with the grass strip and the ramps left out of it
function pavement(B) {
  let r = [[-HB, HB, -HB, -IN], [-HB, HB, IN, HB], [-HB, -IN, -IN, IN], [IN, HB, -IN, IN]]; const g = .03;
  const holes = [...strips(B).map(([a, b, c, d]) => [a + g, b - g, c + g, d - g]), ...B.cuts.filter(c => c[2]).map(([p, h]) => { const s = Math.sign(p[0] - B.cx), a = s * (IN + Y.RAMP.top), z = p[2] - B.cz; return [Math.min(a, s * 17), Math.max(a, s * 17), z - h, z + h]; })];
  for (const [a, b, c, d] of holes) r = r.flatMap(q => { const [x0, x1, z0, z1] = q; if (b <= x0 || a >= x1 || d <= z0 || c >= z1) return [q]; const m = Math.max(z0, c), n = Math.min(z1, d); return [[x0, x1, z0, c], [x0, x1, d, z1], [x0, a, m, n], [b, x1, m, n]].filter(([i, j, k, l]) => j - i > .001 && l - k > .001); });
  return sheet(B.cx, B.cz, .18, r, -1);
}
// blades of grass near the camera, wherever the map says there is a lawn and nothing stands on it
function grassOn(B) {
  const n = 256, used = new Uint8Array(n * n), at = v => Math.max(0, Math.min(n - 1, (v / 32 + .5) * n | 0)), mark = (x0, x1, z0, z1) => { for (let i = at(z0 - B.cz); i <= at(z1 - B.cz); i++) used.fill(1, i * n + at(x0 - B.cx), i * n + at(x1 - B.cx) + 1); };
  for (const s of B.solids) if (s.x1 - s.x0 > .2 && s.z1 - s.z0 > .2) mark(s.x0, s.x1, s.z0, s.z1); for (const k of B.keep) mark(...k); for (const [w, h] of B.cuts) edge(B, w) > 1 ? mark(w[0] - .8, w[0] + .8, w[2] - h, w[2] + h) : mark(w[0] - h, w[0] + h, w[2] - .8, w[2] + .8);
  const { geo, mat } = grassTuft(), N = 4200, im = new T.InstancedMesh(geo, mat, N), o = new T.Object3D(), c = new T.Color(); let k = 0;
  for (let i = 0; i < N * 3 && k < N; i++) {
    let x, z; if (fr() < .16) { const a = 12.3 * (fr() * 2 - 1), b = (STRIP[0] + fr() * (STRIP[1] - STRIP[0])) * (fr() < .5 ? -1 : 1); [x, z] = fr() < .5 ? [a, b] : [b, a]; } else { x = (fr() * 2 - 1) * IN; z = (fr() * 2 - 1) * IN; }
    const j = at(z) * n + at(x); if (used[j]) continue; const [d, s, g] = B.M.at(B.cx + x, B.cz + z); if (s > 90 || g > 90 || fr() < d / 255 * .75) continue;
    const edge = used[j + 1] || used[j - 1] || used[j + n] || used[j - n], q = d / 255, v = .8 + fr() * .3; o.position.set(B.cx + x, LAWN - .008, B.cz + z); o.rotation.set(0, fr() * 6.28, 0); o.scale.set(.9 + fr() * .5, (.45 + fr() * .4) * (edge ? 1.5 : 1), .9 + fr() * .5); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k++, c.setRGB(v * (1.45 + q * .7), v * (1.42 + q * .2), v * 1.25));
  }
  im.count = k; im.receiveShadow = true; im.computeBoundingSphere(); im.visible = false; return im;
}

// ---------------------------------------------------------------- meshes
const still = m => { m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; return m; };
const flatGeo = (o, extra) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); for (const [k, a, n] of extra) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(o.i); return g; };
// the same walls without their small parts, for blocks a street or two away
function coarse(g, more) { const p = g.attributes.position.array, x = g.index.array, out = more.slice(); for (let i = 0; i < x.length; i += 3) { const [a, b, c] = [x[i] * 3, x[i + 1] * 3, x[i + 2] * 3], e = (u, v) => (p[u] - p[v]) ** 2 + (p[u + 1] - p[v + 1]) ** 2 + (p[u + 2] - p[v + 2]) ** 2; if (Math.max(e(a, b), e(b, c), e(c, a)) > .3) out.push(x[i], x[i + 1], x[i + 2]); } const f = new T.BufferGeometry(); for (const k in g.attributes) f.setAttribute(k, g.attributes[k]); f.setIndex(new T.BufferAttribute(new Uint32Array(out), 1)); return f; }
// builds the meshes and returns the per-frame step: tick(camera position, time)
export function finishGrove(scene, renderer, mats) {
  const t0 = performance.now(), list = [], glass = glassMaterial();
  for (const B of plots) {
    const lamps = lampUniform(B.lamps.slice(0, LAMPS)), g = B.K.geometry(), hm = houseMaterial(renderer, lamps), near = still(new T.Mesh(g, hm)), far = still(new T.Mesh(coarse(g, B.K.fi), hm)), panes = still(new T.Mesh(B.G.geometry(), glass)), plants = still(new T.Mesh(B.Q.geometry(), porchLit(floraMaterial(), lamps))), lawn = still(new T.Mesh(lawnGeometry(B), lawnMaterial(B.M.done(), lamps))), grass = grassOn(B);
    panes.castShadow = lawn.castShadow = false; far.visible = false; scene.add(near, far, panes, plants, lawn, grass); list.push({ x: B.cx, z: B.cz, near, far, panes, plants, grass }); B.water && B.water.i.length && scene.add(B.water.mesh()); groveStats.blocks++; groveStats.tris += B.K.tris; groveStats.plants += B.Q.tris; groveStats.panes += B.G.count;
  }
  const walk = { p: [], u: [], n: [], i: [] }; for (const B of plots) { const o = pavement(B), k = walk.p.length / 3; walk.p.push(...o.p); walk.u.push(...o.u); walk.n.push(...o.n); for (const i of o.i) walk.i.push(k + i); }
  { const m = still(new T.Mesh(flatGeo(walk, [['normal', walk.n, 3], ['uv', walk.u, 2]]), mats.walk)); m.castShadow = false; scene.add(m); }
  if (signs.i.length) { const m = still(new T.Mesh(flatGeo(signs, [['normal', signs.n, 3], ['uv', signs.u, 2], ['color', signs.c, 3]]), std(0xffffff, { map: Y.signSheet(), vertexColors: true, alphaTest: .5, roughness: .6, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))); m.castShadow = false; scene.add(m); }
  if (wire.i.length) { const m = still(new T.Mesh(flatGeo(wire, [['normal', wire.p.map((_, i) => i % 3 === 1 ? 1 : 0), 3], ['uv', wire.u, 2]]), std(0xffffff, { map: Y.wireTexture(), transparent: true, depthWrite: false, side: T.DoubleSide, roughness: .5 }))); m.castShadow = false; scene.add(m); }
  plots.length = 0; groveStats.ms += performance.now() - t0;
  return (cam, t) => {
    houseU.uTime.value = t; if (!lawnU.uTx.value && mats.park.map && mats.grass.map) { lawnU.uGr.value = mats.park.map; lawnU.uDr.value = mats.grass.map; lawnU.uTx.value = 1; }
    for (const b of list) { const d = Math.hypot(cam.x - b.x, cam.z - b.z, cam.y * .8), close = d < (b.near.visible ? 78 : 72); b.near.visible = close; b.far.visible = !close; b.grass.visible = d < 46; }
  };
}
