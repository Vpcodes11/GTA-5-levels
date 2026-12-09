// A short drive-through of the Old Mission block for a video: southbound on Cormorant Ave, right onto Strand Blvd,
// along the beach past the café corner. Canvas frames (no HUD, no sound) every 0.25 s; ffmpeg joins them.
// Run: node tests/old-mission-drive-clip.js <outdir> [hour, default 18.4]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', HOUR = '18.4'] = process.argv.slice(2), DT = 1 / 30;
(async () => {
  const { b, p } = await H.open({ wait: 5000, q: '?q=low', manualFrames: true, w: +process.env.W || 640, h: +process.env.HH || 360 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars && window.__assets, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  await p.evaluate(async ([HOUR, DT]) => {
    window.W = await import('/js/world.js'); const C = await import('/js/cars.js'), g = __game, S = g.S, base = g.camera.constructor.prototype.lookAt;
    const R = [[-107.5, 40], [-107.5, 103], [-111, 107.5], [-160, 107.5]], SPEED = 9;
    const segs = []; let tot = 0; for (let i = 1; i < R.length; i++) { const l = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); segs.push([R[i - 1], R[i], tot, l]); tot += l; }
    const at = d => { for (const [a, b2, s, l] of segs) if (d <= s + l || b2 === R.at(-1)) { const f = Math.min(1, (d - s) / l); return [a[0] + (b2[0] - a[0]) * f, a[1] + (b2[1] - a[1]) * f, Math.atan2(b2[0] - a[0], b2[1] - a[1])]; } };
    g.begin(false); g.pl.g.visible = false; S.hour = HOUR; S.pos.set(-112, 0, 80);
    const r0 = Math.random; Math.random = () => .1; const car = C.makeCar(R[0][0], R[0][1], 0, 'parked', 0x2b4c7e); Math.random = r0; C.enterCar(car);
    const om = await import('/js/oldMission.js'); for (let k = 0; k < 60 && om.omStats.bays < 2; k++) { await new Promise(r => setTimeout(r, 500)); g.step(DT); }
    window.__d = { t: 0, h: 0, cam: [[0, 0, 0], [0, 0, 0]] };
    g.camera.lookAt = function () { this.position.set(...__d.cam[0]); return base.call(this, ...__d.cam[1]); };
    window.__tick = n => { const D = __d; for (let i = 0; i < n; i++) { D.t += DT; S.hour = HOUR; const [x, z, h] = at(D.t * SPEED); D.h += Math.atan2(Math.sin(h - D.h), Math.cos(h - D.h)) * Math.min(1, DT * 3);
      car.x = x; car.z = z; car.h = D.h; car.v = SPEED; const fx = Math.sin(D.h), fz = Math.cos(D.h); D.cam = [[x - fx * 7.5, 2.7, z - fz * 7.5], [x + fx * 8, 1.6, z + fz * 8]]; g.step(DT); car.x = x; car.z = z; car.h = D.h; } };
  }, [+HOUR, DT]);
  // START=n: pick up at frame n (software GL runs out of memory after about 30 frames; the drive replays exactly)
  let k = +process.env.START || 0;
  for (let i = 0; i < k; i++) await p.evaluate(DT => __tick(Math.round(.25 / DT)), DT);
  try {
    for (; k < 56; k++) {
      const u = await p.evaluate(DT => { __tick(Math.round(.25 / DT)); __frame(); return W.renderer.domElement.toDataURL('image/jpeg', .85); }, DT);
      fs.writeFileSync(`${out}/clip_${String(k).padStart(3, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
    }
  } catch (e) { console.log('stopped at frame', k, e.message.split('\n')[0]); }
  console.log('frames', k); await b.close().catch(() => {});
})();
