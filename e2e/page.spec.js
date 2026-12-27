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
});
