// Building detail: shopfronts, awnings, ledges and cornices from street level; rooftops from above; shops at night.
const H = require('./harness.js');
const tag = process.argv[2] || 'b';
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 });
  await p.evaluate(() => window.__manual());
  const shot = async name => { await p.evaluate(() => window.__frame()); await p.screenshot({ path: tag + '_' + name + '.png', timeout: 240000 }); };
  await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt;
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    window.__steps = n => { for (let i = 0; i < n; i++) __game.step(.033); };
    g.begin(false); __steps(5);
  });
  const views = {
    shops_midtown: { pos: [66, 1.7, 46], at: [56, 3.5, 30], hour: 15.5 },
    shops_oldmission: { pos: [-110, 1.7, 52], at: [-125, 3.5, 38], hour: 16.8 },
    rooftops: { pos: [70, 46, 95], at: [40, 10, 40], hour: 14.5 },
    shops_night: { pos: [66, 1.7, 46], at: [56, 3.5, 30], hour: 21.3 },
  };
  const only = process.argv[3]; for (const [name, v] of Object.entries(views)) { if (only && !only.split(',').includes(name)) continue;
    await p.evaluate(v => { const S = __game.S; S.hour = v.hour; S.pos.set(v.pos[0], .2, v.pos[2]); Object.assign(__cam, { on: true, pos: v.pos, at: v.at }); __steps(3); }, v);
    await shot(name);
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
