// Night lighting: lamp pools, lamp shafts and traffic headlight beams. Prints the counts, then looks down a street
// at night from the pavement. OFF=1 renders the same view with the new lighting switched off (the before shot).
// Run: node tests/night-lights-test.js <outdir> [hour, default 22]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', HOUR = '22'] = process.argv.slice(2), OFF = !!process.env.OFF, CHASE = !!process.env.CHASE;
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=low' + (process.env.WEATHER ? '&weather=' + process.env.WEATHER : ''), manualFrames: true, w: +process.env.W || 640, h: +process.env.HH || 360 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log(await p.evaluate(async h => {
    window.W = await import('/js/world.js'); const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = { on: false, pos: [0, 0, 0], at: [0, 0, 0] };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    g.begin(false); g.S.hour = h; g.S.pos.set(24, 0, 40);
    window.NL = await import('/js/nightLights.js'); return 'started';
  }, +HOUR));
  if (CHASE) await p.evaluate(() => { window.__CHASE = 1; });
  for (let k = 0; k < 12; k++) await p.evaluate(h => { for (let i = 0; i < 30; i++) __game.step(.033); __game.S.hour = h; }, +HOUR);
  const r = await p.evaluate(async off => {
    NL.nightLightsOn(!off); const P = +(window.__P || 0);
    // stand on the kerb and look down the avenue, traffic coming both ways
    __cam.on = true; __cam.pos = [20.5, 1.5, 60]; __cam.at = [22.5, .6, -60];
    if (window.__CHASE) { const C = (await import('/js/cars.js')).cars.filter(c => c.driver && !c.dead && c.v > 4).sort((a, b) => Math.hypot(a.x - 24, a.z - 40) - Math.hypot(b.x - 24, b.z - 40))[0];
      const f = () => { __cam.pos = [C.x - Math.sin(C.h) * 7, 3, C.z - Math.cos(C.h) * 7]; __cam.at = [C.x + Math.sin(C.h) * 12, 0, C.z + Math.cos(C.h) * 12]; }; f(); }
    for (let i = 0; i < 3; i++) __game.step(.033);
    __frame(); return { s: NL.nightStats(), u: W.renderer.domElement.toDataURL('image/jpeg', .9) };
  }, OFF);
  console.log('stats', JSON.stringify(r.s));
  fs.writeFileSync(`${out}/night_${CHASE ? 'chase_' : ''}${OFF ? 'off' : 'on'}.jpg`, Buffer.from(r.u.split(',')[1], 'base64'));
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
