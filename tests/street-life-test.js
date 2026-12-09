// Street life: pedestrians borrowed into small scenes near the player (talking groups, smokers, a jogger, a dog
// walker). Prints the scenes and the pool size, then looks at each scene from a few metres away.
// Run: node tests/street-life-test.js <outdir> [hour, default 15]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', HOUR = '15'] = process.argv.slice(2);
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=low', manualFrames: true, w: +process.env.W || 960, h: +process.env.HH || 540 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log(await p.evaluate(async h => {
    window.W = await import('/js/world.js'); const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = { on: false, pos: [0, 0, 0], at: [0, 0, 0] };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    g.begin(false); g.S.hour = h; g.S.pos.set(24, 0, 40); const n0 = g.peds.length;
    window.SL = await import('/js/streetLife.js'); window.__n0 = n0; return 'started';
  }, +HOUR));
  // in short slices: one long page call stalls the software GPU process
  for (let k = 0; k < 30; k++) await p.evaluate(h => { for (let i = 0; i < 30; i++) __game.step(.033); __game.S.hour = h; }, +HOUR);
  console.log(await p.evaluate(() => 'pool ' + __n0 + ' -> ' + __game.peds.length + ', scenes ' + JSON.stringify(SL.lifeStats())));
  const sc = await p.evaluate(() => SL.lifeScenes());
  const seen = new Set();
  for (const s of sc) {
    if (seen.has(s.kind) || (process.env.KIND && process.env.KIND !== s.kind)) continue; seen.add(s.kind);
    const r = await p.evaluate(s => { const a = s.f + .9, d = s.kind === 'jog' || s.kind === 'dog' ? 6 : 4.2;
      // look at the scene from in front of it; jogger and dog walker are followed for a moment first
      __cam.on = true; for (let i = 0; i < 4; i++) { const q = SL.lifeScenes().find(o => o.kind === s.kind) || s; __cam.pos = [q.x + Math.sin(q.f + .9) * d, 1.7, q.z + Math.cos(q.f + .9) * d]; __cam.at = [q.x, 1.0, q.z]; __game.step(.033); }
      __frame(); return W.renderer.domElement.toDataURL('image/jpeg', .88); }, s);
    fs.writeFileSync(`${out}/life_${s.kind}.jpg`, Buffer.from(r.split(',')[1], 'base64')); console.log('view', s.kind);
  }
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
