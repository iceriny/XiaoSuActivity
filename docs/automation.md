# 自動化與維護

本倉庫 fork 自 [iceriny/XiaoSuActivity](https://github.com/iceriny/XiaoSuActivity)，自動化與 liko 其他插件（AEE、FCM、LCE、Responsive 等）對齊，但所有檢查腳本都在本倉庫內，可以單獨在本機執行與維護。

## GitHub Actions

| 工作流程 | 觸發 | 內容 |
|---|---|---|
| `deploy.yml` Deploy to GitHub Pages | PR、push `main`、手動 | Node 24、`npm ci --ignore-scripts`、翻譯檢查、`npm test`、建置正式版與測試版；只有 main 的非 PR 執行會部署 Pages（`main/`、`dev/` 合併成同一次部署）。同一個 PR 有新提交時取消舊檢查，main 不中斷 |
| `bc-compat.yml` BC compatibility | 每週一 09:07（台北時間）、手動 | 對照[程式碼鏡像](https://github.com/awdrrawd/Bondage-College-Mirror/tree/bondageclub)檢查 XSA 掛鉤的 BC 函式，見下方 |
| `security.yml` Security checks | PR、push `main`、每週一 10:45、手動 | `npm audit`（打包進插件的正式相依有 high 以上漏洞才失敗，開發工具只提醒）、CodeQL；PR 另有 dependency review |
| `dependabot.yml` | 每週六 08:13（台北時間） | npm 與 GitHub Actions；minor／patch 合併成一個 PR，`bc-stubs` 與 major 升級各自獨立；新版本發布滿 7 天才提出（安全性更新不受影響） |

`bc-compat.yml` 的步驟放在 Bondage-College-Mirror 的共用 workflow（`reusable-bc-compat.yml@main`），與其他插件共用；本倉庫只提供檢查腳本與基準。修改共用 workflow 會影響所有插件，改完請手動執行一次確認。

## 指令

| 指令 | 內容 |
|---|---|
| `npm run check:translations` | 7 個語系的翻譯鍵與 EN.json 一致，`{0}`、`<span>` 等佔位符與來源（TW／CN 對 CN.json，其他對 EN.json）一致 |
| `npm test` | 初始化流程（背景翻譯、重複載入、失敗狀態）、BC 相容檢查器本身，以及基準是否恰好涵蓋目前的掛鉤 |
| `npm run build`／`npm run dev` | 產生正式版／測試版 |
| `npm run check` | 翻譯檢查 → 測試 → 正式版建置（與 CI 相同的主要檢查） |
| `npm run check:bc -- --bc-dir <BC 原始碼>` | 本機對照一份 BC 原始碼，見下方 |

## BC 相容追蹤

BC 平時就會合併各種修改，正式更新大約每月一次。每週檢查是**提前預警**：在正式更新前就知道哪些掛鉤需要注意，不必等更新後才急著檢查。

- 檢查內容：XSA 透過 `hookFunction`／`patchFunction` 掛鉤的每個 BC 函式是否還存在，以及函式內容的雜湊是否與 `tools/bc-compat-baseline.json` 相同（與 ModSDK 的 `originalHash` 同一演算法）。
- 掛鉤是從 TypeScript 語法樹找出來的，註解掉的掛鉤不會被計入；名稱在執行期才組出的掛鉤無法檢查，會列為警告。
- `Player.GetBlurLevel` 這類定義在其他函式內的成員，頂層找不到時改比對任何位置的同名函式，只用於偵測變動。
- 有差異時開或更新一則 `bc-compat` issue（內容沒變不重複通知，差異消失自動關閉），不擋 PR 或部署。只有檢查本身出錯（結束碼 2）才讓工作流程失敗。
- **BC 正式更新當天**：到 Actions → BC compatibility → Run workflow 手動跑一次。

### 更新基準

每次新增或移除掛鉤、或確認 BC 改動後掛鉤仍正確，都要更新基準並提交；否則 `npm test` 會提示基準與掛鉤清單不同。

```sh
# 取得 BC 原始碼（只需一次；之後在該資料夾 git pull 即可）
git clone --depth 1 --branch bondageclub https://github.com/awdrrawd/Bondage-College-Mirror.git ../bc-src

# 比對
npm run check:bc -- --bc-dir ../bc-src

# 確認無誤後重寫基準並提交
npm run check:bc -- --bc-dir ../bc-src --update
```

結束碼：0 一致、1 有差異、2 用法或解析錯誤。

## 已排除：build 失敗曾疑似與環境有關（已修正）

`main.ts` 曾在 CI 建置失敗：`for (const x of y as Type[])`——在 for-of 迴圈的來源運算式上直接做 `as` 型別轉換——在這個專案目前的 `rollup-plugin-typescript2` 版本下無法可靠轉譯，Rollup 核心會拿到未轉譯的原始 TypeScript 並報 `Expected ')', got 'as'`。

這個問題與 Node 版本、作業系統、`rollup` 版本都無關（都已實測排除）；本機建置長期正常，是因為 `rollup-plugin-typescript2` 的轉譯快取預設存在系統暫存資料夾（不在 `node_modules`，不受 `npm ci` 清除影響），一直重複使用舊的轉譯結果，從未真正重新轉譯過這個檔案；GitHub Actions 的全新環境則沒有這份快取，一律會踩到。

已將 `src/main.ts` 內兩處「直接在 for-of 來源上做 `as` 轉型」的寫法，改成先用區域變數接住轉型結果再迭代，語意不變。若之後新增程式碼時又出現同類的 `Expected ')', got 'as'` 錯誤，用同樣方式改寫即可；長期可考慮改用官方維護的 `@rollup/plugin-typescript` 取代這個已多年未更新的套件。

## 已知限制：rollup 版本釘住

`rollup` 釘在 `4.14.0`，沒有跟著 `^4.x` 浮動。原因：`rollup-plugin-typescript2`（轉譯 TypeScript 用）已多年沒有實質更新，Rollup 4.22 之後的某些版本會讓它無法正確轉譯，Rollup 核心收到未轉譯的 `.ts` 原始碼就會解析失敗（`Expected ')', got 'as'` 這類錯誤）。`npm audit` 仍會把 4.14.0 列為有風險（DOM Clobbering XSS），但這只是建置工具本身，不處理外部輸入，風險很低；已在 `security.yml` 的非阻擋檢查中留著提醒，不阻擋 CI 或部署。

Dependabot 的分組已排除 `rollup`（與 `bc-stubs` 一樣），以後它的更新會是獨立 PR。**合併前務必在本機跑 `npm run build && npm run dev`**，確認新版本能正常轉譯，再更新這段說明或拿掉釘住版本。長期可考慮改用官方維護的 `@rollup/plugin-typescript` 取代 `rollup-plugin-typescript2`。

## 需要在 GitHub 設定

本倉庫是 fork，有些功能 GitHub 預設不開啟：

1. **Settings → Actions → General**：允許 GitHub Actions。
2. **Settings → Pages → Source**：選 **GitHub Actions**。
3. **Settings → Advanced Security**（或 Code security）：啟用 **Dependabot alerts**、**Dependabot security updates**；fork 的 security updates 預設是關閉的。
4. 若 CodeQL 已啟用 Default setup，請改為 Advanced 或停用，否則與 `security.yml` 的上傳結果衝突。
5. **在 GitHub 網頁開 PR 時**，base repository 預設會是原作者的 `iceriny/XiaoSuActivity`，請改選 `awdrrawd/XiaoSuActivity`。
