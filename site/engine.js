/* 籃球動作分析引擎：純計算，不碰畫面。
   座標：畫面高度＝1 的等比例座標（x 已乘上寬高比），y 往下。左右都是球員自己的左右。 */
(function (root) {
'use strict';
const L = { sh: 11, el: 13, wr: 15, pk: 17, ix: 19, th: 21, hi: 23, kn: 25, an: 27, he: 29, to: 31 };
const R = { sh: 12, el: 14, wr: 16, pk: 18, ix: 20, th: 22, hi: 24, kn: 26, an: 28, he: 30, to: 32 };
const DEG = 180 / Math.PI, hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const sorted = a => a.filter(Number.isFinite).sort((x, y) => x - y);
const pctl = (a, q) => { const s = sorted(a); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] : NaN; };
const med = a => pctl(a, 0.5), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
const angle = (a, b, c, n) => { // 夾角 abc，180°＝打直
  let d = 0, u = 0, w = 0; for (let i = 0; i < n; i++) { const p = a[i] - b[i], q = c[i] - b[i]; d += p * q; u += p * p; w += q * q; }
  return u && w ? Math.acos(clamp(d / Math.sqrt(u * w), -1, 1)) * DEG : NaN;
};

/* raw：[{t, p:[[x,y,z,v]*33]|null, w:[[x,y,z]*33]|null}]，asp＝寬/高 */
function prep(raw, asp) {
  const F = raw.filter(f => f.p).map(f => ({ t: f.t, p: f.p.map(a => [a[0] * asp, a[1], a[2] * asp, a[3]]), w: f.w }));
  return F.map((f, i) => { // 依時間加權的輕度平滑，看不清楚的點權重小
    const near = []; for (let k = i - 3; k <= i + 3; k++) if (F[k] && Math.abs(F[k].t - f.t) < 0.07) near.push([F[k], Math.exp(-((F[k].t - f.t) ** 2) / (2 * 0.02 ** 2))]);
    const p = f.p.map((a, j) => { let x = 0, y = 0, s = 0; for (const [g, c] of near) { const k = c * (0.1 + g.p[j][3]); x += k * g.p[j][0]; y += k * g.p[j][1]; s += k; } return [x / s, y / s, a[2], a[3]]; });
    const w = f.w && f.w.map((_, j) => [0, 1, 2].map(d => { let x = 0, s = 0; for (const [g, c] of near) if (g.w) { x += c * g.w[j][d]; s += c; } return x / s; }));
    const g = { t: f.t, p, w }; g.sh = mid(p[11], p[12]); g.hip = mid(p[23], p[24]); g.ank = mid(p[27], p[28]); g.ear = mid(p[7], p[8]); return g;
  });
}

/* 拍攝角度、靠鏡頭的那一側、面向哪邊、估計身高 */
function setup(G) {
  const ratio = med(G.map(f => Math.abs(f.p[11][0] - f.p[12][0]) / Math.max(0.02, hyp(f.sh[0] - f.hip[0], f.sh[1] - f.hip[1]))));
  const view = ratio < 0.42 ? 'side' : ratio > 0.58 ? 'front' : 'oblique';
  const vis = S => mean(G.map(f => (f.p[S.el][3] + f.p[S.wr][3] + f.p[S.kn][3] + f.p[S.an][3]) / 4));
  const vl = vis(L), vr = vis(R), near = vr >= vl ? 'R' : 'L', N = near === 'R' ? R : L;
  const dir = Math.sign(med(G.map(f => f.p[0][0] - f.ear[0]))) || 1, back = view !== 'side' && med(G.map(f => f.p[11][0] - f.p[12][0])) < 0;
  const d = (f, a, b) => hyp(f.p[a][0] - f.p[b][0], f.p[a][1] - f.p[b][1]);
  const torso = pctl(G.map(f => hyp(f.sh[0] - f.hip[0], f.sh[1] - f.hip[1])), 0.85);
  const leg = pctl(G.map(f => Math.max(d(f, 23, 25) + d(f, 25, 27), d(f, 24, 26) + d(f, 26, 28))), 0.85), legs = Math.max(leg, 1.42 * torso);
  const H = (torso + legs) / 0.82; // 用真實影片對過：髖到肩加上腿長，約是身高的 82%
  const flat = view === 'side';
  for (const f of G) {
    const A = (a, b, c) => flat || !f.w ? angle(f.p[a], f.p[b], f.p[c], 2) : angle(f.w[a], f.w[b], f.w[c], 3);
    f.a = { elL: A(11, 13, 15), elR: A(12, 14, 16), knL: A(23, 25, 27), knR: A(24, 26, 28), hpL: A(11, 23, 25), hpR: A(12, 24, 26), shL: A(23, 11, 13), shR: A(24, 12, 14) };
    f.lean = Math.atan2((f.sh[0] - f.hip[0]) * (flat ? dir : 1), f.hip[1] - f.sh[1]) * DEG; // 側面：正值＝往前傾；正面：往畫面右倒
  }
  return { ratio, view, near, far: near === 'R' ? 'L' : 'R', N, dir, back, H, torso, legs, vis: { L: vl, R: vr } };
}
const at = (G, t) => { let b = 0; for (let i = 1; i < G.length; i++) if (Math.abs(G[i].t - t) < Math.abs(G[b].t - t)) b = i; return b; };

/* ───────── 投籃：找出每一次出手和各階段 ───────── */
function findShots(G, S, hand) {
  if (G.length < 8) return [];
  const A = hand === 'L' ? L : R, k = hand, el = G.map(f => f.a['el' + k]), n = G.length, t = i => G[i].t;
  const up = G.map(f => (f.sh[1] - f.p[A.wr][1]) / S.torso); // 手腕高過肩膀幾個軀幹長
  const out = [];
  for (let i = 0; i < n; i++) {
    if (!(up[i] > 0.45 && el[i] > 138)) continue;
    let e = i; while (e + 1 < n && ((up[e + 1] > 0.3 && el[e + 1] > 118) || (e + 2 < n && up[e + 2] > 0.45 && el[e + 2] > 138))) e++;
    let low = -1; for (let j = i; j >= 0 && t(i) - t(j) < 1.6; j--) if (up[j] < 0.12) { low = j; break; }
    if (low >= 0 && t(e) - t(i) > 0.06) { const s = events(G, S, k, i, e, low, up, el); if (s && !(out.length && s.set <= out[out.length - 1].rel)) out.push(s); }
    i = e;
  }
  return out;
}
function events(G, S, k, i0, i1, low, up, el) {
  const n = G.length, t = i => G[i].t, A = k === 'L' ? L : R, H = S.H, Nk = 'kn' + (S.view === 'side' ? S.near : k);
  // 出手：手肘伸到接近最直（論文裡出手瞬間手肘約 160°）
  let mx = 0; for (let i = i0; i <= i1 && t(i) - t(i0) < 0.3; i++) mx = Math.max(mx, el[i]);
  const goal = Math.min(158, mx - 6); let rel = i0; while (rel < i1 && el[rel] < goal) rel++;
  // 定點：手肘開始往上伸直之前，彎得最多的最後一刻
  const len = (i, a, b) => hyp(G[i].p[a][0] - G[i].p[b][0], G[i].p[a][1] - G[i].p[b][1]), span = Array.from({ length: rel - low + 1 }, (_, j) => low + j);
  const Lu = pctl(span.map(i => len(i, A.sh, A.el)), 0.9), Lf = pctl(span.map(i => len(i, A.el, A.wr)), 0.9), flat = i => S.view !== 'side' || (len(i, A.sh, A.el) > 0.4 * Lu && len(i, A.el, A.wr) > 0.4 * Lf); // 手臂正對鏡頭時角度不可信
  let mn = low; for (let i = low; i <= rel; i++) if (flat(i) && (!flat(mn) || el[i] < el[mn])) mn = i;
  let a = mn; for (let i = mn; i <= rel; i++) if (flat(i) && el[i] <= el[mn] + 8) a = i; const set = Math.min(a, rel - 1); if (set <= 0) return null;
  // 下蹲：定點之前膝蓋彎最多
  const from = at(G, t(set) - 1.6); let dip = set; for (let i = from; i <= set; i++) if (G[i].a[Nk] < G[dip].a[Nk]) dip = i;
  let ready = dip; for (let i = dip; i >= from && t(dip) - t(i) < 1.1; i--) if (G[i].a[Nk] > G[ready].a[Nk] + 0.5) ready = i;
  // 離地、最高、落地
  const foot = G.map(f => mean([f.p[29][1], f.p[30][1], f.p[31][1], f.p[32][1]])), toe = G.map(f => Math.max(f.p[31][1], f.p[32][1]));
  const base = med(toe.slice(Math.max(0, ready - 2), set + 1)), rise = i => (base - toe[i]) / H, end = at(G, t(rel) + 1);
  let apex = set; for (let i = set; i <= end; i++) if (G[i].hip[1] < G[apex].hip[1]) apex = i;
  let peak = 0; for (let i = set; i <= end; i++) peak = Math.max(peak, rise(i));
  let off = -1, land = -1; if (peak > 0.028) { let q = apex; while (q > dip && rise(q) > 0.012) q--; off = q + 1; q = apex; while (q < n - 1 && rise(q) > Math.max(0.012, 0.18 * peak)) q++; if (q > apex && rise(q) <= Math.max(0.012, 0.18 * peak)) land = q; }
  // 跟隨動作：手還留在上面多久
  let hold = rel; for (let i = rel + 1; i < n && t(i) - t(hold) < 0.13; i++) if (up[i] > 0.3 && el[i] > 125) hold = i; // 容許一兩格抓錯
  return { hand: k, ready, dip, set, rel, off, apex, land, hold, cut: hold >= n - 2, peak, base, kn: Nk, foot };
}

/* ───────── 運球：每一隻手的高低起伏 ───────── */
function findDribbles(G, S) {
  const H = S.H, bot = med(G.map(f => Math.max(f.p[29][1], f.p[30][1], f.p[31][1], f.p[32][1]))), res = [];
  for (const [k, A] of [['L', L], ['R', R]]) {
    const y = G.map(f => (f.hip[1] - f.p[A.wr][1]) / H), pk = []; let hi = 0, lo = 0, d = 0; // 用起伏幅度找高低點
    const amp = 0.045; let turn = [];
    for (let i = 1; i < y.length; i++) {
      if (y[i] > y[hi]) hi = i; if (y[i] < y[lo]) lo = i;
      if (d >= 0 && y[hi] - y[i] > amp) { turn.push([1, hi]); d = -1; lo = i; } else if (d <= 0 && y[i] - y[lo] > amp) { turn.push([-1, lo]); d = 1; hi = i; }
    }
    for (let j = 1; j < turn.length; j++) if (turn[j][0] === -1 && turn[j - 1][0] === 1) { const h = turn[j - 1][1], e = turn[j][1]; let l = h; while (l < e && y[l] > y[e] + 0.03) l++; pk.push({ k, hi: h, lo: l, drop: y[h] - y[e] }); } // 推到底的第一刻，之後手停在下面等球
    for (const q of pk) { const f = G[q.hi], g = G[q.lo], h = (bot - f.p[A.wr][1]) / H; if (g.t - f.t < 0.9 && h < 0.8 && Math.min(f.p[A.wr][3], g.p[A.wr][3]) > 0.3) res.push(Object.assign(q, { h, t: g.t })); }
  }
  res.sort((a, b) => a.t - b.t);
  const big = med(res.map(q => q.drop)), keep = []; // 兩手幾乎同時往下時，只算動作大的那隻
  for (const q of res) { if (q.drop < 0.36 * big) continue; const p = keep[keep.length - 1]; if (p && p.k !== q.k && q.t - p.t < 0.16) { if (q.drop > p.drop) keep[keep.length - 1] = q; } else keep.push(q); }
  return keep;
}
/* 自動判斷是哪一種動作 */
function guess(G, S, hand) {
  if (findShots(G, S, hand).length || findShots(G, S, hand === 'L' ? 'R' : 'L').length) return 'shoot';
  const d = findDribbles(G, S), span = G[G.length - 1].t - G[0].t; if (d.length >= 3 && d.length / Math.max(1, span) > 0.5) return 'dribble';
  const x = G.map(f => f.hip[0]); return lowness(G).mid < 0.9 || (S.view === 'front' && Math.max(...x) - Math.min(...x) > 0.7 * S.H) ? 'defence' : 'free';
}
/* 蹲多低：骨盆到腳踝的高度 ÷ 大腿加小腿的長度，1＝站直。用立體骨架算，正面也能比 */
const lowness = G => { const d = (w, a, b) => Math.hypot(w[a][0] - w[b][0], w[a][1] - w[b][1], w[a][2] - w[b][2]), v = G.map(({ w }) => w ? (w[27][1] + w[28][1] - w[23][1] - w[24][1]) / (d(w, 23, 25) + d(w, 25, 27) + d(w, 24, 26) + d(w, 26, 28)) : NaN); return { v, mid: med(v) }; };
root.HoopCore = { L, R, prep, setup, findShots, findDribbles, guess, lowness, at, med, mean, sd, pctl, clamp, hyp, angle, mid, DEG };
})(typeof window !== 'undefined' ? window : globalThis);
