# 自動化與維護

本倉庫 fork 自 [iceriny/XiaoSuActivity](https://github.com/iceriny/XiaoSuActivity)，自動化與 liko 其他插件（AEE、FCM、LCE、Responsive 等）對齊，但所有檢查腳本都在本倉庫內，可以單獨在本機執行與維護。

## GitHub Actions

| 工作流程 | 觸發 | 內容 |
|---|---|---|
| `deploy.yml` Deploy to GitHub Pages | PR、push `main`、手動 | Node 24、`npm ci --ignore-scripts`、翻譯檢查、`npm run lint`、`npm run typecheck`、`npm test`、建置正式版與測試版；只有 main 的非 PR 執行會部署 Pages（`main/`、`dev/` 合併成同一次部署）。同一個 PR 有新提交時取消舊檢查，main 不中斷 |
| `bc-compat.yml` BC compatibility | 每 3 小時（第 47 分，鏡像同步後 30 分鐘）、手動 | 對照[程式碼鏡像](https://github.com/awdrrawd/Bondage-College-Mirror/tree/bondageclub)檢查 XSA 掛鉤的 BC 函式，見下方 |
| `security.yml` Security checks | PR、push `main`、每週一 10:45、手動 | `npm audit`（打包進插件的正式相依有 high 以上漏洞才失敗，開發工具只提醒）、CodeQL；PR 另有 dependency review |
| `dependabot.yml` | 每週六 08:13（台北時間） | npm 與 GitHub Actions；minor／patch 合併成一個 PR，`bc-stubs` 與 major 升級各自獨立；新版本發布滿 7 天才提出（安全性更新不受影響） |

`bc-compat.yml` 的步驟放在 Bondage-College-Mirror 的共用 workflow（`reusable-bc-compat.yml@main`），與其他插件共用；本倉庫只提供檢查腳本與基準。修改共用 workflow 會影響所有插件，改完請手動執行一次確認。

## 指令

| 指令 | 內容 |
|---|---|
| `npm run check:translations` | 7 個語系的翻譯鍵與 EN.json 一致，`{0}`、`<span>` 等佔位符與來源（TW／CN 對 CN.json，其他對 EN.json）一致 |
| `npm run lint` | ESLint 檢查 `src/**/*.ts` |
| `npm run typecheck` | `tsc --noEmit --skipLibCheck` 等效的型別檢查（`skipLibCheck` 已寫在 `tsconfig.json`，略過 bc-stubs 等 `.d.ts` 的檢查） |
| `npm test` | 初始化流程（背景翻譯、重複載入、失敗狀態）、BC 相容檢查器本身、基準是否恰好涵蓋目前的掛鉤、emoji 搜尋，以及存檔損毀時的解析容錯 |
| `npm run build`／`npm run dev` | 產生正式版／測試版（三份 rollup 設定共用 `rollup.shared.mjs`） |
| `npm run local_dev` | 輸出到本機 Bondage Club 的 Mod 資料夾，路徑可用環境變數 `XSA_LOCAL_DEV_OUT` 覆寫 |
| `npm run check` | 翻譯檢查 → lint → 型別檢查 → 測試 → 正式版建置（與 CI 相同的主要檢查） |
| `npm run check:bc -- --bc-dir <BC 原始碼>` | 本機對照一份 BC 原始碼，見下方 |

## BC 相容追蹤

BC 平時就會合併各種修改，正式更新大約每月一次。定期檢查是**提前預警**：在正式更新前就知道哪些掛鉤需要注意，不必等更新後才急著檢查。

- 檢查內容：XSA 透過 `hookFunction`／`patchFunction` 掛鉤的每個 BC 函式是否還存在，以及函式內容的雜湊是否與 `tools/bc-compat-baseline.json` 相同（與 ModSDK 的 `originalHash` 同一演算法）。
- 掛鉤是從 TypeScript 語法樹找出來的，註解掉的掛鉤不會被計入；名稱在執行期才組出的掛鉤無法檢查，會列為警告。
- `Player.GetBlurLevel` 這類定義在其他函式內的成員，頂層找不到時改比對任何位置的同名函式，只用於偵測變動。
- 有差異時開或更新一則 `bc-compat` issue（內容沒變不重複通知，人工關閉的相同差異不重開，差異消失自動關閉），不擋 PR 或部署。只有檢查本身出錯（結束碼 2）才讓工作流程失敗。
- 檢查只比對被掛鉤函式本身。直接呼叫但未掛鉤的函式、資料格式變更不在範圍內，改版時仍需人工檢視。
- GitHub 排程可能延遲；fork 的排程需手動啟用，公開倉庫 60 天沒有活動會自動停用。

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

## 已修正：build 失敗的真正原因是 picomatch 2.3.2，不是程式碼寫法

CI 建置曾報 `Expected ')', got 'as'`（或 `Expected a semicolon`），一度懷疑是型別語法、Node 版本、作業系統或 `rollup` 版本造成，這些都已實測排除，當時改寫 `main.ts` 的型別轉換寫法也沒有解決問題。

**真正原因**：`npm audit fix` 把 `picomatch`（`rollup-plugin-typescript2` 判斷哪些檔案要轉譯用的 glob 比對套件）從 2.3.1 升到 2.3.2。`rollup-plugin-typescript2` 預設用 `**/*.ts+(|x)` 這個 pattern 找出要轉譯的檔案；2.3.1 比對 `src/main.ts` 是 `true`，2.3.2 之後比對結果變成 `false`。一旦比對不到，`rollup-plugin-typescript2` 就認定這個檔案不歸它處理，直接把原始 TypeScript 交給 Rollup 核心解析，第一個型別語法（`as`）就報錯。這也是為什麼不管怎麼改寫 `main.ts`、只要有型別語法就一定會失敗。

本機建置之前一直正常，是因為 `rollup-plugin-typescript2` 的轉譯快取存在系統暫存資料夾（不在 `node_modules`，不受 `npm ci`／`npm install` 清除影響），長期沿用舊的轉譯結果；GitHub Actions 的全新環境沒有這份快取，一律會踩到。

**修法**：在 `package.json` 的 `overrides` 只把 `rollup-plugin-typescript2` 底下 `@rollup/pluginutils` 用到的 `picomatch` 固定在 `2.3.1`，讓 `npm audit fix` 不會再把這一條升上去。範圍刻意縮小：其他套件（例如要求 `picomatch ^4` 的 `@rollup/pluginutils@5`、`tinyglobby`）仍使用各自需要的版本，不會被強制降版。`npm audit` 仍可能對 2.3.1 顯示警報，但 `picomatch` 只在建置工具鏈的 devDependencies，不會進入發布的 `XSActivity.js`，風險有限。等 `rollup-plugin-typescript2` 或其依賴的 `@rollup/pluginutils` 更新到能相容新版 `picomatch` 後，再移除這個 override。改動 override 後可用 `npm ls picomatch` 確認各套件解析到的版本。

另一個更乾淨但改動較大的做法：在 `rollup.config.mjs`、`rollup.dev.config.mjs` 呼叫 `typescript(...)` 時明確傳入 `include: ["**/*.ts"]`，繞開有問題的預設 pattern，不需要鎖住 `picomatch` 版本；但這份專案目前採用鎖版本的做法，尚未測過這個替代方案。

為了不讓類似問題再偽裝成語法錯誤，CI 另外獨立執行 `npm run lint` 與 `npm run typecheck`（`tsc --noEmit`），型別或語法問題會在自己的步驟顯示。

## 需要在 GitHub 設定

本倉庫是 fork，有些功能 GitHub 預設不開啟：

1. **Settings → Actions → General**：允許 GitHub Actions。
2. **Settings → Pages → Source**：選 **GitHub Actions**。
3. **Settings → Advanced Security**（或 Code security）：啟用 **Dependabot alerts**、**Dependabot security updates**；fork 的 security updates 預設是關閉的。
4. 若 CodeQL 已啟用 Default setup，請改為 Advanced 或停用，否則與 `security.yml` 的上傳結果衝突。
5. **在 GitHub 網頁開 PR 時**，base repository 預設會是原作者的 `iceriny/XiaoSuActivity`，請改選 `awdrrawd/XiaoSuActivity`。
6. **Settings → General → Features**：啟用 **Issues**。`bc-compat.yml` 的 `tools/bc-compat-issue.mjs` 需要用 `gh issue` 建立／更新追蹤 issue；fork 的 Issues 功能預設是關閉的，沒開會讓這個工作流程失敗。
