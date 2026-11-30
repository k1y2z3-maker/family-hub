# family-hub
Private family collaboration and lifestyle PWA

四位家庭成員使用 Google 帳號登入，共同整理討論結論、行程、待辦與採買。前端使用繁體中文，日期以台北時區呈現。Google 身分、家庭白名單及資料庫政策共同控制資料存取。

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
