// Deliveries: a double-parked van, a courier carrying two parcels from its kerb-side rear to the nearest shop door,
// then back in and away. Run: node tests/deliveries-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 12, q: '?q=low' }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {});
  L('start', await ev(async () => { const g = __game, S = g.S, D = await import('/js/deliveries.js'), ST = await import('/js/streets.js'); window.D = D; g.begin(false); S.hour = 10;
    let van = null;
    for (let k = 0; k < 40 && !D.DV.now; k++) {
      g.step(.033);
      van = g.cars.find(c => c.kind === 'traffic' && /van|pickup/.test(c.style || '') && c.driver && c.ai?.phase === 'go' && ST.detailed(c.x, c.z) && !c.keep) || van;
      if (van && !(van.dp > 0)) { S.pos.set(van.x + 15, .2, van.z + 15); van.dp = 30; }
      for (let i = 0; i < 90 && !D.DV.now; i++) g.step(.033);
    }
    const e = D.DV.now; window.E = e; return e ? { van: e.c.style, courier: e.p.state, log: D.DV.log } : { log: D.DV.log, van: !!van }; }));
  // halfway down to the door with the first parcel
  const look = await ev(() => { const g = __game, S = g.S, e = window.E; if (!e) return null; for (let i = 0; i < 70; i++) g.step(.033);
    document.getElementById('hud').style.display = 'none'; const c = e.c, fx = Math.sin(c.h), fz = Math.cos(c.h), px = e.p.x + fx * 6 - fz * 1.8, pz = e.p.z + fz * 6 + fx * 1.8;   // on the pavement, a few metres along
    for (let i = 0; i < 20; i++) { S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - e.p.x, pz - e.p.z); S.pitch = .1; S.camDist = 1.3; S.lookIdle = 0; g.step(.033); }
    return { carrying: !!e.p.carryOn, wps: e.p.errand?.wps.length }; });
  L('mid', look); if (look) await p.screenshot({ path: out + '/delivery.png', timeout: 240000 });
  L('end', await ev(() => { const g = __game, e = window.E; if (!e) return null; for (let i = 0; i < 2400 && window.D.DV.now; i++) g.step(.033); for (let i = 0; i < 120; i++) g.step(.033);
    return { log: window.D.DV.log, courier: e.p.state, vanV: +e.c.v.toFixed(1) }; }));
  console.log('errors', errs); await b.close();
})();
