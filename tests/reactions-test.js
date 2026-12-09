// Drivers and people react: a crowd gathers at a crash (some film it), people duck from gunfire, a driver with a
// gun pointed at them bails out, gunfire makes traffic floor it, and oncoming cars swerve from the player.
// Run: node tests/reactions-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png', timeout: 120000 }); };
  await ev(async () => {
    const g = __game, S = g.S; window.C = await import('/js/cars.js'); window.PP = await import('/js/people.js'); window.W = await import('/js/world.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    g.begin(false); S.hour = 13; run(3);
    // frame one person from 3 m in front of them (the player stands there, hidden; the camera is behind)
    window.view = (P, ang) => { const f = P.g.rotation.y + ang, px = P.x + Math.sin(f) * 3, pz = P.z + Math.cos(f) * 3; S.pos.set(px, .2, pz); g.pl.g.visible = false;
      S.yaw = Math.atan2(px - P.x, pz - P.z); S.pitch = .12; S.camDist = 1.5; S.lookIdle = 0; run(1); };
    // gather a few people on the blocks around the junction at (22, 22)
    window.place = (n, x, z) => { const blk = W.blocks.filter(b => Math.hypot(b.cx - x, b.cz - z) < 40); __game.peds.filter(p => p.state === 'walk').slice(0, n).forEach((p, i) => { p.b = blk[i % blk.length]; p.s = Math.random() * 115; p.ox = p.oz = 0; }); run(2); };
  });
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 90000 }).catch(() => {});
  L('crash crowd', await ev(() => { const S = __game.S; place(14, 22, 22); S.pos.set(60, .2, 60);
    for (const c of [...C.cars]) if (Math.hypot(c.x - 22, c.z - 22) < 25) C.removeCar(c);
    const a = C.makeCar(4, 20.5, Math.PI / 2, 'traffic'), bb = C.makeCar(20.5, 4, 0, 'traffic'); C.resetAI(a, false); C.resetAI(bb, false); a.scared = bb.scared = 3; a.v = bb.v = 18;
    let hit = false; run(60, () => { hit = hit || a.daze > 0 || bb.daze > 0; }); run(120); const look = __game.peds.filter(p => p.state === 'look'); return { crashed: hit, looking: look.length, filming: look.filter(p => p.look.film).length }; }));
  await ev(() => { const S = __game.S, P = __game.peds.find(p => p.state === 'look' && p.look.film && p.rig) || __game.peds.find(p => p.state === 'look');
    window.view(P, .5); }); await shot('react_crowd');
  L('duck from gunfire', await ev(() => { const S = __game.S; place(14, 22, 22); run(2); PP.panic(22, 22, 40); run(3); const D = __game.peds.find(p => p.state === 'duck' && p.rig) || __game.peds.find(p => p.state === 'duck');
    if (D) { D.duck.t = 9; window.view(D, .8); } const st = {}; for (const p of __game.peds) st[p.state] = (st[p.state] || 0) + 1; return st; }));
  await shot('react_duck');
  L('ducking after 2 s', await ev(() => { for (const p of __game.peds) if (p.duck) p.duck.t = Math.min(p.duck.t, 1.5); run(60); return __game.peds.filter(p => p.state === 'duck').length; }));
  L('gun pointed at a stopped car', await ev(() => { const S = __game.S; for (const c of [...C.cars]) if (Math.hypot(c.x - 22, c.z - 40) < 25) C.removeCar(c);
    const c = C.makeCar(19.1, 40, 0, 'traffic'); C.resetAI(c, false); c.v = 0; S.pos.set(19.1, .2, 50); S.yaw = 0; S.weapon = 1; S.owned[1] = true; S.aiming = true; run(3); S.aiming = false;
    return { driver: c.driver, kind: c.kind, runner: __game.peds.some(p => p.state === 'free' && Math.hypot(p.x - c.x, p.z - c.z) < 8) }; }));
  L('gunfire scares traffic', await ev(() => { const S = __game.S; const c = C.makeCar(24.9, 70, Math.PI, 'traffic'); C.resetAI(c, false); c.v = 8; S.pos.set(30, .2, 60); S.weapon = 1; S.firing = true; run(2); S.firing = false; const sc = c.scared > 0; run(40); return { scared: sc, v: +c.v.toFixed(1) }; }));
  L('oncoming car swerves', await ev(() => { const S = __game.S; for (const c of [...C.cars]) if (Math.abs(c.x - 22) < 10 && c.z > -60 && c.z < 100) C.removeCar(c);
    const o = C.makeCar(19.1, 75, Math.PI, 'traffic'); C.resetAI(o, false); o.v = 10; const m = C.makeCar(19.6, 40, 0, 'parked'); C.enterCar(m); m.v = 14; S.keys.KeyW = true;
    let dodged = false, minGap = 99; run(40, () => { dodged = dodged || o.dodge > 0; minGap = Math.min(minGap, Math.hypot(o.x - m.x, o.z - m.z)); }); S.keys.KeyW = false;
    return { dodged, minGap: +minGap.toFixed(1) }; }));
  console.log('errors', errs);
  await b.close();
})();
