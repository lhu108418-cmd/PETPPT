# GaiaBit 毛孩知識王 V2 — 親師生測試版

## 安裝（不用寫程式）
1. 建立全新的 Supabase 專案，開啟 SQL Editor → New query，貼上 supabase.sql 全部內容，Run。確認 Success。不要在已有正式資料的專案測試。
2. GitHub 原專案先備份（Download ZIP 或保留舊 commit）。刪除舊的 index.html、hero.webp、README.txt，再把本 ZIP 解壓後的所有檔案與 api 資料夾上傳到 repository 根目錄。確認 api/school.js 不是扁平檔案。不要把 zip 本身上傳。
3. Vercel 原專案 Settings → Build and Deployment：Framework Preset Other、Root Directory ./、Build Command 不覆寫、Output Directory 不覆寫、Install Command 不覆寫。若未部署，匯入 GitHub 專案。
4. Vercel Settings → Environment Variables 新增：SUPABASE_URL（Supabase Project URL）、SUPABASE_SERVICE_ROLE_KEY（Supabase Settings / API Keys 中 legacy service_role JWT，若介面不同可找 Legacy API Keys）、TEACHER_SETUP_CODE（自行設定至少 20 字元的隨機私密開通碼）。全部只放在 Vercel，不可放 GitHub 或貼給他人。這不是 anon/publishable key。若專案不提供 legacy service_role JWT，此版本需調整 API 驗證後才能使用。
5. 儲存後 Deployments → Redeploy，選最新 commit。使用 https 網址。

## 三方驗收（只用虛構學生姓名）
- 老師：首頁選老師 → 建立帳號 → 輸入自訂帳號、姓名、至少 10 字元密碼、教師開通碼。建立兩個班級。
- 老師：班級管理新增學生（姓名＋座號），將系統產生的帳號及六位數密碼私下交給學生。每次密碼僅顯示當下；忘記可重設。學生也可自行建立帳號、登入後輸入班級碼及座號申請，老師同意後才可作答。
- 老師：出作業，勾選多班，填標題、截止時間，輸入四選一題目與解析，或載入 3 道示範題。發布。
- 使用無痕視窗或其他裝置，學生登入並作答，繳交後看分數、原始答案、解析；返回再開啟不得修改。
- 老師：班級 → 學生 → 家長綁定碼，私下交給確認身分的家長；家長建立自己的帳號登入並輸入代碼（24 小時、一次性）。家長應看見作業及孩子繳交後的答案，不可提交。
- 切換老師，查看班級成績、原始答案及未交學生。確認另一班、未綁定家長與未批准學生無法看到資料。用開發者工具測試直接呼叫 API 也不得跨權限。
- 三方資料從雲端讀取，返回首頁或重新整理即更新；沒有即時推播。

## 範圍與限制
- 這是未接正式 Supabase/Vercel 實測的 MVP。不是可直接承諾校園正式上線的成品。前端與 API 可做語法檢查；實際 SQL、權限、跨裝置、併發、手機測試需在測試專案完成。
- 使用伺服器自訂帳號驗證（非 Supabase Auth），scrypt 密碼雜湊、HttpOnly Secure Cookie、7 日工作階段、基本登入限流，資料表 RLS 與撤銷 anon/authenticated 權限，只有伺服器 service_role 可存取。正式使用前請做專業安全審查、資料保存/刪除政策、家長同意、帳號復原與備份、加強濫用防護。
- 目前只支援四選一、單次正式繳交、多班發布、手動單筆新增及申請審核。未包含 Excel 匯入、QR Code、跨老師共管、家長撤銷綁定、忘記教師/家長密碼、自動草稿、通知、完整寵物養成或 PWA。寵物頁只展示知識值和徽章。教師不可編輯已發布作業，避免影響原始成績。未繳交的作業題目家長可看，但不顯示答案。
- 不要把 service_role key 或開通碼放入前端、公開 GitHub、對話或學生裝置。初期只用假名測試。若 Vercel 方案限制商用，須依實際使用場景確認條款。
