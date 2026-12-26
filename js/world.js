// The city: renderer, sky, light, time of day, buildings, props, collision grid and road grid.
import { addInteriors, interiorU } from './interiors.js';
import { buildHills, hillsTime } from './hills.js';
import { batchStaticBoxes } from './staticBatch.js';
import { T, R, pick, clamp, std, $, rnd, srgb } from './util.js';
import { S } from './state.js';
import { QS, onQuality } from './quality.js';
import { makeDistricts, districtsTick } from './districts.js';
import { finishGrove } from './palmGrove.js';
import { buildStreets } from './streets.js';
import { props, hasProps, PROP, dressStreets } from './streetProps.js';
import { curtainWall } from './curtainWall.js';
import { PALMS, palmWind } from './palms.js';
import { TREES } from './trees.js';
import { buildParks } from './parks.js';
import { weathered, mottled } from './weathering.js';

export const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, QS().pr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;   // three r186 dropped PCFSoftShadowMap (it fell back to PCF with a warning)
// film-style tone curve: bright skies and lights roll off softly instead of clipping
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
export const scene = new T.Scene();
scene.fog = new T.Fog(0xf7c28c, 170, 820);
export const camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1600);

// ---------- layout ----------
// The road grid: crossings at nodeX(k), nodeZ(k). The original city used nodes 0–7 by 0–6 (blocks IS × JS); the outer
// districts extend it west and north by one node (index -1) and east by four (up to 11), so every old position stays put.
export const P = 44, HB = 16, IS = [-3, -2, -1, 0, 1, 2, 3], JS = [-3, -2, -1, 0, 1, 2], LO = 2.9;
export const GX0 = -1, GX1 = 11, GZ0 = -1, GZ1 = 6;
export const nodeX = k => (k - 3.5) * P, nodeZ = k => (k - 3.5) * P;
export const CITY = { x0: nodeX(GX0) - 6, x1: nodeX(GX1) + 6, z0: nodeZ(GZ0) - 6, z1: 116 }, SHORE = 172;
// the beach's height: flat dry sand, then a gentle wet shelf from z 169 and a steeper drop from 176 under the water.
// The waterline is wherever the moving sea surface crosses this slope, so it curves and washes in and out.
const SEA0 = 165;   // where the sea surface starts, hidden under the dry sand
export const sandY = z => -0.02 - Math.max(0, z - 169) * .1 - Math.max(0, z - 176) * .25;
// how far people and cars can go: a margin of countryside around the streets, and out along the piers
export const WORLD = { x0: CITY.x0 - 36, x1: CITY.x1 + 24, z0: CITY.z0 - 36 }, MAPW = 800;
export const piers = [];
export function clampWalk(p) {
  if (S.inside) return; // in a shop's room (shops.js), which stands outside the city
  p.x = clamp(p.x, WORLD.x0, WORLD.x1); p.z = Math.max(p.z, WORLD.z0);
  if (p.z > 170) { const k = piers.find(q => p.x > q.x0 + .4 && p.x < q.x1 - .4 && p.z < q.z1 - .4); if (!k) p.z = 170; else p.z = Math.min(p.z, k.z1 - .4); }
}
export const randNode = () => [GX0 + Math.floor(Math.random() * (GX1 - GX0 + 1)), GZ0 + Math.floor(Math.random() * (GZ1 - GZ0 + 1))];
export function forNodes(f) { for (let i = GX0; i <= GX1; i++) for (let j = GZ0; j <= GZ1; j++) f(i, j); }
export const blocks = [], mapB = [], parks = [];

// ---------- collision grid ----------
const GS = 16, grid = new Map(), EMPTY = [];
export function addBox(b) {
  for (let gx = Math.floor((b.x0 - 1.5) / GS); gx <= Math.floor((b.x1 + 1.5) / GS); gx++)
    for (let gz = Math.floor((b.z0 - 1.5) / GS); gz <= Math.floor((b.z1 + 1.5) / GS); gz++) {
      const k = gx * 1000 + gz; (grid.get(k) || grid.set(k, []).get(k)).push(b);
    }
}
export const near = (x, z) => grid.get(Math.floor(x / GS) * 1000 + Math.floor(z / GS)) || EMPTY;
export const slabAt = (x, z) => { const i = Math.round(x / P), j = Math.round(z / P); return i >= GX0 - 3 && i <= GX1 - 4 && j >= GZ0 - 3 && j <= GZ1 - 4 && Math.abs(x - i * P) < HB && Math.abs(z - j * P) < HB; };
// driveways cut through the kerb (js/palmGrove.js, js/villas.js): { cx, cz (block), d (side: 1 east, -1 west), k0, k1 (along the kerb from the block's centre), z0, z1, x (the road's edge) }
export const ramps = [];
export const rampAt = (x, z) => { if (x < -155 || z < -160) for (const r of ramps) if (z > r.z0 && z < r.z1 && (r.x - x) * r.d >= 0 && (r.x - x) * r.d < 1.3) return r; return null; };
// the height of the block's paving: .18, or the slope of a driveway's ramp down to the road
export const slabY = (x, z) => { if (!slabAt(x, z)) return 0; const r = rampAt(x, z); return r ? .03 + .15 * (r.x - x) * r.d / 1.3 : .18; };
// swimming pools you can wade into (js/villas.js): { x0, x1, z0, z1, r (true: an ellipse) }. The bed slopes down from the edge
export const pools = [];
const poolBed = (x, z) => { for (const q of pools) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) { const a = (q.x1 - q.x0) / 2, b = (q.z1 - q.z0) / 2, e = q.r ? (1 - Math.hypot((x - q.x0 - a) / a, (z - q.z0 - b) / b)) * Math.min(a, b) : Math.min(x - q.x0, q.x1 - x, z - q.z0, q.z1 - z); if (e > 0) return .2 - Math.min(1, e / 1.1) * 1.05; } return null; };
// the stretches from u0 to u1 of a block's east or west kerb that no driveway cuts through
export const kerbRuns = (b, d, u0, u1) => ramps.reduce((runs, r) => r.cx !== b.cx || r.cz !== b.cz || r.d !== d ? runs : runs.flatMap(([p, q]) => r.k1 <= p || r.k0 >= q ? [[p, q]] : [[p, r.k0], [r.k1, q]].filter(([i, j]) => j - i > .05)), [[u0, u1]]);
export function ground(x, z, y) {
  if (z < -160 && pools.length) { const q = poolBed(x, z); if (q !== null) return q; }
  let g = slabAt(x, z) ? slabY(x, z) : z > CITY.z1 ? Math.min(0.02, sandY(z) + .04) : 0;   // the beach slopes away at the water's edge
  for (const b of near(x, z)) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y >= b.top - 0.35) g = Math.max(g, b.top);
  return g;
}
export function solid(p) {
  for (const b of near(p.x, p.z)) if (p.y < b.top + .25 && p.x > b.x0 - .25 && p.x < b.x1 + .25 && p.z > b.z0 - .25 && p.z < b.z1 + .25) return true;
  return false;
}
// line of sight between two points, ignoring thin props
export function los(ax, ay, az, bx, by, bz) {
  const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(d / 1.5), p = { x: 0, y: 0, z: 0 };
  for (let i = 1; i < n; i++) {
    const f = i / n; p.x = ax + (bx - ax) * f; p.y = ay + (by - ay) * f; p.z = az + (bz - az) * f;
    for (const b of near(p.x, p.z)) if (b.big && p.y < b.top && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1) return false;
  }
  return true;
}
// push a walking circle out of buildings and props
export function collideCircle(p, r) {
  for (const b of near(p.x, p.z)) {
    if (p.y >= b.top - .3) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
    else { const l = p.x - b.x0, rr = b.x1 - p.x, f = p.z - b.z0, bk = b.z1 - p.z, m = Math.min(l, rr, f, bk); if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === f) p.z = b.z0 - r; else p.z = b.z1 + r; }
  }
}

// ---------- road grid ----------
export const node = a => ({ x: nodeX(a[0]), z: nodeZ(a[1]) });
export const same = (a, b) => a[0] === b[0] && a[1] === b[1];
export function nbrs(a) { const r = []; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = a[0] + dx, z = a[1] + dz; if (x >= GX0 && x <= GX1 && z >= GZ0 && z <= GZ1) r.push([x, z]); } return r; }
export function lanePt(a, b, end) { const A = node(a), B = node(b); let fx = B.x - A.x, fz = B.z - A.z; const l = Math.hypot(fx, fz); fx /= l; fz /= l; const Q = end ? B : A, s = end ? -8 : 8; return { x: Q.x - fz * LO + fx * s, z: Q.z + fx * LO + fz * s }; }
export const nearestNode = (x, z) => [clamp(Math.round(x / P + 3.5), GX0, GX1), clamp(Math.round(z / P + 3.5), GZ0, GZ1)];

// ---------- sky and light ----------
export const sunDir = new T.Vector3(), moonDir = new T.Vector3(.35, .62, -.7).normalize(), lightDir = new T.Vector3();
export const skyU = { sd: { value: sunDir }, md: { value: moonDir }, top: { value: new T.Color() }, hor: { value: new T.Color() }, glow: { value: 1 }, night: { value: 0 },
  time: { value: 0 }, cover: { value: .38 }, haze: { value: new T.Color(0xd9c4a0) }, hazeK: { value: .5 }, sunc: { value: new T.Color(1, .95, .85) } };
export const sky = new T.Mesh(new T.SphereGeometry(900, 32, 16), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  // sky: zenith-to-horizon gradient, a warm smog band on the horizon, the sun's disc and glow, drifting clouds
  // lit from the sun's side (pink and orange at dusk, grey at night), stars and the moon where the sky is clear
  fragmentShader: `varying vec3 v;uniform vec3 sd,md,top,hor,haze,sunc;uniform float glow,night,time,cover,hazeK;
    float hs(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453);}
    float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
    void main(){float h=v.y;vec3 c=h>0.?mix(hor,top,pow(h,.45)):hor*.92;
      c=mix(c,haze,(1.-smoothstep(0.,.16,abs(h)))*hazeK);
      float s=max(dot(v,sd),0.);
      c+=glow*(sunc*pow(s,1200.)*6.+vec3(1.,.82,.58)*pow(s,40.)*.32+vec3(1.,.72,.45)*pow(s,6.)*.22);
      float cl=0.;
      if(h>0.){
        vec2 uv=v.xz/(h+.1)*.75+vec2(time*.0035,time*.0012);
        float d=fbm(uv),d2=fbm(uv*2.7+d*1.3+vec2(time*.002,0.));
        cl=smoothstep(1.02-cover,1.32-cover,d*.8+d2*.42)*smoothstep(.015,.14,h);
        float side=dot(normalize(v.xz+1e-4),normalize(sd.xz+1e-4))*.5+.5,lit=clamp(.35+.65*side*(.55+.45*d2)+pow(s,6.)*.6,0.,1.4);
        vec3 shade=mix(top,hor,.6)*mix(.72,.35,night),litc=mix(sunc*1.15+vec3(.08),vec3(.55,.6,.75),night*.85);
        vec3 cc=mix(shade,litc,lit*(1.-cl*.25));
        c=mix(c,cc,cl*mix(.92,.75,night));
        float st=smoothstep(.9982,1.,hs(floor(v*430.)));c+=mix(vec3(.75,.85,1.),vec3(1.,.9,.75),h2(floor(v.xz*430.)))*st*st*night*smoothstep(.04,.4,h)*.75*(1.-cl);
      }
      c+=night*vec3(.92,.94,1.)*smoothstep(.9993,.9996,dot(v,md))*(1.-cl*.8);
      gl_FragColor=vec4(c*1.25,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
scene.add(sky);
const hemi = new T.HemisphereLight(0xc9dcff, 0x9a7350, 0.62); scene.add(hemi);
export const sun = new T.DirectionalLight(0xffdcb0, 1.05);
sun.castShadow = true; sun.shadow.mapSize.setScalar(QS().shadow);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = .04; scene.add(sun, sun.target);
export const headlight = new T.SpotLight(0xfff0d0, 0, 55, 0.55, 0.5, 1); scene.add(headlight, headlight.target);
// light from the sky: our own sky shader rendered into an environment map, so reflections and ambient light
// match the time of day. Redrawn every quarter of a game hour.
const pmrem = new T.PMREMGenerator(renderer), envScene = new T.Scene();
envScene.add(new T.Mesh(sky.geometry, sky.material));
const envGround = new T.Mesh(new T.CircleGeometry(880, 24), new T.MeshBasicMaterial({ color: 0x555048 }));
envGround.rotation.x = -Math.PI / 2; envGround.position.y = -40; envScene.add(envGround);
// a ring of skyline silhouettes that only reflections see: gives car paint and glass something to mirror
const envCity = new T.MeshBasicMaterial({ color: 0x333333 });
{ const rr = rnd; for (let i = 0; i < 46; i++) {
  const a = i / 46 * Math.PI * 2 + rr() * .1, d = 300 + rr() * 200, h = 30 + rr() * rr() * 260, w = 30 + rr() * 50;
  const b = new T.Mesh(new T.BoxGeometry(w, h, w), envCity); b.position.set(Math.cos(a) * d, h / 2 - 40, Math.sin(a) * d); b.lookAt(0, h / 2 - 40, 0); envScene.add(b);
} }
let envRT = null, envHour = -99;
function updateEnv() {
  const d = Math.abs(S.hour - envHour), dh = Math.min(d, 24 - d); if (dh < .25 && envRT) return;
  envHour = S.hour; envGround.material.color.copy(hemi.groundColor).multiplyScalar(.5); envCity.color.copy(skyU.hor.value).multiplyScalar(.28 + .1 * (1 - nf)).lerp(BOUNCE.clone().multiplyScalar(.5), .5 * (1 - nf));   // sunlit city round the horizon: warm bounce
  const rt = pmrem.fromScene(envScene, 0, 1, 1000); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture;
}
// street lamps near the player cast real light at night (how many depends on the quality setting)
export const lampHeads = [];
const lampLights = [];
for (let i = 0; i < 8; i++) { const l = new T.PointLight(0xffd9ad, 0, 17, 2); l.visible = false; scene.add(l); lampLights.push(l); }
let lampT = 0;
export function lampsTick(dt, x, z) {
  const n = nf > .05 ? QS().lamps : 0;
  if ((lampT -= dt) < 0) {
    lampT = .4;
    const near8 = n ? lampHeads.map(h => [h, (h.x - x) ** 2 + (h.z - z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, n) : [];
    lampLights.forEach((l, i) => { const h = near8[i]; l.visible = !!h; if (h) l.position.set(h[0].x, 6.05, h[0].z); });
  }
  for (const l of lampLights) l.intensity = nf * 55;
}
onQuality(q => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr));
  const st = T.PCFShadowMap; if (renderer.shadowMap.type !== st) { renderer.shadowMap.type = st; renderer.shadowMap.needsUpdate = true; }
  if (sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.setScalar(q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  lampT = 0;
});
export const lampMat = std(0xfff2c8, { emissive: 0xffd890, emissiveIntensity: .1 });
export const headMat = std(0xfff6dc, { emissive: 0xfff0c0, emissiveIntensity: .12 });

// ---------- time of day ----------
// sky top, horizon, sky fill, ground fill, fill strength, sun colour, sun strength at each hour. Dusk (17.5-19) is
// tuned against Poly Haven's Evening Road pure sky (CC0): blue zenith, pale warm horizon, warm low sun, cool fill.
const KF = [[0, 0x0a1230, 0x1a2546, 0x3a4c80, 0x2c2824, .6, 0x9fb4e8, .32], [5, 0x0c1534, 0x24355a, 0x3a4c80, 0x2c2824, .6, 0x9fb4e8, .32], [6.5, 0x4a6aa8, 0xf4b27c, 0xb7c4e0, 0x7a5a40, .5, 0xffc890, .55], [9, 0x3a78c8, 0xcfe2f2, 0xcfe0ff, 0x9a7f5a, .65, 0xfff1dc, 1], [15.5, 0x3a78c8, 0xd6e6f2, 0xcfe0ff, 0x9a7f5a, .65, 0xfff1dc, 1], [17.5, 0x4a86d6, 0xf4d4b2, 0xa9c3f2, 0x7a6450, .6, 0xffcf92, 1.25], [19, 0x3a5c9e, 0xf2a676, 0x8f9fd2, 0x55484a, .5, 0xffa866, .62], [20.5, 0x0e1838, 0x2a3360, 0x3a4c80, 0x2c2824, .6, 0x9fb4e8, .32], [24, 0x0a1230, 0x1a2546, 0x3a4c80, 0x2c2824, .6, 0x9fb4e8, .32]]
  .map(k => [k[0], ...[1, 2, 3, 4].map(i => new T.Color(k[i])), k[5], new T.Color(k[6]), k[7]]);
export let nf = 0;
let facadeMats = [];
const BOUNCE = new T.Color(0xeee2d0);
// materials that image assets can replace (see assets.js)
export const mats = { ads: [] }, bldgs = [];
export function applyTime() {
  const hour = S.hour; let i = 0; while (KF[i + 1][0] <= hour) i++;
  const a = KF[i], b = KF[i + 1], f = (hour - a[0]) / (b[0] - a[0]), L = (k, dst) => dst.copy(a[k]).lerp(b[k], f);
  L(1, skyU.top.value); L(2, skyU.hor.value); L(2, scene.fog.color); L(3, hemi.color); L(4, hemi.groundColor);
  hemi.intensity = (a[5] + (b[5] - a[5]) * f) * 1.1; L(6, sun.color); sun.intensity = (a[7] + (b[7] - a[7]) * f) * Math.PI;
  const an = (hour - 5.5) / 13.5 * Math.PI; sunDir.set(Math.cos(an), Math.sin(an) * .85, .55).normalize();
  lightDir.copy(sunDir.y > .04 ? sunDir : moonDir);
  skyU.glow.value = clamp(sunDir.y * 6 + .3, 0, 1);
  skyU.sunc.value.copy(sun.color);
  nf = hour < 5.5 || hour > 20.5 ? 1 : hour < 7 ? (7 - hour) / 1.5 : hour > 18.5 ? (hour - 18.5) / 2 : 0;
  skyU.night.value = nf;
  for (const m of facadeMats) m.emissiveIntensity = nf * .5;
  for (const m of mats.glass || []) m.envMapIntensity = 2.6 - nf * 2.25;   // dark glass at night: the lit offices show, not the street in the panes
  interiorU.uNight.value = nf;
  hillsTime(nf, performance.now() / 1000);
  // daylight contrast: a harder sun and less fill in the middle of the day, so shadows read dark and crisp
  const day = clamp(sunDir.y * 3, 0, 1) * (1 - nf);
  sun.intensity *= 1 + .3 * day; hemi.intensity *= 1 - .18 * day;
  // shade in a sunlit city is lit by warm bounce off walls and pavement as much as by the blue sky: keep it near neutral
  hemi.color.lerp(BOUNCE, .45 * day); hemi.intensity *= 1 + .12 * day;
  updateEnv(); scene.environmentIntensity = .75 - nf * .3 - .1 * day;
  renderer.toneMappingExposure = .9 + nf * .2 - .05 * day;
  if (shopGlowMat) shopGlowMat.opacity = nf * .9;
  lampMat.emissiveIntensity = .1 + nf * 3; for (const m of mats.ads) m.emissiveIntensity = .05 + nf * .7; headMat.emissiveIntensity = .12 + nf * 1.3;
}

// ---------- sea ----------
let seaGeo, seaBase, foam;
const seaU = { uTime: { value: 0 } };
// the water's surface in the fragment shader: layered moving ripples that bend the normal (sun glints, broken sky
// reflections), shallow turquoise water over the sand shelf deepening to blue offshore, and lines of surf washing in
function seaShader(m) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = seaU.uTime;
    sh.vertexShader = 'varying vec3 vSeaW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vSeaW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vSeaW; uniform float uTime;
float seaH(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float seaN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(seaH(i), seaH(i + vec2(1, 0)), f.x), mix(seaH(i + vec2(0, 1)), seaH(i + vec2(1, 1)), f.x), f.y); }
// the slope of a smooth noise field
vec2 seaD(vec2 x) { vec2 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = seaH(i), b = seaH(i + vec2(1, 0)), c = seaH(i + vec2(0, 1)), d = seaH(i + vec2(1, 1)), k = a - b - c + d; return du * vec2(b - a + k * u.y, c - a + k * u.x); }
// one size of wind wave: crests a few times longer than they are apart, lying across its direction and travelling
// along it. Noise, not a sine, so no two crests match and no rows show from the air. Waves smaller than a pixel are
// left out of the slope and counted in 'lost' instead, which roughens the far water so the sun's glitter spreads.
void seaWave(vec2 p, vec2 dir, float len, float slope, float speed, float fw, inout vec2 g, inout float lost) {
  vec2 across = vec2(-dir.y, dir.x), d = seaD(vec2(dot(p, across) * .42, dot(p, dir) - uTime * speed) * 2.0 / len); float keep = 1.0 - smoothstep(.12, .6, fw / len);
  g += (across * d.x * .42 + dir * d.y) * slope * keep; lost += slope * slope * (1.0 - keep); }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float shoreD = vSeaW.z - ${(SHORE + 2).toFixed(1)};
      diffuseColor.rgb = mix(vec3(.06, .27, .27), diffuseColor.rgb, smoothstep(1.0, 45.0, shoreD));        // shallows
      float swash = seaN(vec2(vSeaW.x * .08, uTime * .15)) * 2.5;
      float surf = smoothstep(.6, .95, sin(shoreD * 1.1 - uTime * 1.3 + swash) * .5 + .5) * smoothstep(9.0, 0.0, shoreD) * smoothstep(.3, .7, seaN(vSeaW.xz * vec2(.35, .9) + vec2(0.0, uTime * .3)));
      // how deep the water is over the beach slope (sandY in JS): thin water shows the sand through it, and the
      // froth runs along the real, moving waterline
      float sandH = -0.02 - max(0.0, vSeaW.z - 169.0) * .1 - max(0.0, vSeaW.z - 176.0) * .25, wd = vSeaW.y - sandH;
      diffuseColor.rgb = mix(vec3(.5, .45, .34), diffuseColor.rgb, smoothstep(.02, .45, wd));
      // the edge itself wanders: where the water is thinner than a moving noise line it is gone and the sand shows,
      // so the waterline curls in and out along the beach instead of running ruler-straight
      float edgeN = seaN(vec2(vSeaW.x * .11, uTime * .22)) * .55 + seaN(vec2(vSeaW.x * .43 + 7.0, uTime * .37)) * .3 + seaN(vec2(vSeaW.x * 1.7, uTime * .6)) * .15;
      wd -= .22 * edgeN;
      if (wd < 0.0) discard;
      float lace = seaN(vSeaW.xz * vec2(.9, 2.2) + vec2(uTime * .3, 0.0)) * .6 + seaN(vSeaW.xz * 3.1 - uTime * .5) * .4;
      surf = max(surf, smoothstep(.16, .02, wd) * smoothstep(.2, .55, lace));   // the frothy edge itself
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .94, .93), surf * .85);
      vec2 seaG = vec2(0.0); float seaLost = 0.0;
      { vec2 p0 = vSeaW.xz, p = p0 + 9.0 * vec2(seaN(p0 * .021 + uTime * .03), seaN(p0 * .021 + vec2(5.2, 1.3) - uTime * .02)); float fw = length(fwidth(p0));
        float pa = .6 + .8 * seaN(p0 * .012 + vec2(uTime * .01, 3.7)), pb = .35 + 1.3 * seaN(p0 * .017 + vec2(8.1, -uTime * .012));   // gusts: ruffled patches and calmer ones
        seaWave(p, vec2(0.25, -0.97), 17.0, 0.085 * pa, 2.60, fw, seaG, seaLost);
        seaWave(p, vec2(-0.50, -0.87), 9.5, 0.090 * pa, 2.00, fw, seaG, seaLost);
        seaWave(p, vec2(0.62, -0.78), 5.2, 0.095 * pa, 1.50, fw, seaG, seaLost);
        seaWave(p0, vec2(-0.12, -0.99), 2.9, 0.100 * pb, 1.15, fw, seaG, seaLost);
        seaWave(p0, vec2(-0.75, -0.66), 1.6, 0.100 * pb, 0.85, fw, seaG, seaLost);
        seaWave(p0, vec2(0.45, -0.89), 0.8, 0.090 * pb, 0.60, fw, seaG, seaLost);
        float calm = (1.0 - surf) * mix(.45, 1.0, smoothstep(.03, .25, abs(normalize(cameraPosition - vSeaW).y))); seaG *= calm * 1.5; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(min(.4, sqrt(roughnessFactor * roughnessFactor + seaLost * 2.0)), .8, surf);`)
      // the reflection probe sits at the player, low down: below the horizon it holds blurry sand, kerbs and the sea
      // itself, which showed on the water as smeared blocks. Water at a grazing angle mirrors the sky: keep the
      // reflected ray above the horizon.
      .replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replace(
        'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
        'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );\n      reflectVec = normalize( vec3( reflectVec.x, abs( reflectVec.y ) * .85 + .07, reflectVec.z ) );'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n      normal = normalize(normal + (viewMatrix * vec4(-seaG.x, 0.0, -seaG.y, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'sea';
  return m;
}
// sand the waves have reached is darker and holds a dull shine; the wet edge wanders like the waterline, and the last
// high tide has left a thin broken line of weed and shell above it. Runs after mottled(), which provides vMtPos and wtN.
function wetSand(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float wetK = 0.;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec2 w = vMtPos.xz; float z = w.y + (wtN(vec2(w.x * .07, 2.)) - .5) * 3.4 + (wtN(vec2(w.x * .31, 9.)) - .5) * 1.1;
        float damp = smoothstep(${(SHORE - 8).toFixed(1)}, ${(SHORE - 3).toFixed(1)}, z), wet = smoothstep(${(SHORE - 3.2).toFixed(1)}, ${(SHORE - 1.4).toFixed(1)}, z); wetK = wet;
        diffuseColor.rgb *= mix(vec3(1.), vec3(.8, .77, .73), damp) * mix(vec3(1.), vec3(.74, .72, .72), wet);
        float tide = smoothstep(.55, .0, abs(z - ${(SHORE - 7.4).toFixed(1)})) * smoothstep(.52, .75, wtN(w * vec2(2.3, 5.)) * .6 + wtN(w * vec2(9., 14.)) * .4);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .07, .045), tide * .75);
        roughnessFactor = mix(roughnessFactor, .5, wet); }`);
  };
  const key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => key() + 'wet';
}
// lacy surf on the wet sand: irregular holes and threads of foam, fading up the beach
function foamLace() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 64);
  for (let k = 0; k < 1100; k++) { const x = Math.random() * 512, y = Math.random() * 64, r = .8 + Math.random() * 3.5, a = Math.sin(Math.PI * y / 64) ** 1.3 * (.2 + Math.random() * .5);
    g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.ellipse(x, y, r * 2.2, r, 0, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 900; k++) { g.fillStyle = 'rgba(0,0,0,.85)'; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 64, 1 + Math.random() * 4, 1 + Math.random() * 2, 0, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.set(600, 1); t.anisotropy = 8; return t;
}
export function seaTick(t) {
  const a = seaGeo.attributes.position.array;
  for (let n = 0; n < a.length; n += 3) {
    const k = Math.min(1, Math.max(0, (550 - seaBase[n + 1] - 10) / 50)), amp = .5 + .5 * k * k * (3 - 2 * k);   // half the swell near the beach
    a[n + 2] = (Math.sin(seaBase[n] * .045 + seaBase[n + 1] * .021 + t * 1.1) * .15 + Math.sin(seaBase[n] * -.019 + seaBase[n + 1] * .067 + t * .8) * .16 + Math.sin(seaBase[n] * .011 + seaBase[n + 1] * .043 - t * .55) * .09) * amp;
  }
  seaGeo.attributes.position.needsUpdate = true; seaGeo.computeVertexNormals();
  foam.position.z = SHORE + .3 + Math.sin(t * .9) * .9; foam.position.y = sandY(foam.position.z) + .012; foam.material.opacity = .22 + Math.sin(t * .9 + 1) * .1;   // lace left on the wet sand as the swash runs back
  seaU.uTime.value = t;
}

// ---------- building the city ----------
const inst = {};
const M = (k, geo, mat, x = 0, y = 0, z = 0, c) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.userData = { k, c }; return m; };
function stamp(g) { g.updateMatrixWorld(true); g.traverse(o => { if (!o.isMesh) return; const e = inst[o.userData.k] || (inst[o.userData.k] = { geo: o.geometry, mat: o.material, list: [] }); e.list.push([o.matrixWorld.clone(), o.userData.c]); }); }
function bake() { for (const k in inst) { const { geo, mat, list } = inst[k]; const im = new T.InstancedMesh(geo, mat, list.length); list.forEach(([m, c], i) => { im.setMatrixAt(i, m); if (c) im.setColorAt(i, c); }); im.castShadow = im.receiveShadow = true; scene.add(im); } }
function plane(w, d, mat, x, y, z) { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; }

// Far towers reflect the sky over downtown, not the street. The reflection probe sits at the player, so seen from a
// distance (above the low roofs) a tower's glass would mirror the ground round the player and turn near black. Past
// ~50 m the reflection is bent upward, toward the sky the real glass would see over the lower blocks (above the
// ring of stand-in city blocks round the horizon of the sky light map).
function skyGlass(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replace(
      'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
      `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
      reflectVec = normalize( vec3( reflectVec.x, mix( reflectVec.y, abs( reflectVec.y ) * .6 + .3, smoothstep( 50., 220., length( vViewPosition ) ) ), reflectVec.z ) );`))
      // from afar a curtain wall's panes, frames and spandrels blur together into a soft sheen: less mirror, more
      // of the sunlit tint (up close the glass stays sharp and mirror-like)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      { float farG = smoothstep( 40., 160., length( vViewPosition ) ); metalnessFactor *= 1. - .75 * farG; roughnessFactor = mix( roughnessFactor, .42, farG ); }`);
  };
}
function facade(glass) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 256; return c; };
  // c: colour, e: night window glow, r: surface finish (green = roughness, blue = metalness; glass is smooth and mirror-like)
  const c = mk(), e = mk(), r = mk(), g = c.getContext('2d'), q = e.getContext('2d'), h = r.getContext('2d');
  q.fillStyle = '#000'; q.fillRect(0, 0, 256, 256);
  h.fillStyle = glass ? 'rgb(0,30,190)' : 'rgb(0,235,0)'; h.fillRect(0, 0, 256, 256);
  for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
    const X = cx * 64, Y = cy * 64;
    if (glass) {
      g.fillStyle = '#a9c3d6'; g.fillRect(X, Y, 64, 64);
      const gr = g.createLinearGradient(X, Y, X + 64, Y + 64); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(40,60,90,.35)');
      g.fillStyle = gr; g.fillRect(X, Y, 64, 64); g.fillStyle = '#e9eef2'; g.fillRect(X, Y, 64, 4); g.fillRect(X, Y, 2, 64); g.fillRect(X + 32, Y, 2, 64);
      h.fillStyle = 'rgb(0,150,40)'; h.fillRect(X, Y, 64, 4); h.fillRect(X, Y, 2, 64); h.fillRect(X + 32, Y, 2, 64);
      for (const wx of [2, 34]) if (rnd() < .45) { q.fillStyle = pick(['#ffd88a', '#ffe9b8', '#cfe6ff']); q.fillRect(X + wx, Y + 4, 30, 60); }
    } else {
      g.fillStyle = '#fff'; g.fillRect(X, Y, 64, 64);
      for (const wx of [7, 37]) {
        g.fillStyle = '#d8d2c8'; g.fillRect(X + wx - 2, Y + 12, 24, 40);
        const gr = g.createLinearGradient(0, Y + 14, 0, Y + 50); gr.addColorStop(0, '#88a7bf'); gr.addColorStop(1, '#3d5468');
        g.fillStyle = gr; g.fillRect(X + wx, Y + 14, 20, 36); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(X + wx, Y + 14, 20, 3);
        h.fillStyle = 'rgb(0,35,150)'; h.fillRect(X + wx, Y + 14, 20, 36);
        if (rnd() < .4) { q.fillStyle = pick(['#ffc870', '#ffdca0', '#ffe9c8']); q.fillRect(X + wx, Y + 14, 20, 36); }
      }
    }
  }
  const Tx = (cv, col = true) => { const t = new T.CanvasTexture(cv); if (col) srgb(t); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  return [Tx(c), Tx(e), Tx(r, false)];
}

export let mapBase;
// Street elevation for the bank on the west side of the downtown block.
function bankFront() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  function panel(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  panel(0, 0, 1024, 256, '#dfd1ae');
  panel(0, 8, 1024, 68, '#124a4a');
  panel(0, 76, 1024, 5, '#d6ad60');
  ctx.textAlign = 'center';
  ctx.font = 'bold 48px Georgia';
  ctx.fillStyle = '#fff0cd';
  ctx.fillText('FIRST COASTAL BANK', 512, 59);
  for (const x of [28, 208, 650, 830]) {
    panel(x, 104, 166, 119, '#294f58');
    panel(x + 5, 110, 156, 26, '#57818a');
    panel(x + 80, 104, 6, 119, '#b29a70');
  }
  panel(410, 94, 204, 162, '#21454a');
  panel(508, 94, 8, 162, '#b29a70');
  for (const x of [486, 532]) panel(x, 179, 6, 27, '#e9c885');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const face = new T.Mesh(new T.PlaneGeometry(18, 4.5), std(0xffffff, {
    map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: .32
  }));
  face.rotation.y = -Math.PI / 2;
  face.position.set(-12.015, 2.43, 0);
  scene.add(face);
  const canopy = new T.Mesh(new T.BoxGeometry(1.3, .22, 5), std(0xb09562));
  canopy.position.set(-12.6, 3.15, 0);
  canopy.castShadow = true;
  scene.add(canopy);
}

// ---------- building detail: shopfronts, ledges, cornices and rooftop units (awnings and water tanks: districts.js) ----------
// Runs after the seeded layout, with its own random stream (fr), so the city plan does not change.
const SHOPS = [['SUNREACH PHARMACY', '#1f7a5c', '#ffffff'], ['TONY’S PIZZA', '#b5281f', '#ffe7b0'], ['CORAL LAUNDRY', '#2b6cb0', '#ffffff'],
  ['BAYSIDE DELI', '#3d3a36', '#f2c14e'], ['FIX-IT PHONES', '#202938', '#7fd3ff'], ['HARBOR LIQUOR', '#5b2a6e', '#ffd36e'],
  ['MAREA CAFÉ', '#6b4a33', '#fff1dc'], ['PALM NAILS', '#d0507a', '#ffffff'], ['24 HR MART', '#c4561c', '#ffffff'], ['OCEAN DRY CLEAN', '#1e5f74', '#e9f6ff']];
let shopMats = null;
function shopMaterials() {
  if (shopMats) return shopMats;
  shopMats = SHOPS.map(([name, bg, fg]) => {
    const W = 512, H = 192, c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = W; c.height = e.height = H;
    const g = c.getContext('2d'), q = e.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, W, H);
    g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, W, H);                                        // stone surround
    g.fillStyle = bg; g.fillRect(8, 6, W - 16, 44);                                       // sign band
    g.fillStyle = fg; g.font = 'bold 30px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, 29);
    q.fillStyle = fg; q.font = g.font; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(name, W / 2, 29);
    for (const [x0, x1, door] of [[12, 196, false], [206, 306, true], [316, 500, false]]) {   // two display windows and a door
      const gr = g.createLinearGradient(0, 58, 0, H); gr.addColorStop(0, '#42596b'); gr.addColorStop(1, '#1d2a35');
      g.fillStyle = '#2a2a2c'; g.fillRect(x0 - 3, 56, x1 - x0 + 6, H - 56);
      g.fillStyle = gr; g.fillRect(x0, 60, x1 - x0, H - (door ? 60 : 78));
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x0, 60); g.lineTo(x0 + 40, 60); g.lineTo(x0 + 8, H - 20); g.lineTo(x0, H - 20); g.fill();
      if (!door) { g.fillStyle = '#8e8a82'; g.fillRect(x0 - 3, H - 18, x1 - x0 + 6, 18); for (let k = 0; k < 4; k++) { g.fillStyle = `hsl(${(k * 70 + x0) % 360},35%,55%)`; g.fillRect(x0 + 14 + k * 42, H - 52, 26, 34); } }
      else { g.fillStyle = '#c9c4ba'; g.fillRect(x0 + (x1 - x0) / 2 - 2, 60, 4, H - 60); g.fillStyle = '#d8b25a'; g.fillRect(x0 + (x1 - x0) / 2 - 14, 118, 6, 22); g.fillRect(x0 + (x1 - x0) / 2 + 8, 118, 6, 22); }
      q.fillStyle = '#ffd9a0'; q.globalAlpha = .55; q.fillRect(x0, 60, x1 - x0, H - (door ? 60 : 78)); q.globalAlpha = 1;
    }
    const t = srgb(new T.CanvasTexture(c)), te = srgb(new T.CanvasTexture(e)); t.wrapS = te.wrapS = T.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const m = std(0xffffff, { map: t, emissiveMap: te, emissive: 0xffffff, emissiveIntensity: 0, roughness: .55 });
    mats.ads.push(m);                                                                         // glows at night with the billboards
    return m;
  });
  return shopMats;
}
function stripes(a, b) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 8; const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 16, 0, 16, 8); }
  const t = srgb(new T.CanvasTexture(c)); t.wrapS = T.RepeatWrapping; return std(0xffffff, { map: t, roughness: .8, side: T.DoubleSide });
}
// Downtown (the blocks around the bank and Sunreach Tower): sash window frames (Poly Haven, CC0; assets/props/README.md)
// over the painted windows of the first three floors above the shops, on street-facing masonry walls. They follow
// the facade texture's bays exactly (4 x 4 bays per tile, two windows a bay), so the glass and its night lights
// show through. One instanced mesh, no randomness, no collision: buildings keep their size, place and boxes.
export const frameStats = { n: 0, tris: 0 };
function windowFrames() {
  const F = props.window_frame; if (!F) return;
  const list = [], o = new T.Object3D();
  for (const b of bldgs) {
    const cx = Math.round(b.x / P) * P, cz = Math.round(b.z / P) * P, base = b.base ?? .18;
    if (b.glass || base > .2 || b.h <= 8 || Math.abs(cx) > P || cz < -2 * P || cz > P || (cx === 0 && cz === 0)) continue;
    const rows = Math.max(1, Math.round(b.h / 4)), bh = b.h / rows;
    for (const [nx, nz, off, len] of [[1, 0, b.w / 2, b.d], [-1, 0, b.w / 2, b.d], [0, 1, b.d / 2, b.w], [0, -1, b.d / 2, b.w]]) {
      const px = b.x + nx * off, pz = b.z + nz * off, edge = nx ? cx + nx * HB : cz + nz * HB;
      if (Math.abs((nx ? px : pz) - edge) > 4.5) continue;                                  // street-facing walls only
      const cols = Math.max(1, Math.round(len / 4)), bw = len / cols, rx = nz, rz = -nx;  // (rx, rz): left to right seen from the street
      for (let r = 1; r <= Math.min(3, rows - 1); r++) for (let c = 0; c < cols; c++) for (const f of [17 / 64, 47 / 64]) {
        const u = (c + f) * bw - len / 2;
        o.position.set(px + nx * .02 + rx * u, base + (r + .5) * bh, pz + nz * .02 + rz * u); o.rotation.set(0, Math.atan2(nx, nz), 0);
        o.scale.set(bw / 4, bh / 4, 1); o.updateMatrix(); list.push(o.matrix.clone());
      }
    }
  }
  if (!list.length) return;
  const im = new T.InstancedMesh(F.geo, F.mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = false; im.receiveShadow = true; scene.add(im);
  frameStats.n = list.length; frameStats.tris = list.length * F.geo.index.count / 3;
}
// At night the lit shop windows throw a warm pool of light across the pavement: one additive quad per shopfront,
// all in one instanced mesh, faded in with the night (applyTime).
const glowSpots = []; let shopGlowMat = null;
// every generic shopfront: its name, the wall's middle and outward normal, its width and how many tiles (a door each)
export const shopfronts = [];
function shopGlow() {
  if (!glowSpots.length) return;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 0, 4, 128, 0, 128); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(.55, 'rgba(255,190,120,.35)'); gr.addColorStop(1, 'rgba(255,170,100,0)');
  g.save(); g.scale(1, .5); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); g.restore();
  shopGlowMat = new T.MeshBasicMaterial({ map: srgb(new T.CanvasTexture(c)), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const geo = new T.PlaneGeometry(1, 3.4).rotateX(-Math.PI / 2).translate(0, 0, 0), im = new T.InstancedMesh(geo, shopGlowMat, glowSpots.length), o = new T.Object3D();
  glowSpots.forEach(([x, z, ry, len], i) => { o.position.set(x, .195, z); o.rotation.set(0, ry, 0); o.scale.set(Math.max(2, len), 1, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.renderOrder = 2; scene.add(im);
}
function detailBuildings(roofMat, fr) {
  const shops = shopMaterials(), awnMats = [['#1f6e4a', '#f4efe2'], ['#a3262a', '#f6efe4'], ['#1d4e7a', '#f2f0ea'], ['#2b2b2b', '#e9e2cf'], ['#c96b1c', '#fff4e0']].map(([a, b]) => stripes(a, b));
  const ledgeMat = std(0xd8d0c2, { roughness: .8 }), corniceMat = std(0xcfc6b6, { roughness: .75 });
  const unitMat = std(0xb9bcbf, { metalness: .5, roughness: .45 }), grillMat = std(0x3a3d40, { roughness: .6 }), tankMat = std(0x8a6a4e, { roughness: .85 }), legMat = std(0x4a4c50, { metalness: .4 });
  const unitGeo = new T.BoxGeometry(1.4, .9, 1), grillGeo = new T.CylinderGeometry(.34, .34, .04, 16), ventGeo = new T.CylinderGeometry(.18, .22, .7, 10), tankGeo = new T.CylinderGeometry(1.2, 1.2, 2.4, 18), legGeo = new T.BoxGeometry(.12, 1.6, .12), capGeo = new T.ConeGeometry(1.3, .6, 18);
  const roof = { unit: [], grill: [], vent: [], tank: [], cap: [], leg: [] }, o = new T.Object3D();
  const add = (k, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); roof[k].push(o.matrix.clone()); };
  for (const b of bldgs) {
    const cx = Math.round(b.x / P) * P, cz = Math.round(b.z / P) * P, h = b.top - .18, low = b.base === undefined || b.base <= .2;
    if (cx === 0 && cz === 0) continue;                                                   // the bank keeps its own front
    // street-facing walls: a wall whose plane lies within 4.5 m of the block edge
    const faces = [[1, 0, b.w / 2, b.d], [-1, 0, b.w / 2, b.d], [0, 1, b.d / 2, b.w], [0, -1, b.d / 2, b.w]];
    for (const [nx, nz, off, len] of faces) {
      const px = b.x + nx * off, pz = b.z + nz * off, edge = nx ? cx + nx * HB : cz + nz * HB, dist = Math.abs((nx ? px : pz) - edge);
      if (dist > 4.5 || !low) continue;
      const ry = Math.atan2(nx, nz);
      if (!b.glass && h > 4.5) {
        const m = pick(shops), sf = new T.Mesh(new T.PlaneGeometry(len - .3, 3.6), m); m.map.repeat.x = m.emissiveMap.repeat.x = 1;
        const uv = sf.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * Math.max(1, Math.round((len - .3) / 8)));
        sf.position.set(px + nx * .03, .18 + 1.8, pz + nz * .03); sf.rotation.y = ry; sf.receiveShadow = true; scene.add(sf);
        glowSpots.push([px + nx * 1.7, pz + nz * 1.7, ry, len - .6]);
        shopfronts.push({ name: SHOPS[shops.indexOf(m)][0], x: px, z: pz, nx, nz, len: len - .3, tiles: Math.max(1, Math.round((len - .3) / 8)) });
        const ledge = new T.Mesh(new T.BoxGeometry(len + .1, .22, .3), ledgeMat); ledge.position.set(px + nx * .12, .18 + 3.75, pz + nz * .12); ledge.rotation.y = ry; ledge.castShadow = ledge.receiveShadow = true; scene.add(ledge);
      }
    }
    // cornice along the roofline of masonry buildings
    if (!b.glass && h > 6) {
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const len = nx ? b.d + .5 : b.w + .5, c = new T.Mesh(new T.BoxGeometry(len, .45, .35), corniceMat);
        c.position.set(b.x + nx * (b.w / 2 + .1), b.top - .2, b.z + nz * (b.d / 2 + .1)); c.rotation.y = Math.atan2(nx, nz); c.castShadow = true; scene.add(c);
      }
    }
    // rooftop equipment
    const n = Math.floor(b.w * b.d / 60);
    for (let k = 0; k < Math.min(6, n); k++) {
      const x = b.x + (fr() - .5) * (b.w - 3), z = b.z + (fr() - .5) * (b.d - 3), r = Math.floor(fr() * 4) * Math.PI / 2;
      if (fr() < .6) { add('unit', x, b.top + .45, z, r); add('grill', x, b.top + .92, z, r); } else add('vent', x, b.top + .35, z, r);
    }
  }
  windowFrames();
  const spec = { unit: [unitGeo, unitMat], grill: [grillGeo, grillMat], vent: [ventGeo, legMat], tank: [tankGeo, tankMat], cap: [capGeo, tankMat], leg: [legGeo, legMat] };
  for (const k in roof) { if (!roof[k].length) continue; const im = new T.InstancedMesh(spec[k][0], spec[k][1], roof[k].length); roof[k].forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; scene.add(im); }
}

export function buildWorld() {
  // the dry land round the city, with a hole where the city stands: a second huge sheet 3 cm under the asphalt won the
  // depth test in places, and Palm Grove's roads came out as grass
  { const X = [-1200, CITY.x0 + .5, CITY.x1 - .5, 1200], Z = [116 - 1260, CITY.z0 + .5, 116], pos = [], uv = [], idx = [];
    for (const z of Z) for (const x of X) { pos.push(x, 0, z); uv.push((x + 1200) / 2400, (116 - z) / 1260); }
    for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]]) { const a = j * 4 + i; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const m = new T.Mesh(g, mats.grass = std(0xbba76f)); m.position.y = -.03; m.receiveShadow = true; scene.add(m); }
  { const g = new T.PlaneGeometry(2400, 74, 1, 74).rotateX(-Math.PI / 2).translate(0, 0, 153), pa = g.attributes.position;   // the promenade (z 116) down under the water (z 190)
    for (let i = 0; i < pa.count; i++) pa.setY(i, sandY(pa.getZ(i)));
    g.computeVertexNormals(); const m = new T.Mesh(g, mats.sand = std(0xd9c08e, { roughness: .95 })); m.receiveShadow = true; scene.add(m); }
  mottled(mats.grass, 38, .28, [.78, .86, .62]); mottled(mats.sand, 26, .22, [.9, .84, .74]); wetSand(mats.sand);   // broad patches: no flat sheet of one colour from the air
  plane(CITY.x1 - CITY.x0, CITY.z1 - CITY.z0, mats.road = std(0x3b3d42, { roughness: .8, envMapIntensity: .45 }), (CITY.x0 + CITY.x1) / 2, 0, (CITY.z0 + CITY.z1) / 2);
  // the boardwalk: weathered timber planks laid across the walk (texture: 4 m of boardwalk, 26 planks)
  { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'), pw = 1024 / 26;
    for (let i = 0; i < 26; i++) { const v = .8 + Math.random() * .3, gr = Math.random() * .35;
      g.fillStyle = `rgb(${(172 - gr * 30) * v | 0},${(150 - gr * 8) * v | 0},${(122 + gr * 14) * v | 0})`; g.fillRect(i * pw, 0, pw, 256);   // sun-bleached: grey-brown, greyer on some boards
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${Math.random() < .5 ? '60,40,25' : '210,190,160'},${.05 + Math.random() * .08})`; g.fillRect(i * pw + 2, Math.random() * 256, pw - 4, 1 + Math.random() * 30); }
      g.fillStyle = 'rgba(25,18,12,.85)'; g.fillRect(i * pw, 0, 3, 256);                                // the gap between planks
      g.fillStyle = 'rgba(40,40,40,.7)'; for (const y of [28, 228]) { g.fillRect(i * pw + pw * .3, y, 3, 3); g.fillRect(i * pw + pw * .65, y, 3, 3); }   // nail heads over the joists
      if (Math.random() < .2) { g.fillStyle = 'rgba(30,22,14,.25)'; g.fillRect(i * pw, Math.random() * 200, pw, 40 + Math.random() * 60); }   // a darker, newer board end
    }
    const t = srgb(new T.CanvasTexture(c)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set((CITY.x1 - CITY.x0) / 4, 6 / 1.5); t.anisotropy = 8;
    plane(CITY.x1 - CITY.x0, 6, mottled(std(0xffffff, { map: t, roughness: .88 }), 14, .12, [.85, .85, .85]), (CITY.x0 + CITY.x1) / 2, 0.02, 119); }
  seaGeo = new T.PlaneGeometry(2400, 1100, 90, 48);
  { const pa = seaGeo.attributes.position; for (let i = 0; i < pa.count; i++) { const u = (550 - pa.getY(i)) / 1100; pa.setY(i, 550 - 1100 * u * u); } }   // rows close together near the shore
  const sea = new T.Mesh(seaGeo, seaShader(new T.MeshStandardMaterial({ color: 0x124f68, roughness: .2, metalness: 0, envMapIntensity: .55 })));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.25, SEA0 + 550); sea.receiveShadow = true; scene.add(sea);
  seaBase = seaGeo.attributes.position.array.slice();
  foam = plane(2400, 2.2, new T.MeshStandardMaterial({ color: 0xf2f4f2, roughness: .9, alphaMap: foamLace(), transparent: true, opacity: .4, depthWrite: false }), 0, -0.01, SHORE); foam.rotation.x = -Math.PI / 2 + Math.atan(.1);   // lit like the sand, so it never glows

  const dash = [];
  const nearX = x => { for (let i = GX0; i <= GX1; i++) if (Math.abs(x - nodeX(i)) < 10.5) return true; return false; }, nearZ = z => { for (let j = GZ0; j <= GZ1; j++) if (Math.abs(z - nodeZ(j)) < 10.5) return true; return false; };
  for (let k = GX0; k <= GX1; k++) { const x = nodeX(k); for (let z = CITY.z0 + 3; z < CITY.z1 - 3; z += 5) if (!nearZ(z)) dash.push([x, z, 0]); }
  for (let k = GZ0; k <= GZ1; k++) { const z = nodeZ(k); for (let x = CITY.x0 + 3; x < CITY.x1 - 3; x += 5) if (!nearX(x)) dash.push([x, z, 1]); }
  { const im = new T.InstancedMesh(new T.BoxGeometry(0.22, 0.02, 2.6), std(0xf2c230), dash.length), o = new T.Object3D(); dash.forEach(([x, z, r], i) => { o.position.set(x, 0.01, z); o.rotation.y = r ? Math.PI / 2 : 0; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.receiveShadow = true; scene.add(im); }

  const [texW, emW, rmW] = facade(0), [texG, emG, rmG, nmG] = curtainWall(renderer);   // towers: js/curtainWall.js
  const fin = rm => ({ roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1 });
  const wallMats = [0xf1e3c8, 0xe9b48f, 0xf2c6c2, 0xcfe3d4, 0xfaf6ee, 0xd9d4cc, 0xe8d08f].map(c => std(c, { map: texW, emissiveMap: emW, emissive: 0xffffff, emissiveIntensity: 0, ...fin(rmW) }));
  // tinted coated glass: blue-grey, sea green, bronze and silver
  const glassMats = [0x9db4c6, 0x92b4ac, 0xc2aa84, 0xaab2bc].map(c => std(c, { map: texG, emissiveMap: emG, emissive: 0xffffff, emissiveIntensity: 0, normalMap: nmG, normalScale: new T.Vector2(.8, .8), envMapIntensity: 2.6, ...fin(rmG) }));
  facadeMats = wallMats.concat(glassMats); mats.wall = wallMats; mats.glass = glassMats;
  for (const m of wallMats) { addInteriors(m); weathered(m); } for (const m of glassMats) { addInteriors(m, true); skyGlass(m); }   // rooms behind the windows
  const roofMat = mottled(std(0x8c8780), 4.5, .14, [.8, .78, .74]), walkMat = mats.walk = std(0xbdb6aa), grassMat = mats.park = std(0x7fa055);
  function building(x, z, w, d, h, glass, base = 0.18) {
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, su = [d, d, 0, 0, w, w];
    for (let f = 0; f < 6; f++) { const sx = Math.max(1, Math.round(su[f] / 4)) / 4, sy = Math.max(1, Math.round(h / 4)) / 4; for (let v = 0; v < 4; v++) { const k = f * 4 + v; uv.setXY(k, uv.getX(k) * sx, uv.getY(k) * sy); } }
    const wm = pick(glass ? glassMats : wallMats), m = new T.Mesh(g, [wm, wm, roofMat, roofMat, wm, wm]);
    m.position.set(x, base + h / 2, z); m.castShadow = m.receiveShadow = true; scene.add(m);
    addBox({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: base + h, big: true }); mapB.push([x, z, w, d, glass ? '#8a98a8' : '#9d968c']);
    if (h > 10 && rnd() < .6) { const a = new T.Mesh(new T.BoxGeometry(R(2, 4), 1.4, R(2, 4)), roofMat); a.position.set(x + R(-w / 4, w / 4), base + h + .7, z + R(-d / 4, d / 4)); a.castShadow = true; scene.add(a); }
    bldgs.push({ x, z, w, d, h, top: base + h, glass, base });
    return base + h;
  }
  // detailed props from streetProps.js; they draw the same random numbers as the built-in shapes, so the city
  // layout (which follows one seeded sequence) stays exactly the same
  const part = (g, kind, x = 0, y = 0, z = 0) => { for (const k of PROP[kind]) g.add(M('sp_' + k, props[k].geo, props[k].mat, x, y, z)); };
  // js/palms.js: tall fan palms along the beach road, a mix of both species elsewhere. The species comes from the
  // spot itself; the random numbers drawn here are the ones the earlier palms drew, so the city plan is unchanged
  const planted = [];   // every trunk and the radius of bare earth round it, for the parks
  function palm(x, z, base = 0.18) {
    planted.push([x, z, .85]);
    const h = R(7, 11), lx = R(-.04, .04), ry = R(0, 6.3), lz = R(-.04, .04); for (let i = 0; i < 16; i++) rnd();
    const f = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1, road = z > 117 && z < 125, kind = PALMS[road ? (f < .5 ? 0 : 1) : f < .3 ? 0 : f < .52 ? 1 : f < .78 ? 2 : 3];
    const k = h / 9 * kind.tall, g = new T.Group(), v = .86 + (f * 7 % 1) * .26; g.position.set(x, base, z); g.rotation.set(lx, ry, lz); g.scale.setScalar(k);
    g.add(M('pt_' + kind.id, kind.trunk, kind.mats[0], 0, 0, 0, new T.Color(v, v, v)), M('pl_' + kind.id, kind.leaves, kind.mats[1], 0, 0, 0, new T.Color(v * (1 + (f * 13 % 1) * .12), v, v * .95)));
    stamp(g); addBox({ x0: x - .3, x1: x + .3, z0: z - .3, z1: z + .3, top: base + 9 * k });
  }
  function tree(x, z, base = 0.18) {
    planted.push([x, z, 1.7]);
    // js/trees.js; the kind comes from the spot, so whole stretches of a street can share one and the plan's numbers stay put
    const sc = R(1.8, 2.6) / 2.2, ry = R(0, 3), f = Math.abs(Math.sin(x * 7.13 + z * 31.7) * 43758.5453) % 1, stretch = Math.abs(Math.sin(Math.round(x / 88) * 5.1 + Math.round(z / 44) * 9.7)) % 1;
    const kind = stretch > .95 || f < .05 ? TREES.jacaranda : f < .55 ? TREES.ficusA : TREES.ficusB, v = .84 + (f * 7 % 1) * .3, g = new T.Group();
    g.position.set(x, base, z); g.rotation.y = ry * 2; g.scale.setScalar(sc);
    g.add(M('tt_' + kind.id, kind.trunk, kind.mats[0]), M('tl_' + kind.id, kind.leaves, kind.mats[1], 0, 0, 0, new T.Color(v * (.94 + (f * 13 % 1) * .14), v, v * .97)));
    stamp(g); addBox({ x0: x - .35, x1: x + .35, z0: z - .35, z1: z + .35, top: base + 6 * sc });
  }
  const poleGeo = new T.CylinderGeometry(0.07, 0.1, 6.5, 6), armGeo = new T.BoxGeometry(0.08, 0.08, 1.8), lampGeo = new T.BoxGeometry(0.3, 0.12, 0.6), poleMat = std(0x55585e);
  function lamp(x, z, ry) {
    if (hasProps()) {
      lampHeads.push({ x: x + Math.sin(ry) * 2.45, z: z + Math.cos(ry) * 2.45 }); const g = new T.Group(); g.position.set(x, 0.18, z); g.rotation.y = ry;
      g.add(M('sp_lamp_pole', props.lamp_pole.geo, props.lamp_pole.mat), M('sp_lamp_lens', props.lamp_lens.geo, lampMat)); stamp(g);
      addBox({ x0: x - .15, x1: x + .15, z0: z - .15, z1: z + .15, top: 8.3 }); return;
    }
    lampHeads.push({ x: x + Math.sin(ry) * 1.6, z: z + Math.cos(ry) * 1.6 }); const g = new T.Group(); g.position.set(x, 0.18, z); g.rotation.y = ry; g.add(M('pole', poleGeo, poleMat, 0, 3.25, 0), M('arm', armGeo, poleMat, 0, 6.4, 0.85), M('lampb', lampGeo, lampMat, 0, 6.32, 1.6)); stamp(g); addBox({ x0: x - .15, x1: x + .15, z0: z - .15, z1: z + .15, top: 6.6 }); }

  // a detailed street prop (streetProps.js) at a spot districts.js has chosen; null when the glTF did not load
  const detail = hasProps() ? (kind, x, z, ry) => { const g = new T.Group(); g.position.set(x, 0.18, z); g.rotation.y = ry; part(g, kind); stamp(g); } : null;
  // own random stream for the building detail pass, so the seeded city plan is untouched
  const fr = (seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(9071);
  const D = makeDistricts({ M, stamp, addBox, mapB, ramps, pools, palm, tree, building, scene, lampMat, piers, detail, roadSouth: CITY.z1 });
  for (const i of IS) for (const j of JS) {
    const cx = i * P, cz = j * P, d = Math.hypot(i, (j + .5) * 1.1), beach = j === 2;
    if (i === 0 && j === -1) { blocks.push({ cx, cz, x0: cx - HB, x1: cx + HB, z0: cz - HB, z1: cz + HB }); const slab = new T.Mesh(new T.BoxGeometry(HB * 2, 0.18, HB * 2), walkMat); slab.position.set(cx, 0.09, cz); slab.receiveShadow = true; scene.add(slab); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamp(cx + sx * (HB - 0.8), cz + sz * (HB - 0.8), sz > 0 ? 0 : Math.PI); D.tower(cx, cz); D.furniture(cx, cz, 'core'); continue; }
    const isPark = (i === -2 && j === 0) || (i === 2 && j === -2) || (!beach && d > 2 && rnd() < .08 && !(i === -3 && j === -1));
    blocks.push({ cx, cz, x0: cx - HB, x1: cx + HB, z0: cz - HB, z1: cz + HB });
    const slab = new T.Mesh(new T.BoxGeometry(HB * 2, 0.18, HB * 2), walkMat); slab.position.set(cx, 0.09, cz); slab.receiveShadow = true; scene.add(slab);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamp(cx + sx * (HB - 0.8), cz + sz * (HB - 0.8), sz > 0 ? 0 : Math.PI);
    if (i === 0 && j === 0) {
      building(cx, cz, 24, 22, 32, true);
      bankFront();
      continue;
    }
    if (isPark) {
      const gr = new T.Mesh(new T.BoxGeometry(HB * 2 - 6, 0.06, HB * 2 - 6), grassMat); gr.position.set(cx, 0.2, cz); gr.receiveShadow = true; scene.add(gr); parks.push([cx, cz]);
      for (let n = 0; n < 9; n++) (rnd() < .5 ? tree : palm)(cx + R(-11, 11), cz + R(-11, 11), 0.23); continue;
    }
    const tall = d < 1.7, glassy = tall || d < 2.4 && rnd() < .4, hgt = () => beach ? R(5, 13) : tall ? R(40, 105) : d < 2.6 ? R(14, 40) : R(8, 24);
    if (tall && rnd() < .55 || !beach && rnd() < .2) { const h = hgt(), w = R(20, 26), dd = R(20, 26), top = building(cx, cz, w, dd, h, glassy); if (tall && rnd() < .7) building(cx, cz, w * .62, dd * .62, R(12, 35), glassy, top); }
    else for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { if (rnd() < .12) { palm(cx + lx * 7, cz + lz * 7); continue; } building(cx + lx * 7 + R(-.5, .5), cz + lz * 7 + R(-.5, .5), R(9, 12), R(9, 12), hgt(), glassy && rnd() < .6); }
    if (beach || rnd() < .35) for (const sx of [-1, 1]) palm(cx + sx * R(4, 12), cz + HB - 0.5);
    D.furniture(cx, cz, 'core');
  }
  // the outer districts: Palm Grove (west), Palmera Heights (north), Ironworks and Port Sunreach (east)
  const kindOf = (i, j) => i >= 4 ? (j >= -1 ? 'port' : 'works') : j === -4 ? 'villas' : 'houses';
  for (let i = GX0 - 3; i <= GX1 - 4; i++) for (let j = GZ0 - 3; j <= GZ1 - 4; j++) {
    if (IS.includes(i) && JS.includes(j)) continue;
    const cx = i * P, cz = j * P, kind = kindOf(i, j);
    blocks.push({ cx, cz, x0: cx - HB, x1: cx + HB, z0: cz - HB, z1: cz + HB, kind });
    if (kind !== 'houses' && kind !== 'villas') { const slab = new T.Mesh(new T.BoxGeometry(HB * 2, 0.18, HB * 2), kind === 'port' || kind === 'works' ? D.yardMat : walkMat); slab.position.set(cx, 0.09, cz); slab.receiveShadow = true; scene.add(slab); }   // Palm Grove and Palmera Heights lay their own pavement, with driveways through it
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamp(cx + sx * (HB - 0.8), cz + sz * (HB - 0.8), sz > 0 ? 0 : Math.PI);
    D[kind](cx, cz); D.furniture(cx, cz, kind);
  }
  forNodes((i, j) => D.crossing(nodeX(i), nodeZ(j)));
  for (const b of bldgs.slice()) D.dressBuilding(b);
  D.docks(170, CITY.x1); D.ferris(60, 152);
  smokeStacks.push(...D.smokeStacks);
  for (let x = CITY.x0 + 8; x <= 160; x += R(9, 14)) palm(x, 122 + R(0, 2), 0.02);
  for (let n = 0; n < 16; n++) palm(R(-320, 165), R(130, 165), 0);
  buildHills();
  bake(); parksTick = buildParks(scene, parks, planted); groveTick = finishGrove(scene, renderer, mats);

  // rooftop billboards for made-up brands; image assets can replace the placeholder art
  const ADS = [['BIG WAVE', 'BURGERS', '#e8452c', '#ffd23f'], ['SOLARA', 'SPF 50 SUNSCREEN', '#ff8a3d', '#fff4e6'], ['KESTREL', 'MOTORS', '#1d2b53', '#9fd3e0'], ['CORAL STRAND', 'REALTY', '#2e7d5b', '#f0e6c8']];
  ADS.forEach(([a, b, bg, fg]) => {
    const c = document.createElement('canvas'); c.width = 768; c.height = 384; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 768, 384); gr.addColorStop(0, bg); gr.addColorStop(1, '#1c1222'); g.fillStyle = gr; g.fillRect(0, 0, 768, 384);
    g.fillStyle = fg; g.textAlign = 'center'; g.font = '900 120px Impact, Anton, sans-serif'; g.fillText(a, 384, 190); g.font = '700 44px Archivo, sans-serif'; g.fillText(b, 384, 270);
    const t = srgb(new T.CanvasTexture(c)); mats.ads.push(std(0xffffff, { map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0 }));
  });
  // the back of a rooftop billboard: a galvanised steel frame with cross-bracing and rust runs, not a dark slab
  const backTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#6f7276'; g.fillRect(0, 0, 512, 256);
    for (let k = 0; k < 600; k++) { const v = 95 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},.25)`; g.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 18, 1 + Math.random() * 3); }
    g.strokeStyle = '#3e4246'; g.lineWidth = 9;
    for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    for (const y of [6, 128, 250]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    g.lineWidth = 5; g.strokeStyle = '#4a4e52';
    for (let x = 0; x < 512; x += 64) for (const [y0, y1] of [[6, 128], [128, 250]]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + 64, y1); g.moveTo(x + 64, y0); g.lineTo(x, y1); g.stroke(); }
    for (let k = 0; k < 40; k++) { const x = Math.random() * 512, y = Math.random() * 200, gr = g.createLinearGradient(0, y, 0, y + 60); gr.addColorStop(0, 'rgba(120,62,30,.45)'); gr.addColorStop(1, 'rgba(120,62,30,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + Math.random() * 3, 60); }
    const t = srgb(new T.CanvasTexture(c)); t.anisotropy = 8; return t; })();
  const postMat = std(0x55585e), backMat = std(0xffffff, { map: backTex, roughness: .6, metalness: .45 }), postGeo = new T.BoxGeometry(.3, 3, .3), panelGeo = new T.PlaneGeometry(12, 6), backGeo = new T.BoxGeometry(12.4, 6.4, .3); const walkGeo = new T.BoxGeometry(12.4, .08, 1.1), railGeo = new T.BoxGeometry(12.4, .05, .05), lampArmGeo = new T.BoxGeometry(.12, .12, 1.4);
  let n = 0;
  for (const b of bldgs) {
    if (n >= 14 || b.top < 10 || b.top > 50 || b.w < 9 || rnd() > .35) continue;
    const g = new T.Group(), side = Math.floor(rnd() * 4), ry = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side];
    g.position.set(b.x, b.top, b.z); g.rotation.y = ry;
    for (const px of [-4, 4]) { const p = new T.Mesh(postGeo, postMat); p.position.set(px, 1.5, 0); g.add(p); }
    const back = new T.Mesh(backGeo, backMat); back.position.set(0, 5.6, -.2); back.castShadow = true; g.add(back);
    const pan = new T.Mesh(panelGeo, mats.ads[n % mats.ads.length]); pan.position.set(0, 5.6, 0); g.add(pan);
    // catwalk along the foot of the board, with a rail and two lamps leaning out over the face
    const walk = new T.Mesh(walkGeo, postMat); walk.position.set(0, 2.3, .55); g.add(walk);
    const rail = new T.Mesh(railGeo, postMat); rail.position.set(0, 3.2, 1.15); g.add(rail);
    for (const lx of [-3.5, 3.5]) { const l = new T.Mesh(lampArmGeo, postMat); l.position.set(lx, 2.6, 1.3); l.rotation.x = -.5; g.add(l); }
    scene.add(g); n++;
  }

  detailBuildings(roofMat, fr); shopGlow();
  dressStreets({ scene, blocks, bldgs, addBox, HB, P });
  const nodes = []; forNodes((i, j) => nodes.push([nodeX(i), nodeZ(j), i, j]));
  buildStreets({ scene, blocks, addBox, nodes, HB, kerbRuns });

  // minimap base image
  const MS = 2, MW = MAPW; mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MW * MS;
  const g = mapBase.getContext('2d'), m = v => (v + MW / 2) * MS;
  g.fillStyle = '#b9a874'; g.fillRect(0, 0, MW * MS, MW * MS);
  g.fillStyle = '#e9d4a0'; g.fillRect(0, m(CITY.z1), MW * MS, m(SHORE) - m(CITY.z1)); g.fillStyle = '#3f8fb2'; g.fillRect(0, m(SHORE), MW * MS, MW * MS);
  g.fillStyle = '#4a4c52'; g.fillRect(m(CITY.x0), m(CITY.z0), (CITY.x1 - CITY.x0) * MS, (CITY.z1 - CITY.z0) * MS);
  g.fillStyle = '#c9c2b5'; for (const b of blocks) g.fillRect(m(b.x0), m(b.z0), HB * 2 * MS, HB * 2 * MS);
  g.fillStyle = '#86ab5c'; for (const [x, z] of parks) g.fillRect(m(x - HB + 3), m(z - HB + 3), (HB * 2 - 6) * MS, (HB * 2 - 6) * MS);
  for (const [x, z, w, d, c] of mapB) { g.fillStyle = c; g.fillRect(m(x - w / 2), m(z - d / 2), w * MS, d * MS); }
  batchStaticBoxes(scene);   // the city's plain boxes merged per material: far fewer draw calls (staticBatch.js)
}

export const smokeStacks = [];
// per-frame animation of the city itself
// Old Mission's finished block (oldMission.js) loads the first time the player comes within 260 m of it
const NOBLOCK = new URLSearchParams(location.search).has('noblock');
let cvMod = null, cvLoading = false, fMod = null, omMod = null, omLoading = false, omT = 0, lsMod = null, lsLoading = false, slMod = null, slLoading = false, nlMod = null, nlLoading = false, hvMod = null, hvLoading = false, grLoading = false, atMod = null, atLoading = false, rfMod = null, rfLoading = false, fwMod = null, fwLoading = false, fxLoading = false, plLoading = false, rpLoading = false, neMod = null, neLoading = false, rxMod = null, rxLoading = false, cfMod = null, cfLoading = false, skMod = null, skLoading = false, tbMod = null, tbLoading = false;   // localStretches.js: small, builds each stretch on approach
let parksTick = null, groveTick = null;
export function worldTick(t) {
  districtsTick(t, nf); palmWind.value = t; parksTick && parksTick(camera.position); groveTick && groveTick(camera.position, t);
  const dt = Math.min(.1, Math.max(0, t - omT)); omT = t;
  if (nlMod) nlMod.nightLightsTick(dt);
  if (hvMod) hvMod.heavyTick(dt);
  if (atMod) atMod.atmosphereTick(dt);
  else if (!atLoading) { atLoading = true; import('./atmosphere.js').then(m => { atMod = m; }).catch(e => console.warn('Atmosphere not loaded', e)); }
  if (rfMod) rfMod.rooftopsTick(dt);
  if (tbMod) tbMod.towerBasesTick();   // towerBase.js: lobbies at the foot of the glass towers
  else if (!tbLoading) { tbLoading = true; import('./towerBase.js').then(m => { m.buildTowerBases(); tbMod = m; }).catch(e => console.warn('Tower lobbies not loaded', e)); }
  if (fwMod) fwMod.freewayTick(dt);
  if (rxMod) rxMod.reflectionsTick(dt);
  if (cfMod) cfMod.cityFacadesTick(dt, camera.position);
  else if (!cfLoading) { cfLoading = true; import('./cityFacades.js').then(m => { cfMod = m; }).catch(e => console.warn('City facades not loaded', e)); }
  else if (!rxLoading) { rxLoading = true; import('./reflections.js').then(m => { rxMod = m; }).catch(e => console.warn('Reflections not loaded', e)); }
  if (skMod) skMod.skyLifeTick(dt);
  else if (!skLoading) { skLoading = true; import('./skyLife.js').then(m => { m.buildSkyLife(); skMod = m; }).catch(e => console.warn('Sky life not loaded', e)); }
  if (neMod) neMod.neonTick(dt);
  else if (!neLoading) { neLoading = true; import('./neonSigns.js').then(m => { m.buildNeon(); neMod = m; }).catch(e => console.warn('Neon not loaded', e)); }
  if (!rpLoading) { rpLoading = true; import('./roadPaint.js').then(m => m.buildRoadPaint()).catch(e => console.warn('Road paint not loaded', e)); }
  if (!plLoading) { plLoading = true; import('./powerLines.js').then(m => m.buildPowerLines()).catch(e => console.warn('Power lines not loaded', e)); }
  if (!fxLoading) { fxLoading = true; import('./facadeExtras.js').then(m => m.buildFacadeExtras()).catch(e => console.warn('Facade extras not loaded', e)); }
  else if (!fwLoading) { fwLoading = true; import('./freeway.js').then(m => { m.buildFreeway(); fwMod = m; }).catch(e => console.warn('Freeway not loaded', e)); }
  else if (!rfLoading) { rfLoading = true; import('./rooftops.js').then(m => { m.buildRooftops(); rfMod = m; }).catch(e => console.warn('Rooftops not loaded', e)); }
  if (!grLoading) { grLoading = true; import('./grime.js').then(m => m.buildGrime()).catch(e => console.warn('Grime not loaded', e)); }
  else if (!hvLoading) { hvLoading = true; import('./heavyVehicles.js').then(m => { hvMod = m; }).catch(e => console.warn('Trucks, bikes and emergency services not loaded', e)); }
  else if (!nlLoading) { nlLoading = true; import('./nightLights.js').then(m => { nlMod = m; }).catch(e => console.warn('Night lighting not loaded', e)); }
  // Mission Cove (coast.js): the west beach dressed with Poly Haven coast models, loaded a couple of seconds in
  if (cvMod) cvMod.coveTick(dt, camera.position);
  else if (!cvLoading && t > 2) { cvLoading = true; import('./coast.js').then(m => m.initCove().then(() => { cvMod = m; })).catch(e => console.warn('Mission Cove not loaded', e)); }
  if (slMod) slMod.streetLifeTick(dt);
  else if (!slLoading) { slLoading = true; import('./streetLife.js').then(m => { slMod = m; }).catch(e => console.warn('Street life not loaded', e)); }
  if (lsMod) lsMod.stretchesTick(dt);
  else if (!lsLoading) { lsLoading = true; import('./localStretches.js').then(m => { lsMod = m; }).catch(e => console.warn('Midtown and Downtown stretches not loaded', e)); }
  if (omMod) { omMod.oldMissionTick(dt); fMod?.facadesTick(camera.position); }
  else if (!omLoading) {
    const P = S.myCar || S.pos;
    // with it, the block's upper-floor façades, pavement and props (oldMissionFacades.js); ?noblock leaves the block as it was
    if (Math.hypot(P.x + 132, P.z - 88) < 260 && !NOBLOCK) { omLoading = true; import('./oldMission.js').then(m => Promise.all([m.initOldMission(), import('./oldMissionFacades.js').then(f => f.initFacades().then(() => { fMod = f; }))]).then(() => { omMod = m; })).catch(e => console.warn('Old Mission block not loaded', e)); }
  }
}
export function district(x, z) {
  if (z > 110) return x > 168 ? 'Sunreach Docks' : 'Coral Strand';
  if (x > 160) return z > -45 ? 'Port Sunreach' : 'Ironworks';
  if (Math.hypot(x, z + 22) < 62) return 'Downtown'; if (z < -100) return 'Palmera Heights';
  if (x > 100) return 'Ironworks'; if (x < -160) return 'Palm Grove'; if (x < -100) return 'Old Mission'; return 'Midtown';
}
