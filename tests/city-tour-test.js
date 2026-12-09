// A camera tour of the districts and landmarks, at fixed times of day. Saves one screenshot per view.
// Run: node tests/city-tour-test.js [outdir] [quality]
const H = require(process.env.HARNESS || './harness.js');
const VIEWS = [
  ['overview', 15.5, [330, 150, 260], [40, 0, -40]],
  ['docks', 16.8, [150, 22, 215], [250, 8, 180]],
  ['palm-grove', 10, [-176 + 22, 3, -40], [-176, 2, -8]],
  ['villas', 16, [-100, 14, -205], [-130, 2, -176]],
  ['ferris', 18.2, [20, 4, 128], [60, 18, 152]],
  ['downtown-street', 13, [-9, 2.2, 10], [-9, 6, -60]],
  ['ironworks', 14, [140, 6, -150], [200, 12, -150]],
  ['night-port', 21.5, [175, 15, 140], [270, 10, 220]],
];
(async () => {
  const { b, p, errs } = await H.open({ q: process.argv[3] ? '?q=' + process.argv[3] : '' }); const out = process.argv[2] || '.';
  await p.evaluate(async () => { window.CS = await import('/js/cutscene.js'); __game.begin(false); for (let i = 0; i < 10; i++) __game.step(.033); });
  for (const [name, hour, cam, look] of VIEWS) {
    await p.evaluate(([hour, cam, look]) => { const g = __game; g.S.hour = hour; g.S.pos.set(look[0], .2, look[2]); CS.playCine([{ cam, look, dur: 99, fov: 55 }]); for (let i = 0; i < 25; i++) g.step(.033); }, [hour, cam, look]);
    await p.waitForTimeout(400); await p.screenshot({ path: out + '/tour_' + name + '.png' });
  }
  const info = await p.evaluate(() => ({ cars: __game.cars.length, peds: __game.peds.length, calls: (() => { const r = __game.camera; return 0; })() }));
  console.log('info', JSON.stringify(info)); console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
