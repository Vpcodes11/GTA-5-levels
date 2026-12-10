// Bullseye Arms: the shop front on Tower St, going in, buying a pistol at the counter, and back out.
// Run: node tests/gunshop-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async name => { await p.waitForTimeout(600); await p.screenshot({ path: out + '/' + name + '.png' }); };
  await p.waitForFunction(() => window.__chars, null, { timeout: 200000 });
  await ev(async () => {
    const g = __game;
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.goTo = (x, z, yaw) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); if (yaw !== undefined) g.S.yaw = yaw; run(3); };
    window.press = () => { g.S.useQ = true; run(2); run(12); };
    const $ = id => document.getElementById(id);
    window.state = () => ({ inside: g.S.inside, name: g.S.insideName, shop: g.S.shopOpen, prompt: $('prompt').hidden ? '' : $('prompt').textContent, money: g.S.money, pistol: g.S.owned[1], ammo: g.S.ammo.pistol, pos: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)] });
    g.begin(false); g.S.hour = 16; g.S.money = 5000; run(5);
  });
  // the front, from the pavement edge
  await ev(() => { goTo(41.5, -29.0, .45); __game.S.pitch = .05; run(20); }); await shot('gun_front');
  await ev(() => { __game.S.hour = 21.5; run(10); }); await shot('gun_front_night');
  await ev(() => { __game.S.hour = 16; goTo(44, -30.9, 0); }); L('at door', await ev(() => state()));
  await ev(() => press()); L('inside', await ev(() => state())); L('greet', await ev(() => document.getElementById('say').textContent));
  await ev(() => run(30)); await shot('gun_room');
  await ev(() => { __game.S.yaw = Math.PI + 1.2; run(25); }); await shot('gun_room_east');
  await ev(() => { __game.S.yaw = Math.PI - 1.2; run(25); }); await shot('gun_room_west');
  // the counter
  await ev(() => goTo(-1760, .1, Math.PI)); L('counter', await ev(() => state()));
  await ev(() => press()); L('shop open', await ev(() => state()));
  await shot('gun_shop_dialog');
  await ev(() => { document.querySelector('#shopList li button').click(); }); L('bought', await ev(() => state()));
  await ev(() => { document.getElementById('shopClose').click(); run(3); }); L('closed', await ev(() => state()));
  // out again
  await ev(() => goTo(-1760, -3.4)); L('door inside', await ev(() => state()));
  await ev(() => press()); L('outside', await ev(() => state()));
  await ev(() => { __game.S.wanted = 1; goTo(44, -30.9); press(); }); L('wanted', await ev(() => state()));
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
