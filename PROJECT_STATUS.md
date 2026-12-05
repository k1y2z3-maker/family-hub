# Family Hub 1.1.2 · 2026/12/01

正式網站 https://k1y2z3-maker.github.io/family-hub/ 。Google provider 已啟用，正式匿名讀取仍回應 401。

| 模組 | 已有實作 |
| --- | --- |
| 身分與首頁 | Google PKCE、Session 恢復、白名單、帳號快取、首頁配置、雙主題與大字 |
| 論壇 | 發文留言、草稿、公告、置頂、結論與修訂、已讀收藏、LINE、內嵌投票與日期共識 |
| 協作 | 共享任務、採買、清單、完成記錄、排序複製與版本衝突處理 |
| 家庭生活 | 行事曆、重複／單次調整、出席、旅遊日程與訂位、共享收藏、來源連結 |
| 維護 | 壓縮圖片、私有附件、通知中心與偏好、推播發送端、封存、最近刪除、共享備份與還原 |

已完成首頁摘要、清單與月曆同頁整合、跨模組留言、列點擊修正、主題與同步優化。十一份 Migration 已套用，既有身分與家庭資料保留。隔離 SQL 及應用測試九組通過；Chromium 48 組排版檢查結果見 TEST_REPORT.md。iPhone 與雙 Google 帳號的實際使用仍待驗收。

1.1.1 完成第二階段介面調整。Build、九組隔離回歸及 48 組 Chromium 尺寸／主題／字級組合通過。本版無 Migration。

1.1.2 完成第三階段首頁、家庭公布欄及討論閱讀更新。公告沿用原討論 id、分類、留言、已讀與置頂，選填截止日儲存在 details.announcementUntil（台北日期，含當日）。本版無 Migration。既有排序及隱藏設定按原值讀取。

## 2026/12/01 維護交接

正式應用為 1.1.2，程式提交 `21249c6` 已推送到 [family-hub/main](https://github.com/k1y2z3-maker/family-hub/tree/main)。[正式網站](https://k1y2z3-maker.github.io/family-hub/) 由 [Pages workflow](.github/workflows/pages.yml) 部署。檔案索引見 [README](README.md)。

- 待處理的介面回饋：啟動時短暫讀取畫面容易被誤認為錯誤；公布欄希望隱藏已讀文字，維持公告內容展開。兩項均保留待後續修改。
- 待實機驗收：iPhone 主畫面頂部清晰度、登入持久性、推播，以及雙授權帳號跨裝置同步。
- 推播發送與排程已有程式；正式環境憑證、排程啟用及送達狀態待核對。操作見 [NEXT_STEPS](NEXT_STEPS.md)，歷次測試見 [TEST_REPORT](TEST_REPORT.md)。

## 1.1.3 候選版本

啟動及公布欄介面調整，無 Migration。待 CI、正式部署及 iPhone 實機驗收。

## 1.1.4

首頁家庭近況雙欄，公告與最近動態維持全寬；窄螢幕及大字模式保留單欄。無 Migration，待 CI 與實機驗收。

## 1.1.5

首頁精簡與驗證後快取優先顯示，完整同步仍保留。待 CI、部署及實機測速。

## 1.1.6

底部導覽主題色調整，無 Migration；待部署與實機驗收。

## 1.1.7

底部導覽配色與圖示對比修正，無 Migration；待部署與實機驗收。

## 1.1.8

首頁四張摘要卡片雙主題配色，無 Migration；待部署與實機驗收。

## 1.1.9

家庭待辦配色微調，待部署及實機驗收。

## 1.1.10

暖色主背景淡化，待部署及實機驗收。

## 1.1.11 · 2026/12/05

Google OAuth 正式發布準備：公開政策頁面及入口。Google Cloud Audience 仍為 Testing（Owner 截圖），品牌、Scopes、發布由 Owner 確認；本版無 Migration 或 Auth 設定異動。待 CI、公開網址及實機驗收。

## 1.1.12 · 2026/12/05

Owner 已確認 Google OAuth 正式發布、基本身分 Scopes 及無痕登入成功；1.1.11 Pages workflow 47476691480 成功。本版新增詳情操作選單，沿用現有封存／刪除權限與確認，待 CI、部署及實機驗收。
