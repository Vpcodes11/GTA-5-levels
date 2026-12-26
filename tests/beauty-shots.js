// Fixed views for judging the look of the city, with no HUD: the same camera, time and seed every run, so two runs
// can be compared shot for shot (tests/compare-shots.js). Run: node tests/beauty-shots.js <outdir> [names,...]
const H = require(process.env.HARNESS || './harness.js');
const VIEWS = [ // name, hour, camera, look-at
  ['street', 15.2, [-4, 1.7, 30], [-2, 4, -30]],          // Downtown at street level, looking up the avenue
  ['towers', 16.4, [30, 1.8, -18], [52, 40, -60]],        // the glass towers from the pavement, looking up
  ['skyline', 17.6, [-60, 38, 150], [30, 25, -40]],       // the skyline from above the beach, hills behind
  ['hills', 14, [60, 6, -120], [120, 40, -330]],          // north towards the hills
  ['oldmission', 17.8, [-100, 2.2, 112], [-140, 4, 86]],  // the Old Mission corner
  ['night', 21.5, [22, 1.8, 40], [22, 5, -40]],           // a Downtown street at night
  ['noon', 12.5, [19, 2.4, 70], [24, 3, -20]],            // the same street at midday, from a player's height
  ['aerial', 11, [150, 70, 160], [0, 0, 0]],              // a low aerial over Downtown and Midtown
  ['nightsky', 22, [-60, 38, 150], [30, 25, -40]],       // the skyline view after dark: lit offices from afar
  ['sea', 16.5, [12, 2.6, 164], [-50, 0, 260]],             // the beach and the open sea in the afternoon sun
  ['bay', 15.5, [60, 45, 120], [-40, 0, 330]],             // the bay from above the beach: the sea at a distance
  ['beachdusk', 17.4, [-60, 2.5, 168], [40, 1, 185]],     // along the beach late in the day, toward the pier and the port
  ['palms', 16, [-30, 1.8, 126], [10, 7, 118]],            // the palms along the beach road
  ['grove', 10, [-154, 3, -40], [-176, 2, -8]],            // Palm Grove: houses, hedges and street trees
  ['grovefront', 10, [-157.2, 1.7, 1.5], [-168, 2.3, 8]],  // one of its front yards from the pavement
  ['groverow', 10, [-153.2, 1.75, 34], [-166, 2.4, -6]],   // the row of homes along the avenue
  ['heights', 10, [73, 2.6, -152], [92, 4, -182]],         // Magnolia House, Palmera Heights
  ['hillhomes', 10, [60, 14, -232], [40, 34, -400]],       // the homes under the sign
  ['grovenight', 21.5, [-157.2, 1.7, 1.5], [-168, 2.3, 8]], // the same yard after dark: porch lamps and lit rooms
  ['east', 15, [292, 3, 20], [240, 2, -30]],                // the east end of the grid
  ['park', 16, [-101, 1.8, 15], [-86, 3.2, -4]],            // the Old Mission park: trees up close
  ['parknight', 21.5, [-101, 1.8, 15], [-86, 3.2, -4]],     // and after dark
  ['wheel', 15.5, [34, 2.4, 122], [59, 15, 152]],          // the Ferris wheel from the beach road
  ['wheelnight', 21.5, [34, 2.4, 122], [59, 15, 152]],     // and lit up after dark
  ['docks', 15.5, [172, 9, 150], [242, 14, 205]],          // the quay: cranes and the ship
  ['boardwalk', 17.5, [-34, 1.8, 117], [-12, 1, 121]],     // along the boardwalk at Rico's meeting place
];
(async () => {
  const out = process.argv[2] || '.', only = process.argv[3] ? process.argv[3].split(',') : null;
  const { b, p, errs } = await H.open({ seed: 777 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars && window.__assets, null, { timeout: 240000 }).catch(() => {});
  await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt; window.__view = null;
    g.camera.lookAt = function (...a) { const v = __view; if (!v) return base.apply(this, a); this.position.set(...v[0]); return base.call(this, ...v[1]); };
    g.begin(false); g.pl.g.visible = false; for (let i = 0; i < 10; i++) g.step(.033);
    for (const id of ['hud', 'say', 'toast', 'obj', 'prompt']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
  });
  for (const [name, hour, cam, look] of VIEWS) {
    if (only && !only.includes(name)) continue;
    await p.evaluate(([hour, cam, look]) => { const g = __game; __view = [cam, look]; g.S.hour = hour; g.S.pos.set(cam[0], .2, cam[2]); for (let i = 0; i < 30; i++) { g.S.hour = hour; g.step(.033); } }, [hour, cam, look]);
    await p.waitForTimeout(800); await p.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name);
  }
  console.log('errors', JSON.stringify(errs.filter(e => !/404|ERR_FAILED/.test(e)).slice(0, 5)));
  await b.close();
})();
