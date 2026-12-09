// Mission results: the failed card with Retry (Enter), then the passed card with the job's stats.
// Run: node tests/results-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async name => { await p.waitForTimeout(1500); await p.screenshot({ path: out + '/' + name + '.png' }); };
  await ev(async () => {
    const g = __game; window.M = await import('/js/missions.js'); window.CS = await import('/js/cutscene.js'); window.HUD = await import('/js/hud.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.skipCine = () => { for (let i = 0; i < 40 && CS.cineOn(); i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); run(3); } };
    g.begin(false); g.S.hour = 15; g.S.missionIdx = 0; g.S.pos.set(-22, .2, 125); run(10); g.S.pos.set(-22, .2, 119.5); run(5); skipCine(); run(5);
  });
  L('started', await ev(() => ({ active: M.missionActive(), cine: CS.cineOn(), idx: __game.S.missionIdx })));
  // fail it: the card comes up with a retry hint
  await ev(() => { __game.S.pos.set(60, .2, 60); M.failMission('Rico got spooked.'); }); await p.waitForTimeout(100); await ev(() => run(5));
  L('failed', await ev(() => ({ active: M.missionActive(), card: HUD.resultsOpen(), title: document.getElementById('rt').textContent, retry: M.canRetry() })));
  await shot('result_failed');
  await p.keyboard.press('Enter'); await ev(() => run(10));
  L('retried', await ev(() => ({ active: M.missionActive(), cine: CS.cineOn(), card: HUD.resultsOpen(), pos: [Math.round(__game.S.pos.x), Math.round(__game.S.pos.z)], banner: document.getElementById('bs').textContent })));
  // pass it after a while, with some shots and some damage taken
  await ev(() => { const S = __game.S; run(120); S.stats.shots += 12; S.stats.hits += 7; S.stats.dmg += 31.4; M.passMission(); run(5); });
  L('passed', await ev(() => ({ active: M.missionActive(), idx: __game.S.missionIdx, money: __game.S.money, rows: [...document.querySelectorAll('#rs li')].map(li => li.textContent) })));
  await shot('result_passed');
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
