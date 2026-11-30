# Family Hub 上線與維護手冊

專案識別碼為 `whjlrshgjozyjembfevd`。以下是操作者可重複執行的流程。正式部署、Migration 與實機驗收的實際結果以 `PROJECT_STATUS.md`、`TEST_REPORT.md` 為準。

## 免費服務額度

| 服務 | Supabase Free 官方額度或限制 | 家庭管理員如何判讀 |
| --- | --- | --- |
| PostgreSQL | 每專案 500 MB | 納入索引、版本與刪除保留資料 |
| Storage | 1 GB | 私人圖片原檔、縮圖均占容量，以 Dashboard 用量作準 |
| Egress | 每月一般流量 5 GB、快取流量另有 5 GB | 重複下載附件與整批圖片備份會增加外送流量 |
| Realtime | 每月 200 萬則訊息、同時連線尖峰 200 | 多裝置及多分頁都可能占用連線 |
| Edge Functions | 每月 50 萬次呼叫 | 一個每 10 分鐘喚醒一次的工作，31 天共 4,464 次，另計其他工作與重試 |
| Auth | 每月 50,000 活躍使用者 | 實際取得家庭資料仍須通過應用程式白名單 |
| 可用性 | 閒置達 1 週可能暫停；最多 2 個活躍免費專案 | 暫停期間排程及通知可能延遲或中斷。從 Dashboard 確認狀態並恢復 |
| 備份 | 免費方案未包含可供管理員操作的每日自動備份及時間點還原 | 將可攜式資料、附件及版本資訊另存自己掌控的位置 |

資料庫大小按專案計。組織共用的月額度還會計入同組織其他專案用量。Cron 使用 PostgreSQL 的 `pg_cron`，可排程資料庫函式；若需定時呼叫 Edge Function，可搭配 `pg_net` 與 Vault。專案的擴充套件、Job 和函式各自需要成功設定。請在組織的 **Usage** 查看當期用量與最新上限。[Supabase 價格](https://supabase.com/pricing) · [各項配額](https://supabase.com/docs/guides/platform/billing-on-supabase) · [Cron](https://supabase.com/docs/guides/cron) · [排程 Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)

## 首次上線

1. 在 GitHub 建立獨立的 `family-hub`，推送本專案與工作流程。GitHub Free 的 Pages 支援公開儲存庫。確認 Git 追蹤內容限於程式、公開設定及虛構測試資料。選擇 **Settings → Pages → Build and deployment → GitHub Actions**。部署成功後，以 Pages 顯示的實際 HTTPS 網址為準。下文以 `https://OWNER.github.io/family-hub/` 表示該網址。[GitHub Pages 部署](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
2. 在 Supabase Dashboard 確認目前開啟的是指定專案、Free 方案、Tokyo 區域；核對 Data API、RLS、Storage 私有 bucket 及 Realtime publication。Auth 設定端點回應只能證明服務可達，無法證明資料表政策或方案設定。
3. 由具權限者在自己電腦使用 Supabase CLI，登入後以 `supabase link --project-ref whjlrshgjozyjembfevd` 綁定。先執行 `supabase migration list`、`supabase db push --dry-run` 比對預期版本，在隔離環境測試後執行 `supabase db push`。再列出 migration history，把遠端套用版本及日期記入專案狀態。正式專案僅套用版本化 Migration。[Migration 官方流程](https://supabase.com/docs/guides/deployment/database-migrations)
4. 依 `DATABASE_SCHEMA.md` 和版本內的初始化步驟，在受限管理介面輸入四位成員的真實 Google 帳號，指派一位管理員、三位一般成員。若 Google Auth Platform 的 Audience 為 External / Testing，將四位成員列入測試使用者。Google 測試使用者清單和資料庫家庭白名單需各自設定。
5. 在 Google Auth Platform 設定應用程式名稱、同意畫面與基本身分範圍，建立 **Web application** OAuth Client。Authorized JavaScript origins 填 `https://OWNER.github.io`。Authorized redirect URIs 填 `https://whjlrshgjozyjembfevd.supabase.co/auth/v1/callback`。在 Supabase **Authentication → Sign In / Providers → Google** 啟用並填入 Client ID 與 Client Secret。Secret 只在服務端設定。[Google 登入官方流程](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
6. 在 Supabase **Authentication → URL Configuration** 設定 Site URL 與實際前端 `redirectTo`；預期正式首頁為 `https://OWNER.github.io/family-hub/`，需含專案子路徑及尾斜線。前端回跳網址必須與允許清單一致。另有本機開發時使用隔離的測試設定。由 LINE 開啟測試討論連結並完成登入，確認回到同一筆討論。[Supabase 回跳網址](https://supabase.com/docs/guides/auth/redirect-urls)
7. 推播啟用前，先在測試環境完成發布訂閱、伺服器設定與單次送達。VAPID 私鑰放在 Edge Function Secrets，排程呼叫所需憑證留在 Vault；公開金鑰可供前端訂閱使用。依版本中的部署說明登錄排程後，查看 Cron **Run history**、函式執行結果與實機收件。Dashboard 顯示函式部署成功只代表程式可呼叫。[排程與 Vault](https://supabase.com/docs/guides/functions/schedule-functions)

GitHub Pages 的不同專案路徑若共用相同的協定、主機與連接埠，瀏覽器會將它們視為同一來源。按 App 和帳號區隔本機 key 可避免意外串用，但同來源的腳本仍具備存取該來源瀏覽器儲存的能力。請將同一 Pages 網域中的其他 App 一併視為信任範圍。若日後需要隔離不受信任的其他 App，可使用獨立來源並同步調整 OAuth URL。[瀏覽器同源規則](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy)

## iPhone、OAuth 與實際送達驗收

以隔離測試家庭、兩個測試帳號和自己的 iPhone 操作。在測試報告寫明 iOS、Safari、App 版本、使用環境與日期。Supabase 預設容許長期 Session；JWT 到期後由 SDK 使用 refresh token 更新。隱藏分頁時瀏覽器可能暫停更新，測試重點是回到前景的恢復行為。[Supabase Session](https://supabase.com/docs/guides/auth/sessions)

| 操作 | 應觀察的結果 |
| --- | --- |
| Safari 使用帳號 A 登入，關閉、重開；超過目前 JWT 生命週期後重開 | 仍可讀取線上資料，伺服器重新確認成員資格 |
| Safari 分享 → 加入主畫面，從新圖示開啟；若被要求登入，直接在主畫面 App 發起 OAuth | 能回到 App 完成登入。WebKit 的安裝流程可能複製 cookies，但不複製 localStorage 或 IndexedDB。請分別記錄 Safari 與主畫面首次、後續開啟結果 |
| 從 App 開啟特定討論的登入流程；完成後強制關閉 App 再重開，並在隔日及重開機後重試 | OAuth 回跳能使用發起流程的 PKCE verifier，深層連結開啟原內容，後續啟動持續登入 |
| A 登出並在同環境登入 B，切到飛航模式檢查近期內容；停用 B 後重新連線 | 登出清除前一帳號的資料與訂閱；伺服器拒絕停用帳號。完全離線的裝置需待重新連線才可能得知遠端撤銷 |
| iOS 16.4 以上加入主畫面後，點 App 內啟用推播；由另一測試帳號產生通知，鎖定螢幕並點開 | 系統詢問權限、一般通知文字不含家庭敏感內容、點開後重新驗證並進入原內容。確認通知中心與 iOS 專注模式設定 |
| 設定跨午夜勿擾，於起訖邊界觸發事件，再停用推播、登出及切換帳號 | 勿擾時段依台北日期時間判讀；前一帳號的推播不再送到此訂閱；App 內通知可獨立使用 |
| 部署新版本，在舊版留下草稿後接受更新 | 靜態檔版本一致，草稿可恢復，Session 可使用，分享與安裝路徑仍正確 |

若 PKCE 回跳在另一個瀏覽環境打開，發起端保留的 verifier 可能無法存取；從原環境重新發起單一登入流程並記錄實際跳轉。安裝後顯示名稱與圖示取決於 manifest、安裝時選擇與系統快取；更改家庭名稱或封面後，請以 App 內顯示為準。[WebKit 安裝儲存行為](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/) · [WebKit 主畫面推播](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [PKCE 限制](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

## 備份、還原與更新

每次正式 Migration 前取得可驗證的共享資料與私人 bucket 附件備份。保存 Schema / App 版本、匯出時間、各資料表筆數、附件路徑與雜湊值。CSV 適合表格檢閱，關聯復原以結構化備份與圖片檔案為準。PostgreSQL 備份僅含 Storage 中繼資料，需另外保存圖片檔案。備份放在家庭管理員控制的私人位置。[Supabase 資料庫備份](https://supabase.com/docs/guides/platform/backups)

先在隔離資料庫演練還原，核對家庭識別、原使用者對應、資料關聯、附件完整性及私人資料排除。執行正式合併前查看預覽與重複 ID，確認目標及新增筆數，保留匯入報告與執行前備份。若版本對不上或驗證失敗，保留原資料，以前一個相容版本處理。實際可用的匯出、匯入格式以該版本 README 與測試報告為準。

日後接續開發時先讀取遠端最新提交、`PROJECT_STATUS.md`、`NEXT_STEPS.md`、Migration 清單及 `TEST_REPORT.md`。在隔離環境建置、驗證相容性、跑新版與既有資料的升級測試，最後部署相同提交並比對執行結果。回退前端請選用與現行 schema 相容的提交；資料庫修正使用新 Migration 保留歷史。
