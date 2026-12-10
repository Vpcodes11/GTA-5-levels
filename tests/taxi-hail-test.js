// Taxi hails: someone at the kerb with an arm up, a taxi pulls over with its hazards on, they get in, it drives off.
// Run: node tests/taxi-hail-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 33, q: '?q=low' }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {});
  const res = await ev(async () => { const g = __game, S = g.S, TH = await import('/js/taxiHail.js'); window.TH = TH; g.begin(false); S.hour = 13;
    const phases = []; let shotAt = null;
    for (let i = 0; i < 9000; i++) {
      // stay in Downtown (the hail spot must be 18-90 m away), and let the next hail come quickly
      if (i % 300 === 0 && !TH.TX.now) { S.pos.set([0, 44, -44, 22][(i / 300) % 4], .2, [-22, 0, 22, -44][(i / 300) % 4]); TH.TX.next = Math.min(TH.TX.next, 1); }
      g.step(.033); const e = TH.TX.now;
      if (e && phases.at(-1) !== e.phase) phases.push(e.phase);
      if (e && e.phase === 'board' && !shotAt) { shotAt = { x: e.c.x, z: e.c.z, h: e.c.h, n: e.n }; window.__E = e; break; }
      if (TH.TX.log.includes('picked-up')) break;
    }
    return { phases, log: TH.TX.log, stopped: !!shotAt };
  });
  L('hail', res);
  if (res.stopped) {
    // look at the stopped taxi and its passenger from the far side of the road, then let them get in
    await ev(() => { const g = __game, S = g.S, e = window.__E, c = e.c; document.getElementById('hud').style.display = 'none';
      const px = c.x + e.n[0] * 9 - Math.sin(c.h) * 4, pz = c.z + e.n[1] * 9 - Math.cos(c.h) * 4;
      for (let i = 0; i < 25; i++) { S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - c.x, pz - c.z); S.pitch = .1; S.camDist = 1.3; S.lookIdle = 0; g.step(.033); } });
    await p.screenshot({ path: out + '/taxi_hail.png', timeout: 240000 });
    L('track', await ev(() => { const e = window.__E, r = []; for (let i = 0; i < 90; i++) { __game.step(.033); if (i % 15 === 0) r.push([+e.p.x.toFixed(2), +e.p.z.toFixed(2), e.p.state, +e.p.board?.x.toFixed(2), +e.p.board?.z.toFixed(2)]); } return r; }));
    L('after', await ev(() => { const TH = window.TH, e = window.__E, v0 = e.c.v; for (let i = 0; i < 600 && !TH.TX.log.includes('picked-up'); i++) __game.step(.033);
      for (let i = 0; i < 150; i++) __game.step(.033); return { log: TH.TX.log, pedState: e.p.state, taxiV: +e.c.v.toFixed(1), dp: +(e.c.dp || 0).toFixed(1) }; }));
  }
  console.log('errors', errs); await b.close();
})();
