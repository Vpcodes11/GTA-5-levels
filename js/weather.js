// Weather: clear, rain and morning fog, changing every few game hours; Y cycles it by hand and ?weather=rain|fog|clear
// sets it at start. Rain falls as streaks drawn entirely on the GPU around the camera; roads and pavements turn
// dark and glossy with puddles; the light dims and the fog closes in; tyres grip less (S.wet, read by cars.js).
// Fog is the bay's morning haze. At night every car near the camera throws a pool of headlight onto the road.
import { T, R } from './util.js';
import { S } from './state.js';
import { scene, sun, mats, nf, camera, CITY, nodeX, nodeZ, GX0, GX1, GZ0, GZ1 } from './world.js';
import { cars } from './cars.js';

const KINDS = ['clear', 'rain', 'fog'];
export const W = { kind: 'clear', rain: 0, fog: 0, next: 3, manual: false };
const want = { rain: 0, fog: 0 };
const q = new URLSearchParams(location.search).get('weather');
if (KINDS.includes(q)) { W.kind = q; W.manual = true; want.rain = W.rain = q === 'rain' ? 1 : 0; want.fog = W.fog = q === 'fog' ? 1 : 0; }

export function setWeather(kind) { W.kind = kind; want.rain = kind === 'rain' ? 1 : 0; want.fog = kind === 'fog' ? 1 : 0; }
export function cycleWeather() { W.manual = true; setWeather(KINDS[(KINDS.indexOf(W.kind) + 1) % KINDS.length]); return W.kind; }

// ---------- rain streaks: a box of lines that follows the camera, moved in the vertex shader ----------
const N = 2600, BOX = 60, HGT = 30;
let rain, rainMat;
function makeRain() {
  const pos = new Float32Array(N * 6), seed = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = R(0, BOX), y = R(0, HGT), z = R(0, BOX), s = R(.7, 1.3); for (let e = 0; e < 2; e++) { pos.set([x, y, z], i * 6 + e * 3); seed.set([s, e, 0], i * 6 + e * 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('seed', new T.BufferAttribute(seed, 3));
  rainMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uCam: { value: new T.Vector3() }, uAmt: { value: 0 }, uCol: { value: new T.Color(0xc8d2dc) } },
    vertexShader: `attribute vec3 seed; uniform float uTime; uniform vec3 uCam; uniform float uAmt; varying float vA;
      void main() {
        vec3 p = position; float sp = 22.0 * seed.x;
        p.y = mod(p.y - uTime * sp, ${HGT.toFixed(1)});
        // wrap the box round the camera so the rain never runs out
        p.x = mod(p.x - uCam.x, ${BOX.toFixed(1)}) + uCam.x - ${(BOX / 2).toFixed(1)};
        p.z = mod(p.z - uCam.z, ${BOX.toFixed(1)}) + uCam.z - ${(BOX / 2).toFixed(1)};
        p.y += uCam.y - 8.0;
        p += seed.y * vec3(.06, -.55, .03);       // the streak's lower end, slanted by a light wind
        vA = uAmt * step(fract(seed.x * 13.7), uAmt + .02);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main() { if (vA < .01) discard; gl_FragColor = vec4(uCol, .32 * vA); }`
  });
  rain = new T.LineSegments(g, rainMat); rain.frustumCulled = false; rain.renderOrder = 5; rain.visible = false; scene.add(rain);
}

// ---------- puddles on the roads ----------
let puddles, pudMat;
function makePuddles() {
  let s = 31337; const r = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const list = [], o = new T.Object3D();
  for (let i = GX0; i <= GX1; i++) for (let j = GZ0; j <= GZ1; j++) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    if ((dx && i === GX1) || (dz && j === GZ1)) continue;
    for (let k = 0; k < 3; k++) if (r() < .7) {
      const along = 10 + r() * 24, across = (r() < .5 ? -1 : 1) * (1 + r() * 4.2), x0 = nodeX(i), z0 = nodeZ(j);
      o.position.set(x0 + (dx ? along : across), .009, z0 + (dz ? along : across)); o.rotation.set(-Math.PI / 2, 0, r() * 6.3);
      o.scale.set(1 + r() * 2.2, .6 + r() * 1.2, 1); o.updateMatrix(); list.push(o.matrix.clone());
    }
  }
  pudMat = new T.MeshStandardMaterial({ color: 0x1b1f24, roughness: .04, metalness: .2, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  puddles = new T.InstancedMesh(new T.CircleGeometry(1, 18), pudMat, list.length); list.forEach((m, i) => puddles.setMatrixAt(i, m));
  puddles.receiveShadow = true; puddles.visible = false; scene.add(puddles);
}

// ---------- headlight pools at night ----------
const HL = 48; let beams, beamMat;
function makeBeams() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  // two pools from the two lamps: they start narrow at the bumper (the top of the picture), spread, overlap and fade out
  // before any edge of the picture, or the road would show a lit rectangle
  const d = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const t = y / 127, u = x / 63 * 2 - 1, w = .1 + .3 * Math.sqrt(t), lobe = s => Math.exp(-(((u - s * (.27 + .06 * t)) / w) ** 2)), ends = Math.min(1, t / .1) * (1 - t) ** 1.5, side = Math.min(1, (1 - Math.abs(u)) / .25), i = (y * 64 + x) * 4;
    d.data[i] = 255; d.data[i + 1] = 238; d.data[i + 2] = 205; d.data[i + 3] = 255 * Math.min(1, (lobe(-1) + lobe(1)) * ends * side);
  }
  g.putImageData(d, 0, 0);
  beamMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  beams = new T.InstancedMesh(new T.PlaneGeometry(5.6, 13).rotateX(-Math.PI / 2).translate(0, 0, 6.4), beamMat, HL); beams.frustumCulled = false; beams.count = 0; scene.add(beams);
}

// keep the base look so weather can be laid over it each frame (applyTime sets the time-of-day values first)
let base = null;
const grey = new T.Color(0x9aa3ab), fogWhite = new T.Color(0xd6dbdf), tmp = new T.Object3D();
export function initWeather() { makeRain(); makePuddles(); makeBeams(); }
export function weatherTick(dt) {
  if (!rain) return;
  // the sky decides every few game hours, unless someone chose the weather
  if (!W.manual) {
    W.next -= dt / 20; // S.hour advances 1 per 20 s
    if (W.next <= 0) { W.next = 2 + Math.random() * 4; const h = S.hour, r = Math.random(); setWeather(h > 4.5 && h < 9 && r < .4 ? 'fog' : r < .22 ? 'rain' : 'clear'); }
  }
  const k = 1 - Math.exp(-dt / 6); W.rain += (want.rain - W.rain) * k; W.fog += (want.fog - W.fog) * k;
  // fog thins as the morning warms up
  const fogNow = W.fog * (S.hour > 4 && S.hour < 11 ? 1 : .45), rn = W.rain;
  S.wet = Math.min(1, (S.wet || 0) + (rn > .3 ? dt / 40 : -dt / 160)); S.wet = Math.max(0, S.wet);
  S.raining = rn;   // people.js: umbrellas up and a quicker step; cars.js: drivers ease off in the wet
  // light and air
  const dim = 1 - .55 * rn - .35 * fogNow; sun.intensity *= dim;
  scene.fog.color.lerp(fogNow > rn ? fogWhite : grey, Math.max(rn * .8, fogNow * .9));
  scene.fog.near = 170 - 155 * Math.max(rn * .7, fogNow); scene.fog.far = 820 - 710 * Math.max(rn * .55, fogNow);   // clear air: the hills keep their colour, hazed
  // wet surfaces: darker and glossy
  // the colours to return to when dry; taken again when the asphalt image lands on the road (it whitens the colour)
  if (mats.road && (!base || base.rm !== mats.road.map)) base = { rm: mats.road.map, road: [mats.road.roughness, mats.road.color.clone()], walk: mats.walk ? [mats.walk.roughness, mats.walk.color.clone()] : null };
  if (base) {
    // after dark the asphalt takes a faint dew sheen (glossier, not darker), so lamps and headlights glint on it
    const w = S.wet, gl = Math.max(w, nf * .7); mats.road.roughness = base.road[0] - .62 * gl; mats.road.envMapIntensity = .45 + .75 * gl; mats.road.color.copy(base.road[1]).multiplyScalar(1 - .35 * w);
    if (base.walk) { mats.walk.roughness = base.walk[0] - .45 * w; mats.walk.color.copy(base.walk[1]).multiplyScalar(1 - .25 * w); }
  }
  pudMat.opacity = .85 * Math.min(1, S.wet * 1.4); puddles.visible = pudMat.opacity > .01;
  // rain
  rainMat.uniforms.uTime.value += dt; rainMat.uniforms.uAmt.value = rn; rainMat.uniforms.uCam.value.copy(camera.position);
  rain.visible = rn > .02 && !S.inside;
  // headlight pools for the nearest cars with drivers, at night (and in rain or fog, from dusk)
  const lit = Math.max(nf, (rn + fogNow) * .6 * (S.hour < 7.5 || S.hour > 17 ? 1 : .4));
  beamMat.opacity = lit * .5; let n = 0;
  if (lit > .03) {
    const cx = camera.position.x, cz = camera.position.z;
    for (const c of cars) {
      if (n >= HL) break; if (!c.driver || c.dead || !c.g.visible || (c.x - cx) ** 2 + (c.z - cz) ** 2 > 140 * 140) continue;
      tmp.position.set(c.x + Math.sin(c.h) * (c.hl || 2.2), (c.g.position.y || 0) + .02, c.z + Math.cos(c.h) * (c.hl || 2.2)); tmp.rotation.set(0, c.h, 0); tmp.updateMatrix(); beams.setMatrixAt(n++, tmp.matrix);
    }
  }
  beams.count = n; beams.instanceMatrix.needsUpdate = true;
}
