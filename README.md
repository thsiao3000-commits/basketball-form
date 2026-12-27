# 籃球動作分析 Basketball form analysis

選一段投籃、運球或防守的影片，在瀏覽器裡看骨架、關節角度和該改的地方。介面有中文和英文。純靜態網站，沒有後端、資料庫或 API 金鑰。

Pick a video of shooting, dribbling or defense to see the skeleton, joint angles and what to fix. Chinese and English. Fully static: no backend, database or API key.

## 隱私 Privacy

影片只在使用者自己的裝置上讀取，不會上傳。頁面不連任何第三方服務。

Videos are read on the visitor's own device and never uploaded. The page contacts no third-party services.

## 開發

網站就是 `site/` 裡的檔案，不用建置。

```
npm ci
npm run dev                                       # http://127.0.0.1:4174/basketball-form/
npx playwright install --with-deps chromium webkit   # 第一次測試前
bash scripts/clip.sh                              # 下載測試影片，需要 ffmpeg
npm test
```

推到 `main` 後，GitHub Actions 會先用桌機、手機和 iPhone 尺寸的瀏覽器測試，通過才上線。

第一次要先到 **Settings > Pages**，把 **Source** 設成 **GitHub Actions**。

## 版本

版本號顯示在每一頁最上面。每次上線都要一起改四個地方：`package.json` 的 `version`、`site/version.json`、`site/app.js` 的 `VERSION`、`site/index.html` 每個 `?v=`。漏改測試會失敗。

打開或切回頁面時，頁面會跳過快取讀 `version.json`，發現新版就自動重新載入。正在分析、看結果或選影片時不會打斷，只在最上面出現「更新」按鈕。沒網路就照常用現在的版本。偵測模型另外存在瀏覽器裡，不會重新下載；換模型時要改 `pose.js` 的 `VER`。

## 檔案

- `engine.js` 找動作和階段，`rules.js` 是合理範圍，`ball.js` 追出手後的球
- `pose.js` 讀影片和偵測模型，`app.js` 是畫面，`demo.js` 是示範動畫
- 文字：中文在 `content.js`，英文在 `content.en.js`，按鈕和標題在 `app.js`

## 分數

每一項在合理範圍得滿分，超出就按比例扣，到「要改」的界線時那一項扣完。各項依重要程度加權，推估的項目只算一半；沒量到的不算，也不扣分，量到的太少就不給分數。算法在 `rules.js` 的 `score`，權重是 `content.js` 裡每一項的 `w`。比重是自己訂的，不是研究或教練的標準。

## 下載量

每位訪客第一次分析會下載約 24 MB 的偵測模型，之後存在瀏覽器裡。

## 第三方授權

- 骨架偵測：MediaPipe Tasks Vision，Apache License 2.0（`site/lib/LICENSE.txt`）
- 字型：Barlow Condensed，SIL Open Font License 1.1（`site/fonts/LICENSE.txt`）
