# family-hub
Private family collaboration and lifestyle PWA

四位家庭成員使用 Google 帳號登入，共同整理討論結論、行程、待辦與採買。前端使用繁體中文，日期以台北時區呈現。Google 身分、家庭白名單及資料庫政策共同控制資料存取。

## 維護入口

目前 main 版本以 package.json 為準，正式部署以 Pages Actions 成功紀錄為準，部署分支 `main`。[GitHub Repository](https://github.com/k1y2z3-maker/family-hub) · [正式 App](https://k1y2z3-maker.github.io/family-hub/)

| 修改位置 | 主要檔案 |
| --- | --- |
| 首頁、家庭公布欄、最近動態 | [Dashboard.tsx](src/Dashboard.tsx)，個人排序及顯示設定見 [Settings.tsx](src/Settings.tsx) |
| 討論列表、待辦與待購清單 | [Pages.tsx](src/Pages.tsx)，共用列表列元件見 [components.tsx](src/components.tsx) |
| 討論正文、留言、公告轉換及待辦詳情 | [Detail.tsx](src/Detail.tsx)，新增與編輯見 [Editor.tsx](src/Editor.tsx) |
| 家庭行事曆 | [Calendar.tsx](src/Calendar.tsx)、[日期與重複規則](src/calendarLogic.ts) |
| 雙主題、大字、手機安全區 | [style.css](src/style.css)，登入頁與登入後外框分別在 [Auth.tsx](src/Auth.tsx)、[Workspace.tsx](src/Workspace.tsx) |
| PWA 啟動、更新、快取 | [index.html](index.html)、[main.tsx](src/main.tsx)、[Manifest](public/app.webmanifest)、[Worker 來源](scripts/worker.js)、[建置腳本](scripts/sw.mjs) |
| 手機推播 | [訂閱與偏好](src/Settings.tsx)、[登出清理](src/Auth.tsx)、[接收與點擊通知](scripts/worker.js)、[伺服器發送](supabase/functions/family-notify/index.ts) |
| 資料、同步與權限 | [資料存取](src/data.ts)、[同步及畫面狀態](src/Workspace.tsx)、[版本化 SQL](supabase/migrations) |

接手時先讀取遠端最新 `main`，再查下方狀態文件。修改後執行 `npm test`、`npm run build`，提交並推送；在 [Actions](https://github.com/k1y2z3-maker/family-hub/actions/workflows/pages.yml) 核對該提交的 build、deploy，最後檢查正式網址。家庭備份與私人憑證留在私人儲存位置。

## 本機開發

使用 Node 22.18 以上或 Node 24，在專案根目錄執行：

```sh
npm ci
npm test
npm run dev
```

開啟終端顯示網址的 /family-hub/ 路徑。若需建立測試家庭，將 .env.example 複製到 .env.local，填入隔離 Supabase 專案的網址與 publishable key。npm test 使用記憶體 PostgreSQL 與虛構身分。npm run build 會型別檢查、建立 dist 與帶版本的 Service Worker。npm run preview 可瀏覽建置結果。

## 部署與維護

Pages 選擇 GitHub Actions。main 的推送會觸發安裝、測試、建置與部署。Google OAuth 回跳、首次白名單、VAPID、排程、免費用量與 iPhone 實測步驟見 [維護手冊](docs/OPERATIONS.md)。正式 Migration 版本請先比對 [資料庫說明](DATABASE_SCHEMA.md)。共用資料的正式來源是 Supabase。

## 備份與復原

以家庭管理員登入「更多 → 系統管理」，下載備份 ZIP，妥善保存在私人位置。ZIP 包含 family.json、CSV、附件與雜湊。匯入時選擇原家庭備份，先檢視可新增與既有筆數，再確認。只補缺少的共享資料，保留現存內容與帳號權限。須有相同家庭識別與原成員 UUID。超過 500 MiB 的 ZIP 超過瀏覽器還原上限；大量圖片應事先演練外部備份。推播憑證、私人草稿與通知需另依其生命週期管理。

## 接續開發

先看 [目前狀態](PROJECT_STATUS.md)、[接續清單](NEXT_STEPS.md) 與 [測試結果](TEST_REPORT.md)。原始需求在 [產品規格](PRODUCT_SPEC.md)。首頁桌面與手機截圖位於 [介面預覽](docs/home-preview.jpg)，展示資料均為虛構。

## 公開政策

[隱私權政策](https://k1y2z3-maker.github.io/family-hub/privacy.html) · [服務條款](https://k1y2z3-maker.github.io/family-hub/terms.html)。靜態頁面不初始化 Auth、資料庫或家庭資料；登入頁及關於頁提供入口。Google Cloud 品牌發布及網域驗證由 Owner 操作。

詳情頁的三點選單提供封存及刪除快捷操作，沿用既有項目權限及最近刪除機制。
