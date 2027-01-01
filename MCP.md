# 裝潢營造估價｜本機 MCP

在支援 stdio 的 AI 用戶端使用 `prism_build`。它接收總報價及分項數字，不能自行查價、辨識圖面或確認工法。伺服器本身不連網、不保存輸入。交給 AI 的內容仍依該用戶端設定處理，請省略姓名、地址及聯絡方式。

## 設定

1. 準備 Node.js 22 或 24。將 `engine.js`、`server.cjs` 和 `mcp-test.cjs` 放在同一個資料夾，不需安裝 npm 套件。
2. 在該資料夾開啟終端機，執行 `node mcp-test.cjs`。應看到四行 PASS。
3. 讓用戶端執行 `node`，引數是 `server.cjs` 的絕對路徑。以下以接受 mcpServers 設定的用戶端為例，請改成實際路徑，保留原有伺服器設定。

```json
{"mcpServers":{"prism-build":{"command":"node","args":["C:/Tools/Renovation/server.cjs"]}}}
```

若用戶端找不到 node，請將 command 改為 `node -p "process.execPath"` 所顯示的完整路徑。Windows 的 JSON 路徑可將反斜線換成正斜線。macOS 可用 `/Users/你的帳號/Renovation/server.cjs`。

## 試用

以下為模擬資料。請 AI 用 prism_build 計算同一份合約的總成本及毛利區間，列明估算前提。先試所有直接成本均已列入的情境，再將 complete 改成 false，確認缺項時會暫停估算毛利。

```json
{
  "quote":198000,
  "items":[
    {"name":"材料與加工／批","qty":1,"low":83000,"high":93000},
    {"name":"安裝人工／工","qty":5,"low":5000,"high":6500},
    {"name":"其餘直接成本／批","qty":1,"low":5000,"high":7500}
  ],
  "complete":true
}
```

此例的成本估計為 113,000 至 133,000 元，毛利估計為 65,000 至 85,000 元，約占報價的 32.83% 至 42.93%。這組數字只用來驗算，不能代替當地行情或實際帳冊。

- `quote` 是單一工程總報價，所有金額使用相同稅基的新台幣。每案可填 1 至 200 列。每列 `name` 寫工項與單位，`qty` 寫數量，`low` 和 `high` 填單位成本下限與上限。若使用整筆金額，數量填 1。
- 工資、材料、損耗、運輸、分包等合約直接成本都涵蓋且不重複時，`complete` 才能為 true。缺項請填 false，單獨列出待確認項目，不用零元補空白。此時只回傳已列成本，`scenario` 為 null。
