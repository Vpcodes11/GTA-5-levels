// Benchmark mode: open the game with ?bench (optionally &q=low|medium|high, &hour=21, &weather=rain|fog) and it
// drives the same loop every time: south through Downtown, west past the Midtown edge, north up the Old Mission
// side and back east along the beach road (about 880 m, a minute). Traffic and people run as normal; nothing is
// saved and no mission starts. It shows the frame rate while it drives, then a results card with the average and
// 1%-low frame rate, frame times, draw calls, triangles and the GPU, with buttons to copy or download the JSON.
// The results are also left on window.__bench for scripts.
import { S } from './state.js';
import { renderer, nodeX, nodeZ, LO } from './world.js';
import { makeCar, enterCar } from './cars.js';
import { Q, QS } from './quality.js';

const SPEED = 15, WARM = 4;
// the loop, by road-grid node: the car keeps to the right-hand lane (LO from the centre line)
const NODES = [[4, 6], [4, 1], [1, 1], [1, 6], [4, 6]].map(([i, k]) => [nodeX(i), nodeZ(k)]);
const legs = NODES.slice(1).map((b, i) => { const a = NODES[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, len, fx: (b[0] - a[0]) / len, fz: (b[1] - a[1]) / len }; });
const TOTAL = legs.reduce((s, l) => s + l.len, 0);
const area = (x, z) => Math.abs(x) < 90 && z > -112 && z < 92 ? 'Downtown' : x < -60 && z > 40 ? 'Old Mission' : z > 92 ? 'Beach road' : 'Midtown edge';
function at(d) { // position and heading d metres along the loop, in the right-hand lane
  d = ((d % TOTAL) + TOTAL) % TOTAL; let i = 0; while (d > legs[i].len) d -= legs[i++].len;
  const L = legs[i];
  return { x: L.a[0] + L.fx * d - L.fz * LO, z: L.a[1] + L.fz * d + L.fx * LO, h: Math.atan2(L.fx, L.fz) };
}
function gpu() {
  try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { return 'unknown'; }
}
// wait until the page has stopped fetching models and textures (3 s with no new request), at most 90 s
function settled() {
  return new Promise(res => { let n = -1, quiet = 0; const t0 = performance.now();
    const tick = () => { const m = performance.getEntriesByType('resource').length; quiet = m === n ? quiet + .5 : 0; n = m;
      if (quiet >= 3 || performance.now() - t0 > 90000) res(); else setTimeout(tick, 500); }; tick(); });
}

export async function startBench() {
  const qp = new URLSearchParams(location.search), box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99;padding:10px 14px;border-radius:10px;background:rgba(10,14,20,.78);color:#f1f4f7;font:14px/1.45 system-ui,sans-serif;max-width:min(420px,calc(100vw - 24px));white-space:pre-wrap';
  const STEP = +qp.get('benchstep') || 0; // metres per frame instead of real time (for slow test machines)
  document.body.appendChild(box); box.textContent = 'Benchmark: waiting for the city to finish loading…';
  await settled();
  const loadMs = Math.round(performance.now());
  document.getElementById('start').hidden = true;
  S.hour = qp.has('hour') ? +qp.get('hour') : 13; S.lookIdle = 9;
  const p0 = at(0), car = makeCar(p0.x, p0.z, p0.h, 'parked', 0x2f6db3); enterCar(car);
  renderer.info.autoReset = false;
  const frames = [], calls = [], tris = [], byArea = {};
  let d = 0, last = 0, warm = WARM, liveT = 0;
  const done = () => {
    const ms = frames.slice().sort((a, b) => a - b), n = ms.length, avg = ms.reduce((s, v) => s + v, 0) / n;
    const pct = q => ms[Math.min(n - 1, Math.floor(n * q))], mean = a => Math.round(a.reduce((s, v) => s + v, 0) / a.length);
    const r = {
      fpsAvg: +(1000 / avg).toFixed(1), fps1Low: +(1000 / pct(.99)).toFixed(1), msMedian: +pct(.5).toFixed(1), ms99: +pct(.99).toFixed(1), msMax: +ms[n - 1].toFixed(1),
      frames: n, seconds: +(frames.reduce((s, v) => s + v, 0) / 1000).toFixed(1), drawCalls: mean(calls), trianglesM: +(mean(tris) / 1e6).toFixed(2),
      byArea: Object.fromEntries(Object.entries(byArea).map(([k, a]) => [k, +(1000 / (a.reduce((s, v) => s + v, 0) / a.length)).toFixed(1)])),
      loadSeconds: +(loadMs / 1000).toFixed(1), quality: Q.level, preset: QS(), hour: S.hour, weather: qp.get('weather') || 'clear',
      gpu: gpu(), screen: `${innerWidth}x${innerHeight} @${devicePixelRatio}`, userAgent: navigator.userAgent, date: new Date().toISOString(),
    };
    window.__bench = r; renderer.info.autoReset = true;
    const json = JSON.stringify(r, null, 2);
    box.innerHTML = '';
    const h = document.createElement('div'); h.style.cssText = 'font-weight:600;font-size:16px;margin-bottom:4px'; h.textContent = `Benchmark: ${r.fpsAvg} fps average, ${r.fps1Low} fps 1% low`; box.appendChild(h);
    const t = document.createElement('div');
    t.textContent = `Frame time: ${r.msMedian} ms median, ${r.ms99} ms 99th pct, ${r.msMax} ms worst\nDraw calls ${r.drawCalls}, triangles ${r.trianglesM}M\nBy area: ${Object.entries(r.byArea).map(([k, v]) => k + ' ' + v).join(', ')}\nLoad ${r.loadSeconds} s · quality ${r.quality} · ${r.screen}\n${r.gpu}`;
    box.appendChild(t);
    const bt = (label, f) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'margin:8px 8px 0 0;padding:6px 12px;border:0;border-radius:6px;background:#f1f4f7;color:#111;font:inherit;cursor:pointer'; b.onclick = f; box.appendChild(b); return b; };
    bt('Download JSON', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = `sunreach-bench-${r.quality}-${Date.now()}.json`; a.click(); });
    const cp = bt('Copy', () => navigator.clipboard?.writeText(json).then(() => { cp.textContent = 'Copied'; }, () => { }));
    bt('Run again', () => location.reload());
  };
  const tick = ts => {
    const dt = last ? ts - last : 16.7; last = ts;
    const info = renderer.info.render;
    if (warm > 0) warm -= dt / 1000;
    else { frames.push(dt); calls.push(info.calls); tris.push(info.triangles); const a = area(car.x, car.z); (byArea[a] = byArea[a] || []).push(dt); d += STEP || SPEED * Math.min(dt, 100) / 1000; }
    renderer.info.reset();
    // drive: put the car on the loop, a little ahead of where it is, and keep the camera behind it
    const p = at(d), q = at(d + 6); car.x = p.x; car.z = p.z; car.h = Math.atan2(q.x - p.x, q.z - p.z); car.v = warm > 0 ? 0 : SPEED; car.sa = 0; car.yv = 0;
    S.yaw = car.h + Math.PI; S.pitch = .2; S.lookIdle = 9;
    if ((liveT -= dt) < 0 && frames.length) { liveT = 250; const k = frames.slice(-30), f = 1000 / (k.reduce((s, v) => s + v, 0) / k.length);
      box.textContent = `Benchmark  ${f.toFixed(0)} fps  ·  ${Math.round(100 * d / TOTAL)}%  ·  ${area(car.x, car.z)}\n${info.calls} draw calls · ${(info.triangles / 1e6).toFixed(1)}M triangles`; }
    if (warm > 0 && !frames.length) box.textContent = 'Benchmark: warming up…';
    if (d >= TOTAL) return done();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
