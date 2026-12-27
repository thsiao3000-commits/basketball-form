{
'use strict';
const C = window.HoopCore, Q = window.HoopRules, ZH = window.HoopText, EN = window.HoopTextEn, P = window.HoopPose, D = window.HoopDemo, BALL = window.HoopBall;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)], app = $('#app'), vid = $('#vid');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const COL = { L: '#35D0FF', R: '#FFD23F', mid: '#FFFFFF', bad: '#FF7A3D', ref: '#FFFFFF', ball: '#FF9A5C' };
const BONES = [[11, 12, 'mid'], [23, 24, 'mid'], [11, 23, 'L'], [12, 24, 'R'], [11, 13, 'L'], [13, 15, 'L'], [12, 14, 'R'], [14, 16, 'R'], [23, 25, 'L'], [25, 27, 'L'], [24, 26, 'R'], [26, 28, 'R'], [27, 29, 'L'], [29, 31, 'L'], [28, 30, 'R'], [30, 32, 'R'], [15, 19, 'L'], [15, 17, 'L'], [16, 20, 'R'], [16, 18, 'R']];
/* 版本：每次上線都要改，和 package.json、version.json、index.html 的 ?v= 一致（測試會檢查） */
const VERSION = '1.3.0';
const SPEED = [0.125, 0.25, 0.5, 1];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } } };
const S = Object.assign({ mode: 'auto', hand: 'R', joint: 'el', speed: 0.5, more: false }, store.get('hoop-set', {}));
/* 語言：選過就照選的；沒選過時，裝置的語言清單裡有中文就用中文，其他用英文 */
let en = false, T = ZH; const _ = (zh, e) => en ? e : zh;
const JOINT = k => ({ el: _('手肘', 'elbow'), kn: _('膝蓋', 'knee'), hp: _('髖', 'hip'), sh: _('肩膀', 'shoulder') })[k], cap = x => x[0].toUpperCase() + x.slice(1), side1 = s => s === 'L' ? _('左', 'Left') : _('右', 'Right');
const STAGE = { ready: 'Ready', dip: 'Dip', set: 'Set point', rel: 'Release', apex: 'Top', land: 'Landing', hold: 'Follow-through', low: 'Lowest', high: 'Highest', narrow: 'Feet closest', wide: 'Feet widest' }, stage = q => en ? STAGE[q[0]] || 'Dribble ' + q[1].replace(/\D/g, '') : q[1];
function setLang(l) {
  en = l === 'en'; T = en ? EN : ZH; document.documentElement.lang = en ? 'en' : 'zh-Hant'; document.title = _('籃球動作分析', 'Basketball form analysis'); upLine(); $('nav').setAttribute('aria-label', _('主要頁面', 'Main pages'));
  const n = [_('分析', 'Analyze'), _('怎麼拍', 'Filming'), _('能看什麼', 'Checks'), _('紀錄', 'History')]; $$('nav a').forEach((a, i) => { a.textContent = n[i]; });
}
const autoLang = () => S.lang || ((navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'zh']).some(l => /^zh/i.test(l)) ? 'zh' : 'en');
let newer = null, hold = false, asking = false; // 新版本、選過影片了、正在問版本
function upLine() { const u = $('#up'); if (!u) return; u.hidden = !newer; if (newer) { u.innerHTML = `<span>${_(`有新版 v${newer}。更新後要重新選影片，練習紀錄會留著。`, `Version ${newer} is ready. After updating you choose your video again. Your history is kept.`)}</span><button type="button">${_('更新', 'Update')}</button>`; $('button', u).onclick = () => renew(false); } }
let job = null, res = null, demo = null, cur = null, raf = 0, busy = false, blocked = false, disk = null;

/* ───── 數字怎麼說 ───── */
const r0 = v => Math.round(v), sec = v => (Math.round(Math.abs(v) * 100) / 100).toFixed(2);
const ZU = { deg: v => r0(v) + '°', lean: v => Math.abs(v) < 1 ? '直立' : (v > 0 ? '往前 ' : '往後 ') + r0(Math.abs(v)) + '°', eye: v => Math.abs(v) < 0.01 ? '和眼睛同高' : `眼睛${v > 0 ? '上方' : '下方'} ${r0(Math.abs(v) * 100)}% 身高`, late: v => Math.abs(v) < 0.015 ? '同時' : `最高點${v > 0 ? '後' : '前'} ${sec(v)} 秒`, pctF: v => Math.abs(v) < 0.01 ? '原地' : `往${v > 0 ? '前' : '後'} ${r0(Math.abs(v) * 100)}% 身高`,
  pct: v => r0(v * 100) + '%', pct1: v => (v * 100).toFixed(1) + '%', pctH: v => `身高的 ${r0(v * 100)}%`, sec: v => sec(v) + ' 秒', ms: v => Math.abs(v) < 0.015 ? '同時' : `${v > 0 ? '晚' : '早'} ${sec(v)} 秒`, sw: v => v < 0 ? '交叉' : `肩寬的 ${v.toFixed(1)} 倍`, x: v => v.toFixed(2) + ' 倍', low: v => v.toFixed(2), rate: v => `每秒 ${v.toFixed(1)} 下` };
const EU = { deg: ZU.deg, lean: v => Math.abs(v) < 1 ? 'Upright' : `${r0(Math.abs(v))}° ${v > 0 ? 'forward' : 'back'}`, eye: v => Math.abs(v) < 0.01 ? 'Eye level' : `${r0(Math.abs(v) * 100)}% of height ${v > 0 ? 'above' : 'below'} eyes`, late: v => Math.abs(v) < 0.015 ? 'At the top' : `${sec(v)} s ${v > 0 ? 'after' : 'before'} the top`, pctF: v => Math.abs(v) < 0.01 ? 'In place' : `${r0(Math.abs(v) * 100)}% of height ${v > 0 ? 'forward' : 'back'}`,
  pct: ZU.pct, pct1: ZU.pct1, pctH: v => `${r0(v * 100)}% of height`, sec: v => sec(v) + ' s', ms: v => Math.abs(v) < 0.015 ? 'Together' : `${sec(v)} s ${v > 0 ? 'later' : 'earlier'}`, sw: v => v < 0 ? 'Crossed' : `${v.toFixed(1)}× shoulder width`, x: v => v.toFixed(2) + '×', low: ZU.low, rate: v => `${v.toFixed(1)} per second` };
const unit = id => (en ? EU : ZU)[ZH.F[id].u];
const say = q => unit(q.id)(q.v);
const okRange = id => { const { ok, dom } = Q.LIM[id], u = unit(id), k = ZH.F[id].u, a = ok[0] <= dom[0] || !T.F[id].lo.n, b = ok[1] >= dom[1] || !T.F[id].hi.n; return a && b ? '' : a ? _(`${u(ok[1])}以內`, `${u(ok[1])} or ${k === 'late' ? 'earlier' : 'less'}`) : b ? _(`${u(ok[0])}以上`, `${u(ok[0])} or ${k === 'eye' ? 'higher' : 'more'}`) : k === 'sw' ? _(`肩寬的 ${ok[0].toFixed(1)} 到 ${ok[1].toFixed(1)} 倍`, `${ok[0].toFixed(1)} to ${ok[1].toFixed(1)}× shoulder width`) : `${u(ok[0])} ${_('到', 'to')} ${u(ok[1])}`; };
const text = q => T.F[q.id][q.side] || {}, name = q => q.lv === 'ok' ? T.F[q.id].n : text(q).n || T.F[q.id].n;
const tag = q => (q.lv === 'bad' ? '<span class="tag b">' + _('要改', 'Fix') + '</span> ' : q.lv === 'watch' ? '<span class="tag w">' + _('留意', 'Watch') + '</span> ' : '<span class="tag ok">' + _('合理', 'In range') + '</span> ') + (q.kind === 'm' ? `<span class="tag">${_('量測', 'Measured')}</span>` : `<span class="tag">${_('推估', 'Estimate')}</span>`);
const drill = k => { const d = T.DR[k]; return d ? `<div class="drill"><h3>${_('練習：', 'Drill: ')}${d.t}</h3><ol>${d.s.map(x => `<li>${x}</li>`).join('')}</ol><p style="margin:0">${d.n}</p></div>` : ''; };
const segs = (key, list, val) => `<div class="seg" role="group" data-set="${key}">${list.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === val}">${n}</button>`).join('')}</div>`;

const PAGES = ['check', 'film', 'can', 'log']; let page = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'check';
const goto = p => { page = p; try { history.replaceState(null, '', '#' + p); } catch (e) { /* 有些檢視畫面不給改網址 */ } render(); scrollTo(0, 0); };
function render() { halt(); $$('nav a').forEach(a => a.getAttribute('href') === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); if (page === 'film') return film(); if (page === 'can') return can(); if (page === 'log') return log(); res ? result() : home(); }
const show = h => { app.innerHTML = h; };
const lines = '<svg viewBox="0 0 400 400" fill="none" stroke="#fff" stroke-width="5" aria-hidden="true"><circle cx="200" cy="200" r="62"/><circle cx="200" cy="200" r="170"/><path d="M138 -10v210M262 -10v210M138 200h124M-10 200h40M370 200h40"/></svg>';
const top = (h, p, x, still) => `<div class="top">${lines}<div class="in">${still ? '' : `<button type="button" class="lang" data-lang="${en ? 'zh' : 'en'}" lang="${en ? 'zh-Hant' : 'en'}">${en ? '中文' : 'English'}</button><p class="ver n" id="ver" aria-label="${_('版本', 'Version')} ${VERSION}">v${VERSION}</p>`}<h1>${h}</h1>${p ? `<p>${p}</p>` : ''}${x || ''}</div></div>`;
const fail = (t, tips) => `<div class="note bad" role="alert"><h3>${t}</h3>${tips ? `<p style="margin:0">${tips}</p>` : ''}</div>`;

/* ───── 首頁：直接是一次示範分析 ───── */
function home(msg) {
  if (!demo) demo = makeDemo();
  show(top(_('籃球動作分析', 'Basketball form analysis'), _('選一段投籃、運球或防守的影片，看骨架、關節角度和該改的地方。', 'Pick a video of shooting, dribbling or defense to see the skeleton, joint angles and what to fix.'), `<div class="sets"><div><b>${_('哪種動作', 'Movement')}</b>${segs('mode', [['auto', _('自動', 'Auto')], ...['shoot', 'dribble', 'defence'].map(k => [k, T.MODES[k]])], S.mode)}</div><div><b>${_('投籃手', 'Shooting hand')}</b>${segs('hand', [['R', _('右手', 'Right')], ['L', _('左手', 'Left')]], S.hand)}</div></div>
  <label class="btn go file">${_('選影片', 'Choose video')}<input id="file" type="file" accept="video/*" aria-label="${_('選籃球影片', 'Choose a basketball video')}"></label><p class="sm" style="margin:10px 0 0">${_('影片只在這台裝置上讀取，不會上傳。', 'Your video is read on this device only and is never uploaded.')}</p><p class="sm" data-disk style="margin:4px 0 0"></p>`) +
  `<main class="in">${msg || (blocked ? fail(_('現在還不能分析影片', 'Videos cannot be analyzed yet'), _('偵測模型的檔案沒有讀到。示範、練習和拍攝說明都還可以看。', 'The detection model files could not be read. You can still see the demo, drills and filming tips.')) : '')}<div id="view"></div></main>`);
  diskLine(); $('#file').onchange = e => { const f = e.target.files[0]; if (f) start(f); }; view(demo);
}
function makeDemo() {
  const r = { demo: true, asp: 1, raw: D.frames(), w: 720, h: 720, light: 120, shot: 0, fix: {}, mode: 'shoot', when: 0 }; r.ball = { deg: D.deg, demo: true }; judge(r, 'shoot', 'R'); return r;
}
/* 偵測模型的存放狀態 */
function diskLine() { $$('[data-disk]').forEach(b => { b.innerHTML = blocked ? '' : disk === 'saved' ? _('偵測模型已經存好，這次不用再下載。', 'The detection model is saved, so there is nothing to download this time.') + ' <button type="button" data-clear style="min-height:44px;background:none;border-color:currentColor;padding:4px 12px">' + _('清除（約 24 MB）', 'Clear (about 24 MB)') + '</button>' : disk === 'off' ? _('這個瀏覽器沒讓頁面存檔，每次打開可能都要下載約 24 MB 的偵測模型。', 'This browser does not let the page save files, so it may download the detection model (about 24 MB) each time.') : disk === 'cleared' ? _('已經清除，下次分析會重新下載約 24 MB。', 'Cleared. The next analysis will download about 24 MB again.') : disk === 'none' ? _('第一次分析要下載約 24 MB 的偵測模型，建議用 Wi-Fi。', 'The first analysis downloads a detection model of about 24 MB. Wi-Fi is a good idea.') : ''; }); }
async function diskCheck() { disk = await P.saved(); diskLine(); return disk; }

/* ───── 分析流程 ───── */
const span = (a, b, step) => { const o = []; for (let t = a; t < b - 1e-4; t += step) o.push(t); return o; };
async function start(file) {
  if (busy) return; busy = true; halt(); $('nav').hidden = true; res = null; const me = job = { stop: false }, dead = () => me.stop;
  show(top(_('分析中', 'Analyzing'), '', '', true) + `<main class="in"><section class="card" style="max-width:560px;margin:18px auto"><h2 id="st" aria-live="polite">${_('準備中', 'Getting ready')}</h2><progress id="pg" max="100" value="0" aria-label="${_('進度', 'Progress')}"></progress><p id="sub" class="mut sm" style="margin:8px 0"></p><canvas id="live" class="shot" width="360" height="480" hidden></canvas><button type="button" id="stop">${_('取消', 'Cancel')}</button></section></main>`);
  const step = (a, v, b) => { if (!$('#st')) return; $('#st').textContent = a; $('#pg').value = v; $('#sub').textContent = b || ''; };
  $('#stop').onclick = () => { me.stop = true; busy = false; $('nav').hidden = false; vid.removeAttribute('src'); home(); };
  const live = (c, r) => { const l = $('#live'); if (!l) return; l.hidden = false; l.width = c.width; l.height = c.height; const x = l.getContext('2d'); x.drawImage(c, 0, 0); if (r.p) bones(x, r.p.map(a => [a[0] * c.width, a[1] * c.height, 0, a[3]]), Math.max(2, c.height / 260)); };
  const watch = (t, a, b) => (i, k, c, r) => { step(t, a + (b - a) * i / k, _(`第 ${i} 格，共 ${k} 格`, `Frame ${i} of ${k}`)); if (i % 3 === 0) live(c, r); };
  try {
    step(_('讀取影片', 'Reading the video'), 2); const m = await P.open(file, vid); if (dead()) return;
    if (m.dur > 90) throw new Error('long'); if (m.dur < 0.5) throw new Error('short');
    let wrote = false; await P.load((p, from) => { if (from === 'save') wrote = true; return from === 'net' ? step(_('下載偵測模型', 'Downloading the detection model'), 3 + p * 15, `${Math.min(24, Math.round(p * 24.3))} / 24 MB` + _('，下載完會存起來', ', saved for next time')) : from === 'disk' ? step(_('讀取偵測模型', 'Loading the detection model'), 3, _('先找這台裝置上存好的', 'Looking for a saved copy on this device')) : from === 'save' ? step(_('把模型存在這台裝置', 'Saving the model on this device'), 18) : step(_('啟動偵測模型', 'Starting the detection model'), 19); }); if (dead()) return;
    diskCheck().then(v => { if (wrote && v === 'none') { disk = 'off'; diskLine(); } });
    let times, from = 20, part = null, asp = m.w / m.h;
    if (m.dur <= 8.2) times = span(0, m.dur, m.dur <= 4.3 ? 1 / 60 : 1 / 30);
    else { // 影片長：先粗看，再挑一段細看
      const rough = await P.scan(vid, m, span(0.05, m.dur, Math.max(0.1, m.dur / 420)), { max: 640, stop: dead, on: watch(_('找出動作的位置', 'Finding the movement'), 20, 50) }); if (rough.raw.filter(f => f.p).length < 0.4 * rough.raw.length) throw new Error('nobody');
      const G = C.prep(rough.raw, asp), X = C.setup(G), md = S.mode === 'auto' ? C.guess(G, X, S.hand) : S.mode; from = 50; let a = 0, b = 8;
      if (md === 'shoot') { let l = C.findShots(G, X, S.hand); if (!l.length) l = C.findShots(G, X, S.hand === 'L' ? 'R' : 'L'); if (!l.length) throw new Error(S.mode === 'shoot' ? 'noshot' : 'nothing'); const s = l.length > 1 ? await choose(l.map(q => G[q.rel].t), dead) : G[l[0].rel].t; if (dead()) return; a = s - 1.9; b = s + 1.5; }
      else if (md === 'dribble') { const d = C.findDribbles(G, X); if (d.length) a = Math.max(0, d[0].t - 0.5); b = a + 8; }
      else { let best = -1; for (let t = 0; t + 8 <= m.dur + 1; t += 1) { const x = G.filter(f => f.t >= t && f.t < t + 8).map(f => f.hip[0]), v = Math.max(...x) - Math.min(...x); if (v > best) { best = v; a = t; } } b = a + 8; }
      a = Math.max(0, a); b = Math.min(m.dur, b); part = [a, b]; times = span(a, b, b - a < 4.3 ? 1 / 60 : 1 / 30); step(_('細看這一段', 'Looking closely at this part'), 50);
    }
    const fine = await P.scan(vid, m, times, { max: 960, keep: true, stop: dead, on: watch(_('抓出骨架', 'Finding the skeleton'), from, 92) }); if (dead()) return;
    const keep = fine.raw.map((f, i) => f.p ? i : -1).filter(i => i >= 0); if (keep.length < 8 || keep.length < 0.4 * fine.raw.length) throw new Error('nobody');
    step(_('比對動作', 'Checking the movement'), 94); const r = { asp, raw: fine.raw, light: fine.light, w: fine.w, h: fine.h, pics: keep.map(i => fine.pics[i]), shot: 0, fix: {}, part, when: Date.now(), fps: keep.length > 2 ? 1 / C.med(fine.raw.slice(1).map((f, i) => f.t - fine.raw[i].t)) : 0 };
    judge(r, S.mode === 'auto' ? null : S.mode, S.hand); if (S.mode === 'shoot' && r.mode !== 'shoot') r.lost = 'shoot'; if (S.mode === 'dribble' && r.mode !== 'dribble') r.lost = 'dribble';
    if (r.mode === 'shoot') { step(_('找球', 'Finding the ball'), 96); await track(r); if (dead()) return; }
    res = r; busy = false; $('nav').hidden = false; remember(); page = 'check'; render(); scrollTo(0, 0);
  } catch (e) {
    if (me.stop) return; busy = false; $('nav').hidden = false; res = null; const c = e.message;
    const M = { video: [_('這支影片打不開', 'This video will not open'), _('瀏覽器不支援它的格式。可以在相簿裡先剪一下另存，或換一支影片再試。', 'Your browser does not support its format. Trim it in Photos and save a copy, or try another video.')], long: [_('影片太長了', 'This video is too long'), _('請在相簿裡剪到 1 分鐘以內，只留要看的動作。', 'Trim it in Photos to under 1 minute, with just the movement you want to check.')], short: [_('影片太短了', 'This video is too short'), _('至少要拍到動作開始到結束，前後各留 1 秒。', 'Film the whole movement, with 1 second before and after.')],
      nobody: [_('畫面裡看不清楚人', 'Cannot see a person clearly'), _('請讓全身都在畫面裡，光線亮一點，旁邊不要有別人。', 'Keep the whole body in view, with good light and nobody else nearby.')], noshot: [_('找不到投籃動作', 'No shot found'), _('要拍到手從腰部舉到頭上，再伸直出手。也請確認投籃手有沒有選對。', 'The video needs to show your hands going from waist height to above your head and then extending. Also check that the right shooting hand is selected.')], nothing: [_('看不出是哪一種動作', 'Cannot tell which movement this is'), _('請先選投籃、運球或防守，再選一次影片。', 'Select shooting, dribbling or defense first, then choose the video again.')],
      load: [_('偵測模型沒有下載成功', 'The detection model did not download'), _('請確認網路後再選一次影片。', 'Check your connection and choose the video again.')] };
    const q = M[c] || [_('這次沒有分析成功', 'The analysis did not finish'), _('請再選一次影片。如果一直不行，換一支比較短的試試。', 'Choose the video again. If it keeps failing, try a shorter one.')]; if (!M[c]) console.error(e); page = 'check'; home(fail(...q)); scrollTo(0, 0);
  } finally { if (!busy) { try { URL.revokeObjectURL(vid.src); } catch (e) { /* 略 */ } } }
}
function choose(list, dead) {
  return new Promise(async ok => {
    const box = document.createElement('div'); box.innerHTML = `<h3>${_(`影片裡有 ${list.length} 次出手，要看哪一次？`, `There are ${list.length} shots in this video. Which one do you want to check?`)}</h3><div class="pick" style="margin:10px 0 14px"></div>`; $('#sub').after(box); $('#live').hidden = true; $('#st').textContent = _('選一次出手', 'Choose a shot');
    for (const [i, t] of list.entries()) {
      const b = document.createElement('button'); b.type = 'button'; const c = document.createElement('canvas'); await P.seek(vid, t); if (dead()) return ok(0);
      c.width = 220; c.height = Math.min(360, Math.round(220 * vid.videoHeight / vid.videoWidth)); c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height); b.append(c, _(`第 ${i + 1} 次，${t.toFixed(1)} 秒`, `Shot ${i + 1}, ${t.toFixed(1)} s`)); b.onclick = () => { box.remove(); ok(t); }; $('.pick', box).append(b);
    }
  });
}
/* 由骨架算出所有判斷；改手、改階段、改動作時只重算這裡 */
function judge(r, mode, hand) {
  const G = r.G = r.G || C.prep(r.raw, r.asp), X = r.X = r.X || C.setup(G); r.auto = r.auto || C.guess(G, X, hand); let md = mode || r.auto; r.swap = false; r.shots = [];
  if (md === 'shoot') { r.shots = C.findShots(G, X, hand); if (!r.shots.length) { r.shots = C.findShots(G, X, hand === 'L' ? 'R' : 'L'); r.swap = r.shots.length > 0; } if (!r.shots.length) md = r.auto === 'shoot' ? 'free' : r.auto; }
  let a = null; r.hand = hand; r.shot = Math.min(r.shot, Math.max(0, r.shots.length - 1));
  if (md === 'shoot') { const s = r.s = Object.assign({}, r.shots[r.shot], r.fix); r.hand = s.hand; a = Q.shoot(G, X, s, { ball: r.ball }); }
  if (md === 'dribble') { a = Q.dribble(G, X); if (!a) md = 'free'; } if (md === 'defence') a = Q.defence(G, X); if (md === 'free') a = { list: [], info: {}, stages: [] };
  r.mode = md; r.a = a; r.q = Q.quality(r.raw, G, X, { asp: r.asp, px: r.h, light: r.light, fps: r.fps }); r.ok = !r.q.no.length;
  if (r.q.warn.some(k => ['dim', 'smallish', 'fps', 'lostfew', 'cutfew'].includes(k))) for (const q of a.list) if (q.lv === 'bad') q.lv = 'watch'; // 畫質普通就不下重話
  r.list = r.ok ? a.list.filter(q => q.lv === 'ok' || text(q).n) : []; const rank = q => T.F[q.id].w * (q.kind === 'e' ? 0.75 : 1) * (q.lv === 'bad' ? 1 + 0.3 * Math.min(2, q.sev) : 0.3 + 0.45 * Math.min(1, q.sev));
  r.hit = r.list.filter(q => q.lv !== 'ok').sort((x, y) => rank(y) - rank(x)); r.fine = r.list.filter(q => q.lv === 'ok'); r.score = r.ok && md !== 'free' ? Q.score(r.list, id => T.F[id].w) : null; if (r.score && r.q.warn.length) r.score.rough = true;
  // 回放只顯示身體會經過的範圍
  if (r.demo) r.crop = [0, 0, 1, 1]; else { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const put = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }; for (const f of G) for (const p of f.p) if (p[3] > 0.4) put(p[0], p[1]); if (r.ball && r.ball.pts) { const roof = y0 - 0.4 * X.H; r.ball.pts.forEach(p => { if (p[2] > roof && p[1] > x0 - 0.5 * X.H && p[1] < x1 + 0.5 * X.H) put(p[1], p[2]); }); }
    const k = 0.13 * X.H; x0 -= k; x1 += k; y0 -= k * 1.3; y1 += k; const need = (y1 - y0) * 0.72; if (x1 - x0 < need) { const c = (x0 + x1) / 2; x0 = c - need / 2; x1 = c + need / 2; } x0 = Math.max(0, x0); x1 = Math.min(r.asp, x1); y0 = Math.max(0, y0); y1 = Math.min(1, y1); r.crop = [x0, y0, x1 - x0, y1 - y0]; }
  const z = Math.min(3, Math.max(1, 860 / (r.crop[3] * r.h))); r.zh = r.h * z; r.cw = Math.round(r.crop[2] * r.zh); r.ch = Math.round(r.crop[3] * r.zh);
}
/* 出手後找球 */
async function track(r) {
  r.ball = null; if (r.demo || r.X.view !== 'side') return; const G = r.G, s = r.s, t0 = G[s.rel].t, im = [], h = Math.min(540, r.h), w = Math.round(r.asp * h / 2) * 2, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); let last = -1;
  try {
    for (let i = 0; i < G.length; i++) { if (G[i].t < t0 - 0.05 || G[i].t > t0 + 0.72 || G[i].t - last < 0.026) continue; last = G[i].t; x.drawImage(await picture(r, i), 0, 0, w, h); im.push({ t: G[i].t, w, h, d: x.getImageData(0, 0, w, h).data }); }
    const A = s.hand === 'L' ? 15 : 16, p = G[s.rel].p[A]; r.ball = BALL.find(im, r.X.H, [p[0], p[1] - 0.05 * r.X.H], t0);
  } catch (e) { console.error(e); } judge(r, r.mode, r.hand);
}

/* ───── 畫面 ───── */
function bones(x, p, w) {
  x.lineCap = x.lineJoin = 'round'; const see = (a, b) => Math.min(p[a][3], p[b][3]) >= 0.12;
  for (const pass of [0, 1]) for (const [a, b, c] of BONES) { if (!see(a, b)) continue; const thin = a === 15 || a === 16; x.strokeStyle = pass ? COL[c] : 'rgba(6,14,24,.75)'; x.globalAlpha = Math.min(p[a][3], p[b][3]) < 0.4 ? 0.6 : 1; x.lineWidth = (thin ? 0.7 : 1.25) * w + (pass ? 0 : w * 0.9); x.beginPath(); x.moveTo(p[a][0], p[a][1]); x.lineTo(p[b][0], p[b][1]); x.stroke(); }
  x.globalAlpha = 1; for (const j of [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) if (p[j][3] >= 0.12) { x.fillStyle = 'rgba(6,14,24,.8)'; x.beginPath(); x.arc(p[j][0], p[j][1], w * 1.25, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(p[j][0], p[j][1], w * 0.8, 0, 7); x.fill(); }
}
const bmp = new Map();
async function picture(r, i) { // 最近幾張留在記憶體
  const key = r.when + ':' + i; if (bmp.has(key)) return bmp.get(key); const im = new Image(), u = URL.createObjectURL(r.pics[i]); im.src = u; try { await im.decode(); } catch (e) { await new Promise(ok => { im.onload = im.onerror = ok; if (im.complete) ok(); }); } setTimeout(() => URL.revokeObjectURL(u), 3000);
  if (bmp.size > 40) bmp.delete(bmp.keys().next().value); bmp.set(key, im); return im;
}
/* 示範用的球場和假人 */
function court(x, h, r, i) {
  const R = (c, a, b, w, k) => { x.fillStyle = c; x.fillRect(a * h, b * h, w * h, k * h); }, poly = (c, l) => { x.fillStyle = c; x.beginPath(); l.forEach(([a, b], n) => n ? x.lineTo(a * h, b * h) : x.moveTo(a * h, b * h)); x.fill(); };
  R('#CFE4F2', 0, 0, 1, 0.72); x.fillStyle = '#B3D2E6'; for (const [a, w, k] of [[0.02, 0.13, 0.2], [0.17, 0.09, 0.28], [0.6, 0.12, 0.24], [0.9, 0.12, 0.17]]) x.fillRect(a * h, (0.7 - k) * h, w * h, k * h);
  x.fillStyle = '#5E9678'; for (const [a, b, q] of [[0.04, 0.62, 0.085], [0.15, 0.6, 0.1], [0.44, 0.63, 0.08], [0.55, 0.6, 0.1], [0.68, 0.63, 0.08], [0.98, 0.6, 0.1]]) { x.beginPath(); x.arc(a * h, b * h, q * h, 0, 7); x.fill(); } R('#5E9678', 0, 0.62, 1, 0.1);
  R('#8FB79B', 0, 0.7, 1, 0.3); poly('#2B6CB0', [[0.36, 0.76], [1, 0.76], [1, 1], [0.24, 1]]); x.strokeStyle = '#fff'; x.lineWidth = h * 0.006; x.beginPath(); x.moveTo(h, 0.76 * h); x.lineTo(0.36 * h, 0.76 * h); x.lineTo(0.24 * h, h); x.stroke();
  R('#33475C', 0.955, 0.3, 0.018, 0.5); x.fillStyle = '#fff'; x.fillRect(0.925 * h, 0.17 * h, 0.014 * h, 0.2 * h); R('#33475C', 0.937, 0.29, 0.02, 0.012);
  const g = r.G[i], p = g.p, t = g.t, cap = (a, b, w, c) => { x.strokeStyle = c; x.lineWidth = w * h; x.lineCap = 'round'; x.beginPath(); x.moveTo(p[a][0] * h, p[a][1] * h); x.lineTo(p[b][0] * h, p[b][1] * h); x.stroke(); };
  x.fillStyle = 'rgba(10,30,50,.22)'; x.beginPath(); x.ellipse((g.ank[0] + 0.02) * h, 0.905 * h, 0.075 * h, 0.012 * h, 0, 0, 7); x.fill();
  const SK = '#C98B62', SK2 = '#B37750', JR = '#F4F7FA', JR2 = '#D5DEE7', SH = '#E2602A', SH2 = '#C04C1C';
  cap(23, 25, 0.05, SH2); cap(25, 27, 0.032, SK2); cap(29, 31, 0.026, '#26384C'); cap(11, 13, 0.032, SK2); cap(13, 15, 0.025, SK2); cap(15, 19, 0.02, SK2);
  cap(24, 26, 0.056, SH); cap(26, 28, 0.034, SK); cap(30, 32, 0.028, '#fff'); x.strokeStyle = JR; x.lineWidth = 0.088 * h; x.beginPath(); x.moveTo(p[24][0] * h, (p[24][1] - 0.015) * h); x.lineTo(p[12][0] * h, (p[12][1] + 0.03) * h); x.stroke(); cap(12, 24, 0.02, JR2);
  const [hx, hy] = p[8]; x.fillStyle = SK; x.beginPath(); x.ellipse((hx + 0.012) * h, hy * h, 0.036 * h, 0.044 * h, 0.1, 0, 7); x.fill(); x.fillStyle = '#26211E'; x.beginPath(); x.ellipse((hx - 0.004) * h, (hy - 0.016) * h, 0.036 * h, 0.034 * h, -0.35, 0, 7); x.fill();
  const [bx, by] = D.ball(t), net = () => { x.strokeStyle = '#fff'; x.lineWidth = h * 0.003; x.beginPath(); for (let k = 0; k < 6; k++) { const a = 0.826 + k * 0.0145; x.moveTo(a * h, 0.335 * h); x.lineTo((0.836 + k * 0.0098) * h, 0.4 * h); } x.stroke(); x.strokeStyle = '#E2602A'; x.lineWidth = h * 0.009; x.beginPath(); x.moveTo(0.822 * h, 0.333 * h); x.lineTo(0.925 * h, 0.333 * h); x.stroke(); };
  const orb = () => { const q = D.r * h; x.fillStyle = '#D9672B'; x.beginPath(); x.arc(bx * h, by * h, q, 0, 7); x.fill(); x.save(); x.clip(); x.fillStyle = '#EE8A4B'; x.beginPath(); x.arc((bx - 0.012) * h, (by - 0.014) * h, q * 0.8, 0, 7); x.fill(); x.strokeStyle = '#5A2A12'; x.lineWidth = h * 0.003; x.beginPath(); x.moveTo((bx - 0.05) * h, (by + 0.01) * h); x.lineTo((bx + 0.05) * h, (by - 0.01) * h); x.moveTo((bx - 0.01) * h, (by - 0.05) * h); x.lineTo((bx + 0.01) * h, (by + 0.05) * h); x.stroke(); x.beginPath(); x.arc((bx - 0.055) * h, by * h, q, 0, 7); x.stroke(); x.beginPath(); x.arc((bx + 0.055) * h, by * h, q, 0, 7); x.stroke(); x.restore(); };
  if (t > D.rel) { x.setLineDash([h * 0.008, h * 0.012]); x.strokeStyle = '#E2602A'; x.lineWidth = h * 0.005; x.beginPath(); for (let k = D.rel; k <= Math.min(t, D.rel + 0.78); k += 0.02) { const b = D.ball(k); k === D.rel ? x.moveTo(b[0] * h, b[1] * h) : x.lineTo(b[0] * h, b[1] * h); } x.stroke(); x.setLineDash([]); }
  if (t < D.rel + 0.7) { net(); orb(); } else { orb(); net(); }
  cap(12, 14, 0.036, SK); cap(14, 16, 0.028, SK); cap(16, 20, 0.022, SK);
}
let turn = 0;
async function paint(cv, r, i, o) {
  const me = ++turn, im = r.demo ? null : await picture(r, i); if (!cv.isConnected || (cv.shown || 0) > me) return; cv.shown = me; // 解碼慢時照樣一格一格更新，只丟掉過期的
  if (cv.width !== r.cw || cv.height !== r.ch) { cv.width = r.cw; cv.height = r.ch; } const x = cv.getContext('2d'), h = r.zh, u = Math.max(2, r.ch / 270), g = r.G[i], [cx, cy] = r.crop;
  x.setTransform(1, 0, 0, 1, -cx * h, -cy * h); im ? x.drawImage(im, 0, 0, r.asp * h, h) : court(x, h, r, i);
  if (r.mode === 'shoot' && r.ball && r.ball.pts && i >= r.s.rel) { x.strokeStyle = COL.ball; x.lineWidth = u; for (const p of r.ball.pts) if (p[0] <= g.t + 0.01) { x.beginPath(); x.arc(p[1] * h, p[2] * h, 0.045 * r.X.H * h, 0, 7); x.stroke(); } }
  bones(x, g.p.map(a => [a[0] * h, a[1] * h, 0, a[3]]), u); if (o.mark) mark(x, h, u, r, i, o.mark);
}
function mark(x, h, u, r, i, m) {
  const g = r.G[i], B = r.X.H, d = r.X.view === 'side' ? r.X.dir : 1, dash = [u * 3, u * 3], L = (a, b, c, w, s) => { x.strokeStyle = c; x.lineWidth = w; x.setLineDash(s || []); x.beginPath(); x.moveTo(a[0] * h, a[1] * h); x.lineTo(b[0] * h, b[1] * h); x.stroke(); x.setLineDash([]); }, dot = p => { x.fillStyle = COL.bad; x.beginPath(); x.arc(p[0] * h, p[1] * h, u * 2.4, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = u * 0.7; x.stroke(); };
  for (const l of [m.limb, m.limb2]) if (l) { for (let k = 1; k < l.length; k++) L(g.p[l[k - 1]], g.p[l[k]], COL.bad, u * 2.4); dot(g.p[l[1]]); }
  if (m.arm) { L(g.p[m.arm[0]], g.p[m.arm[1]], COL.bad, u * 2.4); dot(g.p[m.arm[1]]); if (m.arm[0] !== 11 || m.arm[1] !== 12) L(g.p[m.arm[0]], [g.p[m.arm[0]][0] + 0.2 * B * d, g.p[m.arm[0]][1]], COL.ref, u, dash); }
  if (m.spine) { L(g.hip, [g.hip[0], g.sh[1] - 0.06 * B], COL.ref, u, dash); L(g.hip, g.sh, COL.bad, u * 2.4); dot(g.sh); }
  if (m.vx != null) { L([m.vx, g.hip[1]], [m.vx, g.ank[1] + 0.05 * B], COL.ref, u, dash); if (m.pt) { L([m.vx, g[m.pt][1]], g[m.pt], COL.bad, u * 1.8); dot(g[m.pt]); } }
  if (m.plumb) { const [a, b] = m.plumb.map(j => g.p[j]); L([a[0], a[1] - 0.04 * B], [a[0], Math.max(a[1], b[1]) + 0.12 * B], COL.ref, u, dash); }
  if (m.hy != null) { const p = m.at ? g.p[m.at] : g[m.pt]; L([p[0] - 0.16 * B, m.hy], [p[0] + 0.16 * B, m.hy], COL.ref, u, dash); L([p[0], m.hy], p, COL.bad, u * 1.8); dot(p); }
  if (m.feet) { L(g.p[27], g.p[28], COL.bad, u * 2.2); dot(g.p[27]); dot(g.p[28]); } if (m.knees) { L(g.p[25], g.p[26], COL.bad, u * 2.2); L(g.p[27], g.p[28], COL.ref, u, dash); dot(g.p[25]); dot(g.p[26]); }
  if (m.legs) { L(g.hip, [g.hip[0], g.ank[1]], COL.bad, u * 2.2); dot(g.hip); } if (m.hands) { dot(g.p[15]); dot(g.p[16]); L([g.hip[0] - 0.2 * B, g.hip[1]], [g.hip[0] + 0.2 * B, g.hip[1]], COL.ref, u, dash); } if (m.head) { L(g.ear, g.p[0], COL.bad, u * 2); dot(g.p[0]); }
}

/* ───── 結果 ───── */
const NOWHY = k => ({ lost: _('有好幾格看不到人。請讓全身一直留在畫面裡。', 'The person is missing from many frames. Keep the whole body in view.'), cut: _('頭或腳被切到畫面外。', 'The head or feet are cut off.'), small: _('人在畫面裡太小。請靠近一點，或直拿手機。', 'The person is too small. Move closer or hold the phone upright.'), dark: _('畫面太暗，骨架位置不可靠。', 'The video is too dark for a reliable skeleton.') })[k];
const WARN = k => ({ lostfew: _('有幾格看不到人，那一小段會跳過去。', 'The person is missing from a few frames, so those are skipped.'), cutfew: _('有幾格頭或腳被切到，數字會粗略一點。', 'The head or feet are cut off in a few frames, so the numbers are rougher.'), smallish: _('人在畫面裡偏小，數字會粗略一點。', 'The person is fairly small, so the numbers are rougher.'), dim: _('畫面偏暗，有些位置可能不準。', 'The video is dim, so some positions may be off.'), fps: _('這支影片每秒的格數比較少，時間會比較粗略。', 'This video has few frames per second, so the times are rougher.'), oblique: _('拍攝角度斜斜的，角度改用立體骨架推估。從正側面拍會更準。', 'This was filmed at an angle, so joint angles are estimated from a 3D skeleton. Filming straight from the side is more accurate.') })[k];
const VIEW = v => ({ side: _('側面', 'side view'), front: _('正面', 'front view'), oblique: _('斜角', 'angled view') })[v] || '';
function advice(r, q, first) { const f = text(q); return `<section class="card"><p class="mut sm" style="margin:0">${first ? (q.lv === 'bad' ? _('最該改的一件事', 'Fix this first') : _('可以留意的一件事', 'One thing to watch')) : _('接著改這個', 'Then fix this')}</p><h2>${f.n}</h2><p>${tag(q)}　<span class="n" style="font-size:20px">${say(q)}</span></p><canvas class="shot" data-m="${q.id}" role="img" aria-label="${f.n}"></canvas><p>${f.why}${q.kind === 'e' ? _('這一項影片看不太準，只當參考。', ' Video cannot show this very accurately, so take it as a hint.') : ''}</p><p><b>${_('怎麼改：', 'How to fix it: ')}</b>${f.cue}</p>${drill(f.d)}</section>`; }
function meter(q) { const { ok, dom } = Q.LIM[q.id], k = v => C.clamp((v - dom[0]) / (dom[1] - dom[0]) * 100, 0, 100), a = k(ok[0]), b = k(ok[1]), t = okRange(q.id); return `<div class="m ${q.lv === 'bad' ? 'b' : q.lv === 'watch' ? 'w' : ''}"><header><b>${T.F[q.id].n}</b><span class="n">${say(q)}</span></header><div class="bar" aria-hidden="true"><i style="left:${a}%;width:${b - a}%"></i><u style="left:${C.clamp(k(q.v), 1, 99)}%"></u></div><div class="sm mut">${tag(q)}　${t ? _('合理範圍：', 'Range: ') + t : ''}</div></div>`; }
function facts(r) {
  const i = r.a.info, X = r.X, o = [], add = (v, n) => o.push([v, n]);
  const s1 = _(' 秒', ' s'), x1 = _(' 倍', '×'), n1 = _(' 次', '');
  if (r.mode === 'shoot') { if (!i.slow) { add(sec(i.span) + s1, _('下蹲到出手', 'Dip to release')); add(sec(i.setTime) + s1, _('定點到出手', 'Set point to release')); if (i.flight) { add(sec(i.flight) + s1, _('腳離地的時間', 'Time off the ground')); add(_(`約 ${r0(i.jump)} 公分`, `About ${r0(i.jump)} cm`), _('跳的高度（由離地時間推估）', 'Jump height (estimated from time off the ground)')); } } add(i.relH.toFixed(2) + x1, _('出手時手腕高度，和身高比（推估）', 'Wrist height at release, compared with body height (estimate)')); if (r.ball) add(r0(r.ball.deg) + '°', _('球的起飛角度（推估）', 'Launch angle of the ball (estimate)')); }
  if (r.mode === 'dribble') { add(i.n + _(' 下', ''), _(`運球次數（推估），${sec(i.dur)} 秒內`, `Dribbles in ${sec(i.dur)} s (estimate)`)); if (i.rate) add(i.rate.toFixed(1) + _(' 下', ''), _('每秒', 'Dribbles per second')); add(`${i.cnt.L} / ${i.cnt.R}`, _('左手／右手', 'Left hand / right hand')); add(i.cross + n1, _('左右換手（推估）', 'Hand changes (estimate)')); }
  if (r.mode === 'defence') { add(i.dist.toFixed(1) + x1, _('左右移動的總距離，和身高比', 'Total sideways distance, compared with body height')); add(i.top.toFixed(1) + x1, _('最快每秒移動，和身高比', 'Top speed per second, compared with body height')); add(i.turns + n1, _('換方向', 'Changes of direction')); }
  return o.length ? `<section class="card"><h2>${_('這次的數據', 'Numbers from this video')}</h2><div class="facts">${o.map(([v, n]) => `<div><strong class="n">${v}</strong>${n}</div>`).join('')}</div>${i.slow ? `<p class="sm mut" style="margin:12px 0 0">${_('這看起來是慢動作影片，所以不列秒數。', 'This looks like slow motion, so times are left out.')}</p>` : ''}</section>` : '';
}
function result(keep) {
  const r = res, md = T.MODES[r.mode], many = r.shots.length > 1 ? `<div><b>${_(`這段有 ${r.shots.length} 次出手`, `${r.shots.length} shots in this part`)}</b>${segs('shot', r.shots.map((q, i) => [String(i), _(`第 ${i + 1} 次`, `Shot ${i + 1}`)]), String(r.shot))}</div>` : '';
  show(top(md + _('，', ', ') + (r.X.back ? _('背面', 'back view') : VIEW(r.X.view)), r.part ? _(`影片比較長，這裡只看 ${r.part[0].toFixed(1)} 到 ${r.part[1].toFixed(1)} 秒。`, `This is a longer video, so only ${r.part[0].toFixed(1)} to ${r.part[1].toFixed(1)} s is shown here.`) : '', `<div class="sets"><div><b>${_('動作不對就改這裡', 'Wrong movement? Change it here')}</b>${segs('as', [...['shoot', 'dribble', 'defence'].map(k => [k, T.MODES[k]]), ['free', _('只看角度', 'Angles only')]], r.mode)}</div>${r.mode === 'shoot' ? `<div><b>${_('投籃手', 'Shooting hand')}</b>${segs('rh', [['R', _('右手', 'Right')], ['L', _('左手', 'Left')]], r.hand)}</div>` : ''}${many}</div><label class="btn go file" style="max-width:270px;min-height:50px">${_('換一支影片', 'Choose another video')}<input id="file" type="file" accept="video/*" aria-label="${_('換一支影片', 'Choose another video')}"></label>`) + '<main class="in"><div id="view" style="padding-top:18px"></div></main>');
  $('#file').onchange = e => { const f = e.target.files[0]; if (f) start(f); }; view(r, keep);
}
/* 分數和扣分原因 */
function points(r) {
  if (!r.ok || r.mode === 'free') return ''; const s = r.score, name = c => T.F[c.id][c.side].n;
  if (!s) return `<section class="card" id="score"><h2>${_('動作分數', 'Form score')}</h2><p style="margin:0">${_('這支影片量到的項目太少，所以不給分數。從正側面或正面拍，可以量到比較多。', 'Too few checks could be measured in this video to give a score. Filming straight from the side or the front shows more.')}</p></section>`;
  const cut = s.cuts.filter(c => c.cut > 0), n = s.m + s.e;
  return `<section class="card" id="score"><h2>${r.demo ? _('動作分數（示範）', 'Form score (demo)') : _('動作分數', 'Form score')}</h2><p class="pts"><strong class="n" id="pts">${s.n}</strong><span class="mut">/ 100</span>${s.rough ? `<span class="tag w">${_('粗略', 'Rough')}</span>` : ''}</p><div class="bar" aria-hidden="true"><i style="left:0;width:${s.n}%"></i></div>
  ${cut.length ? `<h3 style="margin-top:14px">${_('扣分的地方', 'What lowered it')}</h3><ul class="list" id="cuts">${cut.map(c => `<li><span>${name(c)}</span><b class="n" style="font-size:19px">−${c.cut}</b></li>`).join('')}</ul>` : `<p style="margin:12px 0 0">${s.cuts.length ? _('有項目稍微超出合理範圍，但不到 1 分。', 'Some checks are slightly out of range, by less than 1 point.') : _('量到的項目都在合理範圍。', 'Every check that could be measured is in range.')}</p>`}
  <p class="sm mut" style="margin:12px 0 0">${_(`用量到的 ${n} 項計算${s.e ? `，其中 ${s.e} 項是推估，只算一半` : ''}。全部在合理範圍就是 100 分，看不到的項目不扣分。`, `Based on the ${n} checks measured${s.e ? `, including ${s.e} estimated ${s.e === 1 ? 'one that counts' : 'ones that count'} half` : ''}. 100 means every one is in range. Checks this view cannot show are left out.`)}${s.rough ? _('這支影片推估的項目比較多，或畫面不夠清楚，分數只當參考。', ' This video relies on more estimates or is less clear, so treat the score as a rough guide.') : ''}</p>
  <p class="sm mut" style="margin:6px 0 0">${_('分數看的是動作，不代表會不會進球。要比進步，請用同一種動作、同一個角度的影片。', 'The score is about form, not whether shots go in. To track progress, compare videos of the same movement from the same angle.')}</p></section>`;
}
/* 示範和真的結果共用同一個畫面 */
function view(r, keep) {
  const X = r.X, notes = [], bad = r.hit, main = bad.slice(0, bad[1] && bad[0].lv === 'bad' && bad[1].lv === 'bad' ? 2 : 1), rest = bad.slice(main.length);
  if (r.lost) notes.push(`<div class="note">${_(`沒有找到完整的${T.MODES[r.lost]}動作，所以先用「${T.MODES[r.mode]}」來看。`, `No complete ${T.MODES[r.lost].toLowerCase()} movement was found, so this is shown as "${T.MODES[r.mode]}".`)}</div>`);
  if (r.swap) notes.push(`<div class="note">${_(`你選的投籃手沒有找到出手動作，所以改看${r.hand === 'L' ? '左' : '右'}手。`, `No release was found for the hand you selected, so this shows the ${r.hand === 'L' ? 'left' : 'right'} hand.`)}</div>`);
  if (r.mode === 'shoot' && r.a.far) notes.push(`<div class="note">${_(`投籃手在離鏡頭遠的那一側，手肘只能推估。下次從${r.hand === 'L' ? '左' : '右'}手邊拍會更準。`, `The shooting hand is on the far side, so the elbow is only an estimate. Filming from the ${r.hand === 'L' ? 'left' : 'right'} side is more accurate.`)}</div>`);
  if (r.ok && r.q.warn.length) notes.push(`<div class="note"><ul>${r.q.warn.map(w => `<li>${WARN(w)}</li>`).join('')}</ul></div>`);
  if (!r.ok) notes.push(`<div class="note bad" role="alert"><h3>${_('這支影片不適合給建議', 'This video is not clear enough for advice')}</h3><ul>${r.q.no.map(w => `<li>${NOWHY(w)}</li>`).join('')}</ul><p style="margin:8px 0 0">${_('回放和角度還是可以看，但不列問題，也不給分數，以免誤導你。', 'You can still see the playback and angles. Problems and the score are left out so they do not mislead you.')}</p></div>`);
  if (r.mode === 'free') notes.push(`<div class="note">${_('這個模式只畫骨架和角度，不判斷好壞。', 'This mode shows the skeleton and angles only, with no advice.')}</div>`);
  const row = q => `<details><summary>${text(q).n} ${tag(q)}</summary><div><canvas class="shot" data-m="${q.id}" role="img" aria-label="${text(q).n}"></canvas><p><span class="n" style="font-size:20px">${say(q)}</span></p><p>${text(q).why}</p><p><b>${_('怎麼改：', 'How to fix it: ')}</b>${text(q).cue}</p>${drill(text(q).d)}</div></details>`;
  $('#view').innerHTML = `${notes.join('')}<div class="two" style="padding-top:${r.demo ? 18 : 0}px"><div class="stick">
  <div class="stage"><canvas id="cv" width="${r.cw}" height="${r.ch}" role="img" aria-label="${_('回放和骨架', 'Playback with skeleton')}"></canvas><div class="ctl">${r.demo ? `<p class="sm" style="margin:0 0 8px;color:#B9C8D9">${_('示範動畫，不是真人影片。選了影片後，這裡會換成你的。', 'This is a demo animation, not a real person. Your video will appear here once you choose one.')}</p>` : ''}<div class="chips" id="stg" role="group" aria-label="${_('動作階段', 'Phases')}">${r.a.stages.map(q => `<button type="button" data-k="${q[0]}" data-i="${q[2]}" aria-pressed="false">${stage(q)}</button>`).join('')}</div>
  <div class="row"><button type="button" id="play">${_('播放', 'Play')}</button><button type="button" id="prev" aria-label="${_('上一格', 'Previous frame')}">‹</button><input type="range" id="sl" min="0" max="${r.G.length - 1}" value="0" aria-label="${_('影片位置', 'Video position')}"><button type="button" id="next" aria-label="${_('下一格', 'Next frame')}">›</button><span class="n time" id="tm"></span></div>
  ${segs('speed', SPEED.map(v => [String(v), v + '×']), String(S.speed))}<div class="live" id="lv"></div><button type="button" class="more" id="more" aria-expanded="${S.more}">${S.more ? _('收起其他角度', 'Show less') : _('顯示更多角度', 'Show more')}</button><button type="button" class="fix" id="fix" hidden></button>${Object.keys(r.fix).length ? `<button type="button" class="fix" id="undo">${_('還原成自動判斷的階段', 'Go back to the automatic phases')}</button>` : ''}</div></div></div>
  <div>${points(r)}<section class="card"><h2>${_('角度變化', 'Angles over time')}</h2><div class="jt" role="group" aria-label="${_('看哪個關節', 'Joint')}">${['el', 'kn', 'hp', 'sh'].map(k => `<button type="button" data-j="${k}" aria-pressed="${k === S.joint}">${cap(JOINT(k))}</button>`).join('')}</div><svg id="chart" role="img" aria-label="${_('左右關節角度隨時間的變化', 'Left and right joint angles over time')}"></svg><p class="sm mut" style="margin:4px 0 0">${_('在圖上左右拖，畫面會跟著走。180° 是完全打直。', 'Drag across the chart to move the video. 180° is completely straight.')}</p></section>
  ${r.ok && r.mode !== 'free' ? (main.length ? main.map((q, i) => advice(r, q, !i)).join('') : `<section class="card"><h2>${_('沒有找到明顯的問題', 'No clear problems found')}</h2><p style="margin:0">${_(`這個角度能看的 ${r.list.length} 項都在合理範圍。可以從${X.view === 'side' ? '正面' : '側面'}再拍一支，看另一半的動作。`, `All ${r.list.length} checks available from this view are in range. Film another one from the ${X.view === 'side' ? 'front' : 'side'} to check the rest.`)}</p></section>`) : ''}
  ${rest.length ? `<section class="card"><h2>${_(`其他 ${rest.length} 項發現`, rest.length === 1 ? '1 more finding' : `${rest.length} more findings`)}</h2>${rest.map(row).join('')}</section>` : ''}
  ${r.ok ? facts(r) : ''}${r.list.length ? `<section class="card"><h2>${_('每一項的數字', 'Every check')}</h2><p class="sm mut">${_(`色塊是合理範圍，直線是${r.demo ? '示範動畫' : '你'}的數字。`, `The colored band is the range. The line is ${r.demo ? 'the demo animation' : 'you'}.`)}</p>${r.list.map(meter).join('')}</section>` : ''}
  ${r.demo ? '' : `<section class="card"><h2>${_('影片看不出來的', 'What video cannot show')}</h2><ul>${T.NO.map(([a, b]) => `<li><b>${a}</b>${_('：', ': ')}${b}</li>`).join('')}</ul></section>`}</div></div>`;
  wire(r, keep);
}
function halt() { cancelAnimationFrame(raf); raf = 0; const b = $('#play'); if (b) b.textContent = _('播放', 'Play'); }
function wire(r, keep) {
  cur = 0; const G = r.G, cv = $('#cv'), sl = $('#sl'); let at = keep ? keep.at : null; const side = r.X.view === 'side';
  const liveBox = i => { const f = G[i], one = (k, n, s, cls) => { const el = { el: s === 'L' ? 13 : 14, kn: s === 'L' ? 25 : 26, hp: s === 'L' ? 23 : 24, sh: s === 'L' ? 13 : 14 }[k], dim = f.p[el][3] < 0.5; return `<div class="${cls} ${dim ? 'dim' : ''}"><i style="background:${COL[s]}"></i>${side1(s)}${_('', ' ')}${n}${dim ? _('（被擋住）', ' (hidden)') : ''}<strong class="n">${Number.isFinite(f.a[k + s]) ? r0(f.a[k + s]) + '°' : '–'}</strong></div>`; };
    $('#lv').innerHTML = one('el', JOINT('el'), 'L', '') + one('el', JOINT('el'), 'R', '') + (S.more ? ['kn', 'hp', 'sh'].map(k => one(k, JOINT(k), 'L', 'b') + one(k, JOINT(k), 'R', 'b')).join('') + `<div class="b">${_('上半身傾斜', 'Body lean')}<strong class="n">${side ? (en ? EU : ZU).lean(f.lean) : r0(Math.abs(f.lean)) + '°'}</strong></div>` : ''); };
  const go = i => { cur = i = C.clamp(i, 0, G.length - 1); sl.value = i; $('#tm').textContent = G[i].t.toFixed(2) + _(' 秒', ' s'); $$('#stg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i)); liveBox(i); head(i); const f = $('#fix'), st = at && r.a.stages.find(q => q[0] === at); f.hidden = !(r.mode === 'shoot' && !r.demo && st && st[2] !== i && !raf); if (!f.hidden) f.textContent = _(`把「${stage(st)}」改到這一格`, `Move "${stage(st)}" to this frame`); if (raf && !r.demo) for (let k = 1; k < 4 && i + k < G.length; k++) picture(r, i + k); return paint(cv, r, i, {}); };
  $('#stg').onclick = e => { const b = e.target.closest('button'); if (b) { halt(); at = b.dataset.k; go(+b.dataset.i); } }; sl.oninput = () => { halt(); go(+sl.value); };
  $('#prev').onclick = () => { halt(); go(cur - 1); }; $('#next').onclick = () => { halt(); go(cur + 1); };
  $('#more').onclick = e => { S.more = !S.more; save(); e.target.textContent = S.more ? _('收起其他角度', 'Show less') : _('顯示更多角度', 'Show more'); e.target.setAttribute('aria-expanded', S.more); liveBox(cur); };
  $('#fix').onclick = () => { const k = at === 'hold' ? 'hold' : at; r.fix[k] = cur; judge(r, r.mode, r.hand); const c = { at: k, i: cur }; keepScroll(() => result(c)); remember(); };
  if ($('#undo')) $('#undo').onclick = () => { r.fix = {}; judge(r, r.mode, r.hand); keepScroll(() => result()); remember(); };
  $('#play').onclick = () => { if (raf) return halt(); if (cur >= G.length - 1) go(0); $('#play').textContent = _('暫停', 'Pause'); let t0 = performance.now(), v0 = G[cur].t, sp = S.speed; const tick = now => { if (!cv.isConnected) return halt(); if (sp !== S.speed) { sp = S.speed; t0 = now; v0 = G[cur].t; } const t = v0 + (now - t0) / 1000 * sp; let i = cur; while (i < G.length - 1 && G[i + 1].t <= t) i++; if (i !== cur) go(i); if (i >= G.length - 1) return halt(); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); };
  const mk = c => { if (c.dataset.done) return; c.dataset.done = 1; const q = r.hit.find(z => z.id === c.dataset.m); if (q) paint(c, r, q.f, { mark: q.mark }); }; $$('canvas[data-m]').forEach(c => { const d = c.closest('details'); d ? d.addEventListener('toggle', () => d.open && mk(c)) : mk(c); });
  // 角度圖
  const sv = $('#chart'); let W = 0, H = 230, t0 = G[0].t, t1 = G[G.length - 1].t, lo = 0, hi = 180, px = 42, pr = 34; const xx = t => px + (t - t0) / (t1 - t0) * (W - px - pr), yy = v => 26 + (hi - v) / (hi - lo) * (H - 50);
  function draw() {
    W = Math.max(240, sv.clientWidth || 320); const k = S.joint, vals = G.flatMap(f => [f.a[k + 'L'], f.a[k + 'R']]).filter(Number.isFinite); lo = Math.max(0, Math.floor((Math.min(...vals) - 5) / 30) * 30); hi = Math.min(180, Math.ceil((Math.max(...vals) + 5) / 30) * 30); if (hi - lo < 60) lo = Math.max(0, hi - 60);
    const path = s => { let d = '', on = false; for (const f of G) { const v = f.a[k + s]; if (!Number.isFinite(v)) { on = false; continue; } d += (on ? 'L' : 'M') + xx(f.t).toFixed(1) + ' ' + yy(v).toFixed(1); on = true; } return d; }, dim = s => side && s === r.X.far, ends = ['L', 'R'].map(s => [s, yy(G[G.length - 1].a[k + s])]); if (Math.abs(ends[0][1] - ends[1][1]) < 16) { const up = ends[0][1] <= ends[1][1] ? 0 : 1, m = (ends[0][1] + ends[1][1]) / 2; ends[up][1] = m - 8; ends[1 - up][1] = m + 8; }
    let g = ''; for (let v = Math.ceil(lo / 30) * 30; v <= hi; v += (hi - lo > 100 ? 60 : 30)) g += `<path d="M${px} ${yy(v)}H${W - pr}" stroke="var(--line)"/><text x="${px - 6}" y="${yy(v) + 4}" text-anchor="end">${v}°</text>`;
    let last = -99; const st = r.mode === 'defence' ? '' : r.a.stages.map(q => { const n = en ? stage(q).replace('Dribble ', '#') : q[1], i = q[2], X0 = xx(G[i].t), put = X0 - last > n.length * (en ? 6.5 : 13) + 5; if (put) last = X0; return `<path d="M${X0} 20V${H - 24}" stroke="var(--mut)" stroke-dasharray="2 4" opacity=".7"/>${put ? `<text x="${X0}" y="14" text-anchor="middle">${n}</text>` : ''}`; }).join('');
    sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.innerHTML = g + st + ['L', 'R'].map(s => `<path d="${path(s)}" fill="none" stroke="var(--${s === 'L' ? 'lc' : 'rc'})" stroke-width="2.5" stroke-linejoin="round" ${dim(s) ? 'opacity=".55" stroke-dasharray="6 4"' : ''}/>`).join('') + ends.map(([s, y]) => `<text x="${W - pr + 6}" y="${y + 4}" style="fill:var(--${s === 'L' ? 'lc' : 'rc'});font-weight:700">${s === 'L' ? _('左', 'L') : _('右', 'R')}</text>`).join('') + `<text x="${px}" y="${H - 6}">${t0.toFixed(1)}${_(' 秒', ' s')}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end">${t1.toFixed(1)}${_(' 秒', ' s')}</text><g id="ph"></g>`; head(cur || 0);
  }
  function head(i) { const g = $('#ph'); if (!g) return; const f = G[i], k = S.joint; g.innerHTML = `<path d="M${xx(f.t)} 20V${H - 24}" stroke="var(--ball)" stroke-width="2"/>` + ['L', 'R'].filter(s => Number.isFinite(f.a[k + s])).map(s => `<circle cx="${xx(f.t)}" cy="${yy(f.a[k + s])}" r="5" fill="var(--${s === 'L' ? 'lc' : 'rc'})" stroke="var(--card)" stroke-width="2"/>`).join(''); }
  const drag = e => { const b = sv.getBoundingClientRect(), t = t0 + ((e.clientX - b.left) * W / b.width - px) / (W - px - pr) * (t1 - t0); halt(); go(C.at(G, t)); }; let down = false; sv.onpointerdown = e => { down = true; try { sv.setPointerCapture(e.pointerId); } catch (x) { /* 略 */ } drag(e); }; sv.onpointermove = e => { if (down) drag(e); }; sv.onpointerup = sv.onpointercancel = () => { down = false; };
  $$('[data-j]').forEach(b => b.onclick = () => { S.joint = b.dataset.j; save(); $$('[data-j]').forEach(z => z.setAttribute('aria-pressed', z === b)); draw(); });
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!sv.isConnected) return ro.disconnect(); if (Math.abs((sv.clientWidth || 0) - W) > 1) draw(); }); ro.observe(sv); }
  draw(); if (keep) return void go(keep.i); const first = r.mode === 'shoot' ? (at = r.demo ? 'rel' : 'set', r.s[at]) : r.a.stages[0] ? r.a.stages[0][2] : 0; go(first);
}
const keepScroll = f => { const y = scrollY; f(); scrollTo(0, y); };

/* ───── 怎麼拍 ───── */
function film() {
  const man = (d, x) => `<svg viewBox="0 0 240 150" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${x}">${d}<path d="M14 134h212" opacity=".3"/></svg>`;
  const F = [[_('投籃：從投籃手那一側拍', 'Shooting: from your shooting side'), _('鏡頭對著你的側面，和球飛的方向垂直。看下蹲、定點、手肘和身體傾斜。', 'Point the camera at your side, at a right angle to the flight of the ball. This checks the dip, set point, elbow and body lean.'), '<circle cx="80" cy="34" r="8"/><path d="M78 44L76 78l8 24-8 28M78 50l22-6 2-22"/><circle cx="106" cy="14" r="8" stroke="#E2602A"/><path d="M122 10q50-6 84 40" stroke-dasharray="3 9" stroke="#E2602A"/><path d="M206 40v94M206 52h-20"/>'], [_('投籃：從正面拍', 'Shooting: from the front'), _('鏡頭放在籃框下，對著自己拍。看手肘有沒有外開、膝蓋和左右晃動。', 'Put the camera under the basket, facing you. This checks elbow flare, knees and sideways drift.'), '<circle cx="120" cy="34" r="8"/><path d="M120 44v38M120 82l-12 48M120 82l12 48M120 52l16-6-2-22M120 52l-16 2 8-20"/><circle cx="126" cy="14" r="8" stroke="#E2602A"/>'], [_('運球：從正面拍', 'Dribbling: from the front'), _('離 3 公尺，拍到腳和頭。每次至少運 8 下。看高度、節奏和有沒有低頭。', 'From 3 meters away, with your feet and head in view. Dribble at least 8 times. This checks height, rhythm and whether you look down.'), '<circle cx="120" cy="40" r="8"/><path d="M120 50l-4 32M116 82l-22 20 2 28M116 82l26 18-2 30M120 56l-22 18-10 18M120 56l20 14-8 12"/><circle cx="82" cy="112" r="8" stroke="#E2602A"/><path d="M82 124v6" stroke="#E2602A"/>'], [_('防守：從正面拍', 'Defense: from the front'), _('離 5 公尺以上，滑步的左右範圍都要在畫面裡，手機不要跟著轉。', 'From at least 5 meters away, with the full width of your slides in view. Do not turn the phone to follow.'), '<circle cx="120" cy="42" r="8"/><path d="M120 52v30M120 82l-28 16-4 32M120 82l28 16 4 32M120 58l-34-10M120 58l34 4"/><path d="M60 70H30m8-8l-8 8 8 8M180 70h30m-8-8l8 8-8 8" stroke="#E2602A"/>']];
  show(top(_('怎麼拍才準', 'How to film'), _('一支影片只拍一個人、一種動作。', 'One person and one kind of movement per video.')) + `<main class="in" style="padding-top:18px"><div class="how">${F.map(([t, p, d]) => `<figure>${man(d, t)}<figcaption style="margin-top:8px"><h3>${t}</h3><p>${p}</p></figcaption></figure>`).join('')}</div>
  <section class="card" style="margin-top:14px"><h2>${_('共同的重點', 'For every video')}</h2><ul>${[_('手機直拿、放在腳架或地上靠穩，不要手持。', 'Hold the phone upright on a tripod or propped against something, not in your hand.'), _('從頭到腳都在畫面裡。投籃時頭上多留一點空間，球飛出去才看得到。', 'Keep your whole body in view. For shots, leave extra room above your head so the ball stays in the picture.'), _('用 60 格錄影最好，30 格也可以，但出手和落地的時間會差 0.03 秒左右。', 'Record at 60 frames per second if you can. 30 works too, but release and landing times can be off by about 0.03 s.'), _('8 秒以內最好，會整段細看。超過 8 秒會先找動作，再細看其中一段。最長 90 秒。', 'Up to 8 seconds is best, because all of it is checked closely. In longer videos, the page finds the movement first and then checks one part. The limit is 90 seconds.'), _('光線夠、衣服和背景顏色分得開。旁邊有別人時，可能會抓到別人。', 'Use good light, and clothes that stand out from the background. If someone else is close by, the page may follow them instead.')].map(x => `<li>${x}</li>`).join('')}</ul></section></main>`);
}
/* ───── 能看什麼 ───── */
function can() {
  const G = [[_('投籃，側面', 'Shooting, side view'), ['knee', 'setEl', 'setH', 'leanRel', 'arm', 'relEl', 'late', 'hold', 'drift', 'landKnee'], ['seq', 'ball']], [_('投籃，正面或背面', 'Shooting, front or back view'), ['elbowOut', 'sStance', 'tiltSh', 'sideLean', 'driftLat', 'setH', 'late'], ['hold', 'knee', 'setEl', 'relEl', 'landKnee', 'valgus']], [T.MODES.dribble, ['dHigh', 'dRhythm', 'dRate', 'bob', 'dStance', 'dKnee', 'dTrunk'], ['low', 'head', 'off']], [T.MODES.defence, ['fStance', 'feet', 'hands', 'rise', 'fBob', 'fKnee', 'fTrunk'], ['low', 'valgus']]];
  show(top(_('能看什麼', 'What this checks'), _('「量測」是直接從關節位置算出來的，「推估」最多只列留意。', '"Measured" comes straight from joint positions. "Estimate" is less certain and never goes above "Watch".')) + `<main class="in"><div class="two"><div>${G.map(([n, m, e]) => `<section class="card"><h2>${n}</h2><ul class="list">${[...m.map(i => [i, 0]), ...e.map(i => [i, 1])].map(([i, k]) => `<li><span>${T.F[i].n}</span><span class="tag">${k ? _('推估', 'Estimate') : _('量測', 'Measured')}</span></li>`).join('')}</ul></section>`).join('')}</div><div>
  <section class="card"><h2>${_('影片看不出來', 'What video cannot show')}</h2><ul>${T.NO.map(([a, b]) => `<li><b>${a}</b>${_('：', ': ')}${b}</li>`).join('')}</ul></section>
  <section class="card"><h2>${_('分數怎麼算', 'How the score works')}</h2><ul><li>${_('每一項在合理範圍就拿滿分，全部在範圍內是 100 分。', 'A check in range gets full marks. If all of them are, the score is 100.')}</li><li>${_('超出範圍就開始扣，離得越遠扣越多，到「要改」的程度，那一項就扣完。', 'Going out of range costs points, and more the further out you are. At "Fix" level, that check gets nothing.')}</li><li>${_('比較重要的項目，像膝蓋、手肘和出手時機，占的分數比較多。推估的項目只算一半。', 'More important checks, such as the knees, elbow and release timing, count for more. Estimates count half.')}</li><li>${_('這個角度看不到的項目不算，也不扣分。量到的項目太少，就不給分數。', 'Checks this view cannot show are left out and cost nothing. With too few checks, there is no score.')}</li></ul><p style="margin:10px 0 0">${_('各項占多少分是這個工具自己訂的，不是研究或教練的評分標準。', 'How much each check counts was decided for this tool. It is not a standard from research or coaches.')}</p></section>
  <section class="card"><h2>${_('合理範圍怎麼來的', 'Where the ranges come from')}</h2><p>${_('投籃的範圍參考下面的研究，再用真實投籃影片對過。運球只有手的高度有研究可以對，其他運球和防守的範圍是照一般教練的說法訂的初版。', 'The shooting ranges draw on the studies below and were checked against real shooting videos. For dribbling, only hand height has a study behind it. The other dribbling and defense ranges are a first version based on common coaching advice.')}</p><ul>${T.SRC.map(([a, b, u]) => `<li><a href="${u}">${a}</a>${_('：', ': ')}${b}</li>`).join('')}</ul><p style="margin:10px 0 0">${_('不同身材和年紀會有差別。範圍只是參考，不是唯一正確的姿勢。', 'Body type and age make a difference. The ranges are a guide, not the only right way to move.')}</p></section>
  <section class="card"><h2>${_('隱私', 'Privacy')}</h2><p>${_('影片在這台裝置的瀏覽器裡分析，不會上傳，也不會傳給任何 AI 服務。', 'Videos are analyzed in the browser on this device. They are not uploaded or sent to any AI service.')}</p><p class="sm" data-disk></p><p class="sm mut" style="margin:0">${_('骨架偵測使用 Google MediaPipe（Apache 2.0），這裡已關掉它的使用統計回報。', 'Skeleton detection uses Google MediaPipe (Apache 2.0), with its usage reporting turned off here.')}</p></section></div></div></main>`); diskLine();
}
/* ───── 紀錄 ───── */
const KEY = { shoot: ['knee', 'setEl', 'relEl', 'arm'], dribble: ['dHigh', 'dRate', 'dRhythm'], defence: ['low', 'fKnee', 'fStance'] };
function remember() { const r = res; if (!r || !r.ok || r.mode === 'free') return; const l = store.get('hoop-log', []); store.set('hoop-log', [{ t: r.when, m: r.mode, v: r.X.view, p: r.score ? r.score.n : null, k: KEY[r.mode].map(i => r.list.find(q => q.id === i)).filter(Boolean).map(q => [q.id, +q.v.toFixed(3)]), h: r.hit.slice(0, 2).map(q => [q.id, q.side]) }, ...l.filter(q => q.t !== r.when)].slice(0, 200)); }
function log() {
  const all = store.get('hoop-log', []).filter(q => T.MODES[q.m]);
  show(top(_('練習紀錄', 'Practice history'), _('只存在這台裝置的瀏覽器，不存影片。', 'Kept only in the browser on this device. Videos are not saved.')) + `<main class="in" style="padding-top:18px">${all.length ? `<section class="card"><ul class="list">${all.map(q => { const d = new Date(q.t); return `<li><span><b>${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</b>　${T.MODES[q.m]}${_('，', ', ')}${VIEW(q.v)}<br><span class="sm mut">${(q.h || []).filter(([i, s]) => T.F[i] && T.F[i][s] && T.F[i][s].n).map(([i, s]) => T.F[i][s].n).join(_('、', '; ')) || _('沒有明顯問題', 'No clear problems')}</span><br><span class="sm">${(q.k || []).filter(([i, v]) => T.F[i] && Number.isFinite(v)).map(([i, v]) => `${T.F[i].n} <b class="n">${esc(unit(i)(v))}</b>`).join(_('，', '; '))}</span></span>${Number.isFinite(q.p) ? `<span style="flex:none;white-space:nowrap"><b class="n" style="font-size:26px">${r0(q.p)}</b>${_(' 分', ' pts')}</span>` : ''}</li>`; }).join('')}</ul></section><button type="button" id="clr">${_('清除全部紀錄', 'Clear all history')}</button>` : '<section class="card"><p style="margin:0">' + _('還沒有紀錄。分析完第一支影片，就會出現在這裡。', 'Nothing here yet. Your first analysis will show up here.') + '</p></section>'}<p class="sm mut" style="margin-top:14px">${_('清掉瀏覽資料，紀錄就會不見。用 iPhone 時，關掉瀏覽器後也可能被系統清掉。', 'Clearing your browsing data removes this. On iPhone, the system may also clear it after you close the browser.')}</p></main>`);
  const c = $('#clr'); if (c) c.onclick = () => { if (c.dataset.sure) { store.set('hoop-log', []); log(); } else { c.dataset.sure = 1; c.textContent = _('再按一次就清除', 'Tap again to clear'); } };
}

/* ───── 共用事件 ───── */
const save = () => { store.set('hoop-set', S); try { window.claude?.hot?.snapshot?.(() => ({ set: { ...S } })); } catch (e) { /* 略 */ } };
app.addEventListener('click', e => {
  const b = e.target.closest('.seg button'); if (b) { const k = b.parentElement.dataset.set, v = b.dataset.v; $$('button', b.parentElement).forEach(z => z.setAttribute('aria-pressed', z === b));
    if (k === 'speed') { S.speed = +v; save(); } else if (k === 'as' || k === 'rh' || k === 'shot') { const r = res; halt(); r.fix = {}; r.lost = null; if (k === 'shot') r.shot = +v; if (k === 'rh') { r.shot = 0; S.hand = v; save(); } judge(r, k === 'as' ? v : r.mode, k === 'rh' ? v : r.hand); if (k === 'as' && r.mode !== v) r.lost = v; (r.mode === 'shoot' ? track(r) : Promise.resolve()).then(() => { if (res === r) { keepScroll(() => result()); remember(); } }); } else { S[k] = v; save(); } }
  const g = e.target.closest('[data-lang]'); if (g && !busy) { const k = { at: null, i: cur }; S.lang = g.dataset.lang; save(); setLang(S.lang); keepScroll(() => { halt(); page === 'check' && res ? result(k) : render(); }); const n = $('[data-lang]'); if (n) n.focus({ preventScroll: true }); return; }
  const w = e.target.closest('[data-clear]'); if (w) { w.disabled = true; P.forget().then(ok => { disk = ok ? 'cleared' : 'off'; diskLine(); }); }
});
$('nav').addEventListener('click', e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); goto(a.getAttribute('href').slice(1)); } });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (PAGES.includes(h) && h !== page && !busy) goto(h); });
const boot = d => { if (d && d.set) Object.assign(S, d.set); setLang(autoLang()); render(); };
window.HoopApp = { start, get result() { return res; }, get demo() { return demo; }, S };
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot();

/* ───── 永遠用最新版 ─────
   打開頁面和切回頁面時，跳過快取問一次最新版本。不同就重新載入；正在分析、已經有結果或正在選影片時不打斷，只在上方提醒。
   問不到（例如沒網路）就照常用。偵測模型和練習紀錄存在別的地方，不受影響。 */
app.addEventListener('click', e => { if (e.target.id === 'file') hold = true; }); // 選影片的視窗打開後，切回頁面時不能重新載入
async function renew(auto) { // 先把快取裡的頁面換成新的，再重新載入
  const k = 'hoop-up'; let n = 0; try { const [v, c] = (sessionStorage.getItem(k) || '').split('|'); if (v === newer) n = +c || 0; sessionStorage.setItem(k, newer + '|' + (n + 1)); } catch (e) { /* 略 */ }
  try { await fetch(location.pathname, { cache: 'reload' }); } catch (e) { /* 照樣重新載入 */ }
  if (auto && (busy || res || hold)) return; // 等的時候已經開始用了
  if (n % 2) { const u = new URL(location.href); u.searchParams.set('v', newer); location.replace(u); } else location.reload();
}
const tries = v => { try { const [a, c] = (sessionStorage.getItem('hoop-up') || '').split('|'); return a === v ? +c || 0 : 0; } catch (e) { return 9; } }; // 記不住次數時就不自動重新載入，免得一直重來
async function fresh() {
  if (asking) return; asking = true;
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 6000), q = await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: c.signal }), v = q.ok ? (await q.json()).version : null; clearTimeout(t);
    newer = /^\d+\.\d+\.\d+$/.test(v) && v !== VERSION ? v : null; upLine(); if (newer && !busy && !res && !hold && tries(newer) < 2) await renew(true);
  } catch (e) { /* 沒網路或讀不到，照常用 */ } finally { asking = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) fresh(); }); addEventListener('pageshow', e => { if (e.persisted) fresh(); }); fresh();
/* 先看看拿不拿得到偵測模型，拿不到就提早說，不讓人白選影片 */
(async () => { if (await diskCheck() === 'saved') return; try { const c = new AbortController(), q = await fetch('lib/pose_detector.tflite', { signal: c.signal }); blocked = !q.ok || /text\/html/.test(q.headers.get('content-type') || ''); c.abort(); } catch (e) { blocked = location.protocol === 'file:'; /* 網路問題留到選影片時再說 */ } if (blocked && !busy && !res && page === 'check') home(); else diskLine(); })();
}
