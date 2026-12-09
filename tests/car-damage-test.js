// Car damage: a car rammed into a wall dents and cracks its glass; a burnt-out car loses its glass.
const H = require(process.env.HARNESS || './harness.js');
const out = process.argv[2] || '.';
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  const shot = async name => { await p.evaluate(() => window.__frame && window.__frame()); await p.screenshot({ path: out + '/damage_' + name + '.png', timeout: 240000 }); };
  await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt;
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); const c = C.car; this.position.set(c.x + Math.sin(c.h + C.a) * C.d, C.h0, c.z + Math.cos(c.h + C.a) * C.d); return base.call(this, c.x, .7, c.z); };
    window.__steps = n => { for (let i = 0; i < n; i++) __game.step(.033); };
    g.begin(false); g.S.hour = 15.8; __steps(5);
  });
  // a sedan parked in the open, shown before, then after a series of hits as it would take them in crashes
  await p.evaluate(async () => { const M = await import('/js/cars.js'), S = __game.S;
    let c = null; for (let i = 0; i < 40 && !c; i++) { const t = M.makeCar(24.5, 30, Math.PI, 'parked', 0x2f6db3); if (t.style === 'sedan' && t.model && !t.model.root.children.some(o => o.material?.name === 'Taxi sign base')) c = t; else M.removeCar(t); }
    window.__c = c; S.pos.set(20, .2, 36); Object.assign(__cam, { on: true, car: c, a: .7, d: 5.4, h0: 1.6 }); __steps(2); });
  await shot('before');
  console.log(await p.evaluate(async () => { const M = await import('/js/cars.js'), c = __c; for (const amt of [14, 12, 16, 9]) { M.damageCar(c, amt, false); }
    let dents = 0; c.model.root.traverse(o => { if (o.isMesh && o.material.name === 'Vehicle paint' && o.geometry.attributes.position.version > 0) dents++; });
    let cracked = false; c.model.root.traverse(o => { if (o.isMesh && /^glass/i.test(o.material.name) && o.material.map) cracked = true; });
    __steps(2); return 'after hits hp ' + c.hp + ', dented meshes ' + dents + ', glass cracked ' + cracked; }));
  await shot('dented_front');
  await p.evaluate(() => { __cam.a = Math.PI - .7; __steps(1); });
  await shot('dented_rear');
  // drive one into a building for real: the hook fires from the crash code
  console.log(await p.evaluate(async () => { const M = await import('/js/cars.js'), S = __game.S; M.removeCar(__c);
    let c = null; for (let i = 0; i < 40 && !c; i++) { const t = M.makeCar(66, 30, Math.PI / 2, 'parked', 0xc8312b); if (t.model) c = t; else M.removeCar(t); }
    S.pos.set(c.x - 2, .2, c.z); M.enterCar(c); window.__d = c; return 'rammer ' + c.style; }));
  await p.keyboard.down('KeyW');
  console.log(await p.evaluate(() => { const c = __d, log = []; for (let i = 0; i < 220 && c.hp > 40; i++) { __steps(1); if (i % 40 === 0) log.push(`x=${c.x.toFixed(0)} v=${c.v.toFixed(0)} hp=${c.hp.toFixed(0)}`); } return 'drive into wall: ' + log.join(' | ') + ' | hp ' + c.hp.toFixed(0); }));
  await p.keyboard.up('KeyW');
  await p.evaluate(() => { __game.S.freeze = true; Object.assign(__cam, { on: true, car: __d, a: .6, d: 5, h0: 1.7 }); __steps(2); });
  await shot('crashed');
  console.log(await p.evaluate(async () => { const M = await import('/js/cars.js'), c = __d; __game.S.freeze = false; M.exitCar(true); M.damageCar(c, 200, false);
    let glassVisible = false; c.model.root.traverse(o => { if (o.isMesh && /^glass/i.test(o.material.name) && o.visible) glassVisible = true; }); __steps(30); return 'burnt: dead ' + c.dead + ', glass left ' + glassVisible; }));
  await shot('burnt');
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
