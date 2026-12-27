/* 判斷規則：每一項有「合理範圍」ok 和「要改」的界線 bad。
   kind：m＝直接量測，e＝低信心推估（最多只列「留意」）。範圍的依據寫在 content.js 的 SRC。 */
(function (root) {
'use strict';
const C = root.HoopCore, { L, R, clamp, med, mean, sd, pctl, hyp, DEG } = C;
const LIM = { // ok:[低,高] bad:[低,高] dom:顯示範圍
  knee: { ok: [88, 132], bad: [70, 150], dom: [60, 180] }, leanRel: { ok: [-9, 11], bad: [-18, 19], dom: [-25, 25] }, setEl: { ok: [45, 105], bad: [25, 125], dom: [20, 150] },
  setH: { ok: [-0.09, 0.3], bad: [-0.18, 0.5], dom: [-0.25, 0.25] }, relEl: { ok: [152, 181], bad: [136, 190], dom: [110, 180] }, arm: { ok: [38, 82], bad: [28, 95], dom: [15, 100] },
  late: { ok: [-9, 0.07], bad: [-9, 0.15], dom: [-0.3, 0.3] }, drift: { ok: [-0.07, 0.2], bad: [-0.14, 0.32], dom: [-0.3, 0.4] }, hold: { ok: [0.3, 99], bad: [0.13, 99], dom: [0, 1] },
  seq: { ok: [-0.1, 0.16], bad: [-0.2, 0.3], dom: [-0.3, 0.4] }, landKnee: { ok: [60, 160], bad: [40, 171], dom: [80, 180] }, ball: { ok: [43, 70], bad: [36, 80], dom: [25, 85] },
  elbowOut: { ok: [-90, 20], bad: [-90, 36], dom: [-20, 60] }, sStance: { ok: [0.6, 1.7], bad: [0.35, 2.2], dom: [0, 2.6] }, valgus: { ok: [0.75, 9], bad: [0.55, 9], dom: [0.3, 1.8] }, tiltSh: { ok: [-1, 22], bad: [-1, 34], dom: [0, 45] },
  sideLean: { ok: [-1, 10], bad: [-1, 18], dom: [0, 30] }, driftLat: { ok: [-1, 0.09], bad: [-1, 0.17], dom: [0, 0.35] },
  dHigh: { ok: [0, 0.55], bad: [0, 0.66], dom: [0.2, 0.9] }, dRhythm: { ok: [0, 0.24], bad: [0, 0.42], dom: [0, 0.7] }, dRate: { ok: [1.2, 99], bad: [0.7, 99], dom: [0, 4] }, low: { ok: [0.5, 0.9], bad: [0.35, 0.96], dom: [0.5, 1] },
  dKnee: { ok: [90, 158], bad: [65, 170], dom: [60, 180] }, dTrunk: { ok: [6, 52], bad: [-6, 68], dom: [-10, 80] }, head: { ok: [-90, 32], bad: [-90, 50], dom: [-20, 70] }, off: { ok: [0, 0.55], bad: [0, 0.85], dom: [0, 1] },
  dStance: { ok: [0.95, 2.8], bad: [0.65, 3.6], dom: [0, 4] }, bob: { ok: [0, 0.03], bad: [0, 0.05], dom: [0, 0.08] },
  fStance: { ok: [1.35, 3.2], bad: [1, 4], dom: [0, 4.5] }, feet: { ok: [0.65, 9], bad: [0.3, 9], dom: [0, 2.5] }, hands: { ok: [0.65, 1.01], bad: [0.3, 1.01], dom: [0, 1] }, rise: { ok: [-1, 0.045], bad: [-1, 0.09], dom: [-0.1, 0.2] }, fBob: { ok: [0, 0.065], bad: [0, 0.11], dom: [0, 0.2] },
  fKnee: { ok: [92, 156], bad: [70, 168], dom: [60, 180] }, fTrunk: { ok: [6, 52], bad: [-4, 66], dom: [-10, 80] }
};
const grade = (id, v, kind) => { const { ok, bad } = LIM[id]; let side = null, sev = 0; if (v < ok[0]) { side = 'lo'; sev = (ok[0] - v) / (ok[0] - bad[0]); } else if (v > ok[1]) { side = 'hi'; sev = (v - ok[1]) / (bad[1] - ok[1]); } return { side, sev, lv: !side ? 'ok' : sev >= 1 && kind === 'm' ? 'bad' : 'watch' }; };
const book = list => (id, kind, v, f, mark) => { if (Number.isFinite(v)) list.push(Object.assign({ id, kind, v, f, mark: mark || {} }, grade(id, v, kind))); };
const headPitch = (f, S) => S.view === 'side' ? Math.atan2(f.p[0][1] - f.ear[1], Math.max(1e-4, Math.abs(f.p[0][0] - f.ear[0]))) * DEG : 1.5 * Math.atan2(f.p[0][1] - f.ear[1], Math.max(1e-4, 0.75 * Math.abs(f.p[7][0] - f.p[8][0]))) * DEG; // 正值＝低頭
const lineTilt = (a, b) => { const d = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) * DEG); return d > 90 ? 180 - d : d; };

/* 拍攝品質 */
function quality(raw, G, S, o) {
  const no = [], warn = [], miss = raw.length ? raw.filter(f => !f.p).length / raw.length : 1; if (miss > 0.3) no.push('lost'); else if (miss > 0.1) warn.push('lostfew');
  const cut = G.filter(f => [27, 28].some(j => f.p[j][1] > 0.995 || f.p[j][0] < 0.003 || f.p[j][0] > o.asp - 0.003) || f.p[0][1] < 0.005).length / G.length; if (cut > 0.4) no.push('cut'); else if (cut > 0.12) warn.push('cutfew');
  if (S.H * (o.px || 960) < 95) no.push('small'); else if (S.H * (o.px || 960) < 190) warn.push('smallish');
  if (o.light != null && o.light < 14) no.push('dark'); else if (o.light != null && o.light < 34) warn.push('dim');
  if (o.fps && o.fps < 22) warn.push('fps'); if (S.view === 'oblique') warn.push('oblique'); return { no, warn };
}

/* 投籃 */
function shoot(G, S, s, o) {
  const list = [], add = book(list), n = G.length, T = i => G[i].t, A = s.hand === 'L' ? L : R, el = 'el' + s.hand, side = S.view === 'side', front = S.view === 'front', fk = side ? 'm' : 'e', H = S.H, far = side && s.hand !== S.near;
  const rel = G[s.rel], set = G[s.set], dip = G[s.dip], ek = side && !far ? 'm' : 'e', kn = side ? (S.near === 'L' ? L : R) : A;
  const span = T(s.rel) - T(s.dip), slow = span > 1.5 || (s.land > 0 && T(s.land) - T(s.off) > 0.95); // 慢動作：秒數不可信
  add('knee', fk, dip.a[s.kn], s.dip, { limb: [kn.hi, kn.kn, kn.an] });
  add('setEl', ek, set.a[el], s.set, { limb: [A.sh, A.el, A.wr] });
  add('setH', far ? 'e' : 'm', (mean([1, 2, 3, 4, 5, 6].map(j => set.p[j][1])) - set.p[A.wr][1]) / H, s.set, { hy: mean([2, 5].map(j => set.p[j][1])), at: A.wr });
  let mx = s.rel; for (let i = s.rel; i < n && T(i) - T(s.rel) < 0.13; i++) if (G[i].a[el] > G[mx].a[el]) mx = i; add('relEl', ek, G[mx].a[el], mx, { limb: [A.sh, A.el, A.wr] });
  if (side) {
    add('leanRel', 'm', rel.lean, s.rel, { spine: 1 });
    add('arm', far ? 'e' : 'm', Math.atan2(rel.p[A.sh][1] - rel.p[A.wr][1], S.dir * (rel.p[A.wr][0] - rel.p[A.sh][0])) * DEG, s.rel, { arm: [A.sh, A.wr] });
    if (o.ball) add('ball', 'e', o.ball.deg, Math.min(n - 1, s.rel + 2), { ball: 1 });
  }
  if (s.off > 0 && s.land > 0) {
    if (!slow) add('late', 'm', T(s.rel) - T(s.apex), s.rel, {});
    const d = (G[s.land].ank[0] - G[Math.max(0, s.off - 1)].ank[0]) / H; if (side) add('drift', 'm', d * S.dir, s.land, { vx: G[Math.max(0, s.off - 1)].ank[0], pt: 'ank' }); else if (front) add('driftLat', 'm', Math.abs(d), s.land, { vx: G[Math.max(0, s.off - 1)].ank[0], pt: 'ank' });
    let m = s.land; for (let i = s.land; i < n && T(i) - T(s.land) < 0.35; i++) if (G[i].a[s.kn] < G[m].a[s.kn]) m = i; if (T(n - 1) - T(s.land) > 0.2) add('landKnee', fk, G[m].a[s.kn], m, { limb: [kn.hi, kn.kn, kn.an] });
  }
  const hold = T(s.hold) - T(s.rel); if (!slow && (!s.cut || hold >= 0.3)) add('hold', fk, hold, Math.min(s.hold, s.rel + Math.round((s.hold - s.rel) * 0.8)), { arm: [A.sh, A.wr] });
  { const k0 = dip.a[s.kn], k1 = Math.max(...G.slice(s.dip, Math.min(n, s.rel + 2)).map(f => f.a[s.kn])), half = (k0 + k1) / 2; let h = s.dip; while (h < s.rel && G[h].a[s.kn] < half) h++; if (!slow && k1 - k0 > 20) add('seq', 'e', T(s.set) - T(h), s.set, { limb: [kn.hi, kn.kn, kn.an], limb2: [A.sh, A.el, A.wr] }); }
  if (front) {
    const out = s.hand === 'L' ? Math.sign(set.p[11][0] - set.p[12][0]) : Math.sign(set.p[12][0] - set.p[11][0]), e = set.p[A.el], w = set.p[A.wr];
    add('elbowOut', 'm', Math.atan2((e[0] - w[0]) * out, e[1] - w[1]) * DEG, s.set, { limb: [A.sh, A.el, A.wr], plumb: [A.wr, A.el] });
    const sw = f => Math.max(0.02, pctl(G.map(q => Math.abs(q.p[11][0] - q.p[12][0])), 0.6)), aw = Math.abs(dip.p[27][0] - dip.p[28][0]), kw = Math.abs(dip.p[25][0] - dip.p[26][0]);
    add('sStance', 'm', aw / sw(), s.dip, { feet: 1 }); if (aw > 0.35 * sw()) add('valgus', 'e', kw / ((aw + Math.abs(dip.p[23][0] - dip.p[24][0])) / 2), s.dip, { knees: 1 });
    add('tiltSh', 'm', lineTilt(rel.p[11], rel.p[12]), s.rel, { arm: [11, 12] }); add('sideLean', 'm', Math.abs(rel.lean), s.rel, { spine: 1 });
  }
  const flight = s.off > 0 && s.land > 0 ? T(s.land) - T(s.off) : null;
  const info = { span, slow, flight, jump: flight && !slow ? 9.81 * flight * flight / 8 * 100 : null, hop: s.off > 0 ? s.peak : 0, setTime: T(s.rel) - T(s.set), relH: (s.base - rel.p[A.wr][1]) / H + 0.03 };
  const st = [['ready', '準備', s.ready], ['dip', '下蹲', s.dip], ['set', '定點', s.set], ['rel', '出手', s.rel], ...(s.off > 0 ? [['apex', '最高', s.apex]] : []), ...(s.land > 0 ? [['land', '落地', s.land]] : [['hold', '跟隨', Math.min(s.hold, n - 1)]])];
  return { list, info, stages: st, far };
}

/* 站姿：運球和防守共用 */
function stance(G, S) {
  const w = Math.max(0.02, pctl(G.map(q => Math.abs(q.p[11][0] - q.p[12][0])), 0.7)), kn = G.map(f => S.view === 'side' ? f.a['kn' + S.near] : (f.a.knL + f.a.knR) / 2), low = C.lowness(G, S).v, feet = G.map(f => Math.abs(f.p[27][0] - f.p[28][0]) / w);
  const slowY = G.map((f, i) => { const a = []; for (let k = i; k >= 0 && G[i].t - G[k].t < 0.5; k--) a.push(G[k].hip[1]); for (let k = i + 1; k < G.length && G[k].t - G[i].t < 0.5; k++) a.push(G[k].hip[1]); return mean(a); });
  return { w, kn, low, feet, res: G.map((f, i) => (f.hip[1] - slowY[i]) / S.H) };
}
const near = (a, v) => { let b = 0; a.forEach((q, i) => { if (Math.abs(q - v) < Math.abs(a[b] - v)) b = i; }); return b; };

/* 運球 */
function dribble(G, S) {
  const list = [], add = book(list), D = C.findDribbles(G, S), P = stance(G, S), side = S.view === 'side', N = side && S.near === 'L' ? L : R, dur = G[G.length - 1].t - G[0].t; if (D.length < 2) return null;
  const hs = med(D.map(d => d.h)), hi = D[near(D.map(d => d.h), hs)], iv = D.slice(1).map((d, i) => d.t - D[i].t), m = med(iv), steady = iv.filter(v => v < 2.6 * m), cnt = { L: D.filter(d => d.k === 'L').length, R: D.filter(d => d.k === 'R').length };
  add('dHigh', 'm', hs, hi.hi, { hy: G[hi.hi].hip[1], at: hi.k === 'L' ? 15 : 16 });
  const cross = D.slice(1).filter((d, i) => d.k !== D[i].k).length; if (steady.length >= 4) add('dRhythm', cross > 0.2 * D.length ? 'e' : 'm', sd(steady) / mean(steady), D[1].lo, {}); // 換手時間隔本來就不一樣長
  if (steady.length >= 2) add('dRate', 'm', 1 / mean(steady), D[0].lo, {});
  const lm = med(P.low), km = med(P.kn); if (side) add('dKnee', 'm', km, near(P.kn, km), { limb: [N.hi, N.kn, N.an] }); else add('low', 'e', lm, near(P.low, lm), { legs: 1 });
  if (side) { const t = med(G.map(f => f.lean)); add('dTrunk', 'm', t, near(G.map(f => f.lean), t), { spine: 1 }); }
  const hp = G.map(f => headPitch(f, S)), hm = med(hp); if (!S.back) add('head', 'e', hm, near(hp, hm), { head: 1 });
  const main = cnt.L > cnt.R ? 'L' : 'R', less = Math.min(cnt.L, cnt.R) / D.length; if (less < 0.15) { const O = main === 'L' ? R : L, dn = G.map(f => f.p[O.wr][1] > f.hip[1] && f.a['el' + (main === 'L' ? 'R' : 'L')] > 135 ? 1 : 0); if (mean(G.map(f => f.p[O.wr][3])) > 0.4) add('off', 'e', mean(dn), Math.max(0, dn.indexOf(1)), { limb: [O.sh, O.el, O.wr] }); }
  if (S.view === 'front') { const f = med(P.feet); add('dStance', 'm', f, near(P.feet, f), { feet: 1 }); }
  add('bob', 'm', sd(P.res), near(P.res, pctl(P.res, 0.05)), { pt: 'hip', hy: med(G.map(f => f.hip[1])) });
  const pick = D.length <= 6 ? D : D.filter((_, i) => i % Math.ceil(D.length / 6) === 0);
  return { list, dribbles: D, info: { n: D.length, cnt, cross, dur, rate: steady.length ? 1 / mean(steady) : null, main }, stages: pick.map(d => ['d' + d.lo, `第 ${D.indexOf(d) + 1} 下`, d.lo]) };
}

/* 防守 */
function defence(G, S) {
  const list = [], add = book(list), P = stance(G, S), side = S.view === 'side', front = S.view === 'front', N = side && S.near === 'L' ? L : R, n = G.length, dur = G[n - 1].t - G[0].t, lm = med(P.low), km = med(P.kn);
  if (side) add('fKnee', 'm', km, near(P.kn, km), { limb: [N.hi, N.kn, N.an] }); else add('low', 'e', lm, near(P.low, lm), { legs: 1 });
  if (side) { const t = med(G.map(f => f.lean)); add('fTrunk', 'm', t, near(G.map(f => f.lean), t), { spine: 1 }); }
  // 移動：用骨盆的水平位置
  const x = G.map(f => f.hip[0] / S.H), turn = []; let hi = 0, lo = 0, d = 0; for (let i = 1; i < n; i++) { if (x[i] > x[hi]) hi = i; if (x[i] < x[lo]) lo = i; if (d >= 0 && x[hi] - x[i] > 0.25) { turn.push(hi); d = -1; lo = i; } else if (d <= 0 && x[i] - x[lo] > 0.25) { if (d) turn.push(lo); d = 1; hi = i; } }
  let dist = 0, top = 0; for (let i = 0, j = 0; i < n; i++) { while (G[i].t - G[j].t > 0.4) j++; if (G[i].t - G[j].t > 0.25) top = Math.max(top, Math.abs(x[i] - x[j]) / (G[i].t - G[j].t)); if (i) dist += Math.abs(x[i] - x[i - 1]); }
  const range = Math.max(...x) - Math.min(...x), move = range > 0.45;
  if (front) {
    const f = med(P.feet); add('fStance', 'm', f, near(P.feet, f), { feet: 1 });
    if (move) { const sg = G.map((q, i) => (q.p[27][0] - q.p[28][0]) / P.w * (S.back ? -1 : 1)), m = pctl(sg, 0.04); add('feet', 'm', m, near(sg, m), { feet: 1 }); }
    const vg = G.map((q, i) => P.feet[i] > 0.6 ? Math.abs(q.p[25][0] - q.p[26][0]) * 2 / (Math.abs(q.p[27][0] - q.p[28][0]) + Math.abs(q.p[23][0] - q.p[24][0])) : NaN), vm = med(vg); add('valgus', 'e', vm, near(vg.map(v => Number.isFinite(v) ? v : 99), vm), { knees: 1 });
  }
  const up = G.map(q => Math.min(q.p[15][1], q.p[16][1]) < q.hip[1] - 0.35 * (q.hip[1] - q.sh[1]) ? 1 : 0); add('hands', side ? 'e' : 'm', mean(up), Math.max(0, up.indexOf(0)), { hands: 1 });
  if (dur > 3) { const a = med(P.low.slice(0, Math.ceil(n / 3))), b = med(P.low.slice(-Math.ceil(n / 3))); add('rise', 'm', b - a, n - 1 - Math.floor(n / 6), { legs: 1 }); }
  add('fBob', 'm', pctl(P.res, 0.92) - pctl(P.res, 0.08), near(P.res, pctl(P.res, 0.04)), { pt: 'hip', hy: med(G.map(f => f.hip[1])) });
  const iL = near(P.low, pctl(P.low, 0.03)), iH = near(P.low, pctl(P.low, 0.97)), iN = near(P.feet, pctl(P.feet, 0.03)), iW = near(P.feet, pctl(P.feet, 0.97));
  return { list, info: { dist, top, turns: turn.length, dur, move }, stages: [['low', '蹲最低', iL], ['high', '站最高', iH], ...(front ? [['narrow', '腳最近', iN], ['wide', '腳最開', iW]] : [])] };
}
/* 分數：每一項在合理範圍得滿分；超出就按比例扣，到「要改」的界線時那一項扣完。
   各項依重要程度加權，推估的項目只算一半。沒量到的項目不算，也不扣分。 */
const keepOf = q => q.lv === 'ok' ? 1 : Math.max(0, 1 - q.sev);
function score(list, weight) {
  const m = list.filter(q => q.kind === 'm').length, e = list.length - m; if (list.length < 4 || m < 3) return null; // 量到的太少就不給分
  const w = q => weight(q.id) * (q.kind === 'e' ? 0.5 : 1), all = list.reduce((a, q) => a + w(q), 0), cuts = list.map(q => ({ q, x: w(q) * (1 - keepOf(q)) / all * 100 })).filter(c => c.x > 0), lost = Math.round(cuts.reduce((a, c) => a + c.x, 0));
  cuts.forEach(c => { c.cut = Math.floor(c.x); }); let left = lost - cuts.reduce((a, c) => a + c.cut, 0); // 整數扣分加起來要剛好等於總扣分
  for (const c of [...cuts].sort((a, b) => (b.x - b.cut) - (a.x - a.cut))) if (left-- > 0) c.cut++;
  return { n: 100 - lost, m, e, rough: list.filter(q => q.kind === 'e').reduce((a, q) => a + weight(q.id), 0) > 0.45 * list.reduce((a, q) => a + weight(q.id), 0), cuts: cuts.sort((a, b) => b.x - a.x).map(c => ({ id: c.q.id, side: c.q.side, lv: c.q.lv, cut: c.cut })) };
}
root.HoopRules = { LIM, grade, score, quality, shoot, dribble, defence, headPitch };
})(typeof window !== 'undefined' ? window : globalThis);
