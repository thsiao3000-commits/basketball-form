import { test, expect } from '@playwright/test';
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
