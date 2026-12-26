# 翻譯說明

**線上翻譯工具：<https://awdrrawd.github.io/XiaoSuActivity/translation/>**

## 使用方式

1. 選擇目標語言與分類，直接修改譯文（TW 預設對照 CN，其他語言對照 EN）。
2. 按「複製並開啟 GitHub」，在 GitHub 編輯器全選後貼上。
3. 按「Propose changes」提交 Pull Request（沒有權限時 GitHub 會自動幫你 fork）。

網頁不會自動儲存，離開前請先提交或下載 JSON。PR 合併到 `main` 並完成部署後，遊戲內即會載入新翻譯。

## 檔案與分類

| 檔案 | 語言 |
|---|---|
| [EN.json](EN.json) | English（內建於插件，改動後需重新建置，部署流程會處理） |
| [TW.json](TW.json) | 繁體中文 |
| [CN.json](CN.json) | 简体中文 |
| [DE.json](DE.json) | Deutsch |
| [FR.json](FR.json) | Français |
| [RU.json](RU.json) | Русский |
| [UA.json](UA.json) | Українська |

分類：`Activity`（動作）、`Chatroom`（聊天室）、`Chess`（棋局）、`Command`（指令）、`Data`、`Other`（代名詞等）。

## 翻譯規則

- `{0}`、`{1}`、`{2}` 等佔位符與 `<span>` 標籤必須保留。動作描述中 `{0}` 是動作發出者、`{1}` 是接收者、`{2}` 是身體部位。
- `{he}`、`{her}`、`{it}`、`{they}` 會換成 `Other` 分類的代名詞，請保留英文寫法。
- TW／CN 的佔位符以 CN.json 為基準，其他語言以 EN.json 為基準。修改 CN 的佔位符時，TW 也要一起改。
- 網頁不顯示註解鍵（`~~`）、分詞用語言代碼（`Other.cn`／`Other.en`），以及原本就留空的字串。

## 本機檢查與預覽

```sh
npm run check:translations
python -m http.server -d translation   # 開啟 http://localhost:8000
```

譯文由人工維護，本庫不使用機器翻譯覆蓋。新增字串時請先補上各語言的鍵，否則 `check:translations` 會失敗。
