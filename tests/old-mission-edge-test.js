// Browser smoke test for the Strand Blvd art pass. No screenshot is required.
const assert = require('node:assert/strict');
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ q: '?q=low', seed: 4242, manualFrames: true, wait: 1 });
  try {
    await p.evaluate(async () => {
      window.__manual();
      const [world, oldMission, edge] = await Promise.all([
        import('/js/world.js'), import('/js/oldMission.js'), import('/js/oldMissionCorner.js'),
      ]);
      window.__edge = { world, oldMission, edge };
      __game.begin(false); __game.S.pos.set(-112, .18, 95);
      world.worldTick(0);
    });
    await p.waitForFunction(() => __edge.oldMission.omStats.bays === 2 && __edge.edge.streetEdgeStats.returnWall,
      null, { polling: 200, timeout: 90000 });
    const info = await p.evaluate(async () => {
      const { world, edge } = __edge;
      const { doors } = await import('/js/shops.js');
      const group = world.scene.getObjectByName('Old Mission • Strand street edge');
      const visual = { ...edge.streetEdgeStats };
      edge.streetEdgeTick({ x: -111, z: 115 }, 1);
      const near = group.visible;
      edge.streetEdgeTick({ x: 200, z: 110 }, 0);
      const far = group.visible;
      // The decorative apron does not introduce an invisible wall in its walking line.
      const blocked = [-145, -130, -114].some(x => world.solid({ x, y: .55, z: 117.15 }));
      return { visual, near, far, blocked, cafe: doors().find(d => d.name === 'Marea Café') };
    });
    assert.equal(info.visual.returnWall, true);
    assert.equal(info.visual.slabs, 40);
    assert.ok(info.visual.replaced <= 1);
    assert.ok(info.visual.batches <= 8 && info.visual.triangles < 1100);
    assert.equal(info.near, true);
    assert.equal(info.far, false);
    assert.equal(info.blocked, false);
    assert.deepEqual(info.cafe, { name: 'Marea Café', x: -119, z: 95.6 });
    assert.deepEqual(errs.filter(x => x.startsWith('PAGE ')), []);
    console.log('Old Mission street edge:', JSON.stringify(info));
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
