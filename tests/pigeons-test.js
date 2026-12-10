// Pigeons: flocks on the pavements by benches and bus stops; they take off when you come close and land again
// at another spot. Run: node tests/pigeons-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 8, q: '?q=low' }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await ev(async () => { const g = __game, S = g.S; window.PG = await import('/js/pigeons.js'); g.begin(false); S.hour = 11; window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    document.getElementById('hud').style.display = 'none'; });
  L('flocks', await ev(() => ({ roosts: PG.roosts.length, birds: PG.birds.length })));
  // a flock in Downtown: look at it from a few metres off
  const r = await ev(() => { const g = __game, S = g.S, r = PG.roosts.find(r => Math.abs(r.x) < 70 && r.z > -90 && r.z < 70) || PG.roosts[0]; window.R0 = r;
    // stand on the pavement a few metres along from the flock (perpendicular to the way to the block's middle)
    const bx = r.cx - r.x, bz = r.cz - r.z, bl = Math.hypot(bx, bz) || 1, ax = Math.abs(bx) > Math.abs(bz) ? 0 : 1, az = ax ? 0 : 1, px = r.x + ax * 6 + bx / bl * 1.2, pz = r.z + az * 6 + bz / bl * 1.2; for (let i = 0; i < 40; i++) { S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - r.x, pz - r.z); S.pitch = .02; S.camDist = 1; S.lookIdle = 0; g.step(.033); }
    const fl = PG.birds.filter(d => d.r === r); return { at: [Math.round(r.x), Math.round(r.z)], flock: fl.length, onGround: fl.filter(d => d.st === 'ground').length }; });
  L('roost', r); await p.screenshot({ path: out + '/pigeons_ground.png', timeout: 240000 });
  // walk into them: they take off
  L('scared', await ev(() => { const g = __game, S = g.S, r = window.R0; const fl = PG.birds.filter(d => d.r === r); g.pl.g.visible = true;
    for (let i = 0; i < 12; i++) { S.pos.set(r.x + 1, .2, r.z + 1); g.step(.033); }
    window.FL = fl; return { flying: fl.filter(d => d.st === 'fly').length, of: fl.length, maxY: +Math.max(...fl.map(d => d.y)).toFixed(2) }; }));
  await ev(() => { const g = __game, S = g.S, r = window.R0; const bx = r.cx - r.x, bz = r.cz - r.z, ax = Math.abs(bx) > Math.abs(bz) ? 0 : 1, az = ax ? 0 : 1, px = r.x + ax * 9, pz = r.z + az * 9; for (let i = 0; i < 8; i++) { S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - r.x, pz - r.z); S.pitch = .25; S.camDist = 1; g.step(.033); } });
  await p.screenshot({ path: out + '/pigeons_flying.png', timeout: 240000 });
  L('landed', await ev(() => { const g = __game, S = g.S; S.pos.set(window.R0.x + 60, .2, window.R0.z); run(450); return { ground: window.FL.filter(d => d.st === 'ground').length, of: window.FL.length, roosts: new Set(window.FL.map(d => d.r)).size }; }));
  console.log('errors', errs); await b.close();
})();
