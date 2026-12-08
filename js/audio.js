// All sound is synthesized live with Web Audio: engine, siren, effects and three original radio stations.
import { S, plPos } from './state.js';
import { clamp } from './util.js';

let ctx = null, master, sfxBus, radioBus, noiseBuf, eng1, eng2, engFilter, engGain, sirOsc, sirGain;
export const STATIONS = [
  { name: 'Sunreach FM', bpm: 104, style: 'pop', prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] },
  { name: 'Low Tide Radio', bpm: 78, style: 'lofi', prog: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 60, 64, 67]] },
  { name: 'Ironworks 104', bpm: 126, style: 'techno', prog: [[45, 48, 52], [45, 48, 52], [41, 45, 48], [43, 47, 50]] },
];
export const stationName = () => S.station < 0 ? 'Radio off' : STATIONS[S.station].name;

export function initAudio() {
  if (ctx) { ctx.resume && ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
  master = ctx.createGain(); master.gain.value = .8; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = .9; sfxBus.connect(master);
  radioBus = ctx.createGain(); radioBus.gain.value = 0; radioBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // engine
  eng1 = ctx.createOscillator(); eng1.type = 'sawtooth'; eng2 = ctx.createOscillator(); eng2.type = 'square';
  engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 500;
  engGain = ctx.createGain(); engGain.gain.value = 0;
  eng1.connect(engFilter); eng2.connect(engFilter); engFilter.connect(engGain); engGain.connect(master); eng1.start(); eng2.start();
  // siren
  sirOsc = ctx.createOscillator(); sirOsc.type = 'triangle'; sirGain = ctx.createGain(); sirGain.gain.value = 0;
  sirOsc.connect(sirGain); sirGain.connect(master); sirOsc.start();
  setInterval(schedule, 25);
}

function noise(dur, type, freq, vol, when = 0) {
  const t = ctx.currentTime + when, s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + .05);
}
function tone(freq, dur, type, vol, when = 0, to) {
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + .05);
}
// play an effect; x,z give its position so distant sounds are quieter
export function sfx(kind, x, z) {
  if (!ctx) return;
  let v = 1; if (x !== undefined) { const p = plPos(); v = 1 / (1 + Math.hypot(x - p.x, z - p.z) / 14); }
  if (v < .03) return;
  if (kind === 'shot') { noise(.18, 'lowpass', 2600, .9 * v); tone(140, .12, 'sine', .6 * v, 0, 50); }
  else if (kind === 'smg') { noise(.1, 'lowpass', 3200, .6 * v); tone(160, .07, 'sine', .4 * v, 0, 60); }
  else if (kind === 'punch') { tone(110, .12, 'sine', .7 * v, 0, 50); noise(.06, 'lowpass', 900, .4 * v); }
  else if (kind === 'crash') { noise(.45, 'lowpass', 700, .9 * v); tone(70, .3, 'sine', .5 * v, 0, 35); }
  else if (kind === 'boom') { noise(1.6, 'lowpass', 380, 1.2 * v); tone(60, 1, 'sine', .9 * v, 0, 25); }
  else if (kind === 'hit') { noise(.08, 'bandpass', 1400, .5 * v); }
  else if (kind === 'cash') { tone(988, .12, 'square', .12); tone(1319, .25, 'square', .12, .09); }
  else if (kind === 'pass') { [523, 659, 784, 1047].forEach((f, i) => tone(f, .35, 'triangle', .25, i * .12)); }
  else if (kind === 'fail') { [392, 330, 262].forEach((f, i) => tone(f, .4, 'triangle', .25, i * .18)); }
  else if (kind === 'beep') { tone(660, .15, 'square', .12); }
  else if (kind === 'go') { tone(1320, .4, 'square', .14); }
  else if (kind === 'door') { noise(.12, 'lowpass', 500, .5); }
  else if (kind === 'click') { tone(1800, .03, 'square', .08); }
}

// per-frame engine, siren and radio levels
export function audioTick(t, copDist) {
  if (!ctx) return;
  const now = ctx.currentTime, c = S.myCar;
  if (c) {
    const sp = Math.abs(c.v), gear = Math.min(4, Math.floor(sp / 9)), rpm = .25 + ((sp - gear * 9) / 9) * .75;
    eng1.frequency.setTargetAtTime(40 + rpm * 90 + gear * 6, now, .05); eng2.frequency.setTargetAtTime(20 + rpm * 45 + gear * 3, now, .05);
    engFilter.frequency.setTargetAtTime(300 + rpm * 900, now, .05); engGain.gain.setTargetAtTime(.05 + rpm * .05, now, .1);
  } else engGain.gain.setTargetAtTime(0, now, .1);
  const sv = S.wanted > 0 ? .07 * clamp(1 - copDist / 110, 0, 1) : 0;
  sirGain.gain.setTargetAtTime(sv, now, .1); sirOsc.frequency.setTargetAtTime(650 + 350 * Math.abs(Math.sin(t * 2.2)), now, .02);
  radioBus.gain.setTargetAtTime(c && S.station >= 0 && !S.freeze ? .32 : 0, now, .3);
}

// ---------- radio sequencer ----------
let nextT = 0, stepN = 0;
const MEL = [0, 2, 4, 7, 9, 12];
function note(m, t, dur, type, vol, cut) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = type; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
  f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(f); f.connect(g); g.connect(radioBus); o.start(t); o.stop(t + dur + .05);
}
function drum(kind, t, vol) {
  if (kind === 'k') { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .25); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(radioBus); o.start(t); o.stop(t + .35); return; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf;
  f.type = kind === 'h' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'h' ? 7000 : 1800; const d = kind === 'h' ? .05 : kind === 'o' ? .18 : .16;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f); f.connect(g); g.connect(radioBus); s.start(t); s.stop(t + d + .02);
}
function schedule() {
  if (!ctx || !S.myCar || S.station < 0) { nextT = 0; return; }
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
