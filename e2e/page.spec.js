import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const CJK = /[\u4e00-\u9fff]/;
/* 每個測試都確認：沒有程式錯誤，也沒有連到別的網站 */
test.beforeEach(async ({ page, baseURL }, info) => {
  info.bad = []; const home = new URL(baseURL).origin;
  page.on('pageerror', e => info.bad.push('error ' + e.message));
  page.on('request', q => { const u = q.url(); if (/^https?:/.test(u) && new URL(u).origin !== home) info.bad.push('outside ' + u); });
});
test.afterEach(async ({}, info) => { expect(info.bad).toEqual([]); });

test('四個分頁都打得開，手機不會左右溢出', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('h1')).toHaveText('籃球動作分析');
  for (const h of ['film', 'can', 'log', 'check']) {
    await page.locator(`nav a[href="#${h}"]`).click(); await expect(page.locator(`nav a[href="#${h}"]`)).toHaveAttribute('aria-current', 'page');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await page.locator('#app').innerText()).not.toMatch(/undefined|NaN|\[object/);
  }
});
test('切換英文後沒有漏掉的中文，重新整理還記得', async ({ page }) => {
  await page.goto('./'); await page.locator('[data-lang]').click(); await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  for (const h of ['film', 'can', 'log', 'check']) {
    await page.locator(`nav a[href="#${h}"]`).click();
    expect(await page.evaluate(() => { const c = document.querySelector('#app').cloneNode(true); c.querySelectorAll('[data-lang]').forEach(x => x.remove()); return c.textContent; })).not.toMatch(CJK);
  }
});
test.describe('裝置是英文', () => {
  test.use({ locale: 'en-US' });
  test('第一次打開就是英文', async ({ page }) => { await page.goto('./'); await expect(page.locator('h1')).toHaveText('Basketball form analysis'); });
});
test('示範動畫可以播放', async ({ page }) => {
  await page.goto('./'); const t = page.locator('#tm'), a = await t.textContent(); await page.locator('#play').click(); await expect(t).not.toHaveText(a);
});
test('分數：都在範圍內是 100，越差越低，扣分加起來剛好', async ({ page }) => {
  await page.goto('./'); await expect(page.locator('#pts')).toHaveText(/^\d{1,3}$/);
  const r = await page.evaluate(() => {
    const Q = window.HoopRules, w = id => window.HoopText.F[id].w, mk = knee => [['knee', 'm', knee], ['setEl', 'm', 80], ['relEl', 'm', 170], ['leanRel', 'm', 0], ['seq', 'e', 0]].map(([id, kind, v]) => ({ id, kind, v, ...Q.grade(id, v, kind) })), go = k => Q.score(mk(k), w);
    return { best: go(110), run: [132, 138, 144, 150, 170].map(k => go(k).n), sums: [135, 141, 150, 60].map(k => { const s = go(k); return s.n + s.cuts.reduce((a, c) => a + c.cut, 0); }), few: Q.score(mk(110).slice(0, 3), w) };
  });
  expect(r.best.n).toBe(100); expect(r.sums).toEqual([100, 100, 100, 100]); expect(r.few).toBeNull();
  expect(r.run).toEqual([...r.run].sort((a, b) => b - a)); expect(r.run[0]).toBeGreaterThan(r.run[3]);
});
test('主畫面上方有版本號，和 package.json 一致', async ({ page }) => {
  const v = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  await page.goto('./'); await expect(page.locator('#ver')).toHaveText('v' + v); await expect(page.locator('#ver')).toBeInViewport();
  const src = await page.evaluate(() => [...document.querySelectorAll('script[src]')].map(s => new URL(s.src).search)); expect(new Set(src)).toEqual(new Set(['?v=' + v]));
  expect(JSON.parse(fs.readFileSync('site/version.json', 'utf8')).version).toBe(v);
});

/* 自動讀最新版 */
const real = JSON.parse(fs.readFileSync('package.json', 'utf8')).version, says = (page, v) => page.route('**/version.json*', r => r.fulfill({ json: { version: v } }));
const loads = page => { const n = { n: 0 }; page.on('domcontentloaded', () => { n.n++; }); return n; };
const back = page => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
test('快取裡是舊版時，會自動換成新版，紀錄還在', async ({ page }) => {
  let first = true; const old = fs.readFileSync('site/app.js', 'utf8').replace(`VERSION = '${real}'`, "VERSION = '0.0.1'");
  await page.route('**/app.js*', r => { if (first) { first = false; return r.fulfill({ body: old, contentType: 'text/javascript' }); } return r.continue(); });
  await page.addInitScript(() => { if (!localStorage.getItem('hoop-log')) localStorage.setItem('hoop-log', JSON.stringify([{ t: 1, m: 'shoot', v: 'side', p: 88, k: [], h: [] }])); });
  const n = loads(page); await page.goto('./#log'); await expect(page.locator('#ver')).toHaveText('v' + real); await expect(page.locator('#up')).toBeHidden();
  await expect(page.locator('#app li')).toContainText('88 分'); expect(n.n).toBe(2);
});
test('一直拿不到新版時，不會無限重新載入', async ({ page }) => {
  await says(page, '9.9.9'); const n = loads(page); await page.goto('./'); await expect(page.locator('#up')).toContainText('9.9.9'); await page.waitForTimeout(2500);
  expect(n.n).toBeLessThanOrEqual(3); await expect(page.locator('h1')).toHaveText('籃球動作分析'); await expect(page.locator('#up button')).toBeVisible();
});
test('問不到版本時照常打開', async ({ page }) => {
  await page.route('**/version.json*', r => r.abort()); const n = loads(page); await page.goto('./'); await page.waitForTimeout(800);
  await expect(page.locator('#ver')).toHaveText('v' + real); await expect(page.locator('#up')).toBeHidden(); expect(n.n).toBe(1);
});
test('打開選影片後切回來，只提醒，不會重新載入', async ({ page }) => {
  const n = loads(page); await page.goto('./'); await page.waitForTimeout(500); const pick = page.waitForEvent('filechooser'); await page.locator('#file').click(); await pick;
  await says(page, '9.9.9'); await back(page); await expect(page.locator('#up')).toContainText('9.9.9'); await page.waitForTimeout(1000); expect(n.n).toBe(1);
});
