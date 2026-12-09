// GPS: the way along the roads to a point, drawn on the minimap and the pause map.
// The streets form a grid of junctions; the route is the shortest one, with a penalty for each turn so it
// prefers long straight runs the way a satnav does.
import { nbrs, nearestNode, node } from './world.js';

const TURN = 30, key = (a, d) => a[0] * 64 + a[1] + d * 4096;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function route(fx, fz, tx, tz) {
  const A = nearestNode(fx, fz), B = nearestNode(tx, tz), pts = [{ x: fx, z: fz }];
  if (A[0] !== B[0] || A[1] !== B[1]) {
    // Dijkstra over (junction, arriving direction); the grid is small, so a plain list is fast enough
    const dist = new Map(), prev = new Map(), open = [[0, A, -1]]; dist.set(key(A, 4), 0);
    let end = null;
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, n, dir] = open.splice(bi, 1)[0], k = key(n, dir < 0 ? 4 : dir);
      if (d > (dist.get(k) ?? 1e9)) continue;
      if (n[0] === B[0] && n[1] === B[1]) { end = k; break; }
      for (const m of nbrs(n)) {
        const nd = DIRS.findIndex(([dx, dz]) => dx === m[0] - n[0] && dz === m[1] - n[1]), c = d + 44 + (dir >= 0 && nd !== dir ? TURN : 0), mk = key(m, nd);
        if (c < (dist.get(mk) ?? 1e9)) { dist.set(mk, c); prev.set(mk, [k, n]); open.push([c, m, nd]); }
      }
    }
    const nodes = []; let k = end, last = B;
    while (k !== undefined && k !== null) { nodes.unshift(last); const p = prev.get(k); if (!p) break; k = p[0]; last = p[1]; }
    if (nodes.length && (nodes[0][0] !== A[0] || nodes[0][1] !== A[1])) nodes.unshift(A);
    const P = nodes.map(node);
    // already past the first junction, or the target lies before the last one: cut the corner
    if (P.length > 1 && (P[1].x - P[0].x) * (fx - P[0].x) + (P[1].z - P[0].z) * (fz - P[0].z) > 0) P.shift();
    const n = P.length; if (n > 1 && (P[n - 2].x - P[n - 1].x) * (tx - P[n - 1].x) + (P[n - 2].z - P[n - 1].z) * (tz - P[n - 1].z) > 0) P.pop();
    pts.push(...P);
  }
  pts.push({ x: tx, z: tz });
  return pts;
}
export const routeLength = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return l; };
