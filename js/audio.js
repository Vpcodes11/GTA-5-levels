// All sound is made live with Web Audio, so the game needs no sound files:
//   - a mixer (effects, ambience, engine, radio, score, voices) where voices duck everything else
//   - 3D sound: every effect has a position, heard from the camera, with distance muffling and city echo
//   - the player's engine (gears, idle, load, turbo and pops on the sports car), nearby traffic, sirens and horns
//   - tyre screech, footsteps by surface, landings, layered gunshots with shell casings
//   - ambience by district and time of day: traffic hum, crowds, surf, wind, birds, gulls, crickets, dogs,
//     ship horns, distant sirens and the clank of Ironworks
//   - a soft score under cutscenes, and three original radio stations
// Recorded layers (assets/audio, CC0; assets/radio for two stations; credits in their READMEs) sit on top of the
// synthesis: bus idle, air brake and door buzzer, car doors, tyre skid, crash and glass, street traffic and surf.
// Each loads the first time it is needed; until then, or if a file is missing, the synthesized sound plays alone.
// Voice lines: a recorded file when assets/voice/lines.json lists one, else the browser's speech voices
// (one per character), else subtitles only. V turns voices on and off.
import { S, plPos } from './state.js';
import { clamp } from './util.js';
import { parks, district } from './world.js';
import { DJS, ADS, NEWS } from './radioScripts.js';

let ctx = null, master, comp, lim, out, sfxBus, ambBus, engBus, radioBus, radioTone, musicBus, verb, verbSend, noiseBuf, brownBuf;
const rnd = (a, b) => a + Math.random() * (b - a);
export const STATIONS = [
  { name: 'Sunreach FM', bpm: 104, style: 'pop', tracks: ['Pink Bloom', 'Lightyear City', 'Diamonds on The Ceiling'].map(t => 'assets/radio/sunreach-fm/' + t.toLowerCase().replace(/ /g, '-') + '.mp3'), prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] },
  { name: 'Low Tide Radio', bpm: 78, style: 'lofi', tracks: ['assets/radio/low-tide/chill-lofi-inspired.mp3'], prog: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 60, 64, 67]] },
  { name: 'Ironworks 104', bpm: 126, style: 'techno', prog: [[45, 48, 52], [45, 48, 52], [41, 45, 48], [43, 47, 50]] },
];
export const stationName = () => S.station < 0 ? 'Radio off' : STATIONS[S.station].name;
// how much a place echoes: tall streets ring, the beach and the hills are open
const ECHO = { Downtown: .55, Midtown: .4, 'Old Mission': .35, Ironworks: .45, 'Port Sunreach': .35, 'Sunreach Docks': .22, 'Coral Strand': .12, 'Palm Grove': .18, 'Palmera Heights': .12 };
let echo = .3, here = 'Downtown';

// ---------- setup ----------
function buffer(sec, fill) { const b = ctx.createBuffer(2, ctx.sampleRate * sec | 0, ctx.sampleRate); for (let c = 0; c < 2; c++) fill(b.getChannelData(c), c); return b; }
// A city impulse response: a few hard slaps off building fronts, then a diffuse tail.
function cityImpulse() {
  const sr = ctx.sampleRate;
  return buffer(2.2, (d, c) => {
    for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / 2.2, 3.2) * .32; }
    for (const [t, g] of [[.09, .5], [.16, .34], [.27, .26], [.41, .16], [.6, .1]]) { const k = (t + (c ? .013 : 0)) * sr | 0; for (let j = 0; j < 120; j++) d[k + j] += (Math.random() * 2 - 1) * g * (1 - j / 120); }
  });
}
export function initAudio() {
  if (ctx) { ctx.resume && ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
  // a gentle bus compressor, then a hard limiter so gunfire and explosions never distort
  lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .12;
  // and a soft clipper for the odd transient the limiter lets through: straight up to 0.8, then rounded off below 1
  out = ctx.createWaveShaper(); const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .8 ? a : .8 + .19 * Math.tanh((a - .8) / .19)); } out.curve = cv; lim.connect(out); out.connect(ctx.destination);
  comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3.5; comp.attack.value = .005; comp.release.value = .25; comp.connect(lim);
  master = ctx.createGain(); master.gain.value = .75; master.connect(comp);
  const bus = (v, to = master) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  sfxBus = bus(.9); ambBus = bus(.0); engBus = bus(.8); musicBus = bus(0);
  // the radio sounds like car speakers: a little boxed in
  radioTone = ctx.createBiquadFilter(); radioTone.type = 'peaking'; radioTone.frequency.value = 1800; radioTone.gain.value = 3; radioTone.connect(master);
  const radioLow = ctx.createBiquadFilter(); radioLow.type = 'lowpass'; radioLow.frequency.value = 7000; radioLow.connect(radioTone);
  radioBus = bus(0, radioLow);
  verb = ctx.createConvolver(); verb.buffer = cityImpulse(); verbSend = bus(.5, verb); verb.connect(master);
  noiseBuf = buffer(2, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  brownBuf = buffer(4, d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
  an = ctx.createAnalyser(); an.fftSize = 2048; out.connect(an);
  initEngine(); initTraffic(); initAmbience(); initScore();
  for (const k of ['door', 'crash', 'skid', 'brake', 'warn']) smp(k);   // small one-shots: fetch now, after the player's first click
  setInterval(schedule, 25);
  loadLines();
}

// For tests and tools: the loudness of the mix in dB, and a stream of it to record.
let an = null;
export function mixLevel() { if (!an) return -120; const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let e = 0; for (const v of d) e += v * v; return 10 * Math.log10(e / d.length + 1e-12); }
export function mixStream() { if (!ctx) return null; const d = ctx.createMediaStreamDestination(); out.connect(d); return d.stream; }
export const audioState = () => ctx && { state: ctx.state, here, echo, engine: +E.gain.gain.value.toFixed(3), skid: +E.sg.gain.value.toFixed(3), city: +A.city.g.gain.value.toFixed(3), surf: +A.surf.g.gain.value.toFixed(3), crowd: +A.crowd.g.gain.value.toFixed(3), score: +musicBus.gain.value.toFixed(3), traffic: tv.filter(v => v.car).length, siren: +siren.g.gain.value.toFixed(3) };

// ---------- building blocks ----------
const now = () => ctx.currentTime;
let lx = 0, lz = 0;
// A positioned output: muffled with distance (air absorbs the highs), panned from the camera, and sent to the city echo.
function at(x, y, z, wet = 1) {
  if (x === undefined) { const g = ctx.createGain(); g.connect(sfxBus); const s = ctx.createGain(); s.gain.value = echo * .35 * wet; g.connect(s); s.connect(verbSend); return g; }
  const d = Math.hypot(x - lx, z - lz), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000 / (1 + d / 35);
  const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 5; p.rolloffFactor = 1.15; p.maxDistance = 500;
  p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
  f.connect(p); p.connect(sfxBus); const s = ctx.createGain(); s.gain.value = echo * wet * (.25 + Math.min(.6, d / 120)); p.connect(s); s.connect(verbSend);
  return f;
}
function noise(out, dur, type, freq, vol, when = 0, q = 1, buf = noiseBuf) {
  const t = now() + when, s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05); return f;
}
function tone(out, freq, dur, type, vol, when = 0, to, attack = .004) {
  const t = now() + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05); return o;
}
// metal: a handful of out-of-tune partials that ring and fade
function metal(out, base, dur, vol, when = 0) { for (const r of [1, 1.47, 2.09, 2.76, 3.93]) tone(out, base * r * rnd(.98, 1.02), dur / r ** .4, 'sine', vol / r, when); }

// ---------- recorded layers ----------
const SMP = { idle: 'bus-idle', brake: 'air-brake', warn: 'door-warning', door: 'car-door', skid: 'tyre-skid', crash: 'crash-glass', traffic: 'traffic', surf: 'surf' };
const bufs = {};
// the decoded recording, or null while it loads (the first call starts loading) or if it is missing
function smp(k) {
  if (k in bufs) return bufs[k] || null;
  bufs[k] = null;
  fetch('assets/audio/' + SMP[k] + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(a => ctx.decodeAudioData(a))
    .then(b => { bufs[k] = b; }, () => { bufs[k] = false; });
  return null;
}
// play a recording into a node: rate, volume, a slice (from, dur), and an optional filter in between
function play(k, o, { vol = 1, rate = 1, from = 0, dur, when = 0, lp, hp, loop = false } = {}) {
  const b = smp(k); if (!b) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = now() + when; s.buffer = b; s.playbackRate.value = rate; s.loop = loop; g.gain.value = vol;
  let head = s; for (const [type, f] of [['lowpass', lp], ['highpass', hp]]) if (f) { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; head.connect(q); head = q; }
  head.connect(g); g.connect(o);
  if (dur) { g.gain.setValueAtTime(vol, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur); s.start(t, from, dur + .02); } else s.start(t, from);
  return { s, g };
}

// ---------- effects ----------
// Play an effect. x, z place it in the world (y is optional); without them it plays at the listener.
// amt: how hard, for crashes (the impact speed in m/s); a light knock scrapes, a hard hit crunches
export function sfx(kind, x, z, y = 1, amt = 14) {
  if (!ctx) return;
  if (x !== undefined && Math.hypot(x - lx, z - lz) > 420) return;
  const o = at(x, y, z);
  switch (kind) {
    case 'shot': // pistol: a sharp crack, the body of the blast, a low thump, then the street echoes it back
      noise(o, .03, 'highpass', 3000, 1.1); noise(o, .16, 'lowpass', 2200, 1); tone(o, 150, .16, 'sine', .9, 0, 45); noise(o, .5, 'lowpass', 700, .25, .02);
      if (x === undefined) shells(2); break;
    case 'smg':
      noise(o, .022, 'highpass', 3400, .8); noise(o, .1, 'lowpass', 2600, .7); tone(o, 170, .08, 'sine', .55, 0, 60);
      if (x === undefined) shells(1); break;
    case 'punch': tone(o, 120, .12, 'sine', .8, 0, 50); noise(o, .07, 'lowpass', 1100, .55); break;
    case 'hit': noise(o, .07, 'bandpass', 900, .6, 0, 1.5); tone(o, 90, .08, 'sine', .4, 0, 50); break;
    case 'crash': {
      // the recording split by frequency: below 1.6 kHz it is the metal, above it the glass, which plays only when
      // a window actually breaks ('glass'). A light knock is a short, dull scrape; a hard hit the whole crunch.
      const hard = clamp((amt - 8) / 14, 0, 1);
      if (amt < 11) { noise(o, .28, 'bandpass', rnd(700, 1100), .35, 0, 2.5); noise(o, .18, 'highpass', 2600, .06, .03); play('crash', o, { vol: .35, rate: rnd(1.1, 1.25), dur: .22, lp: 900 }); break; }
      noise(o, .5, 'lowpass', 900, .6 + hard * .5); tone(o, 75, .35, 'sine', .5 + hard * .3, 0, 35); metal(o, rnd(180, 260), .9, .1 + hard * .08);
      play('crash', o, { vol: .55 + hard * .5, rate: rnd(.9, 1.05), lp: 1600, dur: .6 + hard * 1.4 }); break;
    }
    case 'glass': if (!play('crash', o, { vol: .9, rate: rnd(.95, 1.08), hp: 2200, from: .02, dur: 1.4 })) glass(o, .08); break;
    case 'boom': noise(o, 2.6, 'lowpass', 420, 1.6); noise(o, .25, 'lowpass', 3000, 1); tone(o, 55, 1.6, 'sine', 1.2, 0, 22); metal(o, 120, 1.4, .1, .25); glass(o, .2, .5); break;
    case 'horn': for (const f of [392, 494]) { const k = tone(o, f, .55, 'sawtooth', .07, 0, null, .02); } break;
    case 'door': if (!play('door', o, { vol: 1.1, rate: rnd(.94, 1.06) })) { noise(o, .1, 'lowpass', 600, .7); tone(o, 95, .09, 'sine', .5, 0, 60); noise(o, .05, 'highpass', 2500, .15, .06); } break;
    // the 12 Loop at a stop: air brakes as it pulls in, then the buzzer as the doors close, then the doors
    case 'busStop': if (!play('brake', o, { vol: 1, rate: rnd(.96, 1.04) })) noise(o, .9, 'highpass', 2400, .25); noise(o, .5, 'bandpass', 1400, .1, 1, .8); break;
    case 'busWarn': if (!play('warn', o, { vol: .8 })) for (let i = 0; i < 3; i++) tone(o, 1150, .12, 'square', .05, i * .2); break;
    // Old Mission: crates knocked about at the fish shop's delivery door; cups and spoons at the café
    case 'crates': for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) { const w = i * rnd(.12, .3); tone(o, rnd(160, 260), .12, 'triangle', .22, w, 90); noise(o, .06, 'bandpass', rnd(700, 1300), .3, w, 2); } break;
    case 'cafe': for (let i = 0; i < 1 + (Math.random() * 3 | 0); i++) { const w = i * rnd(.15, .5), f = rnd(2600, 3600); tone(o, f, .25, 'sine', .035, w); tone(o, f * 2.76, .12, 'sine', .012, w); } noise(o, 1.2, 'bandpass', 520, .02, 0, 1.4); break;
    // Midtown: an impact wrench in the repair shop, and its radio playing behind the roll-up door (muffled, mono)
    case 'wrench': for (let i = 0; i < 3 + (Math.random() * 4 | 0); i++) { noise(o, .07, 'bandpass', 1700, .25, i * .085, 4); tone(o, 220, .06, 'square', .04, i * .085); } break;
    case 'shopRadio': { const root = [57, 53, 60, 55][Math.random() * 4 | 0]; for (let i = 0; i < 8; i++) { const w = i * .4; tone(o, mtof(root - 12), .35, 'triangle', .03, w); if (i % 2 === 0) tone(o, mtof(root + [0, 4, 7, 12][Math.random() * 4 | 0]), .3, 'square', .008, w + .2); noise(o, .05, 'bandpass', 2500, .01, w + .2); } break; }
    case 'busDoor': noise(o, .5, 'bandpass', 1400, .12, 0, .8); noise(o, .14, 'lowpass', 500, .45, .45); tone(o, 80, .1, 'sine', .3, .45, 55); break;
    case 'click': noise(o, .015, 'highpass', 4000, .3); tone(o, 2400, .02, 'square', .05); break;
    case 'land': noise(o, .12, 'lowpass', 500, .6); tone(o, 70, .12, 'sine', .4, 0, 40); break;
    case 'cash': for (const [f, w] of [[1568, 0], [2093, .07], [2637, .14]]) tone(o, f, .4, 'triangle', .12, w); noise(o, .08, 'highpass', 6000, .12, .02); break;
    case 'pass': chord([60, 64, 67, 72], .9, .16); chord([65, 69, 72, 77], 1.6, .14, .42); break;
    case 'fail': chord([57, 60, 63], 1.2, .14); chord([52, 56, 59], 1.8, .13, .45); break;
    case 'beep': tone(o, 880, .16, 'square', .1); break;
    case 'go': tone(o, 1320, .45, 'square', .12); tone(o, 660, .45, 'square', .06); break;
    case 'static': noise(o, .28, 'bandpass', 2600, .25, 0, .7); break;
    case 'wasted': tone(o, 98, 3, 'sine', .5, 0, 49, .05); noise(o, 2.5, 'lowpass', 300, .4); chord([45, 48, 52], 3, .1, .3); break;
  }
}
function shells(n) { for (let i = 0; i < n; i++) { const w = rnd(.32, .5) + i * .07; tone(sfxBus, rnd(4200, 6200), .09, 'sine', .035, w); tone(sfxBus, rnd(3000, 5000), .06, 'sine', .02, w + rnd(.06, .1)); } }
function glass(o, vol, when = 0) { for (let i = 0; i < 6; i++) tone(o, rnd(2500, 7000), rnd(.1, .3), 'sine', vol * rnd(.4, 1), when + rnd(0, .25)); }
// a short brass-and-pad chord for mission passed / failed
function chord(notes, dur, vol, when = 0) {
  for (const m of notes) for (const det of [-4, 4]) {
    const t = now() + when, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
    f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(2600, t + .08); f.frequency.exponentialRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol / notes.length, t + .03); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(f); f.connect(g); g.connect(sfxBus); const s = ctx.createGain(); s.gain.value = .3; g.connect(s); s.connect(verbSend); o.start(t); o.stop(t + dur + .05);
  }
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- the player's engine ----------
let E = null;
function initEngine() {
  const shaper = ctx.createWaveShaper(), curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.4); } shaper.curve = curve;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.2;
  const gain = ctx.createGain(); gain.gain.value = 0; lp.connect(gain); gain.connect(engBus);
  const mk = (type, v) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = v; o.connect(g); g.connect(shaper); o.start(); return o; };
  const o1 = mk('sawtooth', .5), o2 = mk('sawtooth', .28), o3 = mk('square', .3); shaper.connect(lp);
  const rumble = ctx.createBufferSource(); rumble.buffer = brownBuf; rumble.loop = true; const rb = ctx.createBiquadFilter(); rb.type = 'bandpass'; rb.frequency.value = 120; rb.Q.value = 1.4; const rg = ctx.createGain(); rg.gain.value = 0;
  rumble.connect(rb); rb.connect(rg); rg.connect(engBus); rumble.start();
  const turbo = ctx.createOscillator(), tg = ctx.createGain(); turbo.type = 'sine'; tg.gain.value = 0; turbo.connect(tg); tg.connect(engBus); turbo.start();
  // tyre screech: resonant filtered noise
  const sk = ctx.createBufferSource(); sk.buffer = noiseBuf; sk.loop = true; const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1900; sf.Q.value = 9; const sg = ctx.createGain(); sg.gain.value = 0;
  sk.connect(sf); sf.connect(sg); sg.connect(sfxBus); sk.start();
  E = { o1, o2, o3, lp, gain, rg, turbo, tg, sf, sg, car: null, rpm: .1, thr: 0, lastV: 0, gear: 1, shiftT: 0, popT: 0, startT: 0 };
}
function engineTick(dt) {
  const c = S.myCar, n = now();
  if (c !== E.car) { E.car = c; if (c && !c.dead) { E.startT = .55; E.rpm = 0; starter(); } }
  if (!c || c.dead) { E.gain.gain.setTargetAtTime(0, n, .08); E.rg.gain.setTargetAtTime(0, n, .1); E.tg.gain.setTargetAtTime(0, n, .1); E.sg.gain.setTargetAtTime(0, n, .05); return; }
  const sport = c.style === 'sport', sp = Math.abs(c.v), top = c.maxV || 34, acc = (sp - E.lastV) / Math.max(dt, 1e-3); E.lastV = sp;
  E.thr += ((acc > .8 ? 1 : acc < -2 ? 0 : sp < .5 ? .15 : .45) - E.thr) * Math.min(1, dt * 6);
  // five gears spread over the car's top speed; the rpm falls on each upshift
  const g = Math.min(5, 1 + Math.floor(sp / (top / 5))), span = top / 5, inGear = (sp - (g - 1) * span) / span;
  if (g !== E.gear) { if (g > E.gear) E.shiftT = .12; E.gear = g; }
  E.shiftT = Math.max(0, E.shiftT - dt); E.startT = Math.max(0, E.startT - dt);
  let target = sp < .6 ? .12 + E.thr * .1 : .28 + inGear * .62 + (g === 1 ? .05 : 0); if (E.shiftT > 0) target *= .82; if (E.startT > .25) target = 0;
  E.rpm += (target - E.rpm) * Math.min(1, dt * (target > E.rpm ? 7 : 4));
  const r = E.rpm, f0 = sport ? 48 + r * 330 : 30 + r * 190;
  E.o1.frequency.setTargetAtTime(f0, n, .03); E.o2.frequency.setTargetAtTime(f0 * 2.01, n, .03); E.o3.frequency.setTargetAtTime(f0 * .5, n, .03);
  E.lp.frequency.setTargetAtTime(240 + r * (sport ? 2600 : 1700) * (.45 + E.thr * .55), n, .04);
  const cine = S.freeze ? .35 : 1, vol = (E.startT > .25 ? 0 : .07 + r * .07 + E.thr * .05) * cine;
  E.gain.gain.setTargetAtTime(vol, n, .06); E.rg.gain.setTargetAtTime((.05 + r * .08) * cine, n, .1);
  // the sports car whistles under boost and pops when you lift off at high revs
  E.turbo.frequency.setTargetAtTime(1800 + r * 3200, n, .05); E.tg.gain.setTargetAtTime(sport ? E.thr * r * .012 * cine : 0, n, .1);
  if (sport && E.thr < .2 && r > .55 && (E.popT -= dt) < 0) { E.popT = rnd(.08, .3); noise(engBus, .05, 'lowpass', 1400, .35); tone(engBus, 70, .05, 'sine', .3, 0, 40); }
  // tyres: cars.js reports c.slip (0..1) when the tyres slide; without it, guess from hard cornering and braking
  const slip = c.slip !== undefined ? c.slip : clamp((Math.abs(c.steer || 0) * sp - 14) / 14, 0, 1) + clamp((-acc - 16) / 20, 0, 1) * (sp > 8 ? 1 : 0);
  E.sg.gain.setTargetAtTime(clamp(slip, 0, 1) * (E.skid ? .07 : .16) * cine, n, .05); E.sf.frequency.setTargetAtTime(1600 + Math.sin(S.t * 31) * 150 + sp * 12, n, .03);
  // the recorded skid under the synthesized squeal, louder and higher the harder the tyres slide
  if (!E.skid && smp('skid')) { E.skid = play('skid', sfxBus, { vol: 0, loop: true }); E.skid.s.loopStart = .15; E.skid.s.loopEnd = E.skid.s.buffer.duration - .15; }
  if (E.skid) { E.skid.g.gain.setTargetAtTime(clamp(slip, 0, 1) * .5 * cine, n, .04); E.skid.s.playbackRate.setTargetAtTime(.9 + clamp(slip, 0, 1) * .15 + sp * .002, n, .05); }
}
function starter() { for (let i = 0; i < 3; i++) noise(engBus, .1, 'bandpass', 380, .22, i * .12, 3); tone(engBus, 40, .4, 'sawtooth', .12, .3, 70); }

// ---------- traffic around the player: engines, the siren, horns ----------
const VOICES = 4, tv = [];
let siren = null;
function initTraffic() {
  for (let i = 0; i < VOICES; i++) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; const g = ctx.createGain(); g.gain.value = 0;
    const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = 1.3;
    o.connect(f); f.connect(g); g.connect(p); p.connect(engBus); o.start(); tv.push({ o, f, g, p, car: null });
  }
  const o = ctx.createOscillator(); o.type = 'square'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; const g = ctx.createGain(); g.gain.value = 0;
  const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 12; p.rolloffFactor = .9;
  o.connect(f); f.connect(g); g.connect(p); p.connect(sfxBus); o.start(); siren = { o, g, p };
}
let assignT = 0;
function trafficTick(dt, cars, t) {
  const n = now();
  if ((assignT -= dt) < 0) {
    assignT = .25;
    const list = cars.filter(c => c !== S.myCar && !c.dead && c.driver && Math.abs(c.v) > 1).map(c => [c, Math.hypot(c.x - lx, c.z - lz)]).filter(a => a[1] < 90).sort((a, b) => a[1] - b[1]).slice(0, VOICES).map(a => a[0]);
    for (const v of tv) if (!list.includes(v.car)) v.car = null;
    for (const c of list) if (!tv.some(v => v.car === c)) { const v = tv.find(v => !v.car); if (v) v.car = c; }
  }
  for (const v of tv) {
    const c = v.car;
    if (!c) { v.g.gain.setTargetAtTime(0, n, .15); continue; }
    v.p.positionX.value = c.x; v.p.positionY.value = .6; v.p.positionZ.value = c.z;
    const sp = Math.abs(c.v), r = (sp % 7) / 7; v.o.frequency.setTargetAtTime((c.style === 'sport' ? 50 : 34) + r * 70 + sp * 1.6, n, .08);
    v.f.frequency.setTargetAtTime(260 + sp * 22, n, .1); v.g.gain.setTargetAtTime(S.freeze ? .02 : .05 + Math.min(sp, 25) * .003, n, .15);
    // stuck behind something: lean on the horn now and then
    if (c.wait > 1.4 && !c.police && Math.random() < dt * .6 && (c.hornT || 0) < S.t) { c.hornT = S.t + rnd(4, 9); sfx('horn', c.x, c.z); }
  }
  busTick2(dt, cars);
  // the nearest police car with its lights on (or ambulance or fire engine on a call) carries the siren: wail when far, yelp when close
  let cop = null, cd = 1e9; for (const c of cars) if (((S.wanted > 0 && c.police) || c.siren) && !c.dead && c.driver) { const d = Math.hypot(c.x - lx, c.z - lz); if (d < cd) { cd = d; cop = c; } }
  if (cop && cd < 220) {
    siren.p.positionX.value = cop.x; siren.p.positionY.value = 1.4; siren.p.positionZ.value = cop.z;
    const fire = cop.siren === 'fire', yelp = cd < 35 && !fire, f = yelp ? 700 + 500 * Math.abs(Math.sin(t * 9)) : fire ? 330 + 460 * (.5 - .5 * Math.cos(t * .75)) : 620 + 520 * (.5 - .5 * Math.cos(t * 1.6));   // fire engines: a slow, deep mechanical wail
    siren.o.frequency.setTargetAtTime(f, n, .02); siren.g.gain.setTargetAtTime(S.freeze ? .015 : .05, n, .1);
  } else siren.g.gain.setTargetAtTime(0, n, .2);
}

// ---------- the 12 Loop buses: a diesel idle on each bus near the listener ----------
// Heard from about 150 m, before the bus comes into view, and fading out as it leaves; louder while it pulls away.
const busV = new Map();
function busTick2(dt, cars) {
  const n = now();
  for (const c of cars) {
    if (c.style !== 'bus') continue;
    const d = Math.hypot(c.x - lx, c.z - lz), near = d < 170 && !c.dead;
    let v = busV.get(c);
    if (near && !v && smp('idle')) {
      const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 9; p.rolloffFactor = 1.1; p.maxDistance = 400; p.connect(engBus);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.connect(p);
      const pl = play('idle', f, { vol: 0, loop: true, from: rnd(0, 10) }); v = { p, f, pl }; busV.set(c, v);
    }
    if (!v) continue;
    if (!near) { v.pl.g.gain.setTargetAtTime(0, n, .4); if (d > 220) { const s = v.pl.s; setTimeout(() => { try { s.stop(); } catch (e) { } }, 3000); busV.delete(c); } continue; }
    v.p.positionX.value = c.x; v.p.positionY.value = 1.2; v.p.positionZ.value = c.z;
    const sp = Math.abs(c.v), pull = c.bus?.dwell > 0 ? 0 : clamp(sp / 12, 0, 1);
    v.pl.s.playbackRate.setTargetAtTime(.92 + pull * .35, n, .3); v.f.frequency.setTargetAtTime(700 + pull * 1600 - Math.min(d, 150) * 2, n, .2);
    v.pl.g.gain.setTargetAtTime((S.freeze ? .15 : .55) * (.75 + pull * .45), n, .3);
  }
}

// ---------- footsteps ----------
let stepD = 0, lastX = 0, lastZ = 0, wasGround = true, airT = 0;
function surfaceAt(x, z) {
  if (z > 171) return 'wood';
  if (z > 121 && x < 168) return 'sand';
  for (const [cx, cz] of parks) if (Math.abs(x - cx) < 13 && Math.abs(z - cz) < 13) return 'grass';
  return 'stone';
}
function step(surf, run) {
  const v = run ? 1 : .6, o = at(S.pos.x, .05, S.pos.z, .4);
  if (surf === 'sand') { noise(o, .14, 'lowpass', 700, .3 * v); noise(o, .08, 'highpass', 3000, .05 * v, .02); }
  else if (surf === 'grass') { noise(o, .11, 'bandpass', 2200, .16 * v, 0, .8); noise(o, .07, 'lowpass', 400, .12 * v); }
  else if (surf === 'wood') { tone(o, rnd(140, 170), .09, 'sine', .3 * v, 0, 90); noise(o, .05, 'bandpass', 900, .2 * v); }
  else { noise(o, .035, 'bandpass', rnd(1700, 2300), .32 * v, 0, 1.3); tone(o, 110, .05, 'sine', .22 * v, 0, 60); }
}
function feetTick(dt) {
  const x = S.pos.x, z = S.pos.z, d = Math.hypot(x - lastX, z - lastZ); lastX = x; lastZ = z;
  if (S.myCar || S.freeze || d > 3) { stepD = 0; wasGround = true; return; }
  if (!S.onGround) airT += dt;
  if (S.onGround && !wasGround && airT > .3) sfx('land', x, z, .1);
  if (S.onGround) airT = 0; wasGround = S.onGround;
  if (!S.onGround) return;
  const sp = d / Math.max(dt, 1e-3), run = sp > 6; stepD += d;
  if (stepD > (run ? 1.25 : .78)) { stepD = 0; step(surfaceAt(x, z), run); }
}

// ---------- ambience ----------
let A = null;
function loop(buf, type, freq, q = 1) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(ambBus); s.start(0, Math.random() * 2); return { f, g }; }
function initAmbience() {
  A = {
    city: loop(brownBuf, 'lowpass', 260), crowd: loop(noiseBuf, 'bandpass', 520, 1.6), wind: loop(noiseBuf, 'bandpass', 420, .6),
    surfL: null, timers: { bird: 2, gull: 5, cricket: 0, dog: 20, ship: 30, clank: 4, far: 25, horn: 8 },
  };
  // the surf comes from the water: a panned source that sits on the shoreline south of the listener
  const s = ctx.createBufferSource(); s.buffer = brownBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = ctx.createGain(); g.gain.value = 0;
  const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 1e4; p.rolloffFactor = 0;
  s.connect(f); f.connect(g); g.connect(p); p.connect(ambBus); s.start(); A.surf = { f, g, p };
  ambBus.gain.value = 0; ambBus.gain.setTargetAtTime(1, now(), 2);
}
const nightOf = h => h < 5.5 || h > 20.5 ? 1 : h < 7 ? (7 - h) / 1.5 : h > 18.5 ? (h - 18.5) / 2 : 0;
function ambTick(dt, cars, t, ly) {
  const n = now(), night = nightOf(S.hour), day = 1 - night, d = here, T = A.timers;
  const urban = { Downtown: 1, Midtown: .8, 'Old Mission': .6, Ironworks: .7, 'Port Sunreach': .6, 'Sunreach Docks': .4, 'Coral Strand': .35, 'Palm Grove': .3, 'Palmera Heights': .2 }[d] ?? .5;
  let moving = 0; for (const c of cars) if (Math.abs(c.v) > 2 && Math.abs(c.x - lx) < 80 && Math.abs(c.z - lz) < 80) moving++;
  const coast = clamp(1 - (172 - lz) / 110, 0, 1);   // 0 inland, 1 on the waterline: the city fades as the surf comes up
  A.city.g.gain.setTargetAtTime((.05 + urban * .09 + Math.min(moving, 12) * .006) * (1 - night * .35) * (1 - coast * .6), n, .8);
  // recorded street traffic and surf, quiet, under the synthesized beds; each loads the first time it is wanted
  if (!A.trafRec && urban * (1 - coast) > .15 && smp('traffic')) A.trafRec = play('traffic', ambBus, { vol: 0, loop: true, from: rnd(0, 20), lp: 6000 });
  if (A.trafRec) A.trafRec.g.gain.setTargetAtTime(S.freeze ? .03 : (.05 + urban * .09) * (1 - coast * .9) * (1 - night * .3) * (S.myCar ? .7 : 1), n, 1);
  if (!A.surfRec && coast > .05 && smp('surf')) A.surfRec = play('surf', A.surf.p, { vol: 0, loop: true, from: rnd(0, 20) });
  if (A.surfRec) A.surfRec.g.gain.setTargetAtTime((S.freeze ? .4 : 1) * coast ** 1.4 * .5, n, .8);
  A.crowd.g.gain.setTargetAtTime(d === 'Downtown' || d === 'Midtown' ? (.012 + .02 * day) * (S.myCar ? .4 : 1) : 0, n, 1);
  A.crowd.f.frequency.setTargetAtTime(480 + Math.sin(t * .7) * 90 + Math.sin(t * 2.3) * 40, n, .3);
  const height = clamp((ly - 8) / 40, 0, 1), exposed = d === 'Coral Strand' || d === 'Sunreach Docks' || d === 'Palmera Heights' ? 1 : .35;
  A.wind.g.gain.setTargetAtTime((.012 + .03 * Math.max(height, exposed * (.5 + .5 * Math.sin(t * .13)))) * (S.myCar ? .5 : 1), n, 1);
  A.wind.f.frequency.setTargetAtTime(330 + 160 * Math.sin(t * .21) + 80 * Math.sin(t * .57), n, .5);
  // surf: each wave builds and breaks every seven seconds or so
  const shore = clamp(1 - (172 - lz) / 110, 0, 1), wave = Math.pow(.5 + .5 * Math.sin(t * .9 + Math.sin(t * .23) * 2), 2.2);
  A.surf.p.positionX.value = lx; A.surf.p.positionY.value = 0; A.surf.p.positionZ.value = Math.max(lz + 20, 174);
  A.surf.g.gain.setTargetAtTime(shore * (.05 + wave * .16) * (A.surfRec ? .45 : 1), n, .25); A.surf.f.frequency.setTargetAtTime(500 + wave * 900, n, .3);
  if (S.freeze && !document.body.classList.contains('cine')) return;
  const tm = k => (T[k] -= dt) < 0, around = (r = 40) => { const a = Math.random() * 6.283, d = rnd(r * .4, r); return [lx + Math.cos(a) * d, lz + Math.sin(a) * d]; };
  const leafy = d === 'Palm Grove' || d === 'Palmera Heights' || d === 'Coral Strand' || parks.some(([cx, cz]) => Math.abs(lx - cx) < 40 && Math.abs(lz - cz) < 40);
  if (tm('bird')) { T.bird = rnd(1.2, leafy ? 4 : 9); if (day > .5) bird(...around(), 7); }
  if (tm('gull')) { T.gull = rnd(4, 11); if (day > .4 && (d === 'Coral Strand' || d === 'Sunreach Docks' || lz > 90)) gull(lx + rnd(-50, 50), Math.max(lz + rnd(10, 50), 140)); }
  if (tm('cricket')) { T.cricket = rnd(.15, .5); if (night > .5 && (leafy || urban < .6)) cricket(...around(25)); }
  if (tm('dog')) { T.dog = rnd(14, 40); if (d === 'Palm Grove' || d === 'Palmera Heights' || d === 'Old Mission') dog(...around(70)); }
  if (tm('ship')) { T.ship = rnd(45, 100); if (lx > 120 && lz > 40) shipHorn(260, 240); }
  if (tm('clank')) { T.clank = rnd(2, 7); if (d === 'Ironworks' || d === 'Port Sunreach' || d === 'Sunreach Docks') { const [x, z] = around(60); metal(at(x, 4, z), rnd(140, 420), rnd(.5, 1.2), .12); noise(at(x, 4, z), .1, 'lowpass', 1500, .2); } }
  if (tm('far')) { T.far = rnd(30, 80); if (S.wanted === 0 && urban > .5) farSiren(...around(220)); }
  if (tm('horn')) { T.horn = rnd(6, 18); if (urban > .7 && day > .3) { const [x, z] = around(90); sfx('horn', x, z); } }
}
function bird(x, z, y) {
  const o = at(x, y, z, .3), base = rnd(2600, 4200), n = 2 + (Math.random() * 5 | 0);
  for (let i = 0; i < n; i++) { const w = i * rnd(.09, .16); tone(o, base * rnd(.9, 1.15), rnd(.05, .11), 'sine', .07, w, base * rnd(.7, 1.4), .01); }
}
function gull(x, z) {
  const o = at(x, 14, z, .3);
  for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) { const w = i * rnd(.28, .4), f = rnd(1100, 1500), k = tone(o, f, .26, 'sawtooth', .025, w, f * .62, .03); }
}
function cricket(x, z) { const o = at(x, .3, z, .1), f = rnd(4300, 4900); for (let i = 0; i < 3; i++) tone(o, f, .025, 'sine', .03, i * .045); }
function dog(x, z) { const o = at(x, .6, z); for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) { const w = i * rnd(.3, .45); noise(o, .14, 'bandpass', rnd(600, 900), .35, w, 3); tone(o, rnd(320, 420), .12, 'sawtooth', .06, w, 220); } }
function shipHorn(x, z) { const o = at(x, 12, z, 1.5); for (const f of [73, 110, 146]) tone(o, f, 3.2, 'sawtooth', .09, 0, f * .99, .3); }
function farSiren(x, z) {
  const o = at(x, 2, z, 1.4), t = now(), osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = 'square';
  for (let i = 0; i < 6; i++) { osc.frequency.setValueAtTime(620, t + i * 1.2); osc.frequency.linearRampToValueAtTime(1100, t + i * 1.2 + .6); osc.frequency.linearRampToValueAtTime(620, t + i * 1.2 + 1.2); }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 7.2); osc.connect(g); g.connect(o); osc.start(t); osc.stop(t + 7.3);
}

// ---------- score under cutscenes ----------
let M = null;
function initScore() { M = { on: false, bar: 0, next: 0 }; }
const SCORE = [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]];
function scoreTick() {
  const cine = document.body.classList.contains('cine'), n = now();
  if (cine !== M.on) { M.on = cine; musicBus.gain.setTargetAtTime(cine ? .5 : 0, n, cine ? .8 : 1.2); if (cine) { M.next = n + .1; } }
  if (!M.on && musicBus.gain.value < .01) return;
  const bar = 4.2, night = nightOf(S.hour) > .5;
  while (M.next < n + .2) {
    const ch = SCORE[M.bar % 4].map(m => m - (night ? 2 : 0)), t = M.next;
    for (const m of ch) for (const det of [-7, 7]) { // slow string pad
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.022, t + 1.4); g.gain.linearRampToValueAtTime(.016, t + bar - .4); g.gain.linearRampToValueAtTime(0, t + bar + .6);
      o.connect(f); f.connect(g); g.connect(musicBus); o.start(t); o.stop(t + bar + .7);
    }
    for (let k = 0; k < 4; k++) { // a soft low pulse and a few high notes
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = mtof(ch[0] - 12); g.gain.setValueAtTime(0, t + k * bar / 4); g.gain.linearRampToValueAtTime(.09, t + k * bar / 4 + .02); g.gain.exponentialRampToValueAtTime(.001, t + k * bar / 4 + .8);
      o.connect(g); g.connect(musicBus); o.start(t + k * bar / 4); o.stop(t + k * bar / 4 + .9);
    }
    if (M.bar % 2) { const m = ch[2 + (M.bar % 2)] + 12, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(m); g.gain.setValueAtTime(0, t + bar / 2); g.gain.linearRampToValueAtTime(.05, t + bar / 2 + .01); g.gain.exponentialRampToValueAtTime(.001, t + bar / 2 + 2); o.connect(g); g.connect(musicBus); const s = ctx.createGain(); s.gain.value = .5; g.connect(s); s.connect(verbSend); o.start(t + bar / 2); o.stop(t + bar / 2 + 2.1); }
    M.bar++; M.next += bar;
  }
}

// ---------- voices ----------
// Each character keeps the same voice. Recorded lines win: list them in assets/voice/lines.json as
// { "Dee|Somebody is feeding them our moves. I think it’s Rico.": "dee-01.mp3", ... } (files in assets/voice/).
const CAST = { Rico: [.82, 1.02, 'm'], Dee: [1.05, 1.03, 'f'], 'Officer Hale': [.68, .93, 'm'], Nico: [1.22, 1.16, 'm'], 'Captain Ortega': [.86, .9, 'm'], Passenger: [1, 1.05, '?'] };
const FEMALE = /female|samantha|victoria|karen|moira|tessa|zira|aria|jenny|susan|hazel|fiona|serena|libby|sonia|natasha|michelle|ava|allison|kate/i;
const MALE = /\bmale|daniel|alex|fred|david|mark|guy|ryan|george|thomas|oliver|arthur|aaron|tom|james|christopher|eric/i;
let lines = {}, voiceOn = localStorage.getItem('sb-voices') !== 'off', cur = null, picked = {};
export const voicesOn = () => voiceOn;
export function toggleVoices() { voiceOn = !voiceOn; localStorage.setItem('sb-voices', voiceOn ? 'on' : 'off'); if (!voiceOn) stopVoice(); return voiceOn; }
async function loadLines() { try { const r = await fetch(new URL('../assets/voice/lines.json', import.meta.url)); if (r.ok) lines = await r.json(); } catch (e) { } }
function pickVoice(who, sex) {
  if (picked[who] !== undefined) return picked[who];
  const all = (speechSynthesis.getVoices() || []).filter(v => /^en/i.test(v.lang)); if (!all.length) return null;
  const used = new Set(Object.values(picked)), pool = all.filter(v => sex === 'f' ? FEMALE.test(v.name) : sex === 'm' ? MALE.test(v.name) && !FEMALE.test(v.name) : true);
  const list = pool.length ? pool : all, v = list.find(v => !used.has(v)) || list[Object.keys(picked).length % list.length];
  return picked[who] = v;
}
export function stopVoice() { if (cur) { cur.done = true; if (cur.el) cur.el.pause(); cur = null; } try { speechSynthesis.cancel(); } catch (e) { } }
// Speak a line. Returns { done } which turns true when the line has been said (at once when nothing can be said).
export function speak(who, text) {
  stopVoice(); const h = { done: false }; cur = h;
  if (!voiceOn) { h.done = true; return h; }
  const file = lines[who + '|' + text];
  if (file && ctx) {
    const el = new Audio(new URL('../assets/voice/' + file, import.meta.url).href); h.el = el; el.onended = el.onerror = () => { h.done = true; };
    try { const src = ctx.createMediaElementSource(el); src.connect(master); } catch (e) { }
    el.play().catch(() => { h.done = true; }); return h;
  }
  if (!('speechSynthesis' in window)) { h.done = true; return h; }
  const [pitch, rate, sex] = CAST[who] || [1, 1, '?'], v = pickVoice(who, sex);
  if (!v) { h.done = true; return h; }
  const u = new SpeechSynthesisUtterance(text.replace(/…/g, '...')); u.voice = v; u.pitch = pitch; u.rate = rate; u.volume = .95;
  u.onend = u.onerror = () => { h.done = true; };
  speechSynthesis.speak(u); setTimeout(() => { h.done = true; }, 4000 + text.length * 120);
  return h;
}
const speaking = () => cur && !cur.done;
// the pause map stops every sound, voices included, and picks them up where they were
export function pauseAudio(on) { if (!ctx) return; if (on) ctx.suspend(); else ctx.resume(); try { on ? speechSynthesis.pause() : speechSynthesis.resume(); } catch (e) { } }

// ---------- per frame ----------
let lastStation = null, echoT = 0;
export function audioTick(t, copDist, cam, cars = []) {
  if (!ctx) return;
  const dt = Math.min(.1, t - (audioTick.t || t)) || .016; audioTick.t = t;
  if (cam) {
    const L = ctx.listener, d = cam.getWorldDirection(audioTick.v || (audioTick.v = cam.position.clone()));
    lx = cam.position.x; lz = cam.position.z;
    if (L.positionX) { L.positionX.value = lx; L.positionY.value = cam.position.y; L.positionZ.value = lz; L.forwardX.value = d.x; L.forwardY.value = d.y; L.forwardZ.value = d.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(lx, cam.position.y, lz); L.setOrientation(d.x, d.y, d.z, 0, 1, 0); }
    if ((echoT -= dt) < 0) { echoT = .5; here = district(lx, lz); echo = ECHO[here] ?? .3; }
  }
  const n = now(), talk = speaking() ? 1 : 0;
  radioTick(); engineTick(dt); trafficTick(dt, cars, t); feetTick(dt); ambTick(dt, cars, t, cam ? cam.position.y : 2); scoreTick();
  // voices duck everything else
  ambBus.gain.setTargetAtTime((talk ? .45 : 1) * (S.inside ? .1 : 1), n, .2);   // indoors the street is a murmur through the window
  musicBus.gain.setTargetAtTime(M.on ? (talk ? .28 : .5) : 0, n, .4); engBus.gain.setTargetAtTime(talk ? .45 : .8, n, .2);
  synthTalk(dt, cars); radioBus.gain.setTargetAtTime(S.myCar && S.station >= 0 && !S.freeze ? (talk || synthDJ ? .12 : .32) : 0, n, .3);
  if (S.myCar && S.station !== lastStation && lastStation !== null) sfx('static'); lastStation = S.myCar ? S.station : null;
}

// ---------- radio talk: the DJ between songs, adverts, news flashes ----------
// After a recorded song ends the DJ may talk (back-announce, an advert or the news, then into the next song);
// on the synthesized station the DJ talks over the music every few minutes, with the music ducked. A recorded
// read in assets/voice/lines.json wins over the speech voice and plays through the car radio.
const pickL = a => a[Math.floor(Math.random() * a.length)];
const tod = () => { const h = S.hour ?? 12; return h < 5 || h >= 21 ? 'tonight' : h < 12 ? 'this morning' : h < 17 ? 'this afternoon' : 'this evening'; };
const fill = t => t.replace('{time}', tod()).replace('{place}', here);
let heat = 0, lastCars = [], synthDJ = null, synthT = 70;
export const radioLog = [];
export const radioBreak = (i, short) => !!djBreak(i, () => { }, short);
function sayRadio(who, sex, pitch, rate, text, done) {
  const h = { done: false, cancel() { if (h.done) return; h.done = true; if (h.el) h.el.pause(); else try { speechSynthesis.cancel(); } catch (e) { } } };
  const fin = () => { if (!h.done) { h.done = true; done(); } }, file = lines[who + '|' + text];
  radioLog.push(who + ': ' + text); if (radioLog.length > 30) radioLog.shift();
  if (file && ctx) {
    const el = new Audio(new URL('../assets/voice/' + file, import.meta.url).href); h.el = el; el.onended = el.onerror = fin;
    try { ctx.createMediaElementSource(el).connect(radioBus); } catch (e) { } el.play().catch(fin); return h;
  }
  const v = 'speechSynthesis' in window && pickVoice('radio:' + who, sex);
  if (!v) { setTimeout(fin, 0); return h; }
  const u = new SpeechSynthesisUtterance(text); u.voice = v; u.pitch = pitch; u.rate = rate; u.volume = .8; u.onend = u.onerror = fin;
  speechSynthesis.speak(u); setTimeout(fin, 3000 + text.length * 110); return h;
}
// a break: a list of [who, sex, pitch, rate, text] said one after another; null when there is nothing to say
function djBreak(i, then, short) {
  const dj = DJS.find(d => d.station === STATIONS[i].name);
  if (!dj || !voiceOn || speaking() || Math.random() < (short ? 0 : .3)) return null;
  const me = [dj.who, dj.sex, dj.pitch, dj.rate], q = [[...me, fill(pickL(dj.intro))]];
  if (!short) {
    const news = heat > 0 ? pickL(NEWS.chase) : lastCars.some(c => c.dead && Math.hypot(c.x - lx, c.z - lz) < 150) ? pickL(NEWS.fire) : null;
    if (news) q.push(['News', 'f', 1, 1.02, fill(news)]); else if (Math.random() < .55) q.push(['Ad', 'm', 1.12, 1.1, pickL(ADS)]); else if (Math.random() < .3) q.push(['News', 'f', 1, 1.02, fill(pickL(NEWS.calm))]);
    q.push([...me, pickL(dj.outro)]);
  }
  const B = { cur: null, done: false, cancel() { B.done = true; B.cur?.cancel(); } };
  const next = () => { if (B.done) return; if (!q.length || speaking()) { B.done = true; then(); return; } const [w, sx, p, r, t] = q.shift(); B.cur = sayRadio(w, sx, p, r, t, next); };
  next(); return B;
}
// the station without recorded songs: the DJ over the beat now and then; also keeps track of police heat for the news
function synthTalk(dt, cars) {
  lastCars = cars; heat = S.wanted >= 2 ? 90 : Math.max(0, heat - dt);
  const on = S.myCar && S.station >= 0 && !S.freeze && !STATIONS[S.station].tracks;
  if (synthDJ && (!on || synthDJ.st !== S.station)) { synthDJ.cancel(); synthDJ = null; }
  if (synthDJ && synthDJ.done) synthDJ = null;
  if (!on || synthDJ) return;
  if ((synthT -= dt) < 0) { synthT = rnd(110, 200); const b = djBreak(S.station, () => { }, Math.random() < .6); if (b) { b.st = S.station; synthDJ = b; } }
}

// ---------- radio sequencer ----------
let nextT = 0, stepN = 0;
const MEL = [0, 2, 4, 7, 9, 12];
function note(m, t, dur, type, vol, cut) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = type; o.frequency.value = mtof(m);
  f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(f); f.connect(g); g.connect(radioBus); o.start(t); o.stop(t + dur + .05);
}
function drum(kind, t, vol) {
  if (kind === 'k') { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .25); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(radioBus); o.start(t); o.stop(t + .32); return; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf;
  f.type = kind === 'h' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'h' ? 7000 : 1800; const d = kind === 'h' ? .05 : kind === 'o' ? .18 : .16;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f); f.connect(g); g.connect(radioBus); s.start(t); s.stop(t + d + .02);
}
// ---------- recorded radio: tracks on two stations, streamed when the station is first tuned ----------
// Sunreach FM plays tracks from David KBD's Pink Bloom pack (CC BY 4.0), Low Tide Radio a lo-fi track by
// omfgdude (CC0); credits in assets/radio/README.md. Ironworks 104 stays synthesized. While a track is loading,
// or if it fails, the synthesized station plays instead.
const RADIO = [];
function radioTick() {
  const want = S.myCar && S.station >= 0 && !S.freeze && STATIONS[S.station].tracks ? S.station : -1;
  for (let i = 0; i < STATIONS.length; i++) {
    const r = RADIO[i];
    if (i !== want) { if (r && r.talk) { r.talk.cancel(); r.talk = null; r.el.src = r.list[r.k]; } if (r && !r.el.paused) r.el.pause(); continue; }
    if (!r) {
      const el = new Audio(), list = STATIONS[i].tracks; el.preload = 'auto';
      // each station starts somewhere in its playlist, as if it had been on air all along
      const st = RADIO[i] = { el, list, k: Math.floor(Math.random() * list.length), failed: 0 };
      const go = () => { st.talk = null; el.src = list[st.k]; el.play().catch(() => { }); };
      el.onended = () => { st.k = (st.k + 1) % list.length; st.talk = djBreak(i, go) || null; if (!st.talk) go(); };
      el.onerror = () => { if (++st.failed < list.length) { st.k = (st.k + 1) % list.length; el.src = list[st.k]; el.play().catch(() => { }); } };
      try { ctx.createMediaElementSource(el).connect(radioBus); } catch (e) { st.failed = 99; }
      el.src = list[st.k]; el.addEventListener('loadedmetadata', () => { if (!st.started) { st.started = true; el.currentTime = Math.random() * Math.max(0, el.duration - 30); } }, { once: true });
    }
    const st = RADIO[i]; if (st.failed < st.list.length && st.el.paused && !st.talk) st.el.play().catch(() => { });
  }
}
// the recorded station is on air (so the sequencer stays quiet)
const radioLive = () => { const r = RADIO[S.station]; return !!r && (!!r.talk || !r.el.paused && r.el.readyState >= 3 && r.failed < r.list.length); };
function schedule() {
  if (!ctx || !S.myCar || S.station < 0 || radioLive()) { nextT = 0; return; }
  const st = STATIONS[S.station], sp = 60 / st.bpm / 4;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + .05;
  while (nextT < ctx.currentTime + .12) {
    const s = stepN % 16, bar = Math.floor(stepN / 16), ch = st.prog[bar % 4], t = nextT + (st.style === 'lofi' && s % 2 ? sp * .18 : 0);
    const seed = (bar % 8) * 16 + s, r = Math.abs(Math.sin(seed * 12.9898 + S.station * 7.1) * 43758.5453) % 1;
    if (st.style === 'pop') {
      if (s === 0 || s === 8 || s === 10) drum('k', t, .5); if (s === 4 || s === 12) drum('s', t, .25); if (s % 2 === 0) drum('h', t, .07);
      if ([0, 3, 6, 8, 11, 14].includes(s)) note(ch[0] - 12, t, sp * 2, 'sawtooth', .12, 500);
      if (s === 0 || s === 8) ch.forEach(n => note(n, t, sp * 6, 'sawtooth', .035, 1600));
      if (s % 2 === 0 && r > .45) note(ch[0] + 12 + MEL[Math.floor(r * 100) % 6], t, sp * 2, 'square', .035, 2400);
    } else if (st.style === 'lofi') {
      if (s === 0 || s === 10) drum('k', t, .4); if (s === 4 || s === 12) drum('s', t, .12); if (s % 2 === 0) drum('h', t, .04);
      if (s === 0 || s === 7) note(ch[0] - 12, t, sp * 5, 'triangle', .16, 400);
      if (s === 0) ch.forEach(n => note(n, t, sp * 15, 'sine', .05, 1200));
      if (r > .7 && s % 2 === 0) note(ch[1] + 12 + MEL[Math.floor(r * 100) % 6], t, sp * 3, 'triangle', .05, 1800);
    } else {
      if (s % 4 === 0) drum('k', t, .55); if (s % 4 === 2) drum('o', t, .07); if (s === 4 || s === 12) drum('s', t, .15); drum('h', t, .03);
      if (s % 4 === 2) note(ch[0] - 12, t, sp * 1.5, 'sawtooth', .13, 700);
      if (s === 3 || s === 11 || (s === 14 && r > .5)) ch.forEach(n => note(n, t, sp * 1.5, 'square', .03, 1400 + (bar % 4) * 500));
    }
    nextT += sp; stepN++;
  }
}
