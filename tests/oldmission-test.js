// The Old Mission block (oldMission.js at street level, oldMissionFacades.js above), before and after: the same seed,
// driving-camera poses and times of day, with ?noblock giving the block as it was. The block loads on approach; the
// time from approach to both parts built is reported as blockLoadMs. Records load time, frames per second while driving past, draw calls and
// triangles. Writes <outdir>/<before|after>/<shot>.png and stats.json (for tests/compare-shots.js).
// Run: node tests/oldmission-test.js <outdir> [before|after|both]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const POSES = [ // [name, car x, z, heading, camera swing]: the driving camera stays behind the car, swung toward the block
  ['beachroad', -100, 107.1, -Math.PI / 2, -.45],  // westbound on the beach road, the block ahead on the right
  ['avenue', -107.1, 112, Math.PI, .64],           // northbound on Cormorant Ave, the block on the left
  ['parked', -112, 107.1, -Math.PI / 2, -.51],    // pulled up behind the parked showcase sedan
  ['row', -16, 107.1, -Math.PI / 2, -.4]];         // westbound along the row, the blocks east of Old Mission on the right
(async () => {
  const out = process.argv[2] || '.', which = process.argv[3] || 'both';
  for (const tag of which === 'both' ? ['before', 'after'] : [which]) {
    const dir = out + '/' + tag; fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now(); const { b, p, errs } = await H.open({ seed: 4242, q: tag === 'before' ? '?noblock' : '', wait: 1 }); const tGame = Date.now() - t0;
    await p.waitForFunction(() => window.__assets !== undefined && window.__chars !== undefined, null, { timeout: 180000 }).catch(() => {}); const tAll = Date.now() - t0;
    const info = await p.evaluate(async () => { const g = __game, S = g.S, C = await import('/js/cars.js'); window.C = C;
      g.begin(false); for (const c of [...g.cars]) if (c.kind === 'traffic' && Math.hypot(c.x + 132, c.z - 95) < 90) C.removeCar(c);
      let car; for (let i = 0; i < 30; i++) { car = C.makeCar(-96, 107.1, -Math.PI / 2, 'parked', 0x2f6db3); if (car.style === 'sedan') break; C.removeCar(car); }
      C.enterCar(car); const t0 = performance.now(); for (let i = 0; i < 10; i++) g.step(.033);
      // the block loads when the player comes near: wait for both parts (only with the block on)
      let F = null, OM = null; if (!location.search.includes('noblock')) for (let i = 0; i < 600; i++) {
        F = await import('/js/oldMissionFacades.js'); OM = await import('/js/oldMission.js');
        if (F.omStats.pieces > 0 && OM.omStats.bays > 0) break; await new Promise(r => setTimeout(r, 100)); g.step(.033);
      }
      return { block: F ? { ...F.omStats, street: OM.omStats } : { pieces: 0, tris: 0 }, blockLoadMs: F ? Math.round(performance.now() - t0) : 0 }; });
    const stats = { tag, loadMs: { game: tGame, allAssets: tAll, blockOnApproach: info.blockLoadMs }, block: info.block, shots: [] };
    for (const hour of [13, 19.4]) for (const [name, x, z, h, look] of POSES) {
      const r = await p.evaluate(async ([x, z, h, look, hour]) => {
        const g = __game, S = g.S, c = S.myCar, W = await import('/js/world.js'), PO = await import('/js/post.js');
        S.hour = hour; c.x = x; c.z = z; c.h = h; c.v = 7; c.sa = 0; c.yv = 0; S.lookIdle = 0;
        for (let i = 0; i < 24; i++) { S.keys.KeyW = i < 12; g.step(.033); S.yaw = c.h + Math.PI + look; S.pitch = .1; } S.keys.KeyW = false;
        const R = W.renderer; R.info.autoReset = false; R.info.reset(); PO.render(); const res = { calls: R.info.render.calls, tris: +(R.info.render.triangles / 1e6).toFixed(2) }; R.info.autoReset = true; return res;
      }, [x, z, h, look, hour]);
      const shot = (hour < 15 ? 'day_' : 'dusk_') + name, t = Date.now();
      await p.screenshot({ path: `${dir}/${shot}.png`, timeout: 240000 }); stats.shots.push({ shot, ...r, captureMs: Date.now() - t });
    }
    // frames per second: let the game's own loop run for 8 s while the car drives past the block in daylight
    stats.fps = await p.evaluate(async () => { const g = __game, S = g.S, c = S.myCar; S.hour = 13; c.x = -96; c.z = 107.1; c.h = -Math.PI / 2; c.v = 9; S.keys.KeyW = true;
      const n0 = performance.now(); let frames = 0; await new Promise(res => { const tick = () => { frames++; if (performance.now() - n0 < 8000) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
      S.keys.KeyW = false; const s = (performance.now() - n0) / 1000; return { frames, seconds: +s.toFixed(1), fps: +(frames / s).toFixed(2), msPerFrame: Math.round(s * 1000 / frames) }; });
    fs.writeFileSync(dir + '/stats.json', JSON.stringify(stats, null, 1));
    console.log(tag, JSON.stringify({ load: stats.loadMs, fps: stats.fps, block: { pieces: stats.block.pieces, tris: Math.round(stats.block.tris), street: stats.block.street } }));
    for (const s of stats.shots) console.log('  ', s.shot.padEnd(16), 'calls', s.calls, 'tris', s.tris + 'M');
    console.log('errors', errs); await b.close();
  }
})();
