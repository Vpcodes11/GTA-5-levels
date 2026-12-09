// A matched drive round Downtown for before/after comparisons of imported art. Same seed, same route, same
// camera poses and times of day; only the art differs. BEFORE=1 blocks the imported art (the ambientCG plaster
// walls, the Poly Haven window frames and utility cabinets) so the built-in look is used. Writes one screenshot per stop plus stats.json (draw calls, triangles,
// time to draw a frame). Run: node tests/downtown-drive.js <outdir>   and   BEFORE=1 node tests/downtown-drive.js <outdir>
// Then: node tests/compare-shots.js <beforeDir> <afterDir> <outdir>
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const BEFORE = !!process.env.BEFORE;
(async () => {
  const block = BEFORE ? [/assets\/facade-wall/, /assets\/props\/window-frame\.glb/, /assets\/props\/utility-box\.glb/] : [];
  const { b, p, errs } = await H.open({ seed: 4242, block, wait: 9000 }); const out = process.argv[2] || '.';
  fs.mkdirSync(out, { recursive: true });
  await p.waitForFunction(() => window.__assets !== undefined, null, { timeout: 120000 }).catch(() => {});
  // the stops: along the bus loop (Bayfront Ave, Coral St, Sunreach Ave, Marigold St), looking at the buildings
  const stops = [
    ['bayfront_n', -19.1, -50, 0, -.7], ['bayfront_s', -19.1, 5, 0, .7], ['coral_w', -8, 24.9, Math.PI / 2, -.8],
    ['coral_e', 10, 24.9, Math.PI / 2, .8], ['sunreach', 24.9, -8, Math.PI, -.8], ['marigold', 8, -68.9, -Math.PI / 2, .9]];
  const stats = { before: BEFORE, shots: [] };
  await p.evaluate(async () => { const g = __game, S = g.S, C = await import('/js/cars.js'); window.W0 = await import('/js/world.js'); g.begin(false); window.C = C;
    // only the art may differ between runs: no traffic or people (their mix depends on load timing), the same car
    for (const k of [...g.cars]) if (k.style !== 'bus') C.removeCar(k);
    for (const q of g.peds) { q.state = 'free'; q.t = 1e9; q.fh = 0; q.x = q.z = 9999; }
    let c; for (let i = 0; i < 30; i++) { c = C.makeCar(-19.1, -50, 0, 'parked', 0x2f6db3); if (c.style === 'sedan') break; C.removeCar(c); }
    C.enterCar(c); for (let i = 0; i < 5; i++) g.step(.033);
    window.__artMeshes = async () => { const SP = await import('/js/streetProps.js'), geos = [SP.props.window_frame?.geo, SP.props.utility_box?.geo].filter(Boolean), out = [];
      W0.scene.traverse(o => { if (o.isInstancedMesh && geos.includes(o.geometry)) out.push(o); }); return out; }; });
  for (const hour of [13, 19.4]) for (const [name, x, z, h, look] of stops) {
    const r = await p.evaluate(async ([x, z, h, look, hour]) => {
      const g = __game, S = g.S, c = S.myCar, W = await import('/js/world.js'), PO = await import('/js/post.js');
      S.hour = hour; c.x = x; c.z = z; c.h = h; c.v = 9; c.sa = 0; c.yv = 0;
      S.lookIdle = 0; S.yaw = h + Math.PI + look; S.pitch = .12; S.camDist = 8;
      for (let i = 0; i < 20; i++) { S.keys.KeyW = true; g.step(.033); S.yaw = c.h + Math.PI + look; } S.keys.KeyW = false;
      const R = W.renderer; R.info.autoReset = false; R.info.reset(); const t = performance.now(); PO.render(); R.getContext().finish(); const ms = performance.now() - t;
      const calls = R.info.render.calls, tris = R.info.render.triangles, art = await window.__artMeshes();
      for (const m of art) m.visible = false; R.info.reset(); PO.render(); const artCalls = calls - R.info.render.calls, artTris = tris - R.info.render.triangles; for (const m of art) m.visible = true;
      R.info.autoReset = true; return { calls, tris: +(tris / 1e6).toFixed(2), cpuMs: ms | 0, textures: R.info.memory.textures, artCalls, artTris };
    }, [x, z, h, look, hour]);
    const t = Date.now(); await p.screenshot({ path: `${out}/${hour < 15 ? 'noon' : 'dusk'}_${name}.png`, timeout: 180000 });
    stats.shots.push({ shot: `${hour < 15 ? 'noon' : 'dusk'}_${name}`, ...r, captureMs: Date.now() - t });
  }
  stats.loaded = await p.evaluate(async () => { const SP = await import('/js/streetProps.js'), W = await import('/js/world.js'); return { textures: window.__assets, windowFrame: !!SP.props.window_frame, utilityBox: !!SP.props.utility_box, frames: W.frameStats }; });
  fs.writeFileSync(out + '/stats.json', JSON.stringify(stats, null, 1));
  for (const s of stats.shots) console.log(s.shot.padEnd(18), 'calls', s.calls, 'tris', s.tris + 'M', 'capture', s.captureMs + 'ms', '| imported meshes:', s.artCalls, 'calls', s.artTris, 'tris');
  console.log('assets loaded', JSON.stringify(stats.loaded)); console.log('errors', errs);
  await b.close();
})();
