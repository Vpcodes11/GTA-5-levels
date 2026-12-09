// Side-by-side sheet of two drive runs (before | after) with their draw calls and triangles.
// Run: node tests/compare-shots.js <beforeDir> <afterDir> <outdir>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [A, B, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const sa = JSON.parse(fs.readFileSync(A + '/stats.json')), sb = JSON.parse(fs.readFileSync(B + '/stats.json'));
  const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1600, height: 470 } });
  const rows = [];
  for (const s of sa.shots) {
    const t = sb.shots.find(x => x.shot === s.shot); if (!t) continue;
    await p.setContent(`<body style="margin:0;background:#111;color:#eee;font:14px sans-serif"><div style="display:flex;gap:8px;padding:8px">
      ${[[A, s, 'before'], [B, t, 'after']].map(([d, q, l]) => `<div><div>${l}: ${q.shot} · ${q.calls} calls · ${q.tris}M tris · ${q.captureMs} ms</div><img src="${img(path.join(d, s.shot + '.png'))}" width="788"></div>`).join('')}</div></body>`);
    await p.screenshot({ path: `${out}/${s.shot}.png` });
    rows.push(`${s.shot.padEnd(18)} calls ${s.calls} -> ${t.calls}   tris ${s.tris}M -> ${t.tris}M   capture ${s.captureMs} -> ${t.captureMs} ms`);
  }
  console.log(rows.join('\n')); await br.close();
})();
