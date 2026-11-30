# 架構
React / TypeScript / Vite 靜態 PWA → Supabase Auth PKCE → 成員認領 RPC → RLS 保護的資料讀取及交易式 RPC。單一家庭部署，所有家庭資料同庫，無租戶切換。Google 帳號來自伺服器已驗證身分，不讀使用者自填角色或 email。
內容樹 records 以 parent_id 表示擁有關係，source_id 表示一次性帶入的來源。行事曆和首頁由正式資料投影；不回寫鏡像資料。表格型成員互動獨立，每人一票／已讀／收藏。結構化 JSON 儲存各類內容的非共用欄位。每次更新攜帶版本、交易內紀錄歷史。前端透過 Realtime 使查詢失效並重讀。SW 僅快取固定靜態檔。IndexedDB 依使用者隔離；離線不提交家庭資料。圖片經瀏覽器重繪後存私人桶。通知事件在資料庫產生，排程與推播以伺服器 secret 運作。
