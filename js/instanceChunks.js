// Frame-rate: split the city-wide instanced meshes (street props, trees, rooftop units, window frames, crossings)
// into 128 m tiles (a mesh can ask for bigger ones with userData.cell). One mesh spread over the whole city is drawn in full, every hydrant and bench in town, as
// soon as any of it is on screen, and again for the sun's shadow map; tiles let the renderer skip everything off
// screen and outside the shadow area, and tiles far from the camera are hidden outright (props, not buildings).
// Runs once at the end of buildWorld, before anything indexes the instances (streetDamage.js finds props by
// geometry and position, which tiles keep). Geometry and materials are shared, not copied.
import { T } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CELL = 128, FAR = 200;
const tiles = [];
export const chunkStats = { meshes: 0, tiles: 0, instances: 0, hidden: 0 };
export function chunkStaticInstances(scene) {
  if (new URLSearchParams(location.search).has('nochunk')) return chunkStats;   // ?nochunk: as before, for comparison
  const m = new T.Matrix4(), p = new T.Vector3(), c = new T.Color();
  for (const im of [...scene.children]) {
    if (!im.isInstancedMesh || im.count < 24 || im.frustumCulled === false || im.userData.noChunk) continue;
    if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
    if (im.geometry.boundingSphere.radius > 8) continue;                  // small things only
    const cells = new Map();
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      const cs = im.userData.cell || CELL, k = Math.floor(p.x / cs) + ',' + Math.floor(p.z / cs);
      (cells.get(k) || cells.set(k, []).get(k)).push(i);
    }
    if (cells.size < 2) continue;
    for (const [k, list] of cells) {
      const t = new T.InstancedMesh(im.geometry, im.material, list.length);
      list.forEach((i, j) => { im.getMatrixAt(i, m); t.setMatrixAt(j, m); if (im.instanceColor) { im.getColorAt(i, c); t.setColorAt(j, c); } });
      t.castShadow = im.castShadow; t.receiveShadow = im.receiveShadow; t.renderOrder = im.renderOrder; t.name = im.name; t.userData = { ...im.userData, tile: k };
      t.computeBoundingSphere(); t.position.copy(im.position); t.quaternion.copy(im.quaternion); t.scale.copy(im.scale);
      scene.add(t); tiles.push(t); chunkStats.tiles++;
    }
    scene.remove(im); im.dispose(); chunkStats.meshes++; chunkStats.instances += im.count;
  }
  return chunkStats;
}
let t = 0;
export function chunksTick(dt, cam) {
  if ((t -= dt) > 0) return; t = .5;
  let hid = 0;
  for (const m of tiles) { const s = m.boundingSphere; const on = !m.userData.off && (!s || Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < (m.userData.far ?? FAR)); if (m.visible !== on) m.visible = on; if (!on) hid++; }
  chunkStats.hidden = hid;
}

// Merged static geometry, tiled the same way: geometries already in world space are bucketed by where they sit
// and merged per 128 m tile, so the renderer can skip tiles off screen and outside the shadow area. far: hide a
// tile beyond this distance (Infinity to keep it). Returns the meshes, already added to the scene.
const box = new T.Box3(), ctr = new T.Vector3();
export function mergeTiled(scene, list, mat, { far = FAR, castShadow = false, receiveShadow = true, renderOrder = 0, cell = CELL } = {}) {
  const cells = new Map();
  for (const g of list) {
    if (!g.boundingBox) g.computeBoundingBox(); box.copy(g.boundingBox).getCenter(ctr);
    const k = Math.floor(ctr.x / cell) + ',' + Math.floor(ctr.z / cell);
    (cells.get(k) || cells.set(k, []).get(k)).push(g);
  }
  const out = [];
  for (const gs of cells.values()) {
    const merged = mergeGeometries(gs); if (!merged) continue;
    const m = new T.Mesh(merged, mat); m.castShadow = castShadow; m.receiveShadow = receiveShadow; m.renderOrder = renderOrder; m.matrixAutoUpdate = false;
    merged.computeBoundingSphere(); m.boundingSphere = merged.boundingSphere; m.userData.far = far;
    scene.add(m); out.push(m); if (far < Infinity) tiles.push(m); chunkStats.tiles++;
  }
  return out;
}
