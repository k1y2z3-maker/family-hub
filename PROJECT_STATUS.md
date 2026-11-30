# Family Hub 發布進度 · 2026/11/30

目前版本 1.0.0-rc.1，進入 Phase 6。GitHub App 已授權 family-hub。部署工作流程見 .github/workflows/pages.yml，實際結果以 GitHub Actions 與 Settings → Pages 為準。候選版的完整本機歷史另存於檢查點 Git bundle。查詢目前提交可執行 git log -1。

| 模組 | 已有實作 |
| --- | --- |
| 身分與首頁 | Google PKCE、Session 恢復、白名單、帳號快取、首頁配置、雙主題與大字 |
| 論壇 | 發文留言、草稿、公告、置頂、結論與修訂、已讀收藏、LINE、內嵌投票與日期共識 |
| 協作 | 共享任務、採買、清單、完成記錄、排序複製與版本衝突處理 |
| 家庭生活 | 行事曆、重複／單次調整、出席、旅遊日程與訂位、共享收藏、來源連結 |
| 維護 | 壓縮圖片、私有附件、通知中心與偏好、推播發送端、封存、最近刪除、共享備份與還原 |

正式 Supabase 已核實為 Personal Apps／Free、Tokyo、PostgreSQL 17。10 份 migration 均已套用，18 張 public 表皆啟用 RLS，family-images bucket 為 private。正式匿名查詢 records 實測 HTTP 401、42501；白名單與家庭 records 均為零筆。Auth settings HTTP 200，Google provider 仍關閉。family-notify Edge Function 版本 1 已部署，VAPID、Cron 與實機推播待設定。Security Advisor 會列出對 authenticated 開放的 SECURITY DEFINER RPC，以及只能透過 RPC 操作的預設拒絕表；平台建立的 rls_auto_enable 亦被列出。這些項目需於維護時複查，並非全項安全認證。

已通過八組隔離測試與正式前端建置。搜尋首次載入會分頁讀取本家庭可見記錄，長期資料量尚未壓力測試。離線閱讀限近期內容；重新連線才可得知遠端撤銷。雙帳號、iPhone、推播與外部端對端測試狀態見 TEST_REPORT.md。

### GitHub 遠端驗證

候選版程式已推送至 main 的 31ffe11，本機與遠端的 78 個追蹤檔案內容一致。GitHub Actions run 46331696990 的 npm ci、8 組測試、建置與 Pages artifact 上傳全部成功。Pages 啟用後，第二次執行部署成功。已在瀏覽器確認登入畫面，並比對全部 12 個上線檔案。正式網址 https://k1y2z3-maker.github.io/family-hub/ 。Google OAuth 尚待啟用。
 
V1.1 第一階段已調整手機手勢、工具列、整列點擊、頭像、預設暖色與草稿恢復。待確認 iOS 真機。
首頁與家庭動態、同頁清單、月曆與近期活動整合完成。下階段為留言與同步驗證。
第三階段已套用 20261130054320_family_conversations。五種內容共用留言，成員名額為正整數，保留原成員、資料與權限。
第四階段：同步沿用 sync_versions 的即時家庭權限檢查，減少一次往返；非討論儲存略過雲端討論草稿清除。已新增六號名額及跨模組留言權限測試。
