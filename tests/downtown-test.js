// Downtown street detail: kerbs, worn roads with patches and manholes, street name signs, tidy parked cars.
// Also checks that the city plan is unchanged by the detail pass. Run: node tests/downtown-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png' }); };
  await ev(async () => {
    const g = __game, S = g.S; window.ST = await import('/js/streets.js'); window.W = await import('/js/world.js'); window.C = await import('/js/cars.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    g.begin(false); S.hour = 10.5; run(3);
  });
  L('detail', await ev(() => ST.streetStats));
  // a fingerprint of the building plan: it must not move when detail is added
  L('plan', await ev(() => { let h = 0; for (const b of W.blocks) h = (h * 31 + b.cx * 7 + b.cz * 13) % 1e9; return { blocks: W.blocks.length, hash: h }; }));
  L('names', await ev(() => ({ bank_east: ST.streetAt(22, 0), bank_south: ST.streetAt(0, 22), tower_north: ST.streetAt(0, -66), tower_st: ST.streetAt(-30, -22), offroad: ST.streetAt(0, 0) })));
  L('parked downtown', await ev(() => { const t = C.cars.filter(c => c.tidy); return { n: t.length, allParked: t.every(c => c.kind === 'parked'), headings: [...new Set(t.map(c => +(c.h / Math.PI).toFixed(2)))] }; }));
  // traffic is not blocked by cars parked at the kerb
  // traffic in the kerb lane drives past the parked cars instead of queueing behind them
  L('traffic passes parked cars', await ev(() => { const S = __game.S; S.t = 0; const t = [];
    for (const pc of C.cars.filter(c => c.tidy).slice(0, 8)) {
      const fx = Math.sin(pc.h), fz = Math.cos(pc.h), nx = fz, nz = -fx; // n: from the kerb towards the road centre
      const x = pc.x + nx * 2.1 - fx * 12, z = pc.z + nz * 2.1 - fz * 12; if (C.cars.some(o => Math.hypot(o.x - x, o.z - z) < 5)) continue;
      const c = C.makeCar(x, z, pc.h, 'traffic'); C.resetAI(c, false); c.v = 8; t.push([c, x, z]);
    }
    let pushes = 0; run(400, () => { for (const [c] of t) if (c.push > 0) pushes++; });
    return { n: t.length, moved: t.filter(([c, x, z]) => Math.hypot(c.x - x, c.z - z) > 12).length, pushes }; }));
  const view = async (name, x, z, yaw, pitch, dist) => { await ev(([x, z, yaw, pitch, dist]) => { const S = __game.S; S.pos.set(x, .2, z); S.yaw = yaw; S.pitch = pitch; S.camDist = dist; S.lookIdle = 0; __game.pl.g.visible = false; run(2); S.camDist = dist; }, [x, z, yaw, pitch, dist]); await shot(name); };
  await view('downtown_sign', 22 - 9, -22 + 12, Math.PI * .8, .05, 4);
  await view('downtown_street', 22 - 7.5, -22 + 30, Math.PI * .92, .18, 6);
  await view('downtown_junction', 22, -22 + 16, 0.05, .75, 14);
  await view('downtown_kerb', -22 + 7, 10, -Math.PI * .35, .25, 5);
  console.log('errors', errs);
  await b.close();
})();
