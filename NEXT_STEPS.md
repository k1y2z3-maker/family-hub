# 1.1 接續驗收

在 iPhone 的 Safari 與加入主畫面的 App 分別測試捲動、雙指手勢、鍵盤、草稿、更新後的登入持久性。以兩個獨立授權帳號在測試家庭檢查留言、未讀與通知。正式資料庫已更新，既有使用者無需重設白名單或 OAuth。

1. 在 Edge Function Secrets 設定 VAPID_PUBLIC_KEY、VAPID_PRIVATE_KEY、VAPID_SUBJECT 和至少 32 字元的 FAMILY_CRON_TOKEN。Vault 保存同名排程 token，GitHub Actions variables 只設定 VITE_VAPID_PUBLIC_KEY。開啟 pg_cron、pg_net 並執行 supabase/setup/schedule.sql，核對維護執行紀錄。
2. 在隔離測試家庭依 TEST_REPORT.md 與 docs/OPERATIONS.md 執行雙帳號與實機驗收。驗證照片上傳、跨帳號快取、還原及推播。

## 1.1.1 實機驗收

在「更多 → 關於」確認版本。用 iPhone Safari 與主畫面模式檢查狀態列清晰度、展開鍵盤、捲動、單一頭像、月曆與登入持久性。若主畫面仍顯示舊圖示，先保存草稿，使用 Safari 分享選單重新加入主畫面，確認新捷徑可正常開啟後再移除舊捷徑。實際雙帳號同步、推播及私人圖片仍需授權帳號與裝置驗證。

## 1.1.2 驗收

在 iPhone Safari 與加入主畫面模式，確認「更多 → 關於」為 1.1.2，再測試冷啟動、捲動、亮暗切換及鍵盤收合時狀態列下方是否清晰。使用隔離家庭及兩個授權 Google 帳號補驗公告跨裝置同步。此版本無需執行 SQL 或重設個人首頁。
