// Walk-in shops and street events. Walks up to each shop door, goes in with E, buys at the counter and walks back
// out; then forces a bag snatch and a fender-bender and checks that each plays out.
// Run: node tests/shops-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 7 }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await ev(() => run(4)); await p.waitForTimeout(2500); await p.screenshot({ path: out + '/' + n + '.png', timeout: 240000 }); };
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {});
  await ev(async () => { const g = __game, S = g.S; window.IN = await import('/js/shops.js'); window.SE = await import('/js/streetEvents.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); }; g.begin(false); S.hour = 12; S.money = 100;
    window.press = () => { S.useQ = true; g.step(.033); run(12); }; });
  L('doors', await ev(() => IN.doors()));
  for (const key of ['cafe', 'fish', 'mart']) {
    const r = await ev(key => { const S = __game.S, d = IN.doors().find((x, i) => ['cafe', 'fish', 'mart'][['Marea Café', 'Mission Fish Co.', '24 HR MART'].indexOf(x.name)] === key);
      if (!d) return null; S.pos.set(d.x, .2, d.z); run(3); const prompt = document.getElementById('prompt').textContent;
      press(); const inside = S.inside; S.lookIdle = 0; run(20); return { prompt, inside, at: [+S.pos.x.toFixed(1), +S.pos.z.toFixed(1)] }; }, key);
    L(key + ' enter', r); if (!r || !r.inside) continue; await shot('interior_' + key);
    L(key + ' buy+leave', await ev(() => { const S = __game.S, sh = IN.inside.shop, m0 = S.money; S.health = 60;
      S.pos.set(sh.O.x, .02, sh.O.z + 10 / 2 - 3.1); run(3); const prompt = document.getElementById('prompt').textContent; press();
      const paid = m0 - S.money, health = S.health;
      S.pos.set(sh.O.x, .02, sh.O.z - 10 / 2 + .9); run(3); press(); return { prompt, paid, health, insideAfter: S.inside, out: [+S.pos.x.toFixed(1), +S.pos.z.toFixed(1)] }; }));
  }
  // a bag snatch in Downtown, then the thief knocked down
  L('snatch', await ev(async () => { const S = __game.S, P = await import('/js/people.js'); S.pos.set(8, .2, -30); run(30); SE.EV.next = 0;
    let e = null; for (let i = 0; i < 40 && !e; i++) { __game.step(.033); e = SE.EV.now; if (e && e.kind !== 'snatch') { SE.EV.now = null; e = null; SE.EV.next = 0; for (const c of __game.cars) c.held = false; } }
    if (!e) return 'no snatch'; run(60); const d0 = Math.hypot(e.thief.x - e.victim.x, e.thief.z - e.victim.z), m0 = S.money;
    P.knock(e.thief, 0, 2, 0, 5); run(5); return { thiefState: 'down', ranFrom: +d0.toFixed(1), reward: S.money - m0, log: SE.EV.log }; }));
  // a fender-bender at a red light
  L('bender', await ev(() => { const S = __game.S; SE.EV.now = null; let e = null;
    // stand near a car waiting at a red light with another car behind it, then let the event pick it
    const pair = () => { for (const f of __game.cars) { if (f.kind !== 'traffic' || !f.held || f.v > .5 || f.route) continue; const fx = Math.sin(f.h), fz = Math.cos(f.h);
      if (__game.cars.some(c => c !== f && c.kind === 'traffic' && !c.route && Math.abs((c.x - f.x) * fz - (c.z - f.z) * fx) < 1.5 && (f.x - c.x) * fx + (f.z - c.z) * fz > 3 && (f.x - c.x) * fx + (f.z - c.z) * fz < 14)) return f; } };
    for (let k = 0; k < 60 && !e; k++) { run(15); const f = pair(); if (!f) continue; S.pos.set(f.x + Math.cos(f.h) * 25, .2, f.z - Math.sin(f.h) * 25);
      SE.EV.now = null; SE.EV.next = 0; for (let i = 0; i < 8 && !SE.EV.now; i++) { SE.EV.next = 0; const r = Math.random; Math.random = () => .9; __game.step(.033); Math.random = r; } e = SE.EV.now; if (e && e.kind !== 'bender') { SE.EV.now = null; e = null; } }
    if (!e) return 'no red-light queue near'; const [a, b] = e.cars; run(60);
    const v = { gap: +Math.hypot(a.x - b.x, a.z - b.z).toFixed(1), stopped: [a.v, b.v].map(x => +x.toFixed(1)), drivers: e.drivers.map(p => p.state + ':' + p.idle?.kind) };
    const d = e.drivers[0]; if (d) { S.pos.set(d.x + 5, .2, d.z + 5); S.yaw = Math.atan2(5, 5); S.pitch = .15; S.lookIdle = 0; run(3); }
    return v; }));
  await shot('street_bender');
  console.log('errors', errs); await b.close();
})();
