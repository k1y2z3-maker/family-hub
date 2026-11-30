# 1.1 接續驗收

在 iPhone 的 Safari 與加入主畫面的 App 分別測試捲動、雙指手勢、鍵盤、草稿、更新後的登入持久性。以兩個獨立授權帳號在測試家庭檢查留言、未讀與通知。正式資料庫已更新，既有使用者無需重設白名單或 OAuth。

1. 在 Edge Function Secrets 設定 VAPID_PUBLIC_KEY、VAPID_PRIVATE_KEY、VAPID_SUBJECT 和至少 32 字元的 FAMILY_CRON_TOKEN。Vault 保存同名排程 token，GitHub Actions variables 只設定 VITE_VAPID_PUBLIC_KEY。開啟 pg_cron、pg_net 並執行 supabase/setup/schedule.sql，核對維護執行紀錄。
2. 在隔離測試家庭依 TEST_REPORT.md 與 docs/OPERATIONS.md 執行雙帳號與實機驗收。驗證照片上傳、跨帳號快取、還原及推播。
