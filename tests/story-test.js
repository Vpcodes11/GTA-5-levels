// Plays the Act 2 story start to finish with shortcuts (teleporting, finishing fights instantly) and screenshots each cutscene.
// Run: node tests/story-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a);
  await ev(async () => {
    const g = __game; window.M = await import('/js/missions.js'); window.C = await import('/js/cars.js'); window.P = await import('/js/police.js'); window.CS = await import('/js/cutscene.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { if (f) f(); g.step(.033); } };
    window.skip = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.walkTo = (x, z) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); };
    g.begin(false); g.S.hour = 15; g.S.missionIdx = 4; g.S.owned[1] = true; g.S.ammo.pistol = 100;
  });
  const shot = async name => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + name + '.png' }); };
  const finishCine = () => ev(() => { let n = 0; while (CS.cineOn() && n++ < 60) { run(12); skip(); } run(3); return CS.cineOn(); });
  const log = []; const L = (k, v) => { log.push([k, v]); console.log(k, JSON.stringify(v)); };
  // --- Loose Ends: meet Dee, intro cutscene
  await ev(() => { walkTo(-103.4, 75); run(10); walkTo(-103.4, 60); run(4); });
  L('intro cine', await ev(() => CS.cineOn())); await ev(() => run(70)); await shot('story_intro');
  await finishCine();
  // take a car and tail Rico at about 30 m
  await ev(() => { const g = __game, S = g.S; const c = C.makeCar(-110, 60, 0, 'parked'); C.enterCar(c); run(5);
    const rc = C.cars.find(k => k.keep && k.style === 'sedan' && k.color !== 0); window.rc = C.cars.filter(k => k.keep).at(-2) || rc; });
  const tail = await ev(() => {
    const S = __game.S, trail = [], seen = []; let frames = 0;
    while (!CS.cineOn() && frames++ < 6000 && S.missionIdx === 4) {
      const r = C.cars.find(k => k.keep && k.race && !k.ems), c = S.myCar;
      // follow Rico's own path about 50 frames behind him, and stop once he is on his last stretch
      if (r && c && r.race.i < 5 && Math.abs(r.v) > 4) { trail.push([r.x, r.z, r.h, r.v]); if (trail.length > 90) { const q = trail[trail.length - 90]; c.x = q[0]; c.z = q[1]; c.h = q[2]; c.v = q[3]; c.hp = 100; } }
      else if (c) c.v = 0;
      run(1); if (frames % 40 === 0 && frames < 600) { const k = C.cars.find(k => k.keep), c2 = S.myCar; seen.push(document.getElementById('obj').firstChild?.textContent + ' @' + (k && c2 ? Math.round(Math.hypot(k.x - c2.x, k.z - c2.z)) + ' v' + k.v.toFixed(0) + ' hp' + Math.round(k.hp) : '-')); }
    }
    const r = C.cars.find(k => k.keep); return { frames, cine: CS.cineOn(), idx: S.missionIdx, fail: document.getElementById('bs').textContent, inCar: !!S.myCar, seen, obj: document.getElementById('obj').textContent, r: r && [Math.round(r.x), Math.round(r.z), r.race && r.race.i, r.v.toFixed(1), r.driver] };
  });
  L('tail', tail); await ev(() => { run(40); skip(); run(20); skip(); run(60); }); await shot('story_meet');
  await finishCine(); await ev(() => run(30)); L('after Loose Ends idx', await ev(() => __game.S.missionIdx));
  // --- Paper Trail
  await ev(() => { const S = __game.S; if (S.myCar) C.exitCar(true); run(5); walkTo(-103.4, 75); run(10); walkTo(-103.4, 60); run(4); });
  await finishCine();
  const pt = await ev(() => { const g = __game, S = g.S; walkTo(110, -48); run(10); const gang = g.agents.filter(a => a.team === 'gang'); for (const a of gang) { a.hp = 0; a.state = 'down'; } run(10);
    walkTo(116.6, -48); run(10); const w = S.wanted; P.clearWanted(); walkTo(-103.4, 52); run(10); return { gang: gang.length, wanted: w, idx: S.missionIdx }; });
  L('Paper Trail', pt);
  // --- Cash Flow
  await ev(() => { walkTo(15.4, 118); run(10); walkTo(15.4, 103.4); run(4); }); await finishCine();
  const cf = await ev(() => { const g = __game, S = g.S, v = C.cars.find(k => k.keep && k.race && !k.ems); run(60); const moved = v ? Math.hypot(v.x - 66, v.z - 22) : -1;
    if (!v) return { van: false, idx: S.missionIdx, keep: C.cars.filter(k => k.keep).length }; C.damageCar(v, 999, true); run(10); walkTo(v.x + Math.cos(v.h) * 2.6, v.z - Math.sin(v.h) * 2.6); run(10); P.clearWanted(); walkTo(M.PLACES.safe.x, M.PLACES.safe.z); run(10); return { van: !!v, style: v && v.style, moved: Math.round(moved), idx: S.missionIdx }; });
  L('Cash Flow', cf);
  // --- Last Light
  await ev(() => { walkTo(120, 90); run(10); walkTo(120, 103.4); run(4); }); await finishCine();
  const ll = await ev(() => { const g = __game, S = g.S; walkTo(140, 112); run(5); for (const a of g.agents.filter(a => a.team === 'gang')) { a.hp = 0; a.state = 'down'; } run(20);
    const car = C.cars.find(k => k.keep && k.race && !k.ems); run(60); if (car) { car.hp = 40; } run(5); return { car: !!car, style: car && car.style, cine: CS.cineOn() }; });
  L('Last Light', ll);
  await ev(() => { run(30); skip(); run(10); skip(); run(10); skip(); run(60); }); await shot('story_finale');
  await ev(() => { let n = 0; while (CS.cineOn() && n++ < 5) { run(12); skip(); } run(110); }); await shot('story_sunset');
  await finishCine(); await ev(() => run(30));
  L('end idx', await ev(() => __game.S.missionIdx));
  console.log(JSON.stringify(log)); console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
