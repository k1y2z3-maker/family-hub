# Schema 規劃
部署單一家庭。household 儲存識別；member_slots 是私有 Google 帳號白名單，members 是可授權的個人檔案。records 使用 UUID、作者、父項、來源、類型、標題、內文、類別、狀態、日界、資料欄位、版本及生命周期時間。
討論／留言、任務／子項、採買與清單項目、行事曆與例外、旅遊與每日行程／候選／訂位、家庭收藏共用內容骨架。投票定義與選票分開；私人標記、偏好及草稿獨立。圖片關聯、通知、稽核與歷史不塞入高頻共用列。
以資料庫 RLS 與明確列權限保護讀取；跨列操作統一受限 RPC。管理員無權讀其他人的個人偏好、草稿、通知。正式 migration 套用狀態見 PROJECT_STATUS。

## 正式 migration 歷史

檔名前綴與 Supabase 平台 migration history 一致。system_health 中的 schema 為另外保存的應用程式 schema 修訂編號。新環境從空 schema 套用全部檔案，現有正式專案只推送後續差異。

| 正式版本 | 職責 |
| --- | --- |
| 20261130003320 | identity |
| 20261130003337 | records |
| 20261130003344 | collaboration |
| 20261130003717 | media |
| 20261130004301 | operations |
| 20261130004452 | backup |
| 20261130004511 | notifications |
| 20261130004518 | sync |
| 20261130004526 | integrity |
| 20261130004535 | cleanup |

已查驗 18 張 public 表 RLS、匿名 records SELECT 與 write_record EXECUTE 均未授權。privileged RPC 在資料庫內再次檢查資格。fh_private 於 schema 層撤除一般存取，包含推播配送、同步版本、孤立圖片清理工作。私人認領資料只供管理用途。資料模型採單一家庭部署，一個 instance_id 對應一份家庭備份。

1.1 新增 20261130054320_family_conversations：開放 task、shopping、event、trip 作為 comment 的父項，保留身分與父項存續檢查。移除四位名額與指派人數上限，繼續驗證成員識別。正式環境已套用。

## 20261207131542 default_member_avatar

member_slots.default_avatar 為管理員可見的私人預設圖片路徑；uploads.avatar_slot 綁定上傳目的成員。reserve_default_avatar 與 finish_default_avatar 檢查管理員及未領取、啟用的一般成員；claim_membership 一次性消耗預設值，不覆蓋既有 profile；image_visible 與 unused_images 保護未領取圖片。未領取預設圖片不包含在既有備份格式內，請保留原始圖片。
