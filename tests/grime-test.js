// City-wide grime: prints what was laid down, then looks along a pavement, into an alley and at a gutter.
// VIEW=street|alley|works; OFF=1 hides the grime for a before shot. Run: node tests/grime-test.js <outdir> [hour]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', HOUR = '16'] = process.argv.slice(2), VIEW = process.env.VIEW || 'street', OFF = !!process.env.OFF;
const CAMS = { street: [[30.2, 1.65, 54], [30.4, .3, 30]], alley: [[44, 1.7, 61.5], [44, 1.2, 44]], works: [[200, 1.7, -60], [215, 1.2, -75]], gutter: [[21.5, 1.2, 40], [16.2, 0, 34]] };
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=low', manualFrames: true, w: +process.env.W || 640, h: +process.env.HH || 360 }); p.setDefaultTimeout(300000);
  if (process.env.TI) await p.addInitScript(i => { window.__TI = i; }, +process.env.TI);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log(await p.evaluate(async h => {
    window.W = await import('/js/world.js'); const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = { on: false, pos: [0, 0, 0], at: [0, 0, 0] };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    g.begin(false); g.S.hour = h; g.S.pos.set(24, 0, 40); window.GR = await import('/js/grime.js'); GR.buildGrime(); const { tagAt, ...st } = GR.grimeStats; return JSON.stringify(st);
  }, +HOUR));
  for (let k = 0; k < 4; k++) await p.evaluate(h => { for (let i = 0; i < 30; i++) __game.step(.033); __game.S.hour = h; }, +HOUR);
  let cam = process.env.CAM ? JSON.parse(process.env.CAM) : CAMS[VIEW];
  if (VIEW === 'tag') cam = await p.evaluate(() => { const t = GR.grimeStats.tagAt.slice().sort((a, b) => Math.hypot(a[0] - 30, a[2] - 30) - Math.hypot(b[0] - 30, b[2] - 30))[+(window.__TI || 0)]; return [[t[0] + t[3] * 5.5 + t[4] * 2, 1.6, t[2] + t[4] * 5.5 - t[3] * 2], [t[0], t[1], t[2]]]; });
  const u = await p.evaluate(([cam, off]) => {
    if (off) for (const m of W.scene.children) if (m.isMesh && !m.isInstancedMesh && m.matrixAutoUpdate === false && m.frustumCulled === false && m.material.polygonOffset || (m.isMesh && m.material.vertexColors && m.matrixAutoUpdate === false)) m.visible = false;
    __cam.on = true; __cam.pos = cam[0]; __cam.at = cam[1]; __game.S.pos.set(cam[0][0], 0, cam[0][2] + 2); for (let i = 0; i < 3; i++) __game.step(.033); __frame(); return W.renderer.domElement.toDataURL('image/jpeg', .9); }, [cam, OFF]);
  fs.writeFileSync(`${out}/grime_${VIEW}${OFF ? '_off' : ''}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
