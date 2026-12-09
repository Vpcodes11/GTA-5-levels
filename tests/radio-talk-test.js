// Radio talk: forces a few DJ breaks on each station and prints what was said (headless browsers usually have
// no speech voices, so each line completes at once; the text is what matters here).
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=low', manualFrames: true, w: 480, h: 270 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log(await p.evaluate(async () => {
    const A = await import('/js/audio.js'); __game.begin(false); __game.S.hour = 19;
    const out = ['voices ' + (speechSynthesis.getVoices() || []).length];
    for (const i of [0, 1, 2]) for (let k = 0; k < 6; k++) A.radioBreak(i, false);
    __game.S.wanted = 3; for (let i = 0; i < 4; i++) __game.step(.033); A.radioBreak(0, false);
    await new Promise(r => setTimeout(r, 300));
    return out.concat(A.radioLog).join('\n');
  }));
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
