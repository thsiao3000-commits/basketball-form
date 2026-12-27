/* 首頁示範：用關節角度算出來的假人跳投，不是真人影片。測試時也拿它當已知答案。 */
(function (root) {
'use strict';
const D = Math.PI / 180, W = 1, H = 0.56, gx = 0.25, gy = 0.9; // 畫面 1:1，人高佔 56%
//      時間  膝  前傾 上臂  手肘 離地
const K = [[0, 164, 4, 28, 92, 0], [0.35, 158, 7, 22, 94, 0], [0.8, 137, 17, 34, 82, 0], [1.05, 150, 7, 98, 60, 0], [1.13, 162, 4, 108, 66, 0.004], [1.27, 174, 1, 134, 160, 0.06], [1.4, 176, 0, 138, 172, 0.085], [1.62, 168, 3, 136, 173, 0], [1.8, 132, 10, 128, 170, 0], [2.15, 164, 4, 120, 166, 0], [2.7, 172, 2, 116, 160, 0]];
const REL = 1.27, HOOP = [0.86, 0.33];
const pose = t => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), e = u * u * (3 - 2 * u); return a.map((v, k) => v + (b[k] - v) * e); };
const go = (p, deg, len) => [p[0] + Math.sin(deg * D) * len, p[1] - Math.cos(deg * D) * len]; // 0°＝往上，90°＝往右
function body(t, far) {
  const [, kn, lean, arm, el, hop] = pose(t), b = 180 - kn, o = far ? -0.018 : 0.012, L = H, an = [gx + o + (hop ? (Math.min(t, 1.62) - 1.1) * 0.03 : t > 1.6 ? 0.0156 : 0), gy - 0.04 * L - hop - (t > 1.0 && t < 1.7 ? 0.012 : 0)];
  const k = go(an, b * 0.42, 0.246 * L), hi = go(k, -b * 0.58, 0.245 * L), sh = go(hi, lean, 0.288 * L), up = 180 - arm + (far ? 7 : 0), ea = far && t > 1.1 ? Math.min(el, 118) : el, e = go(sh, up, 0.186 * L), w = go(e, up - (180 - ea), 0.146 * L), wrist = t > REL - 0.02 && !far ? 62 : -8, f = go(w, up - (180 - ea) + wrist, 0.06 * L);
  return { an, k, hi, sh, e, w, f, heel: [an[0] - 0.03 * L, gy - hop], toe: [an[0] + 0.11 * L, gy - hop + 0.004] };
}
function frame(t) {
  const N = body(t, false), F = body(t, true), p = Array.from({ length: 33 }, () => [0, 0, 0, 0.95]), set = (i, q, v) => { p[i] = [q[0] / W, q[1], 0, v]; }, hd = go(N.sh, pose(t)[2] * 0.6 + 4, 0.115 * H);
  [[0, 0.052, 0.012], [1, 0.045, -0.01], [2, 0.043, -0.01], [3, 0.041, -0.01], [4, 0.045, -0.01], [5, 0.043, -0.01], [6, 0.041, -0.01], [7, 0, 0], [8, 0, 0], [9, 0.045, 0.03], [10, 0.045, 0.03]].forEach(([i, x, y]) => set(i, [hd[0] + x * H * 1.4, hd[1] + y * H], 0.95));
  for (const [q, s, v] of [[N, 0, 0.97], [F, 1, 0.62]]) { const m = { sh: 12, e: 14, w: 16, hi: 24, k: 26, an: 28, heel: 30, toe: 32 }; for (const n in m) set(m[n] - s, q[n], v); set(18 - s, q.f, v); set(20 - s, q.f, v); set(22 - s, [(q.f[0] + q.w[0]) / 2, (q.f[1] + q.w[1]) / 2], v); }
  return { t, p, w: p.map((a, i) => [a[0], a[1], i && i % 2 ? 0.1 : -0.1]) };
}
/* 球：出手前在手上，出手後走拋物線進籃 */
const B0 = (() => { const q = body(REL, false); return [q.f[0] + 0.012, q.f[1] - 0.035]; })(), G = 5.7 * H / 2, TF = 0.78, vx = (HOOP[0] - B0[0]) / TF, vy = (HOOP[1] - B0[1] - G * TF * TF) / TF;
const ball = t => { if (t <= REL) { const q = body(t, false), r = 0.045; return t < 0.95 ? [q.w[0] + 0.045, q.w[1] - 0.005] : [q.f[0] + 0.012, q.f[1] - (r - 0.01)]; } const d = t - REL; return d < TF ? [B0[0] + vx * d, B0[1] + vy * d + G * d * d] : [HOOP[0], Math.min(gy - 0.045, HOOP[1] + (d - TF) * 1.3)]; };
root.HoopDemo = { frames: () => Array.from({ length: 82 }, (_, i) => frame(i / 30)), ball, hoop: HOOP, gy, H, rel: REL, deg: Math.atan2(-vy, vx) / D, r: 0.045 };
})(typeof window !== 'undefined' ? window : globalThis);
