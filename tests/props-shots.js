// Street props in the city: a street view, an intersection, curbside furniture, beach palms, a park, and night.
const H = require('./harness.js');
const tag = process.argv[2] || 's';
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
    g.begin(false); g.S.hour = 15.2; __steps(5);
  });
  console.log(await p.evaluate(async () => { const W = await import('/js/world.js'); let n = 0, names = new Set(); W.scene.traverse(o => { if (o.isInstancedMesh && /Palm|Lamp|Signal|Bench|Bin|Hydrant|Shelter|Tree/.test(o.material.name)) { n += o.count; names.add(o.material.name + ':' + o.count); } }); return 'prop instances ' + n + ' ' + [...names].join(' '); }));
  const views = {
    street: { pos: [24, 1.7, 40], at: [24, 2.2, -10], hour: 15.2 },          // looking down a Midtown street
    intersection: { pos: [29, 2.4, 30], at: [22, 3.2, 22], hour: 16.5 },
    curb: { pos: [44 - 9, 1.5, 44 + 19.5], at: [44 - 9, .7, 44 + 15.4], hour: 15.5 },
    beach: { pos: [-20, 2, 104], at: [10, 4, 120], hour: 17.6 },
    night: { pos: [24, 1.9, 40], at: [24, 2.5, -10], hour: 21.5 },
  };
  for (const [name, v] of Object.entries(views)) {
    await p.evaluate(v => { const S = __game.S; S.hour = v.hour; S.pos.set(v.pos[0], .2, v.pos[2]); Object.assign(__cam, { on: true, pos: v.pos, at: v.at }); __steps(3); }, v);
    await shot(name);
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
