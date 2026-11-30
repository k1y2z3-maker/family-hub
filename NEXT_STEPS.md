# 接續工作

1. 正式網站已部署於 https://k1y2z3-maker.github.io/family-hub/ 。接下來完成 Google OAuth 與家庭白名單。
2. 在 Google Cloud 設定 Web application OAuth，回跳 https://whjlrshgjozyjembfevd.supabase.co/auth/v1/callback ，將 Client ID 與 Secret 放入 Supabase 的 Google provider。Pages 部署後在 Supabase Authentication URL Configuration 指定實際 App 路徑。依 supabase/setup/allowlist.sql 在私人 SQL Editor 登錄四個 Email，第一個為管理員。請勿把填好的 SQL 存回版本庫。
3. 在 Edge Function Secrets 設定 VAPID_PUBLIC_KEY、VAPID_PRIVATE_KEY、VAPID_SUBJECT 和至少 32 字元的 FAMILY_CRON_TOKEN。Vault 保存同名排程 token，GitHub Actions variables 只設定 VITE_VAPID_PUBLIC_KEY。開啟 pg_cron、pg_net 並執行 supabase/setup/schedule.sql，核對維護執行紀錄。
4. 在隔離測試家庭依 TEST_REPORT.md 與 docs/OPERATIONS.md 執行雙帳號與實機驗收。驗證照片上傳、跨帳號快取、還原及推播。全部發布條件通過後，更新版本、建立 v1.0.0 tag 與正式 Release。
5. 若工作區中斷，先比較遠端與檢查點。解壓後可執行 git clone -b main history/family-hub.bundle family-hub，進入該目錄，將 origin 設為 https://github.com/k1y2z3-maker/family-hub.git ，再 fetch 並比較。保留既有修改，採一般推送。
 
V1.1 第一階段已調整手機手勢、工具列、整列點擊、頭像、預設暖色與草稿恢復。待確認 iOS 真機。
首頁與家庭動態、同頁清單、月曆與近期活動整合完成。下階段為留言與同步驗證。
第三階段已套用 20261130054320_family_conversations。五種內容共用留言，成員名額為正整數，保留原成員、資料與權限。
第四階段：同步沿用 sync_versions 的即時家庭權限檢查，減少一次往返；非討論儲存略過雲端討論草稿清除。已新增六號名額及跨模組留言權限測試。
