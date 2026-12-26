// Cars: models, driving physics, damage and explosions, traffic, police and racing AI, entering and leaving.
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { T, R, pick, clamp, wrap, mc_, std, paint } from './util.js';
import { scene, slabAt, slabY, rampAt, ramps, CITY, SHORE, WORLD, near, nbrs, node, same, lanePt, nearestNode, nodeX, nodeZ, headMat, nf, blocks, HB, LO, ground, solid, randNode } from './world.js';
import { S, plPos } from './state.js';
import { peds, pl, knock, crossers, gawk } from './people.js';
import { crime } from './police.js';
import { agents, damagePlayer } from './combat.js';
import { sfx, stationName } from './audio.js';
import { smoke, explosion, sparks } from './fx.js';
import { toast, setHelp } from './hud.js';
import { makeVehicleModel, trafficStyle } from './vehicleModels.js';
import { homeCars } from './palmGrove.js';
import { lightState, spots } from './districts.js';
import { detailed, downtown } from './streets.js';
import { knockBox } from './streetDamage.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

export const cars = [];
// Car bodies are drawn in code: a side profile with wheel arches is extruded to the car's width with rounded edges,
// and the glass is the cabin profile extruded slightly wider. Shapes are built once per style and shared.
const STYLES = {
  sedan: { tail: .9, belt: .97, rwB: -1.2, rwT: -.65, roof: 1.44, wsT: .35, wsB: 1.0, hood: .86, nose: .72, pillars: [-.15] },
  sport: { tail: .78, belt: .86, rwB: -1.5, rwT: -.55, roof: 1.18, wsT: -.05, wsB: .75, hood: .72, nose: .6, pillars: [] },
  suv: { tail: 1.0, belt: 1.05, rwB: -2.08, rwT: -1.98, roof: 1.72, wsT: .75, wsB: 1.3, hood: 1.02, nose: .9, pillars: [-.3, -1.3] }
};
const bx = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const merge = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
// Moves along a polyline and rounds each inner corner with a curve.
function roundPath(s, pts, r) {
  s.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, d1 * .45, d2 * .45);
    s.lineTo(b[0] + (a[0] - b[0]) * k / d1, b[1] + (a[1] - b[1]) * k / d1);
    s.quadraticCurveTo(b[0], b[1], b[0] + (c[0] - b[0]) * k / d2, b[1] + (c[1] - b[1]) * k / d2);
  }
  s.lineTo(...pts.at(-1));
}
// Extrudes a side profile (x = along the car, y = up) across the car's width, centred.
function slab(shape, width, bevel, seg) {
  const g = new T.ExtrudeGeometry(shape, { depth: width - bevel * 2.4, bevelEnabled: true, bevelThickness: bevel * 1.2, bevelSize: bevel, bevelSegments: seg, curveSegments: 6 });
  return g.rotateY(-Math.PI / 2).translate((width - bevel * 2.4) / 2, 0, 0);
}
const lineZ = (z0, y0, z1, y1, y) => z0 + (z1 - z0) * (y - y0) / (y1 - y0);
const SHAPES = {};
function styleGeo(name) {
  if (SHAPES[name]) return SHAPES[name];
  const P = STYLES[name], s = new T.Shape();
  roundPath(s, [[-2.16, .34], [-2.2, .55], [-2.14, P.tail], [P.rwB, P.belt], [P.rwT, P.roof], [P.wsT, P.roof], [P.wsB, P.belt], [1.98, P.hood], [2.2, P.nose], [2.2, .46], [2.14, .34]], .14);
  s.lineTo(1.86, .34); s.absarc(1.4, .34, .46, 0, Math.PI, false); s.lineTo(-.89, .34); s.absarc(-1.35, .34, .46, 0, Math.PI, false); s.closePath();
  const pillars = P.pillars.map(z => bx(1.94, P.roof - P.belt - .06, .1, 0, (P.roof + P.belt) / 2 - .02, z));
  const body = toCreasedNormals(merge([slab(s, 1.9, .05, 3), ...pillars]), Math.PI / 5);
  // The glass follows the windscreen and rear window a little outside the paint, and stops under the roof.
  const gt = P.roof - .05, gb = P.belt, gl = new T.Shape([
    new T.Vector2(P.rwB - .05, gb), new T.Vector2(lineZ(P.rwB, P.belt, P.rwT, P.roof, gt) - .05, gt),
    new T.Vector2(lineZ(P.wsB, P.belt, P.wsT, P.roof, gt) + .05, gt), new T.Vector2(P.wsB + .05, gb)]);
  const glass = slab(gl, 1.93, .05, 1);
  // Bumpers, grille, side skirts and mirrors share one dark trim mesh.
  const trim = [bx(1.9, .2, .16, 0, .42, 2.22), bx(1.9, .2, .16, 0, .46, -2.21), bx(.9, .16, .06, 0, P.nose - .2, 2.24),
    bx(1.96, .1, 1.7, 0, .37, 0), bx(.16, .1, .2, -1.02, P.belt + .07, P.wsB - .15), bx(.16, .1, .2, 1.02, P.belt + .07, P.wsB - .15)];
  if (name === 'sport') trim.push(bx(1.76, .05, .38, 0, P.tail + .24, -2.0), bx(.06, .22, .1, -.62, P.tail + .12, -2.0), bx(.06, .22, .1, .62, P.tail + .12, -2.0));
  if (name === 'suv') trim.push(bx(.06, .06, 2.6, -.78, P.roof + .07, -.5), bx(.06, .06, 2.6, .78, P.roof + .07, -.5));
  const head = merge([bx(.44, .12, .1, -.6, P.nose - .1, 2.21), bx(.44, .12, .1, .6, P.nose - .1, 2.21)]);
  const tail = merge([bx(.5, .13, .1, -.62, P.tail - .12, -2.18), bx(.5, .13, .1, .62, P.tail - .12, -2.18)]);
  return (SHAPES[name] = { body, glass, trim: merge(trim), head, tail, P });
}
// Tyres are flattened tori and rims are a disc with raised spokes, built along the wheel's axle (local y).
const tyreGeo = new T.TorusGeometry(.27, .095, 8, 22).rotateX(Math.PI / 2).scale(1, 1.35, 1);
const rimGeo = merge([new T.CylinderGeometry(.2, .2, .16, 14), new T.CylinderGeometry(.06, .06, .24, 8), ...[0, 1, 2, 3, 4].map(i => new T.BoxGeometry(.36, .2, .05).rotateY(i * Math.PI / 5))]);
const policeGeo = { doors: merge([bx(.02, .34, 1.7, -.958, .66, 0), bx(.02, .34, 1.7, .958, .66, 0)]), bar: bx(1.1, .08, .3, 0, 1.52, -.15), siren: new T.BoxGeometry(.48, .12, .28) };
const tailMat = std(0x701010, { emissive: 0xff2a2a, emissiveIntensity: .4 }), glassC = std(0x0b1016, { roughness: .05, metalness: .4, envMapIntensity: 1.8 }), tyre = std(0x1b1c20, { roughness: .92 }), burnt = mc_(0x1c1a18);
const trimMat = std(0x141518, { roughness: .55 }), rimMat = std(0xb9bec4, { metalness: .9, roughness: .28 });
export const sirR = std(0x6e0a0c, { emissive: 0xff1010, emissiveIntensity: 0, roughness: .12 }), sirB = std(0x0c2280, { emissive: 0x2060ff, emissiveIntensity: 0, roughness: .12 });
// what people really drive: mostly white, black, silver and grey, then dark blues, reds and greens, and the odd bright one
export const CARC = [0xe9e9e4, 0xe9e9e4, 0x141518, 0x141518, 0xa9adb0, 0xa9adb0, 0x5b6066, 0x34383d, 0x1f3358, 0x2a5f9e, 0x7d1a1c, 0xb3261f, 0x24473a, 0x9c8f78, 0x5a3a28, 0xd39a1e];
// Police trim for the modelled sedan: a light bar and door decals projected onto the paint.
const lens = (w, x) => new T.CapsuleGeometry(.05, w - .1, 4, 10).rotateZ(Math.PI / 2).scale(1, .95, 2.1).translate(x, 1.51, .05);
const cruiserLens = [lens(.46, -.3), lens(.46, .3)], cruiserBlack = merge([bx(1.16, .03, .2, 0, 1.452, .05), bx(.05, .05, .1, -.42, 1.43, .05), bx(.05, .05, .1, .42, 1.43, .05), bx(.14, .09, .2, 0, 1.505, .05),
  // push bumper: two uprights with rubber faces and three rails
  ...[-.27, .27].flatMap(x => [bx(.06, .46, .07, x, .58, 2.5), bx(.05, .06, .16, x, .47, 2.42), bx(.05, .06, .16, x, .66, 2.42)]), ...[.42, .58, .76].map(y => new T.CylinderGeometry(.022, .022, .8, 8).rotateZ(Math.PI / 2).translate(0, y, 2.5)),
  new T.CylinderGeometry(.006, .004, .7, 5).rotateX(-.35).translate(-.35, 1.62, -1.15)]);   // and the radio aerial
const cruiserSpot = new T.CylinderGeometry(.062, .05, .1, 12).rotateX(Math.PI / 2).translate(.98, 1.08, 1.02);
let cruiserDecals;
let cruiserDoorMaterial;
function addCruiserTrim(model, add) {
  add(cruiserBlack, trimMat, 0, 0, 0, true); add(cruiserSpot, rimMat, 0, 0, 0);
  add(cruiserLens[0], sirR, 0, 0, 0); add(cruiserLens[1], sirB, 0, 0, 0);
  if (!cruiserDoorMaterial) {
    const surface = document.createElement('canvas');
    surface.width = 1024;
    surface.height = 256;
    const ctx = surface.getContext('2d');   // clear between the letters: the doors under it are white already
    ctx.fillStyle = '#1a2440'; ctx.textAlign = 'center';
    ctx.font = 'bold 128px "Arial Black", Arial, sans-serif'; ctx.fillText('POLICE', 560, 138, 640);
    ctx.font = 'bold 34px Arial, sans-serif'; ctx.fillText('CITY OF SUNREACH BAY', 560, 186); ctx.fillRect(0, 212, 1024, 14); ctx.fillStyle = '#c49a3a'; ctx.fillRect(0, 230, 1024, 6);
    // the badge: a seven-pointed star
    ctx.beginPath(); for (let i = 0; i < 14; i++) { const r = i % 2 ? 40 : 72, a = i / 14 * Math.PI * 2 - Math.PI / 2; ctx.lineTo(128 + Math.cos(a) * r, 112 + Math.sin(a) * r); } ctx.fill(); ctx.fillStyle = '#1a2440'; ctx.beginPath(); ctx.arc(128, 112, 26, 0, 7); ctx.fill();
    const map = new T.CanvasTexture(surface); map.anisotropy = 8;
    map.colorSpace = T.SRGBColorSpace;
    cruiserDoorMaterial = std(0xffffff, { map, transparent: true, depthWrite: false, roughness: .4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  if (!cruiserDecals) {
    cruiserDecals = [];
    model.updateMatrixWorld(true);
    for (const side of [-1, 1]) for (const part of model.children) {
      if (part.material?.name !== 'Vehicle paint') continue;
      const position = new T.Vector3(side * .91, .73, .05);
      const orientation = new T.Euler(0, side * Math.PI / 2, 0);
      const geometry = new DecalGeometry(part, position, orientation, new T.Vector3(1.6, .4, .3));
      if (geometry.attributes.position.count) cruiserDecals.push(geometry);
    }
  }
  for (const geometry of cruiserDecals) add(geometry, cruiserDoorMaterial, 0, 0, 0);
}

// Sedans, police cruisers and sports cars use the modelled GLBs when they have loaded; SUVs, and every style
// if the models are missing, use the procedural bodies above.
export function makeCar(x, z, h, kind, color, sport, want) {   // want: a style by name, otherwise one from the traffic mix
  const g = new T.Group(), police = kind === 'police', model0 = sport ? 'sport' : police ? 'sedan' : want || trafficStyle();
  const colorValue = police ? 0x15171c : color || pick(CARC), model = makeVehicleModel(model0, colorValue, police), style = model || model0 === 'suv' ? model0 : 'sedan';
  const add = (geo, mat, sh) => { const m = new T.Mesh(geo, mat); m.castShadow = !!sh; m.receiveShadow = true; g.add(m); return m; };
  const addAt = (geo, mat, px, py, pz, sh) => { const m = add(geo, mat, sh); m.position.set(px, py, pz); return m; };
  const wheels = [];
  let body;
  if (model) {
    g.add(model.root); wheels.push(...model.wheels);
    if (police) addCruiserTrim(model.root, addAt);
  } else {
    const G = styleGeo(style);
    body = add(G.body, paint(colorValue), true);
    add(G.glass, glassC); add(G.trim, trimMat); add(G.head, headMat); add(G.tail, tailMat);
    if (police) { add(policeGeo.doors, paint(0xf4f4f0)); add(policeGeo.bar, trimMat); add(policeGeo.siren, sirR).position.set(-.27, 1.62, -.15); add(policeGeo.siren, sirB).position.set(.27, 1.62, -.15); }
    for (const sx of [-.86, .86]) for (const sz of [1.4, -1.35]) {
      const piv = new T.Group(); piv.position.set(sx, .36, sz);
      const w = new T.Mesh(tyreGeo, tyre); w.rotation.z = Math.PI / 2; w.castShadow = true;
      const rim = new T.Mesh(rimGeo, rimMat); w.add(rim); piv.add(w); g.add(piv); wheels.push([piv, w, sz > 0]);
    }
  }
  g.rotation.order = 'YXZ'; scene.add(g);
  const c = { g, body, wheels, model, style, x, z, h, v: 0, steer: 0, kind, police, driver: kind !== 'parked', spin: 0, ai: null, stuck: 0, rev: 0, wait: 0, push: 0, hp: 100, dead: false, scared: 0, dodge: 0, dodgeS: 0, yv: 0, px: 0, pz: 0, by: 0, byv: 0, daze: 0, sa: 0, slip: 0, ax: 0, ay: 0, roll: 0, rv: 0, pitch: 0, pv: 0, maxV: sport ? 42 : style === 'suv' ? 31 : 34 };
  c.color = colorValue; cars.push(c); place(c, 0); return c;
}
export function repaintCar(c, color) {
  c.color = color; if (c.lod) c.lod.userData.paint.material = lodPaint(color);
  if (c.model) c.model.repaint(color);
  else c.body.material = paint(color);
}
export function removeCar(c) { scene.remove(c.g); c.model?.dispose(); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); }
export function place(c, dt) {
  c.spin += c.v * dt / (c.model ? c.model.radius : .36); c.g.position.set(c.x, slabAt(c.x, c.z) ? .18 : c.z > CITY.z1 ? .02 : 0, c.z); c.g.rotation.y = c.h;
  // on a driveway's ramp the axles stand at different heights
  let slope = 0; const ramp = (c.x < -157 && c.x > -195 || c.z < -160) && (rampAt(c.x + Math.sin(c.h) * 1.3, c.z + Math.cos(c.h) * 1.3) || rampAt(c.x, c.z) || rampAt(c.x - Math.sin(c.h) * 1.3, c.z - Math.cos(c.h) * 1.3));
  if (ramp) { const f = slabY(c.x + Math.sin(c.h) * 1.35, c.z + Math.cos(c.h) * 1.35), b = slabY(c.x - Math.sin(c.h) * 1.35, c.z - Math.cos(c.h) * 1.35); c.g.position.y = (f + b) / 2; slope = Math.atan2(b - f, 2.7); }
  for (const [p, w, f] of c.wheels) { p.rotation.y = f ? c.steer * .5 : 0; w.rotation.x = c.spin; }
  // Body lean: the visual group rolls out of turns and pitches under braking and acceleration on a soft spring.
  // Only the drawing tilts; the physics stays flat.
  if (dt > 0) {
    const tr = c.dead ? 0 : clamp(c.ay * .007, -.075, .075), tp = c.dead ? 0 : clamp(-c.ax * (c.ax > 0 ? .003 : .0042), -.04, .05), k = Math.min(dt, .05);
    c.rv += ((tr - c.roll) * 70 - c.rv * 10) * k; c.roll += c.rv * k;
    c.pv += ((tp - c.pitch) * 80 - c.pv * 11) * k; c.pitch += c.pv * k;
    // kerbs: mounting or dropping off the pavement kicks the body up and costs some speed
    const on = slabAt(c.x, c.z);
    if (c.onS !== undefined && on !== c.onS && !ramp && Math.abs(c.v) > 1.5 && !c.dead) {
      const av = Math.min(Math.abs(c.v), 30); c.byv = Math.max(c.byv, (on ? .9 : .45) + av * (on ? .07 : .03)); c.pv += (on ? -1 : .6) * Math.sign(c.v) * (.25 + av * .02);
      c.v *= on ? .86 : .96; if (c === S.myCar) { S.shake = Math.max(S.shake, on ? .18 : .08); if (on && av > 6) sfx('land', c.x, c.z); }
    }
    c.onS = on;
    if (c.by > 0 || c.byv > 0) { c.by += c.byv * k; c.byv -= 22 * k; if (c.by <= 0) { c.by = 0; c.byv = 0; } }
    c.g.rotation.x = c.pitch + slope; c.g.rotation.z = c.roll; c.g.position.y += Math.abs(c.roll) * .35 + c.by;
  }
  if (!c.dead && c.hp < 35 && Math.random() < dt * (c.hp < 15 ? 14 : 6)) smoke(c.x + Math.sin(c.h) * 1.8, 1.2, c.z + Math.cos(c.h) * 1.8, c.hp < 15);
  if (c.dead && Math.random() < dt * 3) smoke(c.x, 1.2, c.z, true);
}
// Arcade handling. The car travels along its heading minus a slip angle (c.sa): normally the tyres pull the
// travel direction back onto the heading within a fraction of a second, but the handbrake (drift) lets the
// rear step out, so the car slides sideways until it is caught with counter-steer. c.slip (0..1) says how
// hard the tyres are sliding, for skid marks, smoke and tyre audio.
// hand: true brakes hard (parked cars, frozen cutscenes); 'drift' is the player's handbrake.
export function drive(c, thr, st, hand, dt, maxV) {
  const v0 = c.v, drift = hand === 'drift', av = Math.abs(c.v);
  if (thr > 0) c.v += (c.v < 0 ? 26 : 12 * (1 - c.v / maxV) * (maxV > 36 ? 1.25 : 1)) * thr * dt;
  else if (thr < 0) c.v += (c.v > .5 ? -28 : -9 * (1 + c.v / 9)) * (-thr) * dt;
  else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 3 * dt);
  if (hand) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), (drift ? 6.5 : 18) * dt);
  c.steer += (st - c.steer) * (1 - Math.exp(-8 * dt));
  const yr = clamp(c.steer * c.v / 3.2 * .62, -2.8, 2.8) / (1 + Math.abs(c.v) / 38) * (hand && av > 6 ? (drift ? 1.9 : 1.6) : 1);
  // spin left over from a crash dies away; while it lasts the tyres are sliding
  if (c.yv) { c.yv *= Math.exp(-2.2 * dt); if (Math.abs(c.yv) < .02) c.yv = 0; }
  if (c.onS && c.v > 4 && c !== S.myCar) c.v -= c.v * .3 * dt;
  const dh = (yr + c.yv) * dt; c.h += dh;
  // tyre grip: strong normally, a little looser at speed, very loose on the handbrake
  // a wet road (weather.js) gives a third less grip
  const grip = (drift && av > 5 ? 1.3 : 10 - Math.min(av, 40) * .1) * (1 - .33 * (S.wet || 0));
  c.sa = clamp((c.sa + dh) * Math.exp(-grip * dt), -1.3, 1.3);
  if (av < 1.5) c.sa *= Math.exp(-6 * dt);
  // sliding sideways scrubs speed
  const ss = Math.abs(Math.sin(c.sa)); c.v -= c.v * ss * (drift ? .55 : 1.2) * dt;
  const vh = c.h - c.sa; c.x += Math.sin(vh) * c.v * dt; c.z += Math.cos(vh) * c.v * dt;
  // a sideways shove from a crash, scrubbed off by the tyres
  if (c.px || c.pz) { c.x += c.px * dt; c.z += c.pz * dt; const f = Math.exp(-2.5 * dt); c.px *= f; c.pz *= f; if (Math.abs(c.px) + Math.abs(c.pz) < .05) c.px = c.pz = 0; else if (Math.abs(c.px) + Math.abs(c.pz) > 2.5) c.slip = Math.max(c.slip, .5); }
  c.x = clamp(c.x, WORLD.x0 + 5, WORLD.x1 - 5); c.z = clamp(c.z, WORLD.z0 + 5, SHORE - 3);
  // accelerations for the body lean, slip for the effects
  if (dt > 0) { c.ax += ((c.v - v0) / dt - c.ax) * Math.min(1, dt * 12); c.ay = yr * c.v; }
  const lock = thr < 0 && c.v > 18 ? .45 : 0, spin = thr > 0 && c.v > 0 && c.v < 7 && maxV > 30 && c === S.myCar ? .3 * (1 - c.v / 7) : 0;
  const ts = Math.max(clamp((ss - .13) * 2.8, 0, 1) * Math.min(1, av / 7), lock, spin);
  c.slip += (ts - c.slip) * Math.min(1, dt * 10);
}
export function damageCar(c, amt, byPlayer) {
  if (c.dead) return; c.hp -= amt; if (c.model?.damage?.(c.hp, amt) === 'glass') sfx('glass', c.x, c.z, 1.2);   // a window cracked just now
  if (c.hp <= 0) explode(c, byPlayer);
}
export function explode(c, byPlayer) {
  c.dead = true; c.hp = 0; c.v *= .2; crowd(c.x, c.z, true); if (c.model) c.model.repaint(0x1c1a18); else c.body.material = burnt; explosion(c.x, .5, c.z); sfx('boom', c.x, c.z);
  if (c.police && byPlayer) crime(3); else if (byPlayer) crime(1);
  S.shake = Math.max(S.shake, 1 / (1 + Math.hypot(c.x - plPos().x, c.z - plPos().z) / 10));
  for (const o of cars) if (o !== c && !o.dead && Math.hypot(o.x - c.x, o.z - c.z) < 7) damageCar(o, 45, byPlayer);
  for (const p of peds.concat(agents)) if (p.state !== 'down') { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < 7) { p.hp = 0; knock(p, (p.x - c.x) * 2, 7, (p.z - c.z) * 2, 12); } }
  if (c === S.myCar) { S.health = 0; }
  else if (!S.myCar && Math.hypot(S.pos.x - c.x, S.pos.z - c.z) < 7) damagePlayer(70);
  if (c.driver && c !== S.myCar) c.driver = false;
}
const PTS = [1.25, -1.25];
const along = c => c.hl ? (c.pts || (c.pts = [c.hl - 1, (c.hl - 1) / 3, -(c.hl - 1) / 3, -(c.hl - 1)])) : PTS;
export function carStatic(c) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h), w = c.hw ? c.hw - .95 : 0;
  for (const o of along(c)) {
    const px = c.x + fx * o, pz = c.z + fz * o;
    for (const b of near(px, pz)) {
      if (b.top < .5) continue;
      const cx = clamp(px, b.x0, b.x1), cz = clamp(pz, b.z0, b.z1); let dx = px - cx, dz = pz - cz; const d2 = dx * dx + dz * dz; if (d2 >= 1) continue;
      if (b.knock && knockBox(b, c)) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-4) { dx = px - (b.x0 + b.x1) / 2; dz = pz - (b.z0 + b.z1) / 2; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; d = 0; } else { dx /= d; dz /= d; }
      c.x += dx * (1 - d); c.z += dz * (1 - d);
      const imp = -(fx * c.v * dx + fz * c.v * dz);
      if (imp > 0) {
        if (imp > 7) { c.v *= -.25; damageCar(c, imp * 1.6, c === S.myCar); sparks(px, .8, pz); sfx('crash', px, pz, 1, imp); crowd(px, pz); if (c === S.myCar) S.shake = .6; spinFrom(c, px, pz, dx, dz, imp * .5); c.daze = 1.2; }
        else c.v *= 1 - .5 * imp / 7;
      }
    }
  }
}

// ---------- AI ----------
const WAITING = { held: true }; // obstacles worth waiting for patiently (people on a crossing)
const STOP = 11.2; // stop line: metres before the junction centre, just behind the zebra crossing
function chooseNext(from, to, chase) {
  const nb = nbrs(to).filter(n => !same(n, from)), T0 = plPos();
  return chase ? nb.map(n => [n, Math.hypot(nodeX(n[0]) - T0.x, nodeZ(n[1]) - T0.z) + R(0, 12)]).sort((a, b) => a[1] - b[1])[0][0] : pick(nb);
}
function routeNext(route, at) { const i = route.findIndex(n => same(n, at)); return route[(i + 1) % route.length]; }
export function resetAI(c, chase) {
  const from = nearestNode(c.x, c.z), fx = Math.sin(c.h), fz = Math.cos(c.h), nb = nbrs(from), A = node(from);
  let to = nb[0], best = -1e9;
  for (const n of nb) { const N = node(n); let s = ((N.x - A.x) * fx + (N.z - A.z) * fz) / 44; if (chase) { const T0 = plPos(); s = -Math.hypot(N.x - T0.x, N.z - T0.z); } if (s > best) { best = s; to = n; } }
  c.ai = { from, to, next: null, target: lanePt(from, to, true), phase: 'go', direct: false };
}
export function aiCar(c, dt) {
  if (c.daze > 0) { c.daze -= dt; drive(c, 0, 0, true, dt, 0); return; }
  if (c.dp > 0) { c.dp -= dt; hazards(c); drive(c, 0, 0, true, dt, 0); if (c.dp <= 0) hazards(c, true); return; }
  const T0 = plPos(), ai = c.ai, chase = c.police && S.wanted > 0 && (S.escape < 3 || Math.hypot(T0.x - c.x, T0.z - c.z) < 60);
  let desired = chase ? 22 : 11 * (1 - .15 * (S.wet || 0)), tx, tz;   // a little slower on wet roads
  if (c.race) {
    const cp = c.race.cps[c.race.i]; if (!cp) { drive(c, 0, 0, true, dt, 10); return; }
    tx = cp.x; tz = cp.z;
    if (Math.hypot(tx - c.x, tz - c.z) < 9) c.race.i++;
    const diff0 = Math.abs(wrap(Math.atan2(tx - c.x, tz - c.z) - c.h)), dd = Math.hypot(tx - c.x, tz - c.z);
    desired = (dd < 30 ? 24 - diff0 * 8 : 29) * c.race.skill; desired = Math.max(desired, 9);
    if (S.freeze) desired = 0;
  } else {
    const dP = Math.hypot(T0.x - c.x, T0.z - c.z);
    if (!chase && !c.police) { react(c, dP, dt); if (!c.driver) { drive(c, 0, 0, true, dt, 0); return; } }
    if (chase && dP < 35) { ai.direct = true; tx = T0.x; tz = T0.z; desired = dP < 9 ? Math.max(0, (dP - 4) * 2.5) : 24; }
    else {
      if (ai.direct) resetAI(c, chase);
      if (Math.hypot(c.ai.target.x - c.x, c.ai.target.z - c.z) < 4.5) {
        const a = c.ai;
        if (a.phase === 'go') { a.next = c.route ? routeNext(c.route, a.to) : chooseNext(a.from, a.to, chase); a.target = lanePt(a.to, a.next, false); a.phase = 'turn'; }
        else { a.from = a.to; a.to = a.next; a.target = lanePt(a.from, a.to, true); a.phase = 'go'; }
      }
      tx = c.ai.target.x; tz = c.ai.target.z; if (c.ai.phase === 'turn') desired = Math.min(desired, chase ? 13 : 7);
      if (c.ovt) { const t = overtake(c); if (t) { tx = t.x; tz = t.z; desired = Math.min(desired, 8); } }
    }
  }
  // Traffic lights: ordinary traffic (and police that are not chasing) stops at the stop line on red, and on
  // amber when it can still stop. Once past the line it carries on through the junction.
  c.held = false;
  if (c.cap !== undefined) desired = Math.min(desired, c.cap);
  if (c.scared > 0) { c.scared -= dt; desired = Math.max(desired, c.ai?.phase === 'turn' ? 12 : 26); }
  if (!c.race && !chase && c.ai && !(c.scared > 0)) {
    const A = node(c.ai.from), B = node(c.ai.to); let ux = B.x - A.x, uz = B.z - A.z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    const d = (B.x - c.x) * ux + (B.z - c.z) * uz, lat = Math.abs((B.x - c.x) * uz - (B.z - c.z) * ux);
    if (d > STOP - .6 && d < 40 && lat < 9) {
      const ls = lightState(Math.abs(ux) > .5 ? 'x' : 'z'), room = d - STOP;
      if (ls === 'red' || (ls === 'amber' && room > c.v * c.v / 16 + 1)) { desired = Math.min(desired, Math.max(0, room * 1.1)); c.held = true; }
    }
  }
  c.queued = false;
  if (c.push > 0) {
    // pushing past a jam: creep, and never through the player or the player's car
    c.push -= dt; desired = Math.min(desired, 5);
    const fx = Math.sin(c.h), fz = Math.cos(c.h), stopFor = (ox, oz, len, half) => {
      const dx = ox - c.x, dz = oz - c.z, a = dx * fx + dz * fz;
      if (a > 0 && a < len + 6 && Math.abs(dx * fz - dz * fx) < half) desired = Math.min(desired, Math.max(0, (a - len) * 1.4));
    };
    if (S.myCar) stopFor(S.myCar.x, S.myCar.z, (c.hl || 2.2) + (S.myCar.hl || 2.2) + 1, 2.3);
    else if (S.playing) stopFor(S.pos.x, S.pos.z, (c.hl || 2.2) + 2, 1.9);
  }
  else if (!(chase && c.ai && c.ai.direct)) {
    const fx = Math.sin(c.h), fz = Math.cos(c.h), free = desired;
    const chk = (ox, oz, gap, o) => { const dx = ox - c.x, dz = oz - c.z, a = dx * fx + dz * fz; if (a > 0 && a < 14 && Math.abs(dx * fz - dz * fx) < (o && o.kind === 'parked' && !o.driver ? 1.75 : 2.3)) { const v = Math.max(0, (a - gap) * 1.4); if (v < desired) { desired = v; if (o && (o.held || o.queued) && (o === WAITING || Math.cos(o.h - c.h) > .5)) c.queued = true; } } };
    for (const o of cars) if (o !== c && o !== c.ovt) chk(o.x, o.z, 6 + (o.hl ? o.hl - 2.2 : 0) + (c.hl ? c.hl - 2.2 : 0), o);
    // stuck behind a double-parked van: pull out round it when the other lane is clear
    if (!c.ovt && !c.race && !chase && c.ai && c.ai.phase === 'go') for (const o of cars) if (o.dp > 0 && o !== c) {
      const dx = o.x - c.x, dz = o.z - c.z, a = dx * fx + dz * fz; if (a > 0 && a < 16 && Math.abs(dx * fz - dz * fx) < 2 && laneClear(c, o)) { c.ovt = o; break; }
    }
    if (!S.myCar && S.playing) chk(S.pos.x, S.pos.z, 4, null);
    for (const p of crossers) chk(p.x, p.z, 4, WAITING);
    // a car in a queue waits longer, but not for ever: two cars nose to nose at a junction would otherwise wait on each other
    if (desired < 1 && free > 1) { c.wait += dt * (c.queued ? .25 : 1); if (c.wait > (c.race ? 1.2 : 4)) { c.wait = 0; c.push = 2.5; } } else c.wait = 0;
  }
  const diff = wrap(Math.atan2(tx - c.x, tz - c.z) - c.h); let st = clamp(diff * 2.2 + (c.dodge > 0 ? c.dodgeS * .9 : 0), -1, 1), thr = c.v < desired - .5 ? 1 : c.v > desired + 1 ? -.6 : 0;
  if (c.rev > 0) { c.rev -= dt; thr = -1; st = -st; }
  else if (thr > 0 && Math.abs(c.v) < .8 && desired > 3) { c.stuck += dt; if (c.stuck > 1.5) { c.stuck = 0; c.rev = 1.1; } } else c.stuck = 0;
  if (c.dodge > 0) c.dodge -= dt;
  drive(c, thr, st, false, dt, Math.max(desired + 2, 6));
}
// Double parking: a van (or any car) stops in its lane with its hazards on while the driver makes a delivery.
// Traffic behind waits, then pulls out round it when the oncoming lane is clear.
function hazards(c, off) {
  if (off) { if (c.hz) { c.g.remove(c.hz); c.hz = null; } return; }
  if (!c.hz) {
    c.hz = new T.Group(); const L = (c.hl || 2.2) + .02, W = (c.hw || .95) - .12;
    for (const sx of [-W, W]) for (const sz of [-L, L]) { const m = new T.Mesh(HZG, HAZ); m.position.set(sx, .82, sz); c.hz.add(m); }
    c.g.add(c.hz);
  }
  c.hz.visible = Math.sin(S.t * 9) > 0;
}
const HZG = new T.BoxGeometry(.22, .1, .06);
const HAZ = std(0x8a5000, { emissive: 0xffa000, emissiveIntensity: 2.2 });
// the road the car is on: from node A along u, with r pointing to its own lane (lanes sit at r * LO)
function road(c) { const A = node(c.ai.from), B = node(c.ai.to); let ux = B.x - A.x, uz = B.z - A.z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; return { A, B, ux, uz, rx: -uz, rz: ux, l }; }
function laneClear(c, o) {
  const R0 = road(c), s = (c.x - R0.A.x) * R0.ux + (c.z - R0.A.z) * R0.uz, so = (o.x - R0.A.x) * R0.ux + (o.z - R0.A.z) * R0.uz;
  if (R0.l - so < 20) return false; // too close to the junction
  for (const k of cars) {
    if (k === c || k === o || k.dead) continue;
    const sk = (k.x - R0.A.x) * R0.ux + (k.z - R0.A.z) * R0.uz, lk = (k.x - R0.A.x) * R0.rx + (k.z - R0.A.z) * R0.rz;
    if (k.kind === 'parked' && !k.driver) continue; // cars at the far kerb leave the lane free
    if (lk < .5 && lk > -4.2 && sk > s - 4 && sk < so + 40) return false; // something in (or coming down) the other lane
  }
  return true;
}
const overtake = c => {
  const o = c.ovt; if (!o || o.dead || !(o.dp > 0) || !c.ai) { c.ovt = null; return null; }
  const R0 = road(c), s = (c.x - R0.A.x) * R0.ux + (c.z - R0.A.z) * R0.uz, so = (o.x - R0.A.x) * R0.ux + (o.z - R0.A.z) * R0.uz;
  if (s > so + 7) { c.ovt = null; return null; }
  const t = s + 9; return { x: R0.A.x + R0.ux * t - R0.rx * LO, z: R0.A.z + R0.uz * t - R0.rz * LO };
};
// every so often a traffic car near the player double-parks (vans and pickups first)
let dpT = 8;
export function doubleParkTick(dt) {
  if ((dpT -= dt) > 0) return; dpT = R(18, 30);
  if (cars.some(c => c.dp > 0)) return;
  const P = plPos(), cand = cars.filter(c => c.kind === 'traffic' && c.driver && !c.dead && !c.keep && !c.route && c.ai && c.ai.phase === 'go' && !c.held && c.v > 3 &&
    detailed(c.x, c.z) && Math.hypot(c.x - P.x, c.z - P.z) < 120).filter(c => { const R0 = road(c), s = (c.x - R0.A.x) * R0.ux + (c.z - R0.A.z) * R0.uz; return s > 14 && R0.l - s > 24; });
  const c = cand.find(c => /van|pickup/.test(c.style)) || cand[0]; if (!c) return;
  c.dp = R(14, 24);
}
// The police notice traffic offences: running a red light or racing past them. A cruiser has to be close by.
let lastStop = null, speedT = 0;
export function trafficCrimes(dt) {
  const c = S.myCar; if (!c || S.wanted > 0 || c.dead) { lastStop = null; return; }
  const near = r => cars.some(k => k.police && k.driver && !k.dead && k !== c && Math.hypot(k.x - c.x, k.z - c.z) < r);
  const fx = Math.sin(c.h), fz = Math.cos(c.h), ax = Math.abs(fx) > .85 ? 'x' : Math.abs(fz) > .85 ? 'z' : null;
  if (ax && Math.abs(c.v) > 4) {
    const n = nearestNode(c.x, c.z), N = node(n), sgn = Math.sign(c.v), ux = ax === 'x' ? Math.sign(fx) * sgn : 0, uz = ax === 'z' ? Math.sign(fz) * sgn : 0;
    const d = (N.x - c.x) * ux + (N.z - c.z) * uz, lat = Math.abs((N.x - c.x) * uz - (N.z - c.z) * ux), key = n.join(',');
    if (lastStop && lastStop.key === key && lastStop.d > STOP && d <= STOP && lat < 6 && lightState(ax) === 'red' && near(55)) { crime(1); toast('You ran a red light in front of the police'); }
    lastStop = { key, d };
  } else lastStop = null;
  speedT -= dt;
  if (Math.abs(c.v) > 30 && speedT <= 0 && near(28)) { speedT = 10; crime(1); toast('Speeding past a police car'); }
}
// Ordinary drivers react to the player: gunfire nearby makes them floor it; a gun pointed at a stopped car makes
// the driver jump out and run; a car coming at them head-on makes them swerve and lean on the horn.
function react(c, dP, dt) {
  if (dP > 40) return;
  if (!S.myCar) {
    if (S.firing && S.weapon > 0 && dP < 32 && !(c.scared > 0)) { c.scared = R(4, 7); if (Math.random() < .5) sfx('horn', c.x, c.z); }
    if (S.aiming && S.weapon > 0 && dP < 16) {
      const ax = -Math.sin(S.yaw), az = -Math.cos(S.yaw), dx = c.x - S.pos.x, dz = c.z - S.pos.z, along = dx * ax + dz * az;
      if (along > 0 && Math.abs(dx * az - dz * ax) < 2.2) {
        if (Math.abs(c.v) < 4 && !c.keep) bail(c); else if (!(c.scared > 0)) c.scared = R(4, 7);
      }
    }
    return;
  }
  const P = S.myCar, fx = Math.sin(c.h), fz = Math.cos(c.h), dx = P.x - c.x, dz = P.z - c.z, a = dx * fx + dz * fz, lat = dx * fz - dz * fx;
  const head = Math.sin(P.h) * fx + Math.cos(P.h) * fz, closing = c.v - P.v * head;
  if (!(c.dodge > 0) && a > 4 && a < 30 && Math.abs(lat) < 2.6 && head < -.6 && closing > 14) {
    c.dodge = .9; c.dodgeS = lat > 0 ? -1 : 1; sfx('horn', c.x, c.z);
  }
}
// The driver gets out on the far side and runs away from the player; the car stays where it stopped.
export function bail(c) {
  if (!c.driver || c === S.myCar) return;
  c.driver = false; c.kind = 'parked'; c.ai = null; c.scared = 0; sfx('door', c.x, c.z);
  const p = peds.find(p => p.state !== 'down' && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) > 40); if (!p) return;
  const side = Math.sign((S.pos.x - c.x) * Math.cos(c.h) - (S.pos.z - c.z) * Math.sin(c.h)) || 1;
  p.state = 'free'; p.x = c.x - Math.cos(c.h) * 2.2 * side; p.z = c.z + Math.sin(c.h) * 2.2 * side; p.fh = Math.atan2(p.x - S.pos.x, p.z - S.pos.z); p.t = 7; p.g.rotation.set(0, 0, 0);
}
// a crowd gathers after a crash (not more than once every few seconds in the same place)
let lastCrowd = { x: 1e9, z: 0, t: -99 };
export function crowd(x, z, force) {
  if (!force && Math.hypot(x - lastCrowd.x, z - lastCrowd.z) < 15 && S.t - lastCrowd.t < 12) return;
  lastCrowd = { x, z, t: S.t }; gawk(x, z);
}
// Turn an impulse at (px, pz) along (nx, nz) of size j into yaw spin (y torque = rz Fx - rx Fz).
function spinFrom(c, px, pz, nx, nz, j) {
  const rx = px - c.x, rz = pz - c.z; c.yv = clamp(c.yv + (rz * nx - rx * nz) * j * .09, -4.5, 4.5);
}
// Car against car: each car is a box (its half length hl and half width hw) turned to its heading. The separating
// axis test finds the direction of least overlap; the cars are pushed apart along it, the lighter one further.
const box = c => [c.hl || 2.2, c.hw || .95];
export function carPairs() {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j], dx = b.x - a.x, dz = b.z - a.z, [la, wa] = box(a), [lb, wb] = box(b), rr = la + wa + lb + wb;
      if (dx * dx + dz * dz > rr * rr) continue;
      const fa = [Math.sin(a.h), Math.cos(a.h)], fb = [Math.sin(b.h), Math.cos(b.h)];
      const axes = [fa, [fa[1], -fa[0]], fb, [fb[1], -fb[0]]];
      let best = 1e9, ex = 0, ez = 0, ref = 0;
      for (let k = 0; k < 4; k++) {
        const [ux, uz] = axes[k];
        const ra = la * Math.abs(fa[0] * ux + fa[1] * uz) + wa * Math.abs(fa[1] * ux - fa[0] * uz);
        const rb = lb * Math.abs(fb[0] * ux + fb[1] * uz) + wb * Math.abs(fb[1] * ux - fb[0] * uz);
        const d = dx * ux + dz * uz, ov = ra + rb - Math.abs(d);
        if (ov <= 0) { best = -1; break; }
        if (ov < best) { best = ov; const sg = d < 0 ? -1 : 1; ex = ux * sg; ez = uz * sg; ref = k; }
      }
      if (best <= 0) continue;
      // where they touch: the corner of the other car that is deepest into the reference car's face
      const inc = ref < 2 ? b : a, [li, wi] = inc === a ? [la, wa] : [lb, wb], fi = inc === a ? fa : fb, sgn = inc === a ? 1 : -1;
      let cx = inc.x, cz = inc.z, bestP = 1e9;
      for (const sl of [-1, 1]) for (const sw of [-1, 1]) {
        const vx = inc.x + fi[0] * li * sl + fi[1] * wi * sw, vz = inc.z + fi[1] * li * sl - fi[0] * wi * sw, pr = -sgn * (vx * ex + vz * ez);
        if (pr < bestP) { bestP = pr; cx = vx; cz = vz; }
      }
      // heavier vehicles (by footprint) move less
      const ma = la * wa, mb = lb * wb, ka = mb / (ma + mb), kb = ma / (ma + mb), p = best + .01;
      a.x -= ex * p * ka; a.z -= ez * p * ka; b.x += ex * p * kb; b.z += ez * p * kb;
      const rel = (fa[0] * a.v - fb[0] * b.v) * ex + (fa[1] * a.v - fb[1] * b.v) * ez;
      if (rel > .3) {
        // momentum passes along the line of impact; whatever does not, turns into spin
        const ga = fa[0] * ex + fa[1] * ez, gb = fb[0] * ex + fb[1] * ez;
        a.v = a.v * (1 - .4 * Math.abs(ga)) - ga * rel * .6 * ka; b.v = b.v * (1 - .4 * Math.abs(gb)) + gb * rel * .6 * kb;
        const ja = rel * .6 * ka * (1 - ga * ga), jb = rel * .6 * kb * (1 - gb * gb); a.px -= ex * ja; a.pz -= ez * ja; b.px += ex * jb; b.pz += ez * jb;
        if (rel > 3) { spinFrom(a, cx, cz, -ex, -ez, rel * ka * 2); spinFrom(b, cx, cz, ex, ez, rel * kb * 2); a.daze = b.daze = Math.min(2.5, rel * .15); }
        if (rel > 5) {
          const mine = a === S.myCar || b === S.myCar, o = a === S.myCar ? b : a;
          damageCar(a, rel * 1.2, mine); damageCar(b, rel * 1.2, mine); sfx('crash', cx, cz, 1, rel); crowd(cx, cz);
          if (mine) { S.shake = .5; if (o.police) crime(1); }
        }
      }
    }
  }
}
export function hitPeds(c) {
  if (Math.abs(c.v) < 3) return; const fx = Math.sin(c.h), fz = Math.cos(c.h);
  for (const p of peds.concat(agents)) {
    if (p.state === 'down') continue; const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > (c.hl ? 36 : 9)) continue;
    if (Math.abs(dx * fx + dz * fz) < (c.hl || 2.2) + .3 && Math.abs(dx * fz - dz * fx) < (c.hw || .95) + .3) {
      p.hp = Math.abs(c.v) > 9 ? 0 : (p.hp || 40) - 30; knock(p, fx * c.v * .7, 3 + Math.abs(c.v) * .15, fz * c.v * .7, 9); sfx('hit', p.x, p.z);
      if (c === S.myCar) { crime(p.team === 'cop' ? 2 : 1); S.shake = .3; }
    }
  }
}
export function nearestCar() { let best = null, bd = 3.4; for (const c of cars) { if (c.dead) continue; const d = Math.hypot(c.x - S.pos.x, c.z - S.pos.z); if (d < bd) { bd = d; best = c; } } return best; }
export function enterCar(c) {
  if (c.driver && c.kind !== 'parked') {
    crime(c.police ? 2 : 1);
    const p = peds.find(p => p.state !== 'down' && Math.hypot(p.x - S.pos.x, p.z - S.pos.z) > 40) || peds[0];
    p.state = 'free'; p.x = c.x + Math.cos(c.h) * 2.2; p.z = c.z - Math.sin(c.h) * 2.2; p.fh = Math.atan2(p.x - S.pos.x, p.z - S.pos.z); p.t = 6; p.g.rotation.set(0, 0, 0);
  }
  else if (c.police) crime(2);
  if (c.race) c.race = null;
  if (c.dp) { c.dp = 0; hazards(c, true); }
  S.myCar = c; c.kind = 'player'; c.driver = true; c.ai = null; pl.g.visible = false; S.camDist = 8.5; S.aiming = false;
  sfx('door'); setHelp(); toast(stationName());
}
export function exitCar(force) {
  const c = S.myCar; S.myCar = null; c.kind = 'parked'; c.driver = false; pl.g.visible = true;
  for (const s of [1, -1]) { S.pos.set(c.x + Math.cos(c.h) * 2.1 * s, 0, c.z - Math.sin(c.h) * 2.1 * s); S.pos.y = ground(S.pos.x, S.pos.z, 9); if (!solid({ x: S.pos.x, y: S.pos.y + .5, z: S.pos.z }) || force) break; }
  S.vel.set(0, 0, 0); S.camDist = 5.4; sfx('door'); setHelp();
}

export function initCars() {
  for (let n = 0; n < 38; n++) for (let tries = 0; tries < 20; tries++) {
    const a = randNode(), b = pick(nbrs(a)), A = node(a), B = node(b), u = R(.3, .7);
    let fx = B.x - A.x, fz = B.z - A.z; const l = Math.hypot(fx, fz); fx /= l; fz /= l;
    const x = A.x + (B.x - A.x) * u - fz * LO, z = A.z + (B.z - A.z) * u + fx * LO;
    if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 10) || Math.hypot(x - S.pos.x, z - S.pos.z) < 12) continue;
    const c = makeCar(x, z, Math.atan2(fx, fz), 'traffic'); c.ai = { from: a, to: b, next: null, target: lanePt(a, b, true), phase: 'go', direct: false }; c.v = 8; break;
  }
  for (let n = 0; n < 44; n++) {
    const b = pick(blocks), side = Math.floor(R(0, 4)), u = R(-9, 9), o = HB + 1.05;
    const [x, z, h] = side === 0 ? [b.cx + u, b.cz - o, Math.PI / 2] : side === 1 ? [b.cx + u, b.cz + o, -Math.PI / 2] : side === 2 ? [b.cx - o, b.cz + u, 0] : [b.cx + o, b.cz + u, Math.PI];
    if (detailed(b.cx, b.cz)) { pick(CARC); continue; } // Downtown gets its own tidy rows below (the draw keeps the random sequence as before)
    if (!cars.some(c => Math.hypot(c.x - x, c.z - z) < 6)) makeCar(x, z, h, 'parked');
  }
  parkDowntown();
  makeCar(19.05, 92, Math.PI, 'parked');
  parkAtHome();
}
// Palm Grove and Palmera Heights: a car on some of the driveways (js/palmGrove.js and js/villas.js say where), and nobody parked across one
function parkAtHome() {
  for (const c of cars.filter(c => c.kind === 'parked')) {
    const b = ramps.length && blocks.find(b => (b.kind === 'houses' || b.kind === 'villas') && Math.abs(Math.abs(c.x - b.cx) - HB - 1.05) < .1 && Math.abs(c.z - b.cz) < HB); if (!b) continue;
    const d = Math.sign(c.x - b.cx), clear = z => ramps.every(r => r.d !== d || r.cx !== b.cx || z < r.z0 - 2.7 || z > r.z1 + 2.7) && !cars.some(o => o !== c && Math.hypot(o.x - c.x, o.z - z) < 6), at = Array.from({ length: 90 }, (_, k) => c.z + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .4).find(z => Math.abs(z - b.cz) < 11 && clear(z));
    if (at === undefined) removeCar(c); else { c.z = at; place(c, 0); }
  }
  for (const h of homeCars) makeCar(h.x, h.z, h.h, 'parked', h.col, h.style === 'sport', h.style).home = true;
}
// Downtown kerbs: cars parked neatly in the bays between the parking meters, nose to tail in the direction of
// traffic, close to the kerb. Not in front of bus stops. Own random stream, so the rest of the game is unchanged.
function parkDowntown() {
  let seed = 8812; const r = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const o = HB + 1.0;
  for (const b of blocks) {
    if (!detailed(b.cx, b.cz)) continue;
    const fill = Math.hypot(b.cx, b.cz + 22) < 70 ? .34 : .2; // Downtown's kerbs are fuller than Midtown's
    for (let side = 0; side < 4; side++) {
      // n points from the block into the road; two bays sit just off the kerb at u = -3.1 and 3.1 along it
      const [nx, nz] = [[0, -1], [0, 1], [-1, 0], [1, 0]][side];
      const stop = spots.some(sp => sp.kind === 'stop' && sp.cx === b.cx && sp.cz === b.cz && sp.side === side);
      if (stop) continue;
      for (const u of [-3.1, 3.1]) {
        if (r() > fill) continue;
        const x = b.cx + nx * o + nz * u, z = b.cz + nz * o - nx * u, col = CARC[Math.floor(r() * CARC.length)];
        if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 5)) continue;
        const c = makeCar(x, z, laneHeading(nx, nz), 'parked', col); c.tidy = true;
      }
    }
  }
}
// The heading of traffic in the kerb lane at (x, z), whose kerb normal (pointing into the road) is (nx, nz).
// Traffic keeps the side given by lanePt: offset (-fz, fx) * LO from the centre line for direction (fx, fz).
function laneHeading(nx, nz) {
  // the lane at offset -n from the road centre carries the direction f with (-fz, fx) = -n
  const fx = -nz, fz = nx; return Math.atan2(fx, fz);
}
// keep traffic topped up as cars get destroyed or stolen
// Draw distance: cars and people far from the camera are not drawn (they still drive and walk). The car models
// cost about 70 draw calls and 240k triangles each across the render passes, so this is most of a frame's work.
export const DRAW = { car: 300, ped: 140, lod: 70 };
// Beyond DRAW.lod a car is drawn as a low-poly stand-in (assets/vehicles/traffic-lod.glb, CC0, two meshes) in its
// own colour; the detailed model comes back as it nears the camera. The bus is cheap already and keeps its body.
const LOD = {};
new GLTFLoader().loadAsync(new URL('../assets/vehicles/traffic-lod.glb', import.meta.url).href)
  .then(({ scene }) => scene.traverse(o => { if (o.isMesh) { const [k, part] = o.name.split('_'); (LOD[k] = LOD[k] || {})[part] = o; o.castShadow = true; } }))
  .catch(() => { });
const lodMats = {}, lodPaint = col => lodMats[col] || (lodMats[col] = new T.MeshStandardMaterial({ color: col, roughness: .42, metalness: .25 }));
const lodKind = c => c.style === 'van' || c.style === 'suv' ? 'van' : c.style === 'pickup' ? 'pickup' : c.style === 'taxi' ? 'taxi' : 'sedan';
function setFar(c, far) {
  if (far && !c.lod) {
    const L = LOD[lodKind(c)]; if (!L || !L.paint || !L.rest) return;
    const g = new T.Group(), pm = new T.Mesh(L.paint.geometry, lodPaint(c.style === 'taxi' ? 0xf2c230 : c.color ?? 0x888888)), rm = new T.Mesh(L.rest.geometry, L.rest.material);
    pm.castShadow = rm.castShadow = true; g.add(pm, rm); g.userData.paint = pm; g.visible = false; c.g.add(g); c.lod = g;
  }
  if (!c.lod) return;
  c.far = far; for (const ch of c.g.children) if (ch !== c.lod && ch !== c.hz) ch.visible = !far; c.lod.visible = far;
  if (far && c.dead) c.lod.userData.paint.material = lodPaint(0x1c1a18);
}
export function cullFar(cam, dt = .016) {
  const cx = cam.x, cz = cam.z, rc = DRAW.car * DRAW.car, rp = DRAW.ped * DRAW.ped, lo = (DRAW.lod - 3) ** 2, hi = (DRAW.lod + 3) ** 2;
  for (const c of cars) {
    const dx = c.x - cx, dz = c.z - cz, d2 = dx * dx + dz * dz; c.g.visible = c === S.myCar || d2 < rc;
    if (!c.g.visible || c.style === 'bus' || c.heavy) continue;
    if (c.model && !c.far) c.model.look(c, dt, nf, c === S.myCar);   // driver, lamps, brake lights
    if (c === S.myCar) { if (c.far) setFar(c, false); continue; }
    if (!c.far && d2 > hi) setFar(c, true); else if (c.far && d2 < lo) setFar(c, false);
  }
  for (const p of peds) { if (p.state === 'board') continue; const dx = p.x - cx, dz = p.z - cz; p.g.visible = dx * dx + dz * dz < rp; }
}
export function trafficTop() {
  const live = cars.filter(c => c.kind === 'traffic' && !c.dead).length; if (live >= 34) return;
  const T0 = plPos();
  for (let tries = 0; tries < 10; tries++) {
    const a = randNode(), A = node(a); if (Math.hypot(A.x - T0.x, A.z - T0.z) < 90) continue;
    const b = pick(nbrs(a)), p = lanePt(a, b, false); if (cars.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 8)) continue;
    const c = makeCar(p.x, p.z, Math.atan2(nodeX(b[0]) - A.x, nodeZ(b[1]) - A.z), 'traffic'); c.ai = { from: a, to: b, next: null, target: lanePt(a, b, true), phase: 'go', direct: false }; return;
  }
  // tidy far-away wrecks and abandoned cars so the city does not fill up
  for (const c of cars) if ((c.dead || (c.kind === 'parked' && c.hp < 100)) && c !== S.myCar && Math.hypot(c.x - T0.x, c.z - T0.z) > 140 && !c.keep) { removeCar(c); break; }
}
