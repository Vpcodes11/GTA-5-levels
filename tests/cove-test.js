// Mission Cove (coast.js): the same views with and without the cove (?nocove), day and dusk, with draw calls,
// triangles and load time; then a walk up the pier ramp onto the deck and out to the end.
// Run: node tests/cove-test.js <outdir> [before|after|both]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const VIEWS = [   // name, standing at (x, z), looking at (x, z), camera pitch
  ['promenade', -132, 121, -100, 190, .12],
  ['pierhead', -92, 152, -104, 147, .02],
  ['pierend', -100, 230, -110, 150, .16, 1.05],
  ['fort', -199, 160, -222, 144, .08],
  ['bay', -60, 168, -150, 280, .05],
  ['beach', -96, 140, -150, 154, .06],          // lifeguard towers, umbrellas, volleyball
];
(async () => {
  const out = process.argv[2] || '.', which = process.argv[3] || 'both';
  for (const tag of which === 'both' ? ['before', 'after'] : [which]) {
    const dir = out + '/' + tag; fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now(), { b, p, errs } = await H.open({ seed: 4242, q: tag === 'before' ? '?nocove' : '', wait: 1 }), tGame = Date.now() - t0;
    await p.evaluate(() => { const g = __game; g.begin(false); g.S.pos.set(-120, .2, 125); for (let i = 0; i < 90; i++) g.step(.033); document.getElementById('hud').style.display = 'none'; });
    let cove = null;
    if (tag === 'after') {
      for (let i = 0; i < 150 && !(await p.evaluate(() => import('/js/coast.js').then(m => m.coveStats.loaded))); i++) await p.waitForTimeout(2000);
      cove = await p.evaluate(() => import('/js/coast.js').then(m => ({ ...m.coveStats, tris: Math.round(m.coveStats.tris) })));
      console.log('cove', JSON.stringify(cove), 'game', tGame, 'ms');
    }
    const stats = { load: { game: tGame }, cove, shots: [] };
    for (const hour of [13, 19.3]) for (const [name, x, z, lx, lz, pitch, y = .2] of VIEWS) {
      const st = await p.evaluate(([x, z, lx, lz, pitch, hour, y]) => { const g = __game, S = g.S; S.hour = hour; g.pl.g.visible = false;
        for (let i = 0; i < 40; i++) { S.pos.set(x, y, z); S.yaw = Math.atan2(x - lx, z - lz); S.pitch = pitch; S.camDist = 1.2; S.lookIdle = 0; g.step(.033); }
        return true; }, [x, z, lx, lz, pitch, hour, y]);
      const t1 = Date.now(); await p.screenshot({ path: `${dir}/${hour < 15 ? 'day' : 'dusk'}_${name}.png`, timeout: 300000 });
      const shotName = (hour < 15 ? 'day_' : 'dusk_') + name; stats.shots.push({ shot: shotName, ...await p.evaluate(async t => { const W = await import('/js/world.js'), PO = await import('/js/post.js'), R = W.renderer; R.info.autoReset = false; R.info.reset(); PO.render(); const i = R.info.render, r = { calls: i.calls, tris: +(i.triangles / 1e6).toFixed(2), captureMs: t }; R.info.autoReset = true; return r; }, Date.now() - t1) });
    }
    if (tag === 'after') console.log('walk', JSON.stringify(await p.evaluate(() => { const g = __game, S = g.S; g.pl.g.visible = true; S.hour = 13;
      S.pos.set(-100, .2, 156); S.face = 0; S.yaw = Math.PI; const ys = []; S.keys.KeyW = true;
      for (let i = 0; i < 700 && S.pos.z < 232; i++) { S.yaw = Math.PI; g.step(.033); if (i % 60 === 0) ys.push([+S.pos.z.toFixed(1), +S.pos.y.toFixed(2)]); }
      S.keys.KeyW = false; return { end: [+S.pos.x.toFixed(1), +S.pos.y.toFixed(2), +S.pos.z.toFixed(1)], ys }; })));
    fs.writeFileSync(dir + '/stats.json', JSON.stringify(stats, null, 1));
    for (const v of stats.shots) console.log(tag, v.shot.padEnd(16), 'calls', v.calls, 'tris', v.tris + 'M');
    console.log('errors', errs); await b.close();
  }
})();
