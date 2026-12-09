// Street life: people who meet stop for a chat (facing each other, taking turns to gesture), and some take
// phone calls with the phone at the ear. Run: node tests/crowd-life-test.js [outdir]
// Two pages: one counts chats and calls over two minutes of play; a fresh one stages a chat and a call for the
// screenshots (software rendering does not survive long runs followed by many screenshots in one page).
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const out = process.argv[2] || '.', L = (k, v) => console.log(k, JSON.stringify(v)), errors = [];
  const page = async () => { const r = await H.open({ seed: 11, q: '?q=low' }); await r.p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {}); return r; };
  { const { b, p, errs } = await page();
    L('two minutes', await p.evaluate(() => { const g = __game; g.begin(false); g.S.hour = 12; const seen = { talk: 0, call: 0, phone: 0 }, prev = new Map();
      for (let i = 0; i < 3600; i++) { g.step(.033); for (const p of g.peds) { const k = p.state === 'idle' ? p.idle.kind : null; if (k && prev.get(p) !== k && k in seen) seen[k]++; prev.set(p, k); } }
      return seen; }));
    errors.push(...errs); await b.close(); }
  { const { b, p, errs } = await page(), ev = (f, a) => p.evaluate(f, a);
    await ev(() => { const g = __game, S = g.S; g.begin(false); S.hour = 12; window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
      window.view = (P, ang, d = 3) => { const f = P.g.rotation.y + ang, px = P.x + Math.sin(f) * d, pz = P.z + Math.cos(f) * d; S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - P.x, pz - P.z); S.pitch = .1; S.camDist = 1.4; S.lookIdle = 0; for (let i = 0; i < 45; i++) { S.pos.set(px, .2, pz); S.yaw = Math.atan2(px - P.x, pz - P.z); S.pitch = .1; g.step(.033); } }; });
    L('chat', await ev(async () => { const P = await import('/js/people.js'), w = __game.peds.filter(p => p.state === 'walk' && p.rig), a = w.find(p => Math.abs(p.x) < 80 && p.z > -100 && p.z < 80) || w[0], o = w.find(p => p !== a && p.b === a.b) || w[1];
      o.b = a.b; o.s = a.s + 1.2; o.ox = a.ox; o.oz = a.oz; P.startChat(a, o); run(40); view(a, 1.2, 3.2); return [a.idle?.kind, !!a.idle?.partner, +Math.hypot(a.x - o.x, a.z - o.z).toFixed(2)]; }));
    await p.screenshot({ path: out + '/crowd_chat.png', timeout: 240000 });
    L('call', await ev(async () => { const P = await import('/js/people.js'), c = __game.peds.find(p => p.state === 'walk' && p.rig && Math.abs(p.x) < 80 && p.z > -100 && p.z < 80 && !(p.idle?.partner)) || __game.peds.find(p => p.state === 'walk' && p.rig); P.startIdle(c, null, 20); c.idle.kind = 'call'; run(30); view(c, .7, 2.6); return c.idle?.kind; }));
    await p.screenshot({ path: out + '/crowd_call.png', timeout: 240000 });
    errors.push(...errs); await b.close(); }
  console.log('errors', errors);
})();
