# 極速記帳 Quick Expense（Android PWA）

專為 Android 手機單手操作打造的零延遲極速記帳 PWA，免安裝 APK、可加入主畫面離線使用，並同步至 Google 試算表。

## 核心特色

- **按第一個數字自動定位**：開啟即進入自訂數字鍵盤，按下第一個金額數字的瞬間才觸發 GPS 定位與「地點記憶」比對，冷啟動零等待、不打斷記帳節奏。
- **依地點與時段猜品項**：綜合 GPS 鄰近歷史（150m～400m）、時段（早餐／午餐／下午／晚餐／宵夜）、地點×時段習慣與輸入金額相近度，即時自動猜測分類與常買品項，點一下即可帶入。
- **雙風格即時切換**：支援 **現代平面（Modern Flat）** 與 **極簡黑白（Minimal Monochrome）** 風格一鍵切換，同步更新 Android 狀態列顏色。
- **11 項完整分類**：早餐、午餐、晚餐、宵夜、飲料、購物、網購、帳單、信用卡、醫療、其他。
- **Google 試算表雙向同步**：內建 `apps-script/Code.gs`，支援離線排隊、冪等防重複寫入、雙向合併，以及試算表內建本月／累計自動統計公式。
- **Android PWA 體驗**：自訂拇指區計算機鍵盤（支援 `+` / `−` 即時算式）、觸覺震動回饋、復原 Toast、CSV / JSON 匯出與離線 Service Worker 快取。

## 快速啟用 Google 試算表同步

1. 開啟已建立的「極速記帳 Quick Expense」Google 試算表（或新建一份空白試算表）。
2. 點選上方選單 **擴充功能 → Apps Script**。
3. 將本專案 [`apps-script/Code.gs`](./apps-script/Code.gs) 完整貼上並儲存（也可直接從 PWA 內的「同步設定」一鍵複製）。
4. 點右上角 **部署 → 新增部署作業 → 類型選「網頁應用程式」**：
   - 執行身分：**我**
   - 誰可以存取：**所有人**
5. 複製產生的網頁應用程式網址（`https://script.google.com/macros/s/.../exec`），貼回 PWA 的「同步設定」並點「測試連線」即可開始同步。

## 線上網址（GitHub Pages）

`https://ksmancocosi.github.io/quick-expense/`

在 Android Chrome 開啟網址後，點右上角選單 **「加到主畫面 / 安裝應用程式」** 即可像原生 App 一樣全螢幕極速啟動。
