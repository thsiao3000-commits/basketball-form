/* 出手後找球：先扣掉不動的背景，再找一串符合拋物線的圓點。找不到就回傳 null，不硬猜。
   im：[{t, d:RGBA, w, h}]，同樣大小；H：身高佔畫面高度的比例；hand：出手時手腕位置（高度＝1） */
(function (root) {
'use strict';
function find(im, H, hand, tRel) {
  if (im.length < 5) return null; const { w, h } = im[0], n = w * h, r = Math.max(3, 0.07 * H * h);
  const abs = (A, B, i) => Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
  const cand = im.map((f, j) => { // 和前後各三格都不同的地方才算在動（手機輕微晃動影響比較小），橘色加分
    const p = im[j - 3], q = im[j + 3], S = new Float64Array((w + 1) * (h + 1)), O = new Float64Array((w + 1) * (h + 1)), D = f.d;
    for (let y = 0, i = 0; y < h; y++) { let row = 0, ro = 0; for (let x = 0; x < w; x++, i += 4) { const d = Math.min(p ? abs(D, p.d, i) : 999, q ? abs(D, q.d, i) : 999), k = (y + 1) * (w + 1) + x + 1; row += Math.min(150, d); if (d > 25 && D[i] - D[i + 2] > 28 && D[i] - D[i + 1] > 10) ro++; S[k] = S[k - w - 1] + row; O[k] = O[k - w - 1] + ro; } }
    const box = (x, y, q, S) => { const x0 = Math.max(0, Math.round(x - q)), x1 = Math.min(w, Math.round(x + q)), y0 = Math.max(0, Math.round(y - q)), y1 = Math.min(h, Math.round(y + q)); return [S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0], (x1 - x0) * (y1 - y0)]; };
    const st = Math.max(1, Math.round(r / 5)), pts = [];
    for (let y = r; y < h - r * 0.5; y += st) for (let x = r; x < w - r * 0.5; x += st) { const [a, na] = box(x, y, 0.72 * r, S); if (a / na < 26) continue; const [b, nb] = box(x, y, 1.15 * r, S), [c, nc] = box(x, y, 1.75 * r, S), s = a / na - 1.3 * (c - b) / Math.max(1, nc - nb); const [o, no] = box(x, y, 0.72 * r, O); if (s > 12) pts.push([x / h, y / h, s * (1 + 2.5 * o / no)]); }
    pts.sort((a, b) => b[2] - a[2]); const out = []; for (const p of pts) { if (out.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > r / h)) out.push(p); if (out.length > 13) break; } return out;
  });
  const g0 = 5.7 * H / 2, tol = 0.42 * r / h; let best = null; // 重力加速度約 9.8 公尺，換成身高比例
  const T = im.map(f => f.t - tRel);
  for (let i = 0; i < im.length - 2; i++) for (let k = i + 2; k < Math.min(im.length, i + 14); k++) { if (T[k] - T[i] < 0.09) continue; for (const a of cand[i]) for (const c of cand[k]) for (const g of [0.75, 1, 1.3]) {
    const G = g0 * g, dt = T[k] - T[i], vx = (c[0] - a[0]) / dt, vy = (c[1] - a[1] - G * (T[k] ** 2 - T[i] ** 2)) / dt; if (vy > -0.6 * H || Math.hypot(vx, vy) < 1.6 * H || Math.hypot(vx, vy) > 9 * H) continue;
    const x0 = a[0] - vx * T[i], y0 = a[1] - vy * T[i] - G * T[i] ** 2; if (Math.hypot(x0 - hand[0], y0 - hand[1]) > 0.24 * H) continue;
    const hit = []; cand.forEach((q, j) => { let m = null, md = tol; for (const p of q) { const e = Math.hypot(p[0] - x0 - vx * T[j], p[1] - y0 - vy * T[j] - G * T[j] ** 2); if (e < md) { md = e; m = p; } } if (m) hit.push([j, m, md]); });
    const sc = hit.length - hit.reduce((s, q) => s + q[2] / tol, 0) * 0.4; if (!best || sc > best.sc) best = { sc, hit, G };
  } }
  if (!best || best.hit.length < 5) return null;
  const last = best.hit[best.hit.length - 1][0], first = best.hit[0][0]; if (best.hit.length < 0.65 * (last - first + 1)) return null; // 中間斷太多就不算
  for (const q of best.hit) { // 把圓心移到真正在動的那一塊中間
    const f = im[q[0]], a = im[q[0] - 3], b = im[q[0] + 3], cx = q[1][0] * h, cy = q[1][1] * h; let sx = 0, sy = 0, sw = 0; for (let y = Math.max(0, Math.floor(cy - 1.3 * r)); y < Math.min(h, cy + 1.3 * r); y++) for (let x = Math.max(0, Math.floor(cx - 1.3 * r)); x < Math.min(w, cx + 1.3 * r); x++) { if (Math.hypot(x - cx, y - cy) > 1.3 * r) continue; const i = (y * w + x) * 4, d = Math.min(a ? abs(f.d, a.d, i) : 999, b ? abs(f.d, b.d, i) : 999); if (d < 30) continue; const k = Math.min(150, d) * (f.d[i] - f.d[i + 2] > 28 && f.d[i] - f.d[i + 1] > 10 ? 3 : 1); sx += k * x; sy += k * y; sw += k; }
    if (sw) q[1] = [sx / sw / h, sy / sw / h, 0];
  }
  // 用命中的點重新配一次
  let s = [0, 0, 0, 0, 0]; const m = best.hit.length; for (const [j, p] of best.hit) { const t = T[j], y = p[1] - best.G * t * t; s[0] += t; s[1] += t * t; s[2] += p[0]; s[3] += p[0] * t; s[4] += 0; p.y = y; }
  const D = m * s[1] - s[0] ** 2, sy = best.hit.reduce((a, q) => a + q[1].y, 0), sty = best.hit.reduce((a, q) => a + q[1].y * T[q[0]], 0), vx = (m * s[3] - s[0] * s[2]) / D, vy = (m * sty - s[0] * sy) / D, x0 = (s[2] - vx * s[0]) / m, y0 = (sy - vy * s[0]) / m;
  return { deg: Math.atan2(-vy, Math.abs(vx)) * 180 / Math.PI, n: m, pts: best.hit.map(([j, p]) => [im[j].t, p[0], p[1]]), at: t => { const d = t - tRel; return [x0 + vx * d, y0 + vy * d + best.G * d * d]; } };
}
root.HoopBall = { find };
})(typeof window !== 'undefined' ? window : globalThis);
