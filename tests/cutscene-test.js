// Screenshots an opening cutscene on High quality (depth of field, talking gestures, handheld camera).
// Run: node tests/cutscene-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ q: '?q=high' }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a);
  await p.waitForFunction(() => window.__chars, null, { timeout: 120000 }); // the character models
  await ev(async () => {
    const g = __game; window.CS = await import('/js/cutscene.js'); window.Q = await import('/js/quality.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.skip = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    g.begin(false); g.S.hour = 16.5; g.S.missionIdx = 8;
    g.S.pos.set(110, .2, 136); run(10); g.S.pos.set(110, .2, 119.5); run(4);
  });
  const shot = async (name, n) => { await ev(n => run(n), n); await p.waitForTimeout(400); await p.screenshot({ path: out + '/' + name + '.png' }); };
  console.log('quality', await ev(() => Q.QS ? JSON.stringify(Q.QS()) : '?'), 'cine', await ev(() => CS.cineOn()));
  await shot('cine_wide', 30);
  await ev(() => skip()); await shot('cine_hale_1', 40);
  await ev(() => skip()); await shot('cine_player', 25);
  await ev(() => skip()); await shot('cine_hale_2', 55);
  console.log('speaker', await ev(() => CS.cineSpeaker()), 'focus', await ev(() => CS.cineFocus().toFixed(2)));
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
