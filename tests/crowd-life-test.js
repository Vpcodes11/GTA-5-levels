// Street life: people who meet stop for a chat (facing each other, taking turns to gesture), and some take
// phone calls with the phone at the ear. Run: node tests/crowd-life-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 11 }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {});
  await ev(() => { const g = __game, S = g.S; g.begin(false); S.hour = 12; window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.view = (P, ang, d = 3) => { const f = P.g.rotation.y + ang, px = P.x + Math.sin(f) * d, pz = P.z + Math.cos(f) * d; S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - P.x, pz - P.z); S.pitch = .1; S.camDist = 1.4; S.lookIdle = 0; run(2); }; });
  L('two minutes', await ev(() => { const seen = { talk: 0, call: 0, phone: 0 }, prev = new Map();
    for (let i = 0; i < 3600; i++) { __game.step(.033); for (const p of __game.peds) { const k = p.state === 'idle' ? p.idle.kind : null; if (k && prev.get(p) !== k && k in seen) seen[k]++; prev.set(p, k); } }
    return seen; }));
  // a chat: bring two people together on one block if none is going on near the camera
  const chat = await ev(async () => { let a = __game.peds.find(p => p.state === 'idle' && p.idle.kind === 'talk' && p.rig);
    if (!a) { const P = await import('/js/people.js'), w = __game.peds.filter(p => p.state === 'walk' && p.rig); a = w[0]; const o = w.find(p => p !== a && p.b === a.b) || w[1];
      o.b = a.b; o.s = a.s + 1.2; o.ox = a.ox; o.oz = a.oz; P.startChat(a, o); } window.__A = a; view(a, 1.2, 3.2); run(30); return [a.idle.kind, !!a.idle.partner]; });
  L('chat', chat); await p.screenshot({ path: out + '/crowd_chat.png', timeout: 240000 });
  const call = await ev(async () => { const P = await import('/js/people.js'), c = __game.peds.find(p => p.state === 'walk' && p.rig); P.startIdle(c, null, 20); c.idle.kind = 'call';
    run(30); view(c, .7, 2.6); return c.idle?.kind; });
  L('call', call); await p.screenshot({ path: out + '/crowd_call.png', timeout: 240000 });
  console.log('errors', errs); await b.close();
})();
