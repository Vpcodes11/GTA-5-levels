// Story missions and their cutscenes, the people who give them, the gun shop, the respray garage, the safehouse and hidden cash.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, $, mc_, std, pick } from './util.js';
import { S, plPos } from './state.js';
import { scene, nodeX, nodeZ, LO, ground } from './world.js';
import { pl, person, upgrade, animate } from './people.js';
import { pedModels } from './characters.js';
import { playCine, cineOn, talkShots, cineSpeaker } from './cutscene.js';
import { rigTalk } from './characters.js';
import { cars, makeCar, enterCar, exitCar, removeCar, resetAI, CARC, repaintCar } from './cars.js';
import { spawnAgent, clearAgents } from './combat.js';
import { crime, clearWanted } from './police.js';
import { say, banner, toast, setObjective, money$, renderStars, fade, results, hideResults, resultsOpen } from './hud.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { phoneHooks, jobText } from './phone.js';

// Markers: a beam of light, bright at the base and fading upward, brighter at its edges, faint bands rising
// through it; a glowing ring on the ground with a pulse spreading out; a chevron bobbing above.
const mkTime = { value: 0 };
const mkHead = `#include <common>
  uniform vec3 uCol; uniform float uT; varying vec2 vUv; varying vec3 vN, vV;`;
const mkVert = `varying vec2 vUv; varying vec3 vN, vV;
  void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const mkOut = `gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`;
const mkMat = (color, frag) => new T.ShaderMaterial({ uniforms: { uCol: { value: new T.Color(color) }, uT: mkTime }, vertexShader: mkVert,
  fragmentShader: mkHead + frag + mkOut, transparent: true, depthWrite: false, side: T.DoubleSide });
export function markerMesh(color, r = 1.6, h = 2.4) {
  const g = new T.Group();
  const cyl = new T.Mesh(new T.CylinderGeometry(r, r, h, 32, 1, true), mkMat(color, `
    void main() { float v = vUv.y, rim = 1. - abs(dot(normalize(vN), normalize(vV)));
      float a = pow(1. - v, 1.8) * (.2 + .6 * rim * rim);
      a *= .8 + .2 * smoothstep(.4, 1., sin((v * 3. - uT * .7) * 6.2832));   // bands drifting up
      a += smoothstep(.06, 0., v) * .45;                                     // the bright foot
      vec3 c = mix(uCol, vec3(1.), .25 * smoothstep(.1, 0., v));`));
  cyl.position.y = h / 2; cyl.renderOrder = 2;
  const R = r * 1.45, ring = new T.Mesh(new T.CircleGeometry(R, 48).rotateX(-Math.PI / 2), mkMat(color, `
    void main() { float d = length(vUv - .5) * 2. * ${(R / r).toFixed(3)};   // 1 = the beam's edge
      float a = exp(-pow((d - 1.) * 9., 2.)) * .9 + smoothstep(1., .0, d) * .12;   // a crisp glowing line round the beam, a faint fill
      float p = fract(uT * .45); a += exp(-pow((d - 1. - p * .4) * 14., 2.)) * (1. - p) * .5;   // a pulse spreading out
      a *= smoothstep(${(R / r).toFixed(3)}, ${(R / r - .08).toFixed(3)}, d); vec3 c = uCol;`));
  ring.position.y = .04; ring.renderOrder = 1;
  // chevron: a thick V pointing down
  const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(.62, .62); sh.lineTo(.62, 1.02); sh.lineTo(0, .4); sh.lineTo(-.62, 1.02); sh.lineTo(-.62, .62); sh.closePath();
  const ag = new T.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 1 }).translate(0, -.5, -.08);
  const ar = new T.Mesh(ag, std(color, { emissive: color, emissiveIntensity: .25, roughness: .35 })); ar.position.y = h + 1.2;
  g.add(ring, cyl, ar); g.userData = { ar, h }; g.visible = false; scene.add(g); return g;
}
// a stash: three banded bundles of notes, stacked; a hold-all for mission money
function noteTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#8fa586'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#4d6a4c'; g.lineWidth = 3; g.strokeRect(5, 5, 118, 54); g.fillStyle = '#6c8767'; g.beginPath(); g.ellipse(64, 32, 17, 21, 0, 0, 7); g.fill();
  g.fillStyle = '#4d6a4c'; for (const x of [16, 104]) g.fillRect(x, 24, 9, 16); g.fillStyle = '#e4dcc4'; g.fillRect(40, 0, 13, 64); g.fillStyle = 'rgba(40,55,35,.25)'; for (let y = 0; y < 64; y += 5) g.fillRect(0, y, 128, 1);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
const cashGeo = () => mergeGeometries([[-.2, 0, .1], [.2, 0, -.08], [0, .13, .25]].map(([x, y, r]) => new T.BoxGeometry(.36, .12, .17).rotateY(r).translate(x, y, 0)));
function duffelGeo() {
  const paint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new T.Color(hex), n = g.attributes.position.count; g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); return g; };
  const hand = s => new T.TorusGeometry(.17, .018, 5, 14, Math.PI).translate(0, .16, s * .07);
  return mergeGeometries([paint(new T.CapsuleGeometry(.2, .42, 6, 14).rotateZ(Math.PI / 2).scale(1, .85, 1), 0x2b3328), ...[-.17, .17].map(x => paint(new T.TorusGeometry(.2, .02, 5, 20).rotateY(Math.PI / 2).scale(1, .87, 1.02).translate(x, 0, 0), 0x6b5434)), paint(hand(1), 0x6b5434), paint(hand(-1), 0x6b5434)]);
}
const near = (o, p, r) => Math.hypot(o.x - p.x, o.z - p.z) < r;
const alive = list => list.filter(a => a.state !== 'down' && a.hp > 0).length;

// ---------- the cast: mission givers at their markers, and people in cutscenes ----------
// Each named character uses its own model slot if one is loaded (rico, dee, cop), else a pedestrian model, else the box body.
const LOOKS = { Rico: [0xc8312b, 0x2b2b33, 0xb97c55, 0x111111, 0], Dee: [0x2b2b33, 0x1f2a44, 0x8d5a3b, 0x6b4a2b, 0x111111], 'Officer Hale': [0x23406e, 0x1a2238, 0xf1c8a4, 0x888888, 0x1a2a4a],
  Nico: [0xd9a441, 0x3b3b40, 0xc68e62, 0x2a1d14, 0], 'Captain Ortega': [0x1d2c4a, 0x161c2c, 0x9c6b48, 0x2a2a2a, 0x10182a] };
const SLOT = { Rico: 'rico', Dee: 'dee', 'Officer Hale': '=cop', 'Captain Ortega': '=cop-2' };
const actors = [];
function actor(who, x, z) {
  const L = LOOKS[who], p = person(L[0], L[1], L[2], L[3], true, L[4]);
  dress(p, who); Object.assign(p, { who, x, z, y: ground(x, z, .5) }); p.g.position.set(x, p.y, z); actors.push(p); return p;
}
// The real character model for an actor, once the models have loaded (an actor made earlier is a box until then).
function dress(p, who) { const pm = pedModels(); return upgrade(p, SLOT[who]) || (pm.length > 0 && upgrade(p, pm[who.length % pm.length])); }
function dropActor(p) { if (!p) return; scene.remove(p.g); const i = actors.indexOf(p); if (i >= 0) actors.splice(i, 1); }
const faceTo = (p, x, z) => { p.g.rotation.y = Math.atan2(x - p.x, z - p.z); };
// The giver stands beside the marker, on the sidewalk rather than in the road.
function giverSpot(s) {
  const dx = Math.abs(s.x - nodeX(Math.round(s.x / 44 + 3.5))), dz = Math.abs(s.z - nodeZ(Math.round(s.z / 44 + 3.5)));
  return dx < dz ? { x: s.x, z: s.z + 2.2 } : { x: s.x + 2.2, z: s.z };
}
let giver = null;
// A mission car of a given body style, standing still with nobody driving it yet.
function carOf(style, x, z, h, color) {
  for (let i = 0; ; i++) { const c = makeCar(x, z, h, 'traffic', color, style === 'sport'); if (c.style === style || i > 40) { c.keep = true; c.ai = null; return c; } removeCar(c); }
}

// ---------- places ----------
export const PLACES = {
  gun: { x: 44, z: -31.2, name: 'Bullseye Arms', col: 0x4aa3ff, css: '#4aa3ff', icon: 'G' },
  clothes: { x: 55.9, z: -45.9, name: 'Bay Threads', col: 0xe07bd0, css: '#e07bd0', icon: 'C' },
  spray: { x: 66, z: 0, name: 'Fresh Coat respray', col: 0x5ad17a, css: '#5ad17a', icon: 'R' },
  safe: { x: -45.95, z: 103.4, name: 'Safehouse', col: 0xffffff, css: '#ffffff', icon: 'H' },
};
const CASH = [[-88, 0], [88, -88], [120, 150], [-190, 140], [0, -154], [154, 60], [-154, -100], [40, 135]];
let cashMeshes = [];
const latch = { spray: false, safe: false };

// ---------- missions ----------
const GARAGE = { x: 110 + LO, z: -44 }, BANK = { x: -22 + LO, z: 0 }, HIDEOUT = { x: -110 + LO, z: 44 }, GANG = { x: -132, z: -40 };
const RACE_CPS = [[1, 6], [1, 2], [4, 2], [4, 0], [7, 0], [7, 4], [6, 4], [6, 6]].map(n => ({ x: nodeX(n[0]), z: nodeZ(n[1]) })).concat([{ x: 70, z: 110 }]);
let objText = '', objTarget = null, cur = null;
const obj = (text, target) => { objText = text; objTarget = target || null; };
const ORD = ['', '1st', '2nd', '3rd', '4th'];
// Act 2 places and routes
const HIDE_FOOT = { x: -103.4, z: 52 }, OFFICE = { x: 116.6, z: -48 }, BEACH = { x: 148, z: 127 };
const path = list => list.map(n => ({ x: nodeX(n[0]), z: nodeZ(n[1]) }));
const TAIL = path([[1, 6], [3, 6], [3, 4], [5, 4], [5, 6]]).concat([{ x: 140, z: 110 }]);
const VAN_LOOP = path([[2, 4], [2, 2], [5, 2], [5, 4]]), FLEE = path([[4, 6], [4, 3], [7, 3], [7, 6]]);
const GUARDS = [[116.6, -40], [116.6, -56], [124, -59.4], [134, -59.4], [116.6, -30], [103.4, -50]];
const CREW = [[138, 122], [146, 128], [154, 122], [142, 134], [152, 132], [160, 127]];
// Act 3 places and routes: the docks, Ironworks, the beach by the Ferris wheel, Palmera Heights
const VAN_AT = { x: 240, z: 148 }, DROP = { x: 198, z: -132 }, NICO_AT = { x: 60, z: 138 }, NICO_CAR = { x: -44, z: 112.9 };
const AMBUSH = [[190.5, -120], [190.5, -142], [205.5, -126], [205.5, -148], [198, -168], [198, -97]];
const NICO_RUN = [{ x: 40, z: 134 }, { x: 15, z: 131 }, { x: -12, z: 127 }, { x: -34, z: 120 }, { x: -44, z: 116 }];
const NICO_LOOP = path([[2, 6], [2, 3], [0, 3], [0, 6]]);
const VILLA = { x: 44, z: -176 }, VILLA_CASH = { x: 44, z: -164.7 }, PIER = { x: 210, z: 182 };
const VILLA_GUARDS = [[32.5, -187], [55.5, -187], [32.5, -165], [55.5, -165], [40, -159], [48, -159]];
const YARD = { x: 240, z: 150 }, HALE_AT = { x: 276, z: 112.9 }, HALE_LOOP = path([[9, 6], [9, 3], [11, 3], [11, 6]]);
const DOCK_CREW = [[196, 150], [226, 152], [262, 150], [290, 150], [210, 192], [210, 218], [300, 200], [300, 226]];
let ledger, bag;

export const MISSIONS = [
  {
    name: 'The Setup', start: { x: -22, z: 119.5 }, giver: 'Rico', reward: 2500,
    intro: [['Rico', 'So you’re the new face in Sunreach Bay. Good. New faces are useful.'], ['Rico', 'A buyer in Ironworks wants a car. Any car. Bring it to his garage and try not to scratch it.']],
    begin(m) { m.step = 0; },
    tick(m) {
      if (m.step === 0) { obj('Get a car. Press E next to one.'); if (S.myCar) m.step = 1; }
      if (m.step === 1) {
        if (!S.myCar) return obj('Get back in a car.');
        obj('Drive the car to the garage in Ironworks.', GARAGE);
        if (near(S.myCar, GARAGE, 5)) { m.step = 2; S.wanted = Math.max(S.wanted, 2); S.escape = 0; renderStars(); say('Rico', 'It’s a setup! The cops were waiting. Lose them, now!'); }
      }
      if (m.step === 2) { obj('Lose the police. Stay out of sight until the stars go away.'); if (S.wanted === 0) pass(m); }
    },
  },
  {
    name: 'Getaway Driver', start: { x: -28.6, z: 8 }, giver: 'Rico', reward: 5000,
    intro: [['Rico', 'You walked away from the garage. Not many do.'], ['Rico', 'Dee is hitting the First Coastal Bank downtown. She needs a driver. Be outside with the engine running.']],
    begin(m) { m.step = 0; },
    tick(m, dt) {
      if (m.step === 0) {
        if (!S.myCar) return obj('Get a car.');
        obj('Drive to the bank downtown and stop outside.', BANK);
        if (near(S.myCar, BANK, 5) && Math.abs(S.myCar.v) < 4) { m.step = 1; m.wait = 8; say('Dee', 'Keep it running. I’ll be quick.', 4); }
      } else if (m.step === 1) {
        if (!S.myCar || !near(S.myCar, BANK, 8)) return obj('Get back to the bank.', BANK);
        m.wait -= dt; obj('Wait for Dee: ' + Math.max(0, Math.ceil(m.wait)) + 's', BANK);
        if (m.wait <= 0) { m.step = 2; m.car = S.myCar; m.car.keep = true; S.wanted = Math.max(S.wanted, 3); S.escape = 0; renderStars(); sfx('door'); say('Dee', 'Drive! Lose the cops, then get us to the hideout in Old Mission.'); }
      } else if (m.step === 2) {
        if (m.car.dead) return fail('Dee didn’t make it.');
        if (S.myCar !== m.car) return obj('Get back in the car. Dee is waiting.', { x: m.car.x, z: m.car.z });
        if (S.wanted > 0) obj('Lose the police.');
        else { obj('Take Dee to the hideout in Old Mission.', HIDEOUT); if (near(S.myCar, HIDEOUT, 5)) { m.car.keep = false; pass(m); } }
      }
    },
  },
  {
    name: 'Saltdogs', start: { x: -103.4, z: 44 }, giver: 'Rico', reward: 4000,
    intro: [['Rico', 'The Saltdogs are squeezing my people here in Old Mission.'], ['Rico', 'Take this pistol and run them out.']],
    begin(m) {
      S.owned[1] = true; S.ammo.pistol += 48; S.weapon = 1;
      say('Rico', 'Hold right mouse to aim, click to shoot.', 6);
      m.gang = [[-117, -50], [-117, -38], [-125, -29.5], [-139, -29.5], [-148, -40]].map(([x, z]) => spawnAgent('gang', x, z));
    },
    tick(m) { const left = m.gang.filter(a => a.state !== 'down' && a.hp > 0).length; obj('Take out the Saltdogs in Old Mission: ' + left + ' left.', left ? GANG : null); if (!left) pass(m); },
    cleanup(m, failed) { if (failed) clearAgents('gang'); },
  },
  {
    name: 'Harbor Run', start: { x: 66, z: 119.5 }, giver: 'Rico', reward: 6000,
    intro: [['Rico', 'Some rich kid says he owns these streets.'], ['Rico', 'Win his race and prove him wrong. Your car is on the line.']],
    begin(m) {
      for (const c of cars.slice()) if (c !== S.myCar && Math.abs(c.z - 110) < 9 && c.x > 70 && c.x < 102) removeCar(c);
      const grid = [[82, 107.1], [82, 112.9], [90, 107.1], [90, 112.9]];
      const mine = makeCar(grid[0][0], grid[0][1], -Math.PI / 2, 'parked', 0xff7a35, true); mine.keep = true;
      m.racers = [1, 2, 3].map((k, i) => { const c = makeCar(grid[k][0], grid[k][1], -Math.PI / 2, 'traffic', [0x2f6db3, 0xe6b422, 0x1d1f24][i], true); c.race = { cps: RACE_CPS, i: 0, skill: [1, .95, .9][i] }; c.keep = true; return c; });
      enterCar(mine); m.car = mine; m.step = 0; m.count = 3.6; S.freeze = true; m.cp = 0;
    },
    tick(m, dt) {
      if (m.step === 0) {
        m.count -= dt; const n = Math.ceil(m.count - .6);
        if (n !== m.last) { m.last = n; if (n > 0) { banner(String(n), '', '#fff4e6', .8); sfx('beep'); } else { banner('GO!', '', '#ffd23f', .8); sfx('go'); } }
        if (m.count <= .6) { S.freeze = false; m.step = 1; } return obj('Get ready…');
      }
      const cp = RACE_CPS[m.cp];
      if (S.myCar !== m.car) { if (m.car.dead) return fail('Your car was wrecked.'); return obj('Get back in your car!', { x: m.car.x, z: m.car.z }); }
      if (near(S.myCar, cp, 10)) {
        m.cp++; sfx('beep');
        if (m.cp >= RACE_CPS.length) { const place = 1 + m.racers.filter(r => r.race && r.race.i >= RACE_CPS.length).length; if (place === 1) pass(m); else fail('You finished ' + ORD[place] + '.'); return; }
      }
      const prog = (i, x, z) => { const c = RACE_CPS[Math.min(i, RACE_CPS.length - 1)]; return i * 1000 - Math.hypot(c.x - x, c.z - z); };
      const me = prog(m.cp, S.myCar.x, S.myCar.z), place = 1 + m.racers.filter(r => r.race && !r.dead && prog(r.race.i, r.x, r.z) > me).length;
      obj('Race: ' + ORD[place] + ' of 4 · checkpoint ' + (m.cp + 1) + '/' + RACE_CPS.length, RACE_CPS[m.cp]);
    },
    cleanup(m) { for (const r of m.racers || []) { r.race = null; r.keep = false; if (!r.dead) resetAI(r, false); } if (m.car) m.car.keep = false; S.freeze = false; },
  },
  // ---------- Act 2: Rico has been selling the crew to the police ----------
  {
    name: 'Loose Ends', start: { x: -103.4, z: 60 }, giver: 'Dee', reward: 3500,
    intro: [['Dee', 'The garage was a setup. At the bank the cops showed up in under a minute.'], ['Dee', 'Somebody is feeding them our moves. I think it’s Rico.'],
      ['Dee', 'I put a bug in his car, but it only reaches a block or so. Get a car and tail him. Close, but not so close he sees you.']],
    begin(m) { m.rc = carOf('sedan', -110, 84, 0, 0x7b2d8a); m.rc.hp = 400; m.step = 0; m.wait = 45; m.close = 0; m.far = 0; m.hp = m.rc.hp; },
    tick(m, dt) {
      const c = m.rc, P = plPos(), d = Math.hypot(c.x - P.x, c.z - P.z);
      if (c.dead || (c.hp < m.hp - .5 && (d < 8 || S.firing))) return fail('Rico saw you coming. Now he knows.');
      m.hp = c.hp;
      if (m.step === 0) {
        obj('Get a car. Rico is about to leave.', { x: c.x, z: c.z, noMk: true }); m.wait -= dt;
        if (S.myCar || m.wait < 0) { m.step = 1; c.race = { cps: TAIL, i: 0, skill: .62 }; say('Dee', 'He’s moving. Stay with him.', 4); }
        return;
      }
      if (m.step === 1) {
        if (c.race.i >= TAIL.length && Math.abs(c.v) < 1) { m.step = 2; return meetScene(m); }
        m.close = d < 10 && Math.abs(c.v) > 3 ? m.close + dt : Math.max(0, m.close - dt * .5); m.far = d > 80 ? m.far + dt : 0;
        if (m.close > 3) return fail('Rico spotted you.');
        if (m.far > 8) return fail('You lost Rico.');
        obj(d < 14 ? 'Too close! Drop back or he’ll spot you.' : d > 60 ? 'You’re losing him! Catch up.' : 'Tail Rico. Keep your distance.', { x: c.x, z: c.z, noMk: true });
      }
    },
    cleanup(m) { for (const p of m.cast || []) dropActor(p); if (m.cop) removeCar(m.cop); if (m.rc) { m.rc.keep = false; m.rc.race = null; if (!m.rc.dead) resetAI(m.rc, false); } },
  },
  {
    name: 'Paper Trail', start: { x: -103.4, z: 60 }, giver: 'Dee', reward: 4500,
    intro: [['Dee', 'Rico writes everything down. Every deal, every payoff, every cop.'], ['Dee', 'The ledger is in his office in Ironworks, and he’s paying the Saltdogs to guard it.'], ['Dee', 'Take my SMG. Bring me that book.']],
    begin(m) { S.owned[2] = true; S.ammo.smg += 90; S.weapon = 2; m.step = 0; toast('SMG +90 rounds. Press 3 to switch to it.'); },
    tick(m) {
      const P = plPos();
      if (m.step === 0) { obj('Go to Rico’s office in Ironworks.', OFFICE); if (near(P, OFFICE, 60)) { m.step = 1; m.gang = GUARDS.map(([x, z]) => spawnAgent('gang', x, z)); } }
      else if (m.step === 1) { const left = alive(m.gang); obj('Take out Rico’s guards: ' + left + ' left.', OFFICE); if (!left) { m.step = 2; ledger.position.set(OFFICE.x, 1, OFFICE.z); ledger.visible = true; } }
      else if (m.step === 2) {
        obj('Grab the ledger.', OFFICE);
        if (!S.myCar && near(S.pos, OFFICE, 1.8)) { m.step = 3; ledger.visible = false; sfx('cash'); S.wanted = Math.max(S.wanted, 2); S.escape = 0; renderStars(); say('Dee', 'Got it? The whole block heard that. Lose the cops and bring it to me.'); }
      } else if (S.wanted > 0) obj('Lose the police.');
      else { obj('Bring the ledger to Dee at the hideout.', HIDE_FOOT); if (near(P, HIDE_FOOT, 4)) pass(m); }
    },
    cleanup(m, failed) { ledger.visible = false; if (failed) clearAgents('gang'); },
  },
  {
    name: 'Cash Flow', start: { x: 15.4, z: 103.4 }, giver: 'Dee', reward: 7000,
    intro: [['Dee', 'The ledger says Rico moves the Saltdogs’ money every week in an armored van.'], ['Dee', 'It’s on the road right now, circling downtown.'], ['Dee', 'Wreck it and take the cash. Let’s see how Rico likes being robbed.']],
    begin(m) { m.van = carOf('suv', nodeX(5), nodeZ(4), -Math.PI / 2, 0x5b6168); Object.assign(m.van, { hp: 220, maxV: 30, race: { cps: VAN_LOOP, i: 0, skill: .78 } }); m.step = 0; m.far = 0; },
    tick(m, dt) {
      const v = m.van, P = plPos();
      if (m.step === 0) {
        if (v.race && v.race.i >= VAN_LOOP.length) v.race.i = 0;
        if (v.dead) { m.step = 1; bag.position.set(v.x + Math.cos(v.h) * 2.6, .6, v.z - Math.sin(v.h) * 2.6); bag.visible = true; say('Dee', 'That’s it! Grab the money before the Saltdogs do.', 5); return; }
        m.far = Math.hypot(v.x - P.x, v.z - P.z) > 170 ? m.far + dt : 0; if (m.far > 10) return fail('The van got away.');
        obj('Wreck the armored van. Ram it or shoot it. Armor ' + Math.max(0, Math.round(v.hp / 2.2)) + '%', { x: v.x, z: v.z, noMk: true });
      } else if (m.step === 1) {
        obj('Grab the cash from the wreck.', bag.position);
        if (near(P, bag.position, S.myCar ? 3.5 : 1.8)) { m.step = 2; bag.visible = false; sfx('cash'); S.wanted = Math.max(S.wanted, 2); S.escape = 0; renderStars(); say('Dee', 'Now lose the cops and take it to your safehouse.'); }
      } else if (S.wanted > 0) obj('Lose the police.');
      else { obj('Take the money to your safehouse.', PLACES.safe); if (near(P, PLACES.safe, 4)) pass(m); }
    },
    cleanup(m, failed) { bag.visible = false; if (m.van) { m.van.keep = false; m.van.race = null; if (failed && !m.van.dead) resetAI(m.van, false); } },
  },
  {
    name: 'Last Light', start: { x: 120, z: 103.4 }, giver: 'Dee', reward: 10000,
    intro: [['Dee', 'Rico knows we took his money. He’s down on the beach with what’s left of his crew.'], ['Dee', 'He still thinks he can sell us to Hale.'], ['Dee', 'End it. I’ll make a call of my own.']],
    begin(m) {
      m.gang = CREW.map(([x, z]) => spawnAgent('gang', x, z));
      m.car = carOf('sport', 146, 112.9, -Math.PI / 2, 0x1d1f24); m.car.hp = 180; m.rico = actor('Rico', 146, 117.5); m.step = 0;
    },
    tick(m, dt) {
      const c = m.car, P = plPos();
      if (m.step === 0) {
        faceTo(m.rico, P.x, P.z); const left = alive(m.gang);
        obj('Take out Rico’s crew: ' + left + ' left.', BEACH);
        if (left <= 2 || near(P, m.rico, 7) || c.hp < 180) {
          m.step = 1; dropActor(m.rico); m.rico = null; c.race = { cps: FLEE, i: 0, skill: 1 }; m.far = 0;
          say('Dee', 'He’s running for his car! Don’t let him get away!', 5);
        }
      } else if (m.step === 1) {
        if (c.race && c.race.i >= FLEE.length) c.race.i = 0;
        if (c.dead || c.hp < 50) { m.step = 2; return finale(m); }
        m.far = Math.hypot(c.x - P.x, c.z - P.z) > 180 ? m.far + dt : 0; if (m.far > 10) return fail('Rico got away.');
        obj('Stop Rico. Wreck his car.', { x: c.x, z: c.z, noMk: true });
      }
    },
    cleanup(m) { clearAgents('gang'); dropActor(m.rico); for (const p of m.cast || []) dropActor(p); if (m.cop) removeCar(m.cop); if (m.car) { m.car.keep = false; m.car.race = null; } },
  },
  // ---------- Act 3: Officer Hale wants Rico's place, and the ledger pages that name him ----------
  {
    name: 'New Management', start: { x: 110, z: 119.5 }, giver: 'Officer Hale', reward: 8000,
    intro: [['Officer Hale', 'Rico’s finished, and this bay still owes somebody. That somebody is me now.'],
      ['Officer Hale', 'A van came in at the docks tonight. White one, by the cranes. Bring it to the Ironworks yard.'],
      ['Officer Hale', 'Ninety seconds once you’re in it, and don’t scratch the cargo. Do this and your file stays closed.']],
    begin(m) { m.van = carOf('suv', VAN_AT.x, VAN_AT.z, Math.PI, 0xe9e6df); m.van.hp = 160; m.step = 0; m.time = 90; },
    tick(m, dt) {
      const v = m.van, P = plPos();
      if (m.step === 0) {
        if (v.dead) return fail('The van was wrecked.');
        obj('Get the white van at the docks.', { x: v.x, z: v.z });
        if (S.myCar === v) { m.step = 1; say('Officer Hale', 'The clock is running.', 3); }
      } else if (m.step === 1) {
        if (v.dead || v.hp < 70) return fail('The cargo is ruined.');
        if (S.myCar !== v) return obj('Get back in the van!', { x: v.x, z: v.z });
        m.time -= dt; if (m.time <= 0) return fail('Too slow. Hale’s buyer left.');
        obj('Take the van to the Ironworks yard. ' + Math.ceil(m.time) + ' s · cargo ' + Math.round((v.hp - 70) / .9) + '%', DROP);
        if (near(v, DROP, 7) && Math.abs(v.v) < 7) { m.step = 2; ambush(m); }
      } else if (m.step === 3) {
        const left = alive(m.gang); obj('It’s a setup! Take out the Saltdogs: ' + left + ' left.', DROP);
        if (!left) { m.step = 4; say('Dee', 'I heard the shooting on the radio. Hale sold you to the Saltdogs. Come to the hideout.', 6); }
      } else if (m.step === 4) {
        if (S.wanted > 0) return obj('Lose the police.');
        obj('Meet Dee at the hideout.', HIDE_FOOT); if (near(P, HIDE_FOOT, 4)) pass(m);
      }
    },
    cleanup(m, failed) { clearAgents('gang'); if (m.van) { m.van.keep = false; if (failed && !m.van.dead && S.myCar !== m.van) removeCar(m.van); } },
  },
  {
    name: 'The Informant', start: { x: -103.4, z: 60 }, giver: 'Dee', reward: 6000,
    intro: [['Dee', 'Hale tried to get you killed. That means he’s scared of us.'], ['Dee', 'I kept the ledger pages with his name on them. He wants them back, and he wants us gone.'],
      ['Dee', 'His bagman Nico collects for him by the Ferris wheel. Catch him and make him talk. Alive.']],
    begin(m) { m.nico = actor('Nico', NICO_AT.x, NICO_AT.z); m.nc = carOf('sedan', NICO_CAR.x, NICO_CAR.z, -Math.PI / 2, 0x3f5d46); m.nc.hp = 160; m.step = 0; m.i = 0; m.far = 0; },
    tick(m, dt) {
      const P = plPos(), n = m.nico;
      if (m.step === 0) {
        faceTo(n, 60, 152); obj('Find Nico by the Ferris wheel.', { x: n.x, z: n.z });
        if (near(P, n, 24)) { m.step = 1; say('Dee', 'He’s seen you! Don’t let him reach his car!', 4); }
      } else if (m.step === 1) {
        const w = NICO_RUN[m.i], dx = w.x - n.x, dz = w.z - n.z, d = Math.hypot(dx, dz);
        if (d < .8) {
          m.i++;
          if (m.i >= NICO_RUN.length) { dropActor(n); m.nico = null; m.step = 2; Object.assign(m.nc, { race: { cps: NICO_LOOP, i: 0, skill: .85 } }); say('Dee', 'He made it to his car. Ram him off the road, but don’t kill him!', 5); return; }
        } else { const st = Math.min(7.4 * dt, d); n.x += dx / d * st; n.z += dz / d * st; n.y = ground(n.x, n.z, .5); n.g.position.set(n.x, n.y, n.z); n.g.rotation.y = Math.atan2(dx, dz); n.spd = 7.4; }
        const dp = Math.hypot(P.x - n.x, P.z - n.z);
        if (S.myCar && dp < 3) { if (Math.abs(S.myCar.v) > 5) return fail('You ran Nico down. So much for talking.'); return caught(m); }
        if (!S.myCar && dp < 1.8) return caught(m);
        obj('Catch Nico before he reaches his car.', { x: n.x, z: n.z, noMk: true });
      } else if (m.step === 2) {
        const c = m.nc; if (c.race && c.race.i >= NICO_LOOP.length) c.race.i = 0;
        if (c.dead) return fail('Nico died in the crash, and the lead died with him.');
        if (c.hp < 80) return caught(m);
        m.far = Math.hypot(c.x - P.x, c.z - P.z) > 180 ? m.far + dt : 0; if (m.far > 10) return fail('Nico got away.');
        obj('Stop Nico’s car. Ram it until it stalls.', { x: c.x, z: c.z, noMk: true });
      }
    },
    cleanup(m) { dropActor(m.nico); for (const p of m.cast || []) dropActor(p); if (m.nc) { m.nc.keep = false; m.nc.race = null; } },
  },
  {
    name: 'Hill Money', start: { x: -103.4, z: 60 }, giver: 'Dee', reward: 9000,
    intro: [['Dee', 'Nico was telling the truth. Hale has a villa up in Palmera Heights, in his dead cousin’s name.'],
      ['Dee', 'Off-duty cops guard it for him. The money by the pool is everything Hale skimmed off Rico.'], ['Dee', 'Take it, lose whoever follows you, and meet me on the pier at the docks.']],
    begin(m) { m.step = 0; },
    tick(m) {
      const P = plPos();
      if (m.step === 0) { obj('Go to Hale’s villa in Palmera Heights.', VILLA); if (near(P, VILLA, 55)) { m.step = 1; m.gang = VILLA_GUARDS.map(([x, z], i) => spawnAgent('gang', x, z, i % 2 ? 'cop' : 'gang')); } }
      else if (m.step === 1) { const left = alive(m.gang); obj('Take out Hale’s guards: ' + left + ' left.', VILLA); if (!left) { m.step = 2; bag.position.set(VILLA_CASH.x, .6, VILLA_CASH.z); bag.visible = true; } }
      else if (m.step === 2) {
        obj('Grab the money by the pool.', VILLA_CASH);
        if (near(P, bag.position, S.myCar ? 3.5 : 1.8)) { m.step = 3; bag.visible = false; sfx('cash'); S.wanted = Math.max(S.wanted, 3); S.escape = 0; renderStars(); say('Dee', 'That’s the silent alarm. Every cop on Hale’s payroll is coming. Lose them.', 5); }
      } else if (S.wanted > 0) obj('Lose the police.');
      else { obj('Meet Dee on the pier at the docks.', PIER); if (near(P, PIER, 5)) { m.step = 4; pierScene(m); } }
    },
    cleanup(m, failed) { bag.visible = false; for (const p of m.cast || []) dropActor(p); if (failed) clearAgents('gang'); },
  },
  {
    name: 'Harbor Lights', start: { x: 186, z: 128 }, giver: 'Dee', reward: 20000,
    intro: [['Dee', 'I told Hale the money and the pages are out here on the docks. He’s on his way.'],
      ['Dee', 'He won’t come alone. His crooked cops will be all over the container yard.'], ['Dee', 'Clear the yard, then stop Hale. I have one more call to make.']],
    begin(m) {
      S.hour = 21.5; fade(); m.gang = DOCK_CREW.map(([x, z], i) => spawnAgent('gang', x, z, i % 3 ? 'cop' : 'gang'));
      m.hc = makeCar(HALE_AT.x, HALE_AT.z, -Math.PI / 2, 'police'); Object.assign(m.hc, { police: false, kind: 'traffic', keep: true, ai: null, hp: 200 }); m.step = 0; m.far = 0;
    },
    tick(m, dt) {
      const c = m.hc, P = plPos();
      if (m.step === 0) {
        const left = alive(m.gang); obj('Clear Hale’s men off the docks: ' + left + ' left.', YARD);
        if (left <= 2 || c.hp < 200) { m.step = 1; c.race = { cps: HALE_LOOP, i: 0, skill: 1 }; say('Dee', 'Hale is running for his cruiser! Don’t let him leave the port!', 5); }
      } else if (m.step === 1) {
        if (c.race && c.race.i >= HALE_LOOP.length) c.race.i = 0;
        if (c.dead || c.hp < 70) { m.step = 2; return ending(m); }
        m.far = Math.hypot(c.x - P.x, c.z - P.z) > 180 ? m.far + dt : 0; if (m.far > 10) return fail('Hale got away.');
        obj('Stop Hale. Wreck his cruiser.', { x: c.x, z: c.z, noMk: true });
      }
    },
    cleanup(m) { clearAgents('gang'); if (m.lamp) scene.remove(m.lamp); for (const p of m.cast || []) dropActor(p); if (m.cop) removeCar(m.cop); if (m.hc) { m.hc.keep = false; m.hc.race = null; } },
  },
];
export const ACTS = [0, 4, 8];

// Loose Ends: Rico parks on the strand and a police car pulls up to meet him.
function meetScene(m) {
  const c = m.rc, fx = Math.sin(c.h), fz = Math.cos(c.h), px = Math.cos(c.h), pz = -Math.sin(c.h), P = plPos();
  clearWanted(); if (S.myCar) S.myCar.v = 0;
  m.cop = makeCar(c.x + fx * 8, c.z + fz * 8, c.h + Math.PI, 'police'); Object.assign(m.cop, { driver: false, kind: 'parked', unloaded: true });
  const R0 = { x: c.x + fx * 2.4 + px * 1.9, z: c.z + fz * 2.4 + pz * 1.9, who: 'Rico' }, H = { x: c.x + fx * 5.6 + px * 1.9, z: c.z + fz * 5.6 + pz * 1.9, who: 'Officer Hale' };
  const rico = actor('Rico', R0.x, R0.z), hale = actor('Officer Hale', H.x, H.z); faceTo(rico, H.x, H.z); faceTo(hale, R0.x, R0.z); m.cast = [rico, hale];
  const mx = (R0.x + H.x) / 2, mz = (R0.z + H.z) / 2;
  playCine([
    { cam: [mx + px * 15 - fx * 7, 5.5, mz + pz * 15 - fz * 7], to: [mx + px * 9 - fx * 3, 3, mz + pz * 9 - fz * 3], look: [mx, 1, mz], dur: 3.4 },
    ...talkShots(H, R0, [['Officer Hale', 'You’re late, Rico.'], ['Rico', 'The new kid is good. Too good. Dee trusts him now.'],
      ['Officer Hale', 'Then use him. Bring me Dee and the bank money, and your file disappears.'], ['Rico', 'Give me a week.']], false),
    { cam: [P.x + 4, 3.4, P.z + 4], look: [P.x, 1, P.z], line: ['Dee', 'I heard every word. Rico sold us out. Get back to the hideout.'] },
  ], () => { fade(); if (cur === m) pass(m); });
}
// Last Light: Rico gives up, and Officer Hale arrives with the ledger Dee sent him. Then the bay at sunset.
function finale(m) {
  const c = m.car; c.race = null; c.driver = false; clearWanted(); clearAgents('gang');
  const fx = Math.sin(c.h), fz = Math.cos(c.h), px = Math.cos(c.h), pz = -Math.sin(c.h);
  let shots;
  if (c.dead) shots = [{ cam: [c.x + px * 12 - fx * 8, 4.5, c.z + pz * 12 - fz * 8], to: [c.x + px * 8, 3, c.z + pz * 8], look: [c.x, 1, c.z], line: ['Dee', 'It’s over. Rico went down with his car.'] }];
  else {
    const R0 = { x: c.x + px * 2.2, z: c.z + pz * 2.2, who: 'Rico' }, H = { x: R0.x + px * 3.4 + fx, z: R0.z + pz * 3.4 + fz, who: 'Officer Hale' };
    const rico = actor('Rico', R0.x, R0.z), hale = actor('Officer Hale', H.x, H.z); faceTo(rico, H.x, H.z); faceTo(hale, R0.x, R0.z); hale.g.visible = false; m.cast = [rico, hale];
    m.cop = makeCar(H.x + px * 4 - fx * 2, H.z + pz * 4 - fz * 2, c.h + Math.PI / 2, 'police'); Object.assign(m.cop, { driver: false, kind: 'parked', unloaded: true }); m.cop.g.visible = false;
    shots = talkShots(H, R0, [['Rico', 'Okay! Okay. You win.'], ['Rico', 'So what now? You going to shoot me in front of the whole beach?'],
      ['Officer Hale', 'Nobody’s shooting anybody. Rico, you’re under arrest.'], ['Rico', 'Hale? We had a deal!'],
      ['Officer Hale', 'Dee sent me your ledger. Every deal, every payoff, every name.'], ['Rico', 'Dee… you gave them the book?'], ['Dee', 'You taught me that, Rico. Always have a buyer.']]);
    shots[3].run = () => { hale.g.visible = true; m.cop.g.visible = true; sfx('door'); };
  }
  shots.push({ run: () => { fade(); S.hour = 18.4; for (const p of m.cast || []) p.g.visible = false; banner('SUNREACH BAY IS YOURS', 'Rico is gone. The bay belongs to you and Dee.', '#ffd23f', 6.5); },
    cam: [c.x, 3, c.z + 8], to: [c.x - 6, 16, c.z + 30], look: [c.x - 20, 2, 230], look2: [c.x - 40, 8, 260], dur: 7, fov: 50 });
  playCine(shots, () => { fade(); if (cur === m) pass(m); });
}

// New Management: the van stops in the yard, Hale calls, and the Saltdogs step out of the shadows.
function ambush(m) {
  const v = m.van; v.v = 0; m.gang = AMBUSH.map(([x, z]) => spawnAgent('gang', x, z)); for (const a of m.gang) a.alert = true;
  const fx = Math.sin(v.h), fz = Math.cos(v.h), px = Math.cos(v.h), pz = -Math.sin(v.h);
  playCine([
    { cam: [v.x + px * 9 + fx * 6, 3.2, v.z + pz * 9 + fz * 6], look: [v.x, 1.2, v.z], line: ['Officer Hale', 'Nothing personal, kid. The Saltdogs wanted whoever robbed their money van.'] },
    { cam: [v.x - px * 7 - fx * 10, 4.5, v.z - pz * 7 - fz * 10], to: [v.x - px * 4 - fx * 8, 3.5, v.z - pz * 4 - fz * 8], look: [AMBUSH[0][0], 1.2, AMBUSH[0][1]], line: ['Officer Hale', 'I sold them you. The van was empty.'] },
  ], () => { if (cur === m) m.step = 3; });
}
// The Informant: Nico gives up Hale's villa.
function caught(m) {
  m.step = 3; let N;
  if (m.nico) { N = { x: m.nico.x, z: m.nico.z }; m.nico.spd = 0; }
  else { const c = m.nc; c.race = null; c.driver = false; c.v = 0; N = { x: c.x + Math.cos(c.h) * 2.2, z: c.z - Math.sin(c.h) * 2.2 }; m.nico = actor('Nico', N.x, N.z); }
  if (S.myCar) { S.myCar.v = 0; exitCar(true); }
  const P = { x: S.pos.x, z: S.pos.z }; faceTo(m.nico, P.x, P.z); S.face = Math.atan2(N.x - P.x, N.z - P.z); pl.g.rotation.y = S.face; S.vel.set(0, 0, 0);
  playCine(talkShots(P, { x: N.x, z: N.z, who: 'Nico' }, [['Nico', 'Okay! Okay! I just carry the bags, I swear!'], ['Dee', 'Then tell us where the bags go, Nico.'],
    ['Nico', 'A villa up in Palmera Heights. Hale keeps the money there. Off-duty cops watch it at night.'], ['Dee', 'Let him go. Nico, if Hale hears about this, we’ll know who told him.']]),
  () => { dropActor(m.nico); m.nico = null; if (cur === m) pass(m); });
}
// Hill Money: Dee waits on the pier.
function pierScene(m) {
  if (S.myCar) { S.myCar.v = 0; exitCar(true); }
  const P = { x: S.pos.x, z: S.pos.z }, D = { x: PIER.x + 1.5, z: PIER.z + 3.5, who: 'Dee' }, dee = actor('Dee', D.x, D.z); m.cast = [dee]; faceTo(dee, P.x, P.z);
  S.face = Math.atan2(D.x - P.x, D.z - P.z); pl.g.rotation.y = S.face; S.vel.set(0, 0, 0);
  playCine(talkShots(P, D, [['Dee', 'That’s Hale’s whole retirement in one bag.'], ['Dee', 'He’ll come for it, and for the pages. Here, on the docks, where he thinks nobody is watching.'],
    ['Dee', 'Let him come. This time we pick the ground.']]), () => { fade(); if (cur === m) pass(m); });
}
// Harbor Lights: Hale is finished, Captain Ortega makes the arrest, and the bay at night.
function ending(m) {
  const c = m.hc; c.race = null; c.driver = false; c.v = 0; clearWanted(); clearAgents('gang');
  const fx = Math.sin(c.h), fz = Math.cos(c.h), px = Math.cos(c.h), pz = -Math.sin(c.h);
  let shots;
  if (c.dead) shots = [{ cam: [c.x + px * 12 - fx * 8, 4.5, c.z + pz * 12 - fz * 8], to: [c.x + px * 8, 3, c.z + pz * 8], look: [c.x, 1, c.z], line: ['Dee', 'Hale’s gone. And his pages go to someone who will actually use them.'] }];
  else {
    const Hl = { x: c.x + px * 2.2, z: c.z + pz * 2.2, who: 'Officer Hale' }, O = { x: Hl.x + px * 3.4 + fx, z: Hl.z + pz * 3.4 + fz, who: 'Captain Ortega' };
    const hale = actor('Officer Hale', Hl.x, Hl.z), ort = actor('Captain Ortega', O.x, O.z); faceTo(hale, O.x, O.z); faceTo(ort, Hl.x, Hl.z); ort.g.visible = false; m.cast = [hale, ort];
    m.cop = makeCar(O.x + px * 4 - fx * 2, O.z + pz * 4 - fz * 2, c.h + Math.PI / 2, 'police'); Object.assign(m.cop, { driver: false, kind: 'parked', unloaded: true }); m.cop.g.visible = false;
    shots = talkShots(O, Hl, [['Officer Hale', 'You think this ends with me? Half the department eats from this bay.'], ['Dee', 'Not anymore. Somebody else has your pages now.'],
      ['Captain Ortega', 'Every payoff, Hale. Your name, your badge number, your villa on the hill.'], ['Officer Hale', 'Dee… you sold me out too?'],
      ['Dee', 'Same lesson Rico learned. Always have a buyer.'], ['Captain Ortega', 'You two, I never saw you tonight. Keep this bay quiet and we never meet again.']]);
    shots[3].run = () => { ort.g.visible = true; m.cop.g.visible = true; sfx('door'); };
    // a work light from the container yard, so the night scene reads
    m.lamp = new T.PointLight(0xffe2b8, 60, 22, 1.6); m.lamp.position.set((Hl.x + O.x) / 2 - fx * 4, 5, (Hl.z + O.z) / 2 - fz * 4); scene.add(m.lamp);
  }
  shots.push({ run: () => { fade(); if (m.lamp) { scene.remove(m.lamp); m.lamp = null; } for (const p of m.cast || []) p.g.visible = false; banner('THE END', 'Sunreach Bay is quiet again, and it answers to you and Dee.', '#ffd23f', 7); },
    cam: [176, 12, 112], to: [160, 22, 96], look: [300, 18, 246], look2: [60, 20, 152], dur: 8, fov: 50 });
  playCine(shots, () => { fade(); if (cur === m) pass(m); });
}

// The stats of the job so far: time since it began (after the intro), shots, hits and damage since then.
function statsOf(m) {
  const z = m.st0 || { t: S.t, shots: 0, hits: 0, dmg: 0 }, st = S.stats, t = Math.max(0, S.t - z.t), shots = st.shots - z.shots, hits = st.hits - z.hits;
  return { time: Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'), acc: shots ? Math.round(Math.min(1, hits / shots) * 100) + '%' : '—', dmg: String(Math.round(st.dmg - z.dmg)) };
}
function pass(m) {
  const d = MISSIONS[S.missionIdx], st = statsOf(m); S.money += d.reward; money$();
  results('MISSION PASSED', '#ffd23f', d.name, [['Time taken', st.time], ['Accuracy', st.acc], ['Damage taken', st.dmg], ['Cash', '$' + d.reward.toLocaleString('en-US'), true]], '', 7);
  sfx('pass');
  if (d.cleanup) d.cleanup(m, false); cur = null; S.missionIdx++; jobText(); save();
  if (S.missionIdx >= MISSIONS.length) setTimeout(() => toast('Every job done. The city is yours to roam.'), 7500);
  else if (S.missionIdx === ACTS[2]) setTimeout(() => toast('Act 3: Officer Hale wants to meet you on Coral Strand.'), 7500);
}
function fail(reason) { failMission(reason, 0); }
// A failed job can be retried while its card is up: back to the start, straight into the job without the intro.
let failed = null;
export function failMission(reason, delay = 0) {
  if (!cur) return; const d = MISSIONS[S.missionIdx]; if (d.cleanup) d.cleanup(cur, true); cur = null;
  const idx = S.missionIdx;
  setTimeout(() => {
    if (cur || S.missionIdx !== idx) return; failed = { idx };
    results('MISSION FAILED', '#e2483b', reason, [], '<kbd>Enter</kbd> retry <button type="button" id="retry">Retry</button>', 9); sfx('fail');
    const b = $('retry'); if (b) b.onclick = () => retryMission();
  }, delay);
}
export const canRetry = () => !!(failed && resultsOpen() && !cur && failed.idx === S.missionIdx && S.playing && !(S.dying > 0));
export function retryMission() {
  if (!canRetry()) return false;
  const d = MISSIONS[failed.idx]; failed = null; hideResults(); fade();
  if (S.myCar) exitCar(true);
  clearWanted(); clearAgents('cop'); S.health = 100; S.vel.set(0, 0, 0);
  S.pos.set(d.start.x, ground(d.start.x, d.start.z, .5) + .2, d.start.z); S.face = S.yaw + Math.PI;
  if (giver) { dropActor(giver.p); giver = null; }
  startMission(d, true); return true;
}
// finish the current job at once (tests and debugging)
export const passMission = () => { if (cur) pass(cur); };
export const missionActive = () => !!cur;
export const missionState = () => cur;

// ---------- gun shop ----------
const ITEMS = [
  { name: () => S.owned[1] ? 'Pistol ammo ×36' : 'Pistol', desc: () => S.owned[1] ? 'A box of 36 rounds.' : 'Semi-automatic, 36 rounds included.', price: () => S.owned[1] ? 100 : 400, buy() { S.owned[1] = true; S.ammo.pistol += 36; } },
  { name: () => S.owned[2] ? 'SMG ammo ×90' : 'SMG', desc: () => S.owned[2] ? 'Three magazines, 90 rounds.' : 'Fully automatic, 90 rounds included.', price: () => S.owned[2] ? 250 : 1500, buy() { S.owned[2] = true; S.ammo.smg += 90; } },
  { name: () => 'Body armor', desc: () => S.armor >= 100 ? 'You are already fully armored.' : 'Soaks up most of the damage from bullets.', price: () => 250, buy() { S.armor = 100; }, off: () => S.armor >= 100 },
];
export function openShop() {
  S.shopOpen = true; try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  renderShop(); $('shop').hidden = false; $('shopClose').focus();
}
export function closeShop() { S.shopOpen = false; $('shop').hidden = true; }
function renderShop() {
  const list = $('shopList'); list.innerHTML = '';
  ITEMS.forEach(it => {
    const li = document.createElement('li'), info = document.createElement('div'), b = document.createElement('button');
    const n = document.createElement('b'); n.textContent = it.name(); const p = document.createElement('span'); p.textContent = it.desc(); info.append(n, p);
    const price = it.price(); b.type = 'button'; b.textContent = '$' + price.toLocaleString('en-US');
    b.disabled = S.money < price || (it.off && it.off());
    b.addEventListener('click', () => { if (S.money < price) return; S.money -= price; it.buy(); money$(); sfx('cash'); renderShop(); });
    li.append(info, b); list.append(li);
  });
  $('shopCash').textContent = 'You have $' + S.money.toLocaleString('en-US');
}

// ---------- setup and per-frame ----------
let startMk, objMk, placeMk = {};
export function initMissions() {
  phoneHooks.job = () => !cur && MISSIONS[S.missionIdx] ? MISSIONS[S.missionIdx] : null;
  phoneHooks.cashTotal = () => CASH.length; phoneHooks.jobs = () => MISSIONS.length;
  startMk = markerMesh(0xffd23f); objMk = markerMesh(0xffd23f, 2.6, 3);
  for (const k in PLACES) { if (k === 'safe' || k === 'gun' || k === 'clothes') continue; // these have doors (safehouse.js, gunshop.js, clothes.js), not markers
    const p = PLACES[k], m = markerMesh(p.col, k === 'spray' ? 3.4 : 1.2, k === 'spray' ? 3 : 2); m.position.set(p.x, .02, p.z); m.visible = true; placeMk[k] = m; }
  const geo = cashGeo(), mat = std(0xffffff, { map: noteTex(), emissive: 0x3fbf5a, emissiveIntensity: .12, roughness: .8 });
  cashMeshes = CASH.map(([x, z]) => { const m = new T.Mesh(geo, mat); m.position.set(x, 1, z); m.castShadow = true; scene.add(m); return m; });
  $('shopClose').addEventListener('click', closeShop);
  ledger = new T.Mesh(new T.BoxGeometry(.5, .12, .38), std(0x6e1c1c, { emissive: 0xffd23f, emissiveIntensity: .35 }));
  bag = new T.Mesh(duffelGeo(), std(0xffffff, { vertexColors: true, emissive: 0x3fbf5a, emissiveIntensity: .05, roughness: .85 }));
  for (const o of [ledger, bag]) { o.castShadow = true; o.visible = false; scene.add(o); }
}
export function setLatch(k) { latch[k] = true; }
// The giver appears when the player comes near the next job, and leaves once the job is done and the player has gone.
function giverTick(d, P0) {
  if (giver) {
    const dd = Math.hypot(giver.p.x - P0.x, giver.p.z - P0.z);
    if ((giver.idx !== S.missionIdx && dd > 45) || (!cur && dd > 130)) { dropActor(giver.p); giver = null; }
    else if (!cur && dd < 20) faceTo(giver.p, P0.x, P0.z);
  }
  if (!giver && d && !cur && near(P0, d.start, 90)) { const g = giverSpot(d.start); giver = { idx: S.missionIdx, p: actor(d.giver, g.x, g.z) }; }
}
function startMission(d, retry) {
  const m = cur = {}; startMk.visible = false; failed = null; hideResults(); banner(d.name.toUpperCase(), retry ? 'Retry' : 'A job for ' + d.giver, '#ffd23f', 2.5);
  const go = () => { if (cur !== m) return; m.ready = true; m.st0 = { t: S.t, ...S.stats }; d.begin(m); };
  if (!d.intro || retry) return go();
  if (!giver) { say(...d.intro.at(-1)); return go(); }
  const G = giver.p, P = { x: S.pos.x, z: S.pos.z };
  faceTo(G, P.x, P.z); S.face = Math.atan2(G.x - P.x, G.z - P.z); pl.g.rotation.y = S.face; S.vel.set(0, 0, 0);
  playCine(talkShots(P, { x: G.x, z: G.z, who: d.giver }, d.intro), go);
}
export function missionTick(dt, t) {
  objText = ''; objTarget = null;
  const d = MISSIONS[S.missionIdx], P0 = S.myCar || S.pos;
  giverTick(d, P0);
  const who = cineSpeaker();
  for (const p of actors) {
    if (!p.rig) dress(p, p.who);
    animate(p, p.spd || 0, false, dt, false, 0);
    p.talkW = (p.talkW || 0) + ((who === p.who ? 1 : 0) - (p.talkW || 0)) * Math.min(1, dt * 5);
    if (p.rig && p.talkW > .01) rigTalk(p.rig, dt, p.talkW);
  }
  if (cur) { if (cur.ready && !cineOn()) d.tick(cur, dt); }
  else if (d && !S.activity) {
    startMk.visible = true; startMk.position.set(d.start.x, .02, d.start.z);
    obj('Next job: ' + d.name + '. Meet ' + d.giver + ' at the yellow marker.', d.start);
    if (!S.myCar && near(S.pos, d.start, 1.8)) {
      if (S.wanted > 0) obj('Lose your wanted level before starting a job.');
      else startMission(d);
    }
  }
  if (cur || !d || S.activity) startMk.visible = false;
  objMk.visible = !!(cur && objTarget && !objTarget.noMk); if (objMk.visible) objMk.position.set(objTarget.x, .02, objTarget.z);
  // markers are for play: in a cutscene a camera next to one would fill the frame with yellow haze
  const cine = cineOn(); if (cine) startMk.visible = objMk.visible = false; for (const m of Object.values(placeMk)) m.visible = !cine;
  mkTime.value = t; for (const m of [startMk, objMk, ...Object.values(placeMk)]) { m.userData.ar.position.y = m.userData.h + 1.2 + Math.sin(t * 3) * .3; m.rotation.y += dt; }
  if (!S.activity) setObjective(objText, objTarget);

  // places
  if (S.myCar && near(S.myCar, PLACES.spray, 4.5) && Math.abs(S.myCar.v) < 8) {
    if (!latch.spray) {
      latch.spray = true; const c = S.myCar;
      if (S.wanted === 0 && c.hp >= 100) toast('Fresh Coat: nothing to fix.');
      else if (S.money < 100) toast('Fresh Coat: you need $100.');
      else { S.money -= 100; money$(); clearWanted(); c.hp = 100; repaintCar(c, pick(CARC)); fade(); sfx('cash'); toast('Fresh Coat: new paint, no questions asked. −$100'); }
    }
  } else if (!(S.myCar && near(S.myCar, PLACES.spray, 7))) latch.spray = false;

  // hidden cash
  cashMeshes.forEach((m, i) => {
    if (S.collected.includes(i)) { m.visible = false; return; }
    m.rotation.y += dt * 2; m.position.y = 1 + Math.sin(t * 2 + i) * .2;
    if (near(P0, m.position, S.myCar ? 3 : 1.6)) { S.collected.push(i); S.money += 250; money$(); sfx('cash'); toast('Cash stash +$250 · ' + S.collected.length + ' of ' + CASH.length + ' found'); }
  });
}
export function getBlips() {
  const b = [];
  for (const k in PLACES) b.push({ x: PLACES[k].x, z: PLACES[k].z, col: PLACES[k].css, letter: PLACES[k].icon, edge: false });
  const d = MISSIONS[S.missionIdx];
  if (!cur && d) b.push({ x: d.start.x, z: d.start.z, col: '#ffd23f', letter: d.giver[0], edge: true });
  if (cur && objTarget) b.push({ x: objTarget.x, z: objTarget.z, col: '#ffd23f', edge: true });
  return b;
}
