// Street races and taxi fares, with shortcuts (teleporting the car between checkpoints and stops).
// Run: node tests/activities-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png' }); };
  await ev(async () => {
    const g = __game; window.C = await import('/js/cars.js'); window.A = await import('/js/activities.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.drive = (x, z) => { const c = g.S.myCar; c.x = x; c.z = z; c.v = 0; run(3); };
    window.bt = () => document.getElementById('bt').textContent + ' | ' + document.getElementById('bs').textContent;
    g.begin(false); g.S.hour = 16; const c = C.makeCar(110, 60, Math.PI, 'parked'); C.enterCar(c); run(3);
  });
  // race: stop in the marker, watch the grid, then hit every checkpoint
  L('race start', await ev(() => { const S = __game.S; drive(110, 40); run(5); return { on: A.activityOn(), act: S.activity, rivals: C.cars.filter(k => k.race).length, frozen: S.freeze }; }));
  await ev(() => { __game.S.yaw = Math.PI * .1; __game.S.pitch = .25; run(40); }); await shot('race_grid');
  L('race won', await ev(() => { const S = __game.S, m0 = S.money; run(100); for (const cp of A.RACES[0].route) drive(cp.x, cp.z); run(5);
    return { on: A.activityOn(), money: S.money - m0, best: S.best['Ironworks Sprint'], banner: bt(), rivalsFree: C.cars.filter(k => k.race).length }; }));
  // abandon: start the second race and get out
  L('race abandon', await ev(() => { const S = __game.S; drive(0, 0); run(5); drive(-110, -40); run(5); const on = A.activityOn(); run(130); S.useQ = true; run(3); run(300); return { started: on, on: A.activityOn(), banner: bt(), inCar: !!S.myCar }; }));
  // taxi: back in a car, stop at the stand
  L('taxi start', await ev(() => { const S = __game.S; const c = C.makeCar(-66, -10, Math.PI, 'parked'); C.enterCar(c); run(3); drive(-66, -30); run(5); return { on: A.activityOn(), act: S.activity, obj: document.getElementById('obj').firstChild?.textContent }; }));
  await ev(() => { const S = __game.S, c = S.myCar; run(2); }); 
  const fares = await ev(() => { const S = __game.S, m0 = S.money, log = [];
    for (let k = 0; k < 2; k++) {
      const o = document.getElementById('obj'); run(2);
      // the pickup point is the objective target; find it from the blip list
      const t = A.activityBlips()[0]; drive(t.x + (t.x % 44 > 0 ? -4 : 4), t.z); run(3);
      const t2 = A.activityBlips()[0]; log.push(document.getElementById('obj').firstChild?.textContent.slice(0, 40)); drive(t2.x, t2.z); run(3);
    }
    return { on: A.activityOn(), earned: S.money - m0, log, toast: document.getElementById('toast').textContent }; });
  L('taxi fares', fares);
  await ev(() => { const S = __game.S, t = A.activityBlips()[0]; drive(t.x + 7, t.z + 6); S.myCar.h = 0; S.yaw = -2.2; S.pitch = .15; run(30); }); await shot('taxi_pickup');
  L('taxi timeout', await ev(() => { const t = A.activityBlips()[0]; drive(t.x + 4, t.z); run(3); run(4000); return { on: A.activityOn(), banner: bt(), best: __game.S.best.taxi }; }));
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
