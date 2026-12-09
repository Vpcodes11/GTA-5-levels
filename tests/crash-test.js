// Crashes and kerbs: mounting a kerb bumps the car, collisions spin cars and shove parked ones, and cars knock
// over lamp posts, hydrants (which gush water) and bins. Run: node tests/crash-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png', timeout: 120000 }); };
  await ev(async () => {
    const g = __game, S = g.S; window.C = await import('/js/cars.js'); window.SD = await import('/js/streetDamage.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    g.begin(false); S.hour = 13; run(3);
    window.clear = (x, z, r) => { for (const c of [...g.cars]) if (c !== S.myCar && Math.hypot(c.x - x, c.z - z) < r) C.removeCar(c); };
    window.mine = (x, z, h, v) => { let c = S.myCar; if (!c) { c = C.makeCar(x, z, h, 'parked'); C.enterCar(c); } c.x = x; c.z = z; c.h = h; c.v = v; c.yv = 0; c.sa = 0; c.hp = 100; c.dead = false; S.lookIdle = 5; return c; };
  });
  // kerb: drive straight at the bank block from Coral St
  L('kerb', await ev(() => { const S = __game.S; clear(0, 22, 20); const c = mine(0, 23, Math.PI, 14); S.keys.KeyW = true; let byMax = 0, v0 = c.v, vAfter = 0;
    const tr = []; run(25, () => { byMax = Math.max(byMax, c.by); if (c.onS && !vAfter) vAfter = c.v; tr.push(+c.z.toFixed(1)); }); S.keys.KeyW = false; window.__tr = tr;
    return { bump: +byMax.toFixed(3), onPavement: c.onS, speedBefore: v0, speedOnKerb: +vAfter.toFixed(1), z: __tr.join(' ') }; }));
  // T-bone a parked car: it gets shoved and both spin
  L('t-bone', await ev(() => { const S = __game.S; clear(10, 66, 30); const t = C.makeCar(19, 66, 0, 'parked'); const c = mine(3, 66.6, Math.PI / 2, 20);
    let yvA = 0, yvT = 0; run(40, () => { yvA = Math.max(yvA, Math.abs(c.yv)); yvT = Math.max(yvT, Math.abs(t.yv)); });
    return { pushed: +Math.hypot(t.x - 19, t.z - 66).toFixed(1), mineEnd: [+c.x.toFixed(1), +c.z.toFixed(1)], tv: +t.v.toFixed(1), targetTurned: +Math.abs(t.h).toFixed(2), spinMine: +yvA.toFixed(2), spinTheirs: +yvT.toFixed(2), skid: +c.slip.toFixed(2) }; }));
  await ev(() => { const S = __game.S; S.yaw = S.myCar.h + Math.PI + .8; S.pitch = .3; run(1); }); await shot('crash_tbone');
  // knock things over
  const res = {};
  for (const kind of ['lamp', 'hydrant', 'bin']) {
    res[kind] = await ev(kind => { const S = __game.S, ob = SD.propsNear(kind, 0, -22, 120)[0]; if (!ob) return 'none';
      // approach from the road, square on to the kerb
      const nx = Math.abs(ob.x / 44 - Math.round(ob.x / 44)) > Math.abs(ob.z / 44 - Math.round(ob.z / 44)) ? Math.sign(ob.x - Math.round(ob.x / 44) * 44) : 0, nz = nx ? 0 : Math.sign(ob.z - Math.round(ob.z / 44) * 44);
      clear(ob.x, ob.z, 25); const c = mine(ob.x + nx * 12, ob.z + nz * 12, Math.atan2(-nx, -nz), 16); S.keys.KeyW = true;
      let vHit = null; run(40, () => { if (ob.down && vHit === null) vHit = c.v; }); S.keys.KeyW = false; window['__' + kind] = ob;
      return { down: ob.down, speedAtHit: vHit === null ? null : +vHit.toFixed(1), keptGoing: vHit > 6 }; }, kind);
  }
  L('knock over', res);
  await ev(() => { const S = __game.S, ob = window.__hydrant; if (!ob || ob === 'none') return; const c = S.myCar; c.v = 0; c.x = ob.x + 8; c.z = ob.z + 8; S.yaw = Math.PI * .25; S.pitch = .2; run(20); }); await shot('crash_hydrant');
  await ev(() => { const S = __game.S, ob = window.__lamp; if (!ob || ob === 'none') return; const c = S.myCar; c.v = 0; c.x = ob.x + 9; c.z = ob.z - 9; S.yaw = Math.PI * .75; S.pitch = .35; run(5); }); await shot('crash_lamp');
  console.log('errors', errs);
  await b.close();
})();
