import { test, expect } from '@playwright/test';
import fs from 'node:fs';
/* 測試影片不放在 repo 裡，由 scripts/clip.sh 下載（來源 repo 是 Apache-2.0 授權） */
const clip = 'test-clips/shot.webm';
test('選一支投籃影片，下載模型後會看到分析結果', async ({ page }) => {
  test.skip(!process.env.CI && !fs.existsSync(clip), '先執行 scripts/clip.sh'); test.setTimeout(420_000);
  const bad = []; page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^[IW]\d{4}|INFO:/.test(m.text())) console.log('console', m.text().slice(0, 300)); });
  await page.goto('./'); await page.locator('[data-set=mode] [data-v=shoot]').click(); await page.locator('#file').setInputFiles(clip);
  await expect.poll(() => page.evaluate(() => { const r = window.HoopApp.result; return r ? 'done ' + r.mode : (document.querySelector('[role=alert]')?.textContent || 'working'); }), { timeout: 400_000, intervals: [1000] }).not.toBe('working');
  const r = await page.evaluate(() => { const r = window.HoopApp.result; return r ? { mode: r.mode, shots: r.shots.length } : document.querySelector('[role=alert]')?.textContent; });
  expect(r).toMatchObject({ mode: 'shoot' }); expect(r.shots).toBeGreaterThan(0); expect(bad).toEqual([]);
  expect(await page.locator('#app').innerText()).not.toMatch(/undefined|NaN|\[object/);
  // 看結果時出現新版，只提醒，結果還在
  await page.route('**/version.json*', r => r.fulfill({ json: { version: '9.9.9' } })); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(page.locator('#up')).toContainText('9.9.9'); await page.waitForTimeout(800);
  expect(await page.evaluate(() => !!window.HoopApp.result)).toBe(true);
  // 分數有顯示，也存進練習紀錄
  const pts = await page.locator('#pts').textContent(); expect(Number(pts)).toBeGreaterThanOrEqual(0); expect(Number(pts)).toBeLessThanOrEqual(100);
  await page.locator('nav a[href="#log"]').click(); await expect(page.locator('#app li')).toContainText(pts + ' 分');
});
