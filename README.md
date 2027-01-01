# 工程透視

[手機或電腦開啟工作台](https://baoqi-smart.github.io/renovation-estimate-tw/) · [取得離線版](https://github.com/baoqi-smart/renovation-estimate-tw/releases/latest)

v0.1.0 是給台灣屋主的免費開源試用版。免帳號，所有數字均為虛構範例。

## 裝潢報價怎麼談

1. 在「工料成本」輸入或貼上工項名稱、數量與單價上下限。系統檢查一式計價、清運、保護、防水試驗與保固等文字線索，列出可向廠商釐清的問題。核對原單確認有無缺項。只有成本完整才顯示毛利情境。
2. 匯出空白詢價單，分別向不同廠商詢價。先確認沒有舊價格、預算及個資。各家的工法、料號、數量、必要費用、含稅條件、保固及範圍都相同再比較。
3. 在「多家比價」逐筆加入報價。系統算含必要費用的總價、排序、價差與中位數，提供可編輯的議價文字。對方降價時重新核對範圍。
4. 「工程帳本」分開記錄核准變更、待議、付款與追減。已簽約案件依約履行，若要變更請雙方書面確認。

範例中原約 200,000 元，已核准追加 8,000 元、待議 12,000 元、已付 60,000 元。核定總價 208,000 元、未支付 148,000 元。同範圍三份報價 194,000、198,000、205,000 元。用最低價談，價差 14,000 元；中位數相差 10,000 元。這是談判參考，不代表廠商利潤。

![虛構案件手機畫面](preview.png)

資料在瀏覽器本機保存，檔案備份為明文。勿在共用裝置輸入敏感資料。可下載 HTML 至自己的電腦離線使用。尚無即時市場報價、自動辨識完整 PDF、廠商投標或自動檢舉。

## 開發與貢獻

[提案 A](PRODUCT.md) · [第二方案與後續設計](DESIGN.md) · [本機 MCP](MCP.md) · [AI Skill](renovation-estimate/SKILL.md) · [貢獻指南](CONTRIBUTING.md)

Node.js 22 或更新版本，無需外部套件。請編輯 shell.html、form.html、CSS 與 bundle.cjs 列出的 JS，再重新產生 index.html。MCP 與 Skill 可計算基本成本與毛利情境，工程帳本和多家議價在網頁端。引擎變更時一併更新 Skill 的副本。

```sh
node bundle.cjs
node --test *test.cjs
node renovation-estimate/scripts/calc.cjs < data/example.json
```

[AGPL-3.0-only](LICENSE) · 寶淇智慧科技
