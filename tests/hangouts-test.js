// Hangouts: hot-dog carts with a vendor and a queue that moves, a busker with a crowd, groups with drinks outside
// the late-night places after dark. Run: node tests/hangouts-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 14, q: '?q=low' }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {});
  await ev(async () => { const g = __game, S = g.S; window.HG = (await import('/js/hangouts.js')).hangouts; g.begin(false); S.hour = 12.5; window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    document.getElementById('hud').style.display = 'none';
    window.look = (at, from, h = .15) => { for (let i = 0; i < 40; i++) { S.pos.set(from.x, .2, from.z); g.pl.g.visible = false; S.yaw = Math.atan2(from.x - at.x, from.z - at.z); S.pitch = h; S.camDist = 1.2; S.lookIdle = 0; g.step(.033); } }; });
  // a minute near the first cart: the vendor arrives, a queue forms and moves
  L('cart', await ev(() => { const c = HG.carts[0], S = __game.S; S.pos.set(c.c.x + c.n[0] * 6, .2, c.c.z + c.n[1] * 6); let served = 0, prev = null;
    for (let i = 0; i < 1800; i++) { __game.step(.033); if (prev && c.line[0] !== prev) served++; prev = c.line[0]; }
    return { vendor: c.staff?.idle?.kind, queue: c.line.length, served }; }));
  await ev(() => { const c = HG.carts[0]; look(c.c, { x: c.c.x + c.n[0] * 7 - c.n[1] * 5, z: c.c.z + c.n[1] * 7 + c.n[0] * 5 }); });
  await p.screenshot({ path: out + '/hangout_cart.png', timeout: 240000 });
  L('busker', await ev(() => { const b = HG.buskers[0], S = __game.S; S.pos.set(b.s.x, .2, b.s.z + 10); run(1200); return { busker: b.who?.idle?.kind, guitar: !!b.who?.prop, crowd: b.crowd.length }; }));
  await ev(() => { const b = HG.buskers[0], n = b.n; look(b.s, { x: b.s.x + n[0] * 1.8 - n[1] * 7, z: b.s.z + n[1] * 1.8 + n[0] * 7 }, .08); });
  await p.screenshot({ path: out + '/hangout_busker.png', timeout: 240000 });
  L('night', await ev(() => { const S = __game.S; S.hour = 22.5; const g = HG.bars[0]; S.pos.set(g.c.x + 8, .2, g.c.z + 8); run(1500); return HG.bars.map(g => g.group.length).concat([HG.bars[0]?.group.filter(p => p.prop).length]); }));
  await ev(() => { const g = HG.bars[0], n = g.n; look(g.c, { x: g.c.x + n[0] * .6 - n[1] * 7, z: g.c.z + n[1] * .6 + n[0] * 7 }, .06); });
  await p.screenshot({ path: out + '/hangout_night.png', timeout: 240000 });
  console.log('errors', errs); await b.close();
})();
