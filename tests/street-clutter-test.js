// Shop-street clutter: counts what dressStreets placed and frames a dumpster, a planter, meters and a moped in the city.
const H = require(process.env.HARNESS || './harness.js');
const out = process.argv[2] || '.';
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  const shot = async name => { await p.evaluate(() => window.__frame && window.__frame()); await p.screenshot({ path: out + '/clutter_' + name + '.png', timeout: 240000 }); };
  console.log(await p.evaluate(async () => {
    const g = __game, base = g.camera.constructor.prototype.lookAt, W = await import('/js/world.js'), SP = await import('/js/streetProps.js');
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    window.__steps = n => { for (let i = 0; i < n; i++) __game.step(.033); };
    g.begin(false); g.S.hour = 15.3; __steps(5);
    const pos = {}, n = {}; const m = new (W.camera.matrix.constructor)();
    W.scene.traverse(o => { if (!o.isInstancedMesh) return; for (const k of ['dumpster', 'planter', 'meter', 'news', 'kiosk', 'bags', 'moped']) if (o.geometry === SP.props[SP.PROP[k][0]].geo) { n[k] = o.count; pos[k] = []; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); pos[k].push([m.elements[12], m.elements[14], Math.atan2(m.elements[8], m.elements[10])]); } } });
    window.__pos = pos; return 'placed ' + JSON.stringify(n);
  }));
  // frame the first of each kind that stands within the main city, from the street, 4-6 m away
  for (const [k, d, h] of [['dumpster', 5.5, 1.8], ['planter', 5, 1.7], ['meter', 4.5, 1.5], ['moped', 4, 1.4], ['news', 4, 1.5], ['kiosk', 4.5, 1.7]]) {
    const ok = await p.evaluate(([k, d, h]) => { const list = (__pos[k] || []).filter(q => Math.abs(q[0]) < 140 && q[1] < 100 && q[1] > -150); const q = list[Math.floor(list.length / 3)]; if (!q) return false;
      const [x, z, ry] = q, fx = Math.sin(ry), fz = Math.cos(ry), S = __game.S; S.pos.set(x + fx * 3, .2, z + fz * 3);
      Object.assign(__cam, { on: true, pos: [x + fx * d + fz * 1.6, h, z + fz * d - fx * 1.6], at: [x, .7, z] }); __steps(3); return true; }, [k, d, h]);
    if (ok) await shot(k);
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
