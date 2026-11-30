# 候選版測試結果

2026/11/30，Node 24，npm test 共八組通過，零失敗。npm run build 完成 TypeScript、Vite 與 Service Worker 產製，前端主程式 gzip 約 134 kB。

| 實際通過的隔離測試 | 驗證範圍 |
| --- | --- |
| identity | 從零套用 SQL、匿名／未授權／已停用身分、不同角色的資料存取 |
| integrity | 發文與投票同交易、失敗回復、私人草稿、停權訊號與管理權限 |
| poll | 記名票、截止、選項變更限制 |
| reminders | 提醒去重、跨午夜勿擾、停權裝置排除 |
| workflows | 建立關聯、完成紀錄、旅行複製清除舊狀態、附件政策、還原預覽與資料一致性 |
| calendar | 閏日、週期、單次例外、跨模組單一來源 |
| shell | Pages 子路徑與導覽 |
| worker | 限定靜態快取、通用推播文案與作用域內的目的頁 |

PGlite 執行實際 SQL，Auth、Storage 平台介面採隔離測試結構。桌面及 390px 手機寬度已透過瀏覽器查看首頁；驗收截圖使用虛構資料。推播函式另已透過 Deno 型別檢查。

待測：兩個獨立 Google 帳號的即時連線與同時編輯、實際裝置的 Token refresh、iPhone 安裝及持久登入、真實推播收件、Safari 鍵盤及 HEIC 方向、正式 LINE 回跳、完整備份附件經 Storage 匯出／還原、版本更新與草稿、長時間累積資料量。逐步程序見 docs/OPERATIONS.md。正式環境檢查另見 PROJECT_STATUS.md。

正式服務唯讀檢查通過：Auth settings HTTP 200、匿名 records 回傳 401／42501、正式十份 Migration、18 張表的 RLS、私有 bucket。正式兩個成員帳號及裝置推播尚未驗收。GitHub 原始碼寫入實際失敗（403）；目前授權清單僅含其他三個儲存庫。

後續驗證：GitHub 寫入授權已生效。遠端 CI 成功執行 npm ci、npm test、npm run build 及 artifact 上傳；部署工作 141562916258 因 Pages 建站設定回應 404。查閱 https://github.com/k1y2z3-maker/family-hub/actions/runs/46331696990 。

啟用 Pages 後重跑成功。Chrome 實際開啟登入畫面，12 個線上檔案逐一比對建置結果一致。Google provider 尚未啟用，白名單 0 筆，匿名查詢 records 回應 HTTP 401。

## 1.1.0 驗收

九組隔離測試通過。五種內容的共用留言允許成員新增，未授權身分被拒絕，第六個名額可建立。Chromium 以虛構成員資料測試首頁、待辦、月曆、討論四頁，在 390、768、1366 px 與明暗兩主題、標準與大字兩種字級共 48 個組合沒有橫向溢出。三個寬度均點擊資料列最右側，檢查同頁待購／近期活動及展開討論附加功能。

隔離 PostgreSQL 連續 40 次刷新權限／版本查詢，本次量測 296.6 ms → 75.0 ms，SQL 呼叫 80 → 40。這個量測不含網路、圖片或裝置延遲。線上建立待辦的端到端時間，真機 Safari 縮放、中文字體、鍵盤、模糊、PWA 推播、雙裝置同步及登入持久性仍待人工驗收。
