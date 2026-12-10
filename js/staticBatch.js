// Frame-rate: the city's plain boxes (buildings, ledges, cornices, roof housings, sign boards...) were each their
// own mesh, and a building box with a wall and a roof material costs six draw calls. Measured on an Intel Iris
// Xe laptop the renderer spent about 80 ms of CPU a frame mostly on draw calls. This merges every static
// root-level box mesh made while the city was built into one mesh per material (and shadow setting). Materials
// stay shared, so anything that changes a material (night windows, neon, interiors) still works; geometry keeps
// its own UVs. Boxes are 12 triangles each, so merging city-wide costs nothing in triangles.
// Left alone: instanced meshes, skinned meshes, anything inside a group (moving parts), transparent materials,
// and every non-box mesh (other modules find shopfront planes and pavement slabs by their geometry).
import { T } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const batchStats = { meshes: 0, draws: 0, batches: 0 };
export function batchStaticBoxes(scene) {
  if (new URLSearchParams(location.search).has('nobatch')) return batchStats;   // ?nobatch: as before, for comparison
  scene.updateMatrixWorld(true);
  const buckets = new Map(), done = [];
  for (const o of scene.children) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.geometry?.type !== 'BoxGeometry' || o.children.length || o.userData.keep) continue;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some(m => !m || m.transparent || !m.isMaterial)) continue;
    const src = o.geometry.toNonIndexed(), groups = Array.isArray(o.material) && src.groups.length ? src.groups : [{ start: 0, count: src.attributes.position.count, materialIndex: 0 }];
    for (const g of groups) {
      const mat = mats[g.materialIndex] || mats[0], part = new T.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) { const a = src.attributes[name]; if (a) part.setAttribute(name, new T.BufferAttribute(a.array.slice(g.start * a.itemSize, (g.start + g.count) * a.itemSize), a.itemSize)); }
      part.applyMatrix4(o.matrixWorld);
      const key = mat.uuid + (o.castShadow ? 'S' : '') + (o.receiveShadow ? 'R' : '');
      (buckets.get(key) || buckets.set(key, { mat, cast: o.castShadow, recv: o.receiveShadow, list: [] }).get(key)).list.push(part);
      batchStats.draws++;
    }
    done.push(o);
  }
  for (const o of done) scene.remove(o);
  for (const { mat, cast, recv, list } of buckets.values()) {
    const m = new T.Mesh(mergeGeometries(list), mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; m.name = 'static batch';
    scene.add(m); batchStats.batches++;
  }
  batchStats.meshes = done.length;
  return batchStats;
}
