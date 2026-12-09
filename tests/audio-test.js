// Listens to the mix in different places and situations, checks each one is audible, and records a clip.
// Run: node tests/audio-test.js [outdir]   (writes audio_tour.webm)
const H = require(process.env.HARNESS || './harness.js');
const fs = require('fs');
(async () => {
  const { b, p, errs } = await H.open({ manualFrames: true, args: ['--autoplay-policy=no-user-gesture-required'] }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await ev(async () => {
    const g = __game; window.AU = await import('/js/audio.js'); window.C = await import('/js/cars.js'); window.CS = await import('/js/cutscene.js');
    g.begin(false); g.S.hour = 13;
    // run the game in real time without drawing (software GL is too slow to keep up), so the sound is heard as played
    __manual(); setInterval(() => g.step(.033), 33);
    window.at = (x, z) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); };
    // record everything the player hears
    const rec = new MediaRecorder(AU.mixStream(), { mimeType: 'audio/webm' }), parts = []; rec.ondataavailable = e => parts.push(e.data); rec.start(500);
    window.__stop = () => new Promise(r => { rec.onstop = async () => { const buf = await new Blob(parts).arrayBuffer(); r(Array.from(new Uint8Array(buf))); }; rec.stop(); });
    // sample the loudness over a stretch of real time
    window.listen = ms => new Promise(r => { const v = []; const id = setInterval(() => v.push(AU.mixLevel()), 50); setTimeout(() => { clearInterval(id); v.sort((a, b) => a - b); r(+v[Math.floor(v.length * .9)].toFixed(1)); }, ms); });
  });
  const res = {};
  // 1. on foot downtown at midday: city hum, crowd, footsteps
  await ev(() => at(10, -20)); res.downtown = await ev(async () => { const S = __game.S; const id = setInterval(() => { S.pos.x += .25; }, 33); const l = await listen(3000); clearInterval(id); return { db: l, st: AU.audioState() }; });
  // 2. the beach: surf and gulls
  await ev(() => at(40, 150)); res.beach = await ev(async () => ({ db: await listen(3500), st: AU.audioState() }));
  // 3. driving: start the engine, accelerate through the gears, then a hard slide
  res.drive = await ev(async () => { const S = __game.S; const c = C.makeCar(22, -10, 0, 'parked', 0xc8312b, true); C.enterCar(c); let v = 0;
    const id = setInterval(() => { v = Math.min(c.maxV, v + .5); c.v = v; }, 33); await new Promise(r => setTimeout(r, 3500)); const st1 = AU.audioState();
    clearInterval(id); c.slip = 1; const l = await listen(1200); const st2 = AU.audioState(); c.slip = 0; c.v = 0; await new Promise(r => setTimeout(r, 600)); C.exitCar(true); return { db: l, accel: st1, slide: st2 }; });
  // 4. gunfire between the buildings
  res.guns = await ev(async () => { const g = __game, S = g.S; S.owned[1] = S.owned[2] = true; S.ammo.smg = 60; at(0, -20); let n = 0;
    const id = setInterval(() => { AU.sfx(n % 5 ? 'smg' : 'shot'); n++; }, 110); const l = await listen(1500); clearInterval(id); AU.sfx('boom', 20, -30); await new Promise(r => setTimeout(r, 1500)); return { db: l, shots: n }; });
  // 5. a cutscene: the score comes in under the subtitles
  res.cine = await ev(async () => { const S = __game.S; CS.playCine([{ cam: [5, 3, 5], look: [0, 1, 0], line: ['Dee', 'Listen to the city.'], dur: 3.5 }]); const l = await listen(3200); const st = AU.audioState(); return { db: l, st }; });
  // 6. night by the villas: crickets and wind
  await ev(() => { CS.playCine([]); __game.S.hour = 23; at(40, -160); }); res.night = await ev(async () => ({ db: await listen(3000), st: AU.audioState() }));
  const bytes = await ev(() => __stop()); fs.writeFileSync(out + '/audio_tour.webm', Buffer.from(bytes));
  for (const k in res) L(k, res[k]);
  console.log('webm bytes', bytes.length); console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
