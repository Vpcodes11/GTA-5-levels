// The phone: open it, read the first text, call Rico (he marks the job on the map), check Stats, and get a text after a job.
// Run: node tests/phone-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async name => { await p.waitForTimeout(500); await p.screenshot({ path: out + '/' + name + '.png' }); };
  const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(80); } };
  const ph = () => ev(() => ({ open: PH.phoneOpen(), title: document.getElementById('phTitle').textContent, items: [...document.querySelectorAll('#phList li')].map(l => l.textContent.slice(0, 60)), on: document.querySelector('#phList li.on')?.textContent.slice(0, 30) }));
  await ev(async () => {
    const g = __game; window.PH = await import('/js/phone.js'); window.M = await import('/js/missions.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    g.begin(false); g.S.hour = 13; g.S.pos.set(30, .2, 60); run(10);
  });
  await key('KeyN'); L('home', await ph()); await shot('phone_home');
  await key('ArrowRight'); await key('Enter'); L('messages', await ph());
  await key('Enter'); L('read', await ph()); await shot('phone_text');
  await key('Backspace', 2); await key('ArrowLeft'); await key('Enter'); L('contacts', await ph()); // back home on Messages, left to Contacts
  await key('Enter'); await ev(() => run(10)); L('calling', await ph()); await shot('phone_call');
  await ev(() => run(200));
  L('after call', await ev(() => ({ waypoint: __game.S.waypoint, say: document.getElementById('say').textContent })));
  await key('Backspace'); await key('ArrowLeft'); await key('Enter'); L('stats', await ph()); // home on Contacts, left wraps to Stats await shot('phone_stats');
  await key('KeyN'); L('closed', await ev(() => PH.phoneOpen()));
  // a job done: the next giver texts about the next one
  await ev(() => { const S = __game.S; S.pos.set(-22, .2, 119.5); run(5); for (let i = 0; i < 40; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); run(3); } M.passMission(); });
  await p.waitForTimeout(9800); await ev(() => run(3));
  L('new text', await ev(() => ({ texts: __game.S.texts.map(t => t.from + ': ' + t.body), toast: document.getElementById('toast').textContent })));
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
