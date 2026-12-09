// Downtown assets: plaster walls, utility cabinets and window frames. Prints what loaded and how much it costs, checks
// that the city plan and collision boxes of buildings are unchanged, and saves views of Downtown at noon and at night.
// Run: node tests/downtown-assets-test.js [outdir] [hour,hour] [view,view]
// Views are read back from the game canvas (no HUD): page screenshots are heavy for software GL.
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const out = process.argv[2] || '.', HOURS = (process.argv[3] || '12,21.5').split(',').map(Number);
const VIEWS = {
  east: [[23, 1.8, 24], [35, 7, 4]],           // masonry block east of the bank, from the avenue
  south: [[-22.5, 1.8, 26], [-38, 7, 40]],     // the block south-west of the bank
  tower: [[-22, 1.8, -18], [-38, 9, -40]],     // beside Sunreach Tower's block, west side
  cabinet: [[-27.6, 1.5, 37.2], [-31.4, .6, 39.5]], // a utility cabinet at the back of the pavement
};
const ONLY = (process.argv[4] || 'east,south').split(',');
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'low'), manualFrames: true, w: 1100, h: 620 }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars && window.__assets, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log(await p.evaluate(async () => {
    const W = await import('/js/world.js'), SP = await import('/js/streetProps.js'); window.W = W;
    const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    g.begin(false); g.pl.g.visible = false; for (let i = 0; i < 10; i++) g.step(.033);
    let cab = 0, cabPos = [];
    W.scene.traverse(o => { if (o.isInstancedMesh && SP.props.utility_box && o.geometry === SP.props.utility_box.geo) { cab = o.count; const m = new (W.camera.matrix.constructor)(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); cabPos.push([+m.elements[12].toFixed(1), +m.elements[14].toFixed(1)]); } } });
    const tri = gm => gm ? (gm.index ? gm.index.count : gm.attributes.position.count) / 3 : 0;
    let h = 0; for (const b of W.blocks) h = (h * 31 + b.cx * 7 + b.cz * 13) % 1e9;
    let bh = 0; for (const b of W.bldgs) bh = (bh * 31 + Math.round(b.x * 10) * 7 + Math.round(b.z * 10) * 13 + Math.round(b.w * 10) + Math.round(b.h * 10)) % 1e9;
    return JSON.stringify({
      walls: __assets.filter(k => k.startsWith('facadeWall')),
      cabinets: { n: cab, trisEach: tri(SP.props.utility_box?.geo), first: cabPos.slice(0, 6) },
      frames: { n: W.frameStats.n, trisEach: tri(SP.props.window_frame?.geo), trisTotal: W.frameStats.tris },
      plan: { blocks: W.blocks.length, hash: h, buildings: W.bldgs.length, bhash: bh },
    });
  }));
  for (const hour of HOURS) for (const k of ONLY) {
    const [pos, at] = VIEWS[k];
    const u = await p.evaluate(([pos, at, h]) => { Object.assign(__cam, { on: true, pos, at }); const S = __game.S; S.pos.set(at[0], 0, at[2] + 30); for (let i = 0; i < 6; i++) { S.hour = h; __game.step(.033); } __frame(); return W.renderer.domElement.toDataURL('image/jpeg', .9); }, [pos, at, hour]);
    fs.writeFileSync(`${out}/downtown_assets_${k}_${hour}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log('view', k, hour);
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
