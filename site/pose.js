/* 讀影片、抓骨架。全部在瀏覽器裡做，影片不會上傳。 */
(function (root) {
'use strict';
let marker = null, clock = 0, loading = null;
const SIZE = { 'lib/vision_wasm_internal.wasm': 14936533, 'lib/pose_detector.tflite': 2959046, 'lib/pose_landmarks_detector.tflite': 6438874 };
/* MediaPipe 要的模型檔是把兩個 tflite 不壓縮地包在一起，這裡在記憶體裡組好 */
function bundle(files) {
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const u16 = v => [v & 255, v >> 8 & 255], u32 = v => [...u16(v & 65535), ...u16(v >>> 16)], te = new TextEncoder(), parts = [], dir = []; let at = 0;
  for (const [name, data] of files) {
    const n = te.encode(name), pad = (16 - (at + 30 + n.length) % 16) % 16, head = [...u16(10), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc(data)), ...u32(data.length), ...u32(data.length), ...u16(n.length)];
    parts.push(new Uint8Array([0x50, 0x4B, 3, 4, ...head, ...u16(pad), ...n, ...new Array(pad).fill(0)]), data);
    dir.push(...[0x50, 0x4B, 1, 2, ...u16(10), ...head, ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(at), ...n]); at += 30 + n.length + pad + data.length;
  }
  parts.push(new Uint8Array(dir), new Uint8Array([0x50, 0x4B, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(dir.length), ...u32(at), 0, 0]));
  const out = new Uint8Array(parts.reduce((a, b) => a + b.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

/* ── 把下載好的模型存在瀏覽器（IndexedDB），下次直接讀 ──
   換模型時改 VER 和 HASH：舊的會自動刪掉。存不了就照常下載，不影響分析。 */
const VER = 'mediapipe-1.3.0-full-1', DB = 'hoop-model', KEYS = Object.keys(SIZE);
const HASH = { 'lib/vision_wasm_internal.wasm': 'c17c385bfc0000852dacf350f92c19a0e4bc353c2e17d96a866259bc9f68fe8e', 'lib/pose_detector.tflite': '04f5a96483f8ce5913f8730ad2aa0c4c999c80a4b75653bc0e4712de18e104b2', 'lib/pose_landmarks_detector.tflite': '82be6d591b9dad7d29fe21dc9fd892bf8b9602c458fb05209283de8282a0c488' };
const within = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
const openDB = () => within(new Promise((ok, no) => {
  const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('files');
  q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); ok(q.result); }; q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
}), 4000);
/* 開一個交易做事，全部成功才算數；做完就關 */
async function store(mode, work, ms) {
  const db = await openDB();
  try { return await within(new Promise((ok, no) => { const t = db.transaction('files', mode), s = t.objectStore('files'); let out; t.oncomplete = () => ok(out); t.onabort = t.onerror = () => no(t.error || new Error('store')); work(s, v => { out = v; }); }), ms || 15000); }
  finally { db.close(); }
}
const same = async (u, b) => { // 大小和指紋都對才算完整
  if (!b || b.byteLength !== SIZE[u]) return false; if (!(root.crypto && crypto.subtle)) return true;
  const h = await crypto.subtle.digest('SHA-256', b); return [...new Uint8Array(h)].map(v => v.toString(16).padStart(2, '0')).join('') === HASH[u];
};
/* saved：存好了；none：還沒存；off：這個瀏覽器不能存。只看清單，不讀大檔 */
async function saved() {
  try { let keys = []; await store('readonly', s => { s.getAllKeys().onsuccess = e => { keys = e.target.result; }; }, 4000); return KEYS.every(u => keys.includes(VER + '|' + u)) ? 'saved' : 'none'; } catch (e) { return 'off'; }
}
async function readSaved() {
  try {
    const got = {}; await store('readonly', s => KEYS.forEach(u => { s.get(VER + '|' + u).onsuccess = e => { got[u] = e.target.result; }; }));
    if (KEYS.some(u => !got[u])) return null;
    for (const u of KEYS) if (!await same(u, got[u])) { await forget(); return null; } // 壞掉或不完整就丟掉重抓
    return KEYS.map(u => new Uint8Array(got[u]));
  } catch (e) { return null; }
}
async function keep(list) {
  try {
    for (const [i, u] of KEYS.entries()) if (!await same(u, list[i].buffer)) return false;
    await store('readwrite', s => { s.clear(); KEYS.forEach((u, i) => s.put(list[i].buffer, VER + '|' + u)); }, 20000); // 先清掉舊版，再一起寫入
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* 略 */ }
    return true;
  } catch (e) { return false; }
}
async function forget() { try { await store('readwrite', s => s.clear()); return true; } catch (e) { return false; } }

async function bytes(url, on, cache) {
  const r = await fetch(url, { cache }); if (!r.ok) throw new Error('load');
  if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); on(b.byteLength); return new Uint8Array(b); }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; on(n); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
/* 先用瀏覽器自己的快取（iPhone 關掉瀏覽器後，頁面存的檔可能不在，但快取常常還在）；內容不對就重新下載 */
async function fetchFile(u, on) {
  let b = null; try { b = await bytes(u, on, 'force-cache'); } catch (e) { /* 再試一次 */ }
  if (b && await same(u, b.buffer)) return b;
  b = await bytes(u, on, 'reload'); if (b.length !== SIZE[u]) throw new Error('load'); return b;
}
/* 載入偵測模型：先找存好的，沒有才下載（約 24 MB）。on(進度, 來源) */
function load(on) {
  if (marker) return Promise.resolve(marker);
  if (loading) { loading.me.on = on; return loading; }
  const got = {}, total = Object.values(SIZE).reduce((a, b) => a + b, 0), me = { on };
  const tell = u => n => { got[u] = n; me.on && me.on(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / total), 'net'); };
  const p = (async () => {
    const lib0 = import('./lib/vision_bundle.js'); lib0.catch(() => {});
    me.on && me.on(0, 'disk'); let files = await readSaved();
    if (!files) { files = await Promise.all(KEYS.map(u => fetchFile(u, tell(u)))); me.on && me.on(1, 'save'); await keep(files); }
    const lib = await lib0, [wasm, det, mark] = files; me.on && me.on(1, 'start');
    self.Module = { instantiateWasm(info, ok) { WebAssembly.instantiate(wasm, info).then(r => ok(r.instance, r.module)); return {}; } };
    marker = await lib.PoseLandmarker.createFromOptions(
      { wasmLoaderPath: new URL('lib/vision_wasm_internal.js', document.baseURI).href, wasmBinaryPath: new URL('lib/vision_wasm_internal.wasm', document.baseURI).href },
      { baseOptions: { modelAssetBuffer: bundle([['pose_detector.tflite', det], ['pose_landmarks_detector.tflite', mark]]), delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
    return marker;
  })();
  p.me = me; loading = p; p.catch(() => { loading = null; });
  return p;
}
function detect(canvas) {
  clock += 100; const r = marker.detectForVideo(canvas, clock), p = r.landmarks && r.landmarks[0], w = r.worldLandmarks && r.worldLandmarks[0];
  const out = { p: p ? p.map(a => [a.x, a.y, a.z, a.visibility]) : null, w: w ? w.map(a => [a.x, a.y, a.z]) : null };
  if (r.close) r.close(); return out;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
/* 開影片 */
async function open(file, video) {
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.src = URL.createObjectURL(file);
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('video')), 20000); video.onloadeddata = () => { clearTimeout(t); ok(); }; video.onerror = () => { clearTimeout(t); no(new Error('video')); }; video.load(); });
  try { await Promise.race([video.play(), wait(800)]); } catch (e) { /* 有些瀏覽器不給自動播放，沒關係 */ }
  video.pause();
  if (!Number.isFinite(video.duration)) { video.currentTime = 1e7; await wait(400); }
  if (!(video.duration > 0) || !video.videoWidth) throw new Error('video');
  return { dur: video.duration, w: video.videoWidth, h: video.videoHeight };
}
/* 跳到某一刻，等畫面真的換好 */
function seek(video, t) {
  return new Promise(done => {
    let fin = false, media = null; const end = () => { if (!fin) { fin = true; video.removeEventListener('seeked', on); done(media); } };
    const rv = 'requestVideoFrameCallback' in video; let shown = false, sought = false;
    if (rv) video.requestVideoFrameCallback((n, m) => { media = m.mediaTime; shown = true; if (sought) end(); });
    const on = () => { sought = true; if (!rv || shown) requestAnimationFrame(end); else setTimeout(end, 120); };
    video.addEventListener('seeked', on); setTimeout(end, 4000);
    video.currentTime = Math.max(0, Math.min(video.duration - 0.001, t));
  });
}
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const fit = (m, max) => { const k = Math.min(1, max / Math.max(m.w, m.h)); return [Math.round(m.w * k / 2) * 2, Math.round(m.h * k / 2) * 2]; };

/* 取一串時間點的畫面並抓骨架。keep：保留畫面給回放用 */
async function scan(video, m, times, o) {
  const [w, h] = fit(m, o.max), c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true }), s = canvasOf(24, 24), sx = s.getContext('2d', { willReadFrequently: true });
  const raw = [], pics = []; let last = null, light = 0, ln = 0;
  for (let i = 0; i < times.length; i++) {
    if (o.stop && o.stop()) throw new Error('stop');
    const mt = await seek(video, times[i]); x.drawImage(video, 0, 0, w, h); sx.drawImage(c, 0, 0, 24, 24);
    const d = sx.getImageData(0, 0, 24, 24).data; let same = !!last, sum = 0;
    for (let k = 0; k < d.length; k++) { if (same && d[k] !== last[k]) same = false; if (k % 4 === 1) sum += d[k]; }
    last = d; if (same) continue; // 影片影格比取樣少時，會拿到同一格
    light += sum / 576; ln++;
    const r = detect(c); r.t = Number.isFinite(mt) && Math.abs(mt - times[i]) < 0.2 ? mt : times[i];
    if (raw.length && r.t <= raw[raw.length - 1].t) r.t = raw[raw.length - 1].t + 1e-3;
    raw.push(r); if (o.keep) pics.push(await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85)));
    if (o.on) o.on(i + 1, times.length, c, r);
    await wait(0);
  }
  return { raw, pics, w, h, light: ln ? light / ln : 0 };
}
root.HoopPose = { load, open, scan, seek, saved, forget };
})(window);
