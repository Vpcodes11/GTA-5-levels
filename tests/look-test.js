// The overall look through the game's own camera (HUD not included): VIEW=street|drive|sea|night|hill, Q=low|medium|high.
// One view per browser (software GL runs out of memory on more). Run: node tests/look-test.js <outdir> [tag]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', tag = 'look'] = process.argv.slice(2), VIEW = process.env.VIEW || 'street';
const V = { street: [12.5, 24, 9, Math.PI, .12, 'walk'], drive: [17.5, 22, 70, Math.PI, .1, 'car'], sea: [18.4, 10, 140, Math.PI, .05, 'walk'], sun: [17.6, 22, 60, Math.PI * .5, .1, 'walk'], glass: [14, 60, 40, -2.3, .35, 'walk'], night: [22, 22, 70, Math.PI, .12, 'car'], hill: [16, 0, -230, 0, -.05, 'walk'], hilldark: [21.6, 0, -230, 0, -.05, 'walk'], skyline: [17.2, 22, 100, 0, .02, 'walk'], hillnight: [21.5, 22, 100, 0, .02, 'walk'], over: [16, 90, 40, .3, -.05, 'walk'], north: [16.5, 22, -205, 0, .12, 'walk'], northnight: [21.5, 22, -205, 0, .12, 'walk'] };
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium') + (process.env.EXTRA || ''), manualFrames: true, w: +process.env.W || 800, h: +process.env.HH || 450 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  const [hour, x, z, yaw, pitch, mode] = V[VIEW];
  await p.evaluate(([hour, x, z, yaw, pitch, mode]) => { const g = __game, S = g.S; g.begin(false); S.hour = hour; S.pos.set(x, .2, z); S.yaw = yaw; S.pitch = pitch;
    if (mode === 'car') { const c = g.cars.filter(c => !c.police && !c.heavy && c.style !== 'bus').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; c.x = x; c.z = z; c.h = Math.PI; c.v = 0; S.pos.set(x + 2, .2, z); g.enterCar ? g.enterCar(c) : null; window.__car = c; } }, [hour, x, z, yaw, pitch, mode]);
  for (let k = 0; k < 8; k++) await p.evaluate(([h, m]) => { const g = __game; for (let i = 0; i < 20; i++) { if (m === 'car' && g.S.myCar) { g.S.myCar.v = 9; } g.step(.033); } g.S.hour = h; }, [hour, mode]);
  const u = await p.evaluate(() => { __frame(); return document.querySelector('canvas').toDataURL('image/jpeg', .9); });
  fs.writeFileSync(`${out}/${tag}_${VIEW}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
  console.log(VIEW, await p.evaluate(() => [!!__game.S.myCar, __game.S.pos.x.toFixed(0), __game.S.pos.z.toFixed(0)].join(' ')), 'errors', errs.slice(0, 4)); await b.close();
})();
