// Benchmark mode (?bench): it waits for the city to load, drives its loop and leaves the results on window.__bench.
// Run: node tests/bench-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 3, q: '?bench&q=low&benchstep=45', wait: 1000 }); const out = process.argv[2] || '.';
  // software rendering runs at about one frame a second, so let the loop cover ground faster here
  await p.waitForFunction(() => document.body.innerText.includes('Benchmark'), null, { timeout: 120000 });
  await p.waitForFunction(() => /fps ·|fps  ·/.test(document.body.innerText), null, { timeout: 300000 }); await p.screenshot({ path: out + '/bench_live.png', timeout: 240000 });
  await p.waitForFunction(() => window.__bench, null, { timeout: 900000 }); await p.screenshot({ path: out + '/bench_result.png', timeout: 240000 });
  const r = await p.evaluate(() => window.__bench); delete r.userAgent; delete r.preset; console.log('result', JSON.stringify(r));
  console.log('errors', errs); await b.close();
})();
