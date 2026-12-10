// Bay Threads: the shop front, going in, trying on a jacket and trousers at the mirror, buying them (charged once, worn,
// saved) and leaving. Run: node tests/clothes-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async name => { await p.waitForTimeout(600); await p.screenshot({ path: out + '/' + name + '.png' }); };
  const key = async code => { await p.keyboard.press(code); await ev(() => run(3)); };
  await p.waitForFunction(() => window.__chars, null, { timeout: 200000 });
  await ev(async () => {
    const g = __game; window.CL = await import('/js/clothes.js'); window.SV = await import('/js/save.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.goTo = (x, z, yaw) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); if (yaw !== undefined) g.S.yaw = yaw; run(3); };
    window.press = () => { g.S.useQ = true; run(2); run(12); };
    const $ = id => document.getElementById(id);
    window.tint = () => { const r = {}; g.pl?.rig?.obj.traverse(o => { if (o.isMesh && /suit|pants/i.test(o.name)) r[o.name] = o.material.customProgramCacheKey?.() === 'garment-tint'; }); return r; };
    window.state = () => ({ inside: g.S.inside, shop: g.S.shopOpen, wardrobe: CL.wardrobeOpen(), prompt: $('prompt').hidden ? '' : $('prompt').textContent, money: g.S.money, outfit: g.S.outfit, pos: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)] });
    g.begin(false); g.S.hour = 15; g.S.money = 2000; run(5);
  });
  L('rig hooked', await ev(() => tint()));
  await ev(() => { goTo(60.5, -48.5, Math.PI / 2 + .6); __game.S.pitch = .05; run(20); }); await shot('clothes_front');
  await ev(() => goTo(55.9, -45.4, -Math.PI / 2)); L('at door', await ev(() => state()));
  await ev(() => press()); L('inside', await ev(() => state()));
  await ev(() => run(25)); await shot('clothes_room');
  await ev(() => goTo(-1800 - 3.2, .6)); L('mirror', await ev(() => state()));
  await ev(() => press()); L('wardrobe', await ev(() => state()));
  await ev(() => run(20)); await shot('clothes_before');
  // jacket: two to the right (charcoal); trousers: three to the right (denim)
  await key('ArrowRight'); await key('ArrowRight'); await key('ArrowDown'); await key('ArrowDown'); for (let i = 0; i < 3; i++) await key('ArrowRight');
  L('preview', { ...(await ev(() => state())), panel: await ev(() => document.querySelector('#wardrobe .tot').textContent) });
  await ev(() => run(15)); await shot('clothes_preview');
  await key('Enter'); L('bought', { ...(await ev(() => state())), panel: await ev(() => document.querySelector('#wardrobe .tot').textContent) });
  // a second look: cream jacket, then leave without paying: back to what you bought
  await key('ArrowUp'); await key('ArrowUp'); for (let i = 0; i < 5; i++) await key('ArrowRight');
  await ev(() => run(10)); await shot('clothes_cream_preview');
  await key('Escape'); L('closed unpaid', await ev(() => state()));
  L('saved', await ev(() => { __game.save(); return SV.loadSave()?.outfit; }));
  await ev(() => goTo(-1800, -3.4)); await ev(() => press()); L('outside', await ev(() => state()));
  await ev(() => { const S = __game.S; S.yaw = Math.PI / 2 + .3; S.pitch = .1; run(25); }); await shot('clothes_street');
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
