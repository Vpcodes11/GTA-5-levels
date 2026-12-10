// An aerial look at the city (roofs, skyline, hills behind) through a fixed camera. CAM='[[x,y,z],[x,y,z]]' overrides.
// Run: node tests/aerial-test.js <outdir> [tag] [hour]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', tag = 'aerial', HOUR = '16.5'] = process.argv.slice(2);
const cam = process.env.CAM ? JSON.parse(process.env.CAM) : [[-60, 70, 170], [70, 15, -60]];
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true, w: +process.env.W || 800, h: +process.env.HH || 450 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  await p.evaluate(([h, cam]) => { const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = cam;
    g.camera.lookAt = function () { this.position.set(...__cam[0]); return base.call(this, ...__cam[1]); };
    g.begin(false); g.S.hour = h; g.S.pos.set(cam[1][0], 0, cam[1][2]); }, [+HOUR, cam]);
  for (let k = 0; k < 6; k++) await p.evaluate(h => { for (let i = 0; i < 20; i++) __game.step(.033); __game.S.hour = h; }, +HOUR);
  const u = await p.evaluate(() => { __frame(); return document.querySelector('canvas').toDataURL('image/jpeg', .9); });
  fs.writeFileSync(`${out}/${tag}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log('errors', errs.slice(0, 4)); await b.close();
})();
