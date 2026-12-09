// Old Mission block (Cormorant Ave / Strand Blvd, the block at -132, 88): the same three cameras at noon and at dusk,
// for before/after comparisons. Views are read back from the game canvas (no HUD; software GL runs out of memory on
// page screenshots). Prints what the block holds and the frame cost of each view.
// Run: node tests/old-mission-test.js <outdir> <tag> [hours, default 13,18.6] [quality, default low]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', tag = 'om', HRS = '13,18.6', Q = 'low'] = process.argv.slice(2);
const VIEWS = {
  drive: [[-107.6, 1.35, 68], [-116.5, 2.6, 96]],     // driver's eye, southbound on Cormorant Ave towards the beach, the block on the right
  walk: [[-117.5, 1.6, 77.6], [-118.6, 1.9, 100]],   // on the east pavement past the delivery door, looking down the shopfronts
  back: [[-95, 1.5, 107.2], [-124, 4.2, 94]],        // after turning east onto Strand Blvd, looking back at the corner
  // close-ups (not in the default set): the café, the fish shop, the cannery sign, the delivery door
  cafe: [[-112.5, 1.8, 99], [-120.2, 2.2, 95.6]], fish: [[-112.5, 1.8, 84], [-119.8, 2.4, 80.4]],
  ghost: [[-112, 4, 104], [-133.4, 8.6, 95.4]], service: [[-120, 1.7, 69.5], [-122.6, 1, 75.2]],
  // the lighter passes: a Midtown junction and two Downtown corners (localStretches.js)
  mid: [[-109, 1.6, 24], [-90, 2.6, 42]], dtsign: [[23.5, 1.7, 20], [14.6, 2.3, 12.6]], dtload: [[25, 1.7, -14], [15.6, 1.8, -4]],
};
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + Q, manualFrames: true, w: +process.env.W || 960, h: +process.env.HH || 540 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars && window.__assets, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log('block', await p.evaluate(async () => {
    window.W = await import('/js/world.js'); const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = { pos: [0, 0, 0], at: [0, 0, 0] };
    g.camera.lookAt = function () { return this.position.set(...__cam.pos), base.call(this, ...__cam.at); };
    g.begin(false); g.pl.g.visible = false; g.S.pos.set(-112, 0, 80); for (let i = 0; i < 10; i++) g.step(.033);
    let om = null; try { om = (await import('/js/oldMission.js')).omStats; } catch (e) { }
    // the block loads when the player first comes near: give it a few seconds
    for (let k = 0; om && k < 60 && om.bays < 2; k++) { await new Promise(r => setTimeout(r, 500)); g.step(.033); }
    for (let i = 0; i < 70; i++) g.step(.033);   // locals swap in (every 2 s)
    let ls = null; try { ls = (await import('/js/localStretches.js')).lsStats; } catch (e) { }
    return JSON.stringify({ om: om || 'no oldMission.js', ls });
  }));
  const ONLY = (process.env.VIEWS || 'drive,walk,back').split(',');
  for (const hour of HRS.split(',').map(Number)) for (const [k, [pos, at]] of Object.entries(VIEWS)) {
    if (!ONLY.includes(k)) continue;
    const r = await p.evaluate(([pos, at, h]) => { Object.assign(__cam, { pos, at }); const S = __game.S; S.pos.set(at[0], 0, at[2] - 6);
      for (let i = 0; i < 8; i++) { S.hour = h; __game.step(.033); }
      const inf = W.renderer.info; inf.autoReset = false; const ms = [];
      for (let i = 0; i < 3; i++) { inf.reset(); const t0 = performance.now(); __frame(); W.renderer.getContext().finish(); ms.push(performance.now() - t0); }
      return { ms: +ms.sort((a, b) => a - b)[1].toFixed(1), calls: inf.render.calls, tris: inf.render.triangles, u: W.renderer.domElement.toDataURL('image/jpeg', .9) }; }, [pos, at, hour]);
    fs.writeFileSync(`${out}/${tag}_${k}_${hour}.jpg`, Buffer.from(r.u.split(',')[1], 'base64')); delete r.u; console.log('view', k, hour, JSON.stringify(r));
  }
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
