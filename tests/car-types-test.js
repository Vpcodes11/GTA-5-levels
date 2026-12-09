// Car types: the traffic mix, a close look at each new type, a van driven with the keyboard, and a respray.
const H = require(process.env.HARNESS || './harness.js');
const out = process.argv[2] || '.';
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  const shot = async name => { await p.evaluate(() => window.__frame && window.__frame()); await p.screenshot({ path: out + '/cars_' + name + '.png', timeout: 240000 }); };
  console.log(await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt;
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); const c = C.car; this.position.set(c.x + Math.sin(c.h + C.a) * C.d, C.h0, c.z + Math.cos(c.h + C.a) * C.d); return base.call(this, c.x, .8, c.z); };
    window.__steps = n => { for (let i = 0; i < n; i++) __game.step(.033); };
    g.begin(false); g.S.hour = 15.6; __steps(5);
    const n = {}; for (const c of g.cars) { const k = c.police ? 'police' : c.model ? c.model.root.name + (c.model.root.children.some(o => o.material?.name === 'Taxi sign base') ? ' (taxi)' : '') : 'procedural ' + c.style; n[k] = (n[k] || 0) + 1; }
    return 'cars ' + g.cars.length + ' ' + JSON.stringify(n);
  }));
  const C = await p.evaluateHandle(() => import('/js/cars.js'));
  for (const style of ['suv', 'pickup', 'van', 'taxi']) {
    await p.evaluate(async style => { const M = await import('/js/cars.js'), S = __game.S; S.pos.set(24, .2, 60);
      const c = M.makeCar(24 + 3.2, 52, Math.PI, 'parked'); M.removeCar(c);   // warm the path
      let car = null; for (let i = 0; i < 40 && !car; i++) { const t = M.makeCar(26, 52, Math.PI * .5, 'parked'); if ((style === 'taxi' ? t.model?.root.children.some(o => o.material?.name === 'Taxi sign base') : t.style === style)) car = t; else M.removeCar(t); }
      window.__car = car; Object.assign(__cam, { on: true, car, a: .75, d: 6.2, h0: 1.9 }); __steps(3); return !!car; }, style);
    await shot(style);
    if (style !== 'taxi') await p.evaluate(async () => { const M = await import('/js/cars.js'); M.removeCar(__car); });
  }
  // drive a van with the keyboard: steering and wheel spin
  console.log(await p.evaluate(async () => { const M = await import('/js/cars.js'), S = __game.S; M.removeCar(__car);
    let v = null; for (let i = 0; i < 40 && !v; i++) { const t = M.makeCar(22 + 2.9, 30, Math.PI, 'parked'); if (t.style === 'van') v = t; else M.removeCar(t); }
    S.pos.set(v.x + 2, .2, v.z); M.enterCar(v); window.__v = v; return 'van entered ' + (S.myCar === v); }));
  await p.keyboard.down('KeyW'); await p.evaluate(() => __steps(40)); await p.keyboard.down('KeyD'); await p.evaluate(() => __steps(8));
  console.log(await p.evaluate(() => { const c = __v, w = c.wheels[0]; return `van v=${c.v.toFixed(1)} steer=${c.steer.toFixed(2)} front yaw=${w[0].rotation.y.toFixed(2)} spin=${(w[1].rotation.x % 6.28).toFixed(2)} rear yaw=${c.wheels[2][0].rotation.y.toFixed(2)}`; }));
  await p.evaluate(() => { __game.S.freeze = true; Object.assign(__cam, { on: true, car: __v, a: .55, d: 5.5, h0: 1.4 }); __steps(1); });
  await shot('van_steering');
  await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW');
  // Fresh Coat respray on a pickup
  console.log(await p.evaluate(async () => { const M = await import('/js/cars.js'), S = __game.S; S.freeze = false; M.exitCar(true);
    let c = null; for (let i = 0; i < 40 && !c; i++) { const t = M.makeCar(66, 9, Math.PI, 'parked'); if (t.style === 'pickup') c = t; else M.removeCar(t); }
    S.pos.set(c.x + 2, .2, c.z); M.enterCar(c); S.money = 3000; S.wanted = 1; const before = c.model.root.getObjectByProperty('isMesh', true) && JSON.stringify(c.model && c.model.root ? 1 : 0);
    const col = () => { let h = ''; c.model.root.traverse(o => { if (o.isMesh && o.material.name === 'Vehicle paint') h = o.material.color.getHexString(); }); return h; };
    const a = col(); for (let i = 0; i < 90 && S.wanted > 0; i++) { c.x = 66; c.z = 0; __steps(1); } c.z = 9; __steps(20); window.__pk = c;
    return 'pickup respray ' + a + ' -> ' + col() + ', wanted ' + S.wanted; }));
  await p.evaluate(() => { Object.assign(__cam, { on: true, car: __pk, a: 2.4, d: 6.5, h0: 2.2 }); __steps(2); });
  await shot('pickup_resprayed');
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
