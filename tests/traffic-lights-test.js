// Traffic obeys the lights: two cars approach a junction on red, stop at the line and queue, then go on green.
// A chasing police car runs the red. Run: node tests/traffic-lights-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png' }); };
  await ev(async () => {
    const g = __game, S = g.S; window.C = await import('/js/cars.js'); window.D = await import('/js/districts.js'); window.W = await import('/js/world.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    g.begin(false); S.hour = 13;
    // clear the junction at (22, 22) and the road leading into it from the south
    window.clear = () => { for (const c of [...g.cars]) if (Math.abs(c.x - 22) < 40 && Math.abs(c.z - 5) < 45) C.removeCar(c); };
    window.mk = (z, kind) => { const c = C.makeCar(19.1, z, 0, kind || 'traffic'); c.ai = { from: [4, 3], to: [4, 4], next: null, target: W.lanePt([4, 3], [4, 4], true), phase: 'go', direct: false }; c.v = 9; return c; };
    S.pos.set(8, 0, 2); // the player stands on the corner, out of the lane
  });
  L('cycle', await ev(() => [0, 3, 5, 5.8, 6, 9, 11, 11.8].map(t => t + ':' + D.lightState('z', t)[0] + D.lightState('x', t)[0]).join(' ')));
  const stop = await ev(() => { const S = __game.S; clear(); S.t = 5.6; window.a = mk(-12); window.b2 = mk(-24); window.c3 = mk(-35);
    let pushed = 0; run(150, () => { if (a.push > 0 || b2.push > 0 || c3.push > 0) pushed++; });
    return { light: D.lightState('z'), lineZ: 22 - 11.2, a: [+a.z.toFixed(1), +a.v.toFixed(1)], b: [+b2.z.toFixed(1), +b2.v.toFixed(1)], c: [+c3.z.toFixed(1), +c3.v.toFixed(1)], held: a.held, queued: [b2.queued, c3.queued], pushed }; });
  L('red: stop and queue', stop);
  await ev(() => { const S = __game.S; S.yaw = Math.PI * 1.15; S.pitch = .3; S.pos.set(14, 0, -2); S.camDist = 9; run(1); }); await shot('lights_queue');
  L('green: go', await ev(() => { const S = __game.S; S.pos.set(8, 0, 2); run(Math.ceil((12.6 - (S.t % 12)) / .033)); const z0 = a.z; run(90);
    return { light: D.lightState('z'), a: [+a.z.toFixed(1), +a.v.toFixed(1)], b: +b2.z.toFixed(1), movedA: +(a.z - z0).toFixed(1) }; }));
  L('chasing police run the red', await ev(() => { const S = __game.S; clear(); S.t = 6; const c = mk(-12, 'police'); S.wanted = 2; S.escape = 0; S.pos.set(22, 0, 60);
    run(60); S.wanted = 0; return { light: D.lightState('z', 6 + 2), z: +c.z.toFixed(1), passedLine: c.z > 22 - 11.2 }; }));
  console.log('errors', errs);
  await b.close();
})();
