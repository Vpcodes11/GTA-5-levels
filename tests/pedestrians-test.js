// Pedestrians: wait at the kerb, cross on the walk phase, sit on benches, wait at bus stops, look at phones.
// Run: node tests/pedestrians-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png' }); };
  await ev(async () => {
    const g = __game, S = g.S; window.D = await import('/js/districts.js'); window.PP = await import('/js/people.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    g.begin(false); S.hour = 11; run(3);
  });
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 90000 }).catch(() => console.log('no character models: box bodies'));
  L('spots', await ev(() => ({ sit: D.spots.filter(s => s.kind === 'sit').length, stop: D.spots.filter(s => s.kind === 'stop').length })));
  // simulate a couple of minutes and watch every state change
  const stats = await ev(() => {
    const peds = __game.peds, prev = peds.map(p => p.state), seen = { wait: 0, cross: 0, sit: 0, stop: 0, phone: 0 }, bad = [], arrived = new Set();
    let maxCross = 0, crossedOK = 0;
    run(3600, () => {
      peds.forEach((p, i) => {
        if (p.state !== prev[i]) {
          if (p.state === 'wait') seen.wait++;
          if (p.state === 'cross') { seen.cross++; const ax = p.cross.ax; if (D.lightState(ax) !== 'green') bad.push(ax + ':' + D.lightState(ax)); }
          if (prev[i] === 'cross' && p.state === 'walk') crossedOK++;
          if (p.state === 'idle') seen[p.idle.kind]++;
          prev[i] = p.state;
        }
      });
      maxCross = Math.max(maxCross, PP.crossers.length);
    });
    return { seen, crossedOK, startedOnRed: bad, maxCrossersAtOnce: maxCross, nowIdle: peds.filter(p => p.state === 'idle').length, down: peds.filter(p => p.state === 'down').length };
  });
  L('two minutes', stats);
  // pictures: the camera stands a few metres from the person, the player hidden
  const view = async (pred, name, ang = 0) => { const r = await ev(([src, ang]) => { const S = __game.S, p = __game.peds.find(eval(src)); if (!p) return null;
      const f = p.g.rotation.y + ang, px = p.x + Math.sin(f) * 3, pz = p.z + Math.cos(f) * 3; S.pos.set(px, .2, pz); __game.pl.g.visible = false;
      S.yaw = Math.atan2(px - p.x, pz - p.z); S.pitch = .12; S.camDist = 1.5; S.lookIdle = 0; run(3); return [p.state, p.idle?.kind || p.cross?.ax, p.rig ? 'rig' : 'box']; }, [pred, ang]);
    L(name, r); await shot(name); };
  await view("p => p.state === 'idle' && p.idle.kind === 'sit' && p.pose > .9", 'peds_bench', 1.2);
  await view("p => p.state === 'wait'", 'peds_kerb', .5);
  await ev(async () => { const W = await import('/js/world.js'), p = __game.peds.find(p => p.state === 'walk' && p.rig) || __game.peds.find(p => p.state === 'walk');
    p.b = W.blocks.find(b => b.cx === 44 && b.cz === 0); p.s = 10; p.dir = 1; p.ox = p.oz = 0; window.__ph = p; p.phoneIn = 0; run(45); });
  await view("p => p === window.__ph", 'peds_phone', .6);
  await view("p => p.state === 'idle' && p.idle.kind === 'stop' && p.pose > .9", 'peds_busstop', .4);
  console.log('errors', errs);
  await b.close();
})();
