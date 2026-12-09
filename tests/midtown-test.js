// Midtown gets Downtown's street detail; a double-parked van makes traffic pull out round it; the police notice
// red lights and speeding; lit shopfronts throw light on the pavement at night. Run: node tests/midtown-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 99 }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png', timeout: 180000 }); };
  await ev(async () => {
    const g = __game, S = g.S; window.ST = await import('/js/streets.js'); window.C = await import('/js/cars.js'); window.D = await import('/js/districts.js'); window.W = await import('/js/world.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    window.clear = (x, z, r) => { for (const c of [...g.cars]) if (c !== S.myCar && Math.hypot(c.x - x, c.z - z) < r) C.removeCar(c); };
    g.begin(false); S.hour = 12; run(3);
  });
  L('street detail', await ev(() => ({ ...ST.streetStats, midtownSign: ST.streetAt(-66, -40), tidyParked: C.cars.filter(c => c.tidy).length,
    midtownParked: C.cars.filter(c => c.tidy && Math.hypot(c.x, c.z + 22) > 75).length, plan: W.blocks.length })));
  // a double-parked car on Sunreach Ave north of Coral St (x = 22, heading -z), and a car behind it
  L('double parking', await ev(() => { const S = __game.S; clear(22, 45, 40); S.pos.set(40, .2, 40); S.t = 6; // x-axis green: the avenue is red, so start it moving past the stop line first
    const van = C.makeCar(24.9, 45, Math.PI, 'traffic'); C.resetAI(van, false); van.v = 0; van.dp = 20;
    const car = C.makeCar(24.9, 62, Math.PI, 'traffic'); C.resetAI(car, false); car.v = 6;
    let ovt = false, pushes = 0, minLat = 9; run(300, () => { ovt = ovt || !!car.ovt; if (car.push > 0) pushes++; });
    return { vanStill: Math.abs(van.z - 45) < 1, hazards: !!van.hz, overtook: ovt, passed: car.z < van.z - 3, carZ: +car.z.toFixed(1), backInLane: Math.abs(car.x - 24.9) < 1.2, pushes }; }));
  await ev(() => { const S = __game.S, van = C.cars.find(c => c.dp > 0); if (!van) return; const px = van.x - 5, pz = van.z - 7; S.pos.set(px, .2, pz); S.yaw = Math.atan2(px - van.x, pz - van.z); S.pitch = .25; S.camDist = 4; __game.pl.g.visible = false; run(1); van.hz && (van.hz.visible = true); }); await shot('midtown_doublepark');
  L('red light in front of the police', await ev(() => { const S = __game.S; clear(22, 0, 60); S.wanted = 0;
    const cop = C.makeCar(30, 4, Math.PI, 'police'); cop.driver = true; cop.ai = null; cop.kind = 'police';
    const me = C.makeCar(19.1, -52, 0, 'parked'); C.enterCar(me); me.v = 14; S.t = 7; run(1); // z axis red from 5.5 to 12
    const light = D.lightState('z'); run(60, () => { S.keys.KeyW = true; }); S.keys.KeyW = false; const w = S.wanted; S.wanted = 0; return { light, wanted: w, toast: document.getElementById('toast')?.textContent }; }));
  L('speeding past the police', await ev(() => { const S = __game.S, me = S.myCar; S.wanted = 0; S.t = 1; me.x = 19.1; me.z = -30; me.h = 0; me.v = 34; run(1); S.wanted = 0; run(20, () => { S.keys.KeyW = true; }); S.keys.KeyW = false; const w = S.wanted; S.wanted = 0; return { wanted: w }; }));
  L('no offence without police', await ev(() => { const S = __game.S, me = S.myCar; for (const c of [...C.cars]) if (c.police) C.removeCar(c); S.wanted = 0; S.t = 7; me.x = 19.1; me.z = -52; me.h = 0; me.v = 14; run(60, () => { S.keys.KeyW = true; }); S.keys.KeyW = false; return { wanted: S.wanted }; }));
  // Midtown at noon, and the shop glow at night
  await ev(() => { const S = __game.S, me = S.myCar; me.v = 0; me.x = 63.1; me.z = -40; me.h = Math.PI; S.hour = 12.5; S.yaw = Math.PI * .15; S.pitch = .15; S.camDist = 8; S.lookIdle = 0; run(3); }); await shot('midtown_noon');
  await ev(() => { const S = __game.S, me = S.myCar; S.hour = 22; me.x = 14; me.z = 26; me.h = -Math.PI / 2; S.yaw = -Math.PI / 2 + Math.PI + .7; S.pitch = .2; run(3); }); await shot('night_shops');
  console.log('errors', errs);
  await b.close();
})();
