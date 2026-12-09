// A fixed 45-second dusk drive for before/after comparisons: from the bus stop on Sunreach Ave, past the downtown
// corner at Coral St, south to the coast road and east along the beach. The car is moved along the route at a set
// speed (no physics), the chase camera is fixed to it, and the clock stays at 18:20, so only the look and sound change.
// Run: node tests/dusk-drive-test.js <outdir> <tag> [quality] [times]
//   times: comma-separated seconds into the drive to capture (default 3,15,24,35,44)
// Software GL runs out of memory after a few captures, so run a few times per browser (the drive replays exactly).
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', tag = 'drive', Q = 'low', T0 = '3,15,24,35,44'] = process.argv.slice(2);
const TIMES = T0.split(',').map(Number), HOUR = 18.33, DT = 1 / 30;
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + Q, manualFrames: true, w: +process.env.W || 960, h: +process.env.HH || 540 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars && window.__assets, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  await p.evaluate(async ([HOUR, DT]) => {
    const W = await import('/js/world.js'), C = await import('/js/cars.js'); window.W = W;
    const g = __game, S = g.S, base = g.camera.constructor.prototype.lookAt;
    // route: polyline of [x, z]; speed in m/s
    const R = [[24.5, -58], [24.5, 104], [30, 108.5], [230, 108.5]], SPEED = 8.4;
    const segs = []; let tot = 0; for (let i = 1; i < R.length; i++) { const l = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); segs.push([R[i - 1], R[i], tot, l]); tot += l; }
    const at = d => { for (const [a, b, s, l] of segs) if (d <= s + l || b === R.at(-1)) { const f = Math.min(1, (d - s) / l); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1])]; } };
    g.begin(false); S.hour = HOUR; g.pl.g.visible = false;
    const rnd0 = Math.random; Math.random = () => .1;                  // the traffic mix's first pick: a sedan
    const car = C.makeCar(R[0][0], R[0][1], Math.PI * 0, 'parked', 0x9a1c22); Math.random = rnd0; C.enterCar(car);
    window.__drive = { t: 0, car, at, SPEED, cam: { pos: [0, 0, 0], at: [0, 0, 0] }, h: 0 };
    g.camera.lookAt = function () { const D = __drive; this.position.set(...D.cam.pos); return base.call(this, ...D.cam.at); };
    window.__tick = n => { const D = __drive;
      for (let i = 0; i < n; i++) {
        D.t += DT; S.hour = HOUR;
        const [x, z, h] = at(D.t * D.SPEED); D.h += Math.atan2(Math.sin(h - D.h), Math.cos(h - D.h)) * Math.min(1, DT * 3);
        car.x = x; car.z = z; car.h = D.h; car.v = D.SPEED; car.sa = 0;
        const fx = Math.sin(D.h), fz = Math.cos(D.h); D.cam.pos = [x - fx * 8.5, 3.1, z - fz * 8.5]; D.cam.at = [x + fx * 6, 1.1, z + fz * 6];
        g.step(DT); car.x = x; car.z = z; car.h = D.h;
      } };
  }, [HOUR, DT]);
  const rows = [];
  for (const t of TIMES) {
    // advance in short slices (one long page call stalls the software GPU process)
    while (await p.evaluate(t => __drive.t < t - 1e-6, t)) await p.evaluate(([t, DT]) => __tick(Math.min(60, Math.round((t - __drive.t) / DT))), [t, DT]);
    const r = await p.evaluate(() => { const inf = W.renderer.info; inf.autoReset = false; const ms = [];
      let calls = 0, tris = 0; for (let i = 0; i < 4; i++) { inf.reset(); const t0 = performance.now(); __frame(); W.renderer.getContext().finish(); ms.push(performance.now() - t0); calls = inf.render.calls; tris = inf.render.triangles; }
      ms.shift(); ms.sort((a, b) => a - b);
      const u = W.renderer.domElement.toDataURL('image/jpeg', .9), c = __drive.car; return { ms: +ms[1].toFixed(1), calls, tris, u, x: +c.x.toFixed(1), z: +c.z.toFixed(1) }; });
    fs.writeFileSync(`${out}/${tag}_${Q}_${String(t).padStart(2, '0')}s.jpg`, Buffer.from(r.u.split(',')[1], 'base64'));
    delete r.u; rows.push({ t, ...r }); console.log('frame', JSON.stringify({ t, ...r }));
  }
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
