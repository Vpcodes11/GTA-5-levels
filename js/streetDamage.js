// Street props that cars knock over: lamp posts, hydrants (which then gush water), bins, parking meters,
// newspaper boxes and parked mopeds. They are instances in shared meshes, so a knocked prop is found by its
// geometry and position once, and only the instances that are falling get their matrices rewritten.
import { T, R } from './util.js';
import { scene, near } from './world.js';
import { props, PROP } from './streetProps.js';
import { emit } from './fx.js';
import { sfx } from './audio.js';
import { S } from './state.js';
import { gawk } from './people.js';

// per kind: hit radius, how much speed the car keeps, fall time, how far it slides
const KIND = { lamp: [.45, .55, .9, .4], hydrant: [.4, .7, .35, 1.2], bin: [.45, .85, .4, 2.4], meter: [.3, .85, .35, .8], news: [.4, .8, .4, 1.8], moped: [.7, .8, .5, 2.2] };
const GS = 8, cells = new Map(), falling = [], gushing = [];
const m4 = new T.Matrix4(), q = new T.Quaternion(), ax = new T.Vector3(), v3 = new T.Vector3(), piv = new T.Matrix4(), back = new T.Matrix4();
let ready = false;
export const knocked = [];

export function initStreetDamage() {
  const byGeo = new Map();
  for (const kind in KIND) for (const part of PROP[kind] || []) if (props[part]) byGeo.set(props[part].geo, kind);
  if (!byGeo.size) return;
  const objs = new Map();
  scene.traverse(o => {
    if (!o.isInstancedMesh || !byGeo.has(o.geometry)) return;
    const kind = byGeo.get(o.geometry);
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m4); v3.setFromMatrixPosition(m4);
      const k = kind + ':' + Math.round(v3.x * 10) + ',' + Math.round(v3.z * 10);
      let ob = objs.get(k);
      if (!ob) { ob = { kind, x: v3.x, y: v3.y, z: v3.z, parts: [], down: false }; objs.set(k, ob); const ck = Math.floor(v3.x / GS) * 1000 + Math.floor(v3.z / GS); (cells.get(ck) || cells.set(ck, []).get(ck)).push(ob); }
      ob.parts.push({ mesh: o, i, m0: m4.clone() });
    }
  });
  // tag each prop's collision box, so a car that drives into it knocks it over instead of stopping dead
  for (const list of cells.values()) for (const ob of list)
    for (const b of near(ob.x, ob.z)) if (!b.knock && b.x1 - b.x0 < 1.2 && b.z1 - b.z0 < 1.2 && Math.abs((b.x0 + b.x1) / 2 - ob.x) < .5 && Math.abs((b.z0 + b.z1) / 2 - ob.z) < .5) { b.knock = ob; ob.box = b; }
  ready = true;
}
// a car ran into a tagged collision box: true when the prop went over (the box then no longer blocks)
export function knockBox(b, c) { if (b.knock.down || Math.abs(c.v) < 3) return false; knock(b.knock, c); return true; }

function knock(ob, c) {
  ob.down = true; knocked.push(ob);
  const [, keep, time, slide] = KIND[ob.kind], sp = Math.abs(c.v), fx = Math.sin(c.h) * Math.sign(c.v), fz = Math.cos(c.h) * Math.sign(c.v);
  // its collision box stops counting
  if (ob.box) ob.box.top = -1;
  falling.push({ ob, t: 0, time: time * (1 + 8 / (sp + 8)), dx: fx, dz: fz, slide: slide * Math.min(1, sp / 14) });
  c.v *= keep; if (c.yv !== undefined) c.yv += R(-.4, .4);
  sfx(ob.kind === 'lamp' || ob.kind === 'hydrant' ? 'crash' : 'hit', ob.x, ob.z);
  if (c === S.myCar) S.shake = Math.max(S.shake, ob.kind === 'lamp' ? .5 : .2);
  if (ob.kind === 'hydrant') gushing.push({ x: ob.x, z: ob.z, t: 14, acc: 0 });
  if (ob.kind === 'hydrant' || ob.kind === 'lamp') gawk(ob.x, ob.z, 28);
}
// Called for each moving car: knocks over whatever its nose runs into.
export function carHitsProps(c) {
  if (!ready || Math.abs(c.v) < 3) return;
  const s = Math.sign(c.v), px = c.x + Math.sin(c.h) * 1.9 * s, pz = c.z + Math.cos(c.h) * 1.9 * s;
  const list = cells.get(Math.floor(px / GS) * 1000 + Math.floor(pz / GS)); if (!list) return;
  for (const ob of list) {
    if (ob.down) continue;
    const dx = ob.x - c.x, dz = ob.z - c.z, fx = Math.sin(c.h), fz = Math.cos(c.h), a = (dx * fx + dz * fz) * s, l = Math.abs(dx * fz - dz * fx);
    if (a > 0 && a < 2.4 + KIND[ob.kind][0] && l < 1.05 + KIND[ob.kind][0]) knock(ob, c);
  }
}
export function streetDamageTick(dt) {
  for (let n = falling.length - 1; n >= 0; n--) {
    const f = falling[n], ob = f.ob; f.t += dt;
    const u = Math.min(1, f.t / f.time), ang = (Math.PI / 2 - (ob.kind === 'moped' ? .25 : .02)) * u * u, sl = f.slide * Math.sin(u * Math.PI / 2);
    // tip over about the base, away from the car, sliding a little
    ax.set(f.dz, 0, -f.dx).normalize(); q.setFromAxisAngle(ax, ang);
    const bx = ob.x + f.dx * sl, bz = ob.z + f.dz * sl;
    piv.makeTranslation(bx, ob.y, bz); back.makeTranslation(-ob.x, -ob.y, -ob.z);
    m4.makeRotationFromQuaternion(q);
    const lift = ob.kind === 'lamp' ? 0 : .12 * Math.sin(u * Math.PI);
    for (const p of ob.parts) {
      const m = piv.clone().multiply(m4).multiply(back).multiply(p.m0); m.elements[13] += lift;
      p.mesh.setMatrixAt(p.i, m); p.mesh.instanceMatrix.needsUpdate = true;
    }
    if (u >= 1) { falling.splice(n, 1); if (ob.kind === 'lamp') sfx('crash', bx, bz); }
  }
  // a broken hydrant sprays a column of water for a while
  for (let n = gushing.length - 1; n >= 0; n--) {
    const g = gushing[n]; g.t -= dt; if (g.t <= 0) { gushing.splice(n, 1); continue; }
    if (Math.abs(g.x - S.pos.x) + Math.abs(g.z - S.pos.z) > 160) continue;
    g.acc += dt * 30 * Math.min(1, g.t / 3);
    while (g.acc > 1) { g.acc--; emit(g.x + R(-.15, .15), .5, g.z + R(-.15, .15), 0xffffff, R(.2, .38), R(.7, 1.1), R(-1, 1), R(7, 10), R(-1, 1), .3); }
  }
}
// standing props of a kind near (x, z), nearest first (tests and missions)
export function propsNear(kind, x, z, r) {
  const out = [];
  for (const list of cells.values()) for (const ob of list) if (ob.kind === kind && !ob.down && Math.hypot(ob.x - x, ob.z - z) < r) out.push(ob);
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
