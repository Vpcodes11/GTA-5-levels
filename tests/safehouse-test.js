// The safehouse: the street door, going in, the TV news, sleeping (saves, morning), the fridge, and back out.
// Run: node tests/safehouse-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async name => { await p.waitForTimeout(600); await p.screenshot({ path: out + '/' + name + '.png' }); };
  await p.waitForFunction(() => window.__chars, null, { timeout: 200000 });
  await ev(async () => {
    const g = __game; window.SH = await import('/js/safehouse.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.goTo = (x, z, yaw) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); if (yaw !== undefined) g.S.yaw = yaw; run(3); };
    window.press = () => { g.S.useQ = true; run(2); run(12); };
    window.state = () => ({ inside: g.S.inside, name: g.S.insideName, prompt: document.getElementById('prompt').hidden ? '' : document.getElementById('prompt').textContent, hour: +g.S.hour.toFixed(2), hp: Math.round(g.S.health), pos: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)] });
    g.begin(false); g.S.hour = 17.5; g.S.money = 42000; run(5);
  });
  // the street door, seen from across the pavement
  await ev(() => { goTo(-45.9, 106, 0); __game.S.pitch = .12; run(20); }); await shot('safe_door');
  await ev(() => goTo(-45.95, 101.6, 0)); L('at door', await ev(() => state()));
  await ev(() => press()); L('inside', await ev(() => state())); await ev(() => run(30)); await shot('safe_room');
  // look the other way, at the bed and the window
  await ev(() => { const S = __game.S; S.yaw = Math.PI + 1.1; run(30); }); await shot('safe_room2');
  await ev(() => { const S = __game.S; goTo(S.pos.x - 3.2 + 3.3 + 0, S.pos.z - (-2.5) + 1.2 - 3.0); }); // the TV spot
  await ev(() => { const S = __game.S, O = -1720; goTo(O + 3.3, 1.2); }); L('tv', await ev(() => state()));
  await ev(() => press()); L('news', await ev(() => document.getElementById('say').textContent));
  await ev(() => { __game.S.yaw = -Math.PI / 2 + .3; run(20); }); await shot('safe_tv');
  await ev(() => { goTo(-1720 - 2.2, 1.4); __game.S.health = 40; }); L('bed', await ev(() => state()));
  await ev(() => press()); L('slept', { ...(await ev(() => state())), toast: await ev(() => document.getElementById('toast').textContent), saved: await ev(() => !!localStorage.getItem('sunreach-bay-save-v1')) });
  await ev(() => { goTo(-1720 - 3.9, -2.6); __game.S.health = 50; press(); }); L('fridge', await ev(() => state()));
  await ev(() => { goTo(-1720 + 3.2, -3.1); }); L('door inside', await ev(() => state()));
  await ev(() => press()); L('outside', await ev(() => state()));
  // with a wanted level the door stays shut
  await ev(() => { __game.S.wanted = 1; goTo(-45.95, 101.6); press(); }); L('wanted', await ev(() => state()));
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
