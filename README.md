# LandsD Waiver Processing System 原型完整源碼

版本 `20261217-aim82-83-r1`，對應 2026 年 12 月 17 日的 AIM-82、AIM-83 DEV 發布。前端 34 個檔案與該次 DEV 驗證清單一致。Feedback 後端採用專案內的 Python 原始碼。此套件另附本機啟動器與 Nginx 配置範例。

## 本機啟動

解壓後進入包含本說明的資料夾，使用 Python 3.9 或以上版本執行以下命令。執行原型只需 Python 標準庫，無須安裝 npm 套件或編譯前端。

```sh
python3 run.py
```

Windows 可使用 `py -3 run.py`。用 Chrome 或 Edge 開啟以下網址，按 Ctrl+C 停止服務。若連接埠已被佔用，執行 `python3 run.py --port 18080` 並相應更改網址。

| 功能 | 本機網址 |
| --- | --- |
| 員工登入 | http://127.0.0.1:17883/ |
| LAO-002 申請 | http://127.0.0.1:17883/waiver-application.html |
| 申請查詢 | http://127.0.0.1:17883/waiver-application.html#inquiry |
| 使用手冊 | http://127.0.0.1:17883/user-guide.html |
| 意見回饋 | http://127.0.0.1:17883/feedback.html |

首次使用可在登入頁選擇 Alex Chan 等示範帳戶。只使用虛構資料。申請、文件、角色和工作流程儲存在瀏覽器，請在同一瀏覽器、主機和連接埠進行跨頁示範。簽署只保留狀態。身分驗證、電郵、付款及對外提交均為模擬。Feedback 透過 SQLite 持久儲存，本機首次啟動會建立空白的 `data/feedback.sqlite3`，可用環境變數 `WPS_FEEDBACK_DB` 指定其他非公開路徑。

## 目錄

- `static/` 包含員工前端、公眾表格、B/D 回覆、Feedback、HTML 及 Word 手冊、Vue、字型、圖像與授權文件。
- `server/feedback.py` 提供 Feedback API 並自動建立資料表。單獨啟動時使用 `WPS_FEEDBACK_PORT` 設定連接埠，預設為 7701。
- `run.py` 在同一個本機網址提供前端和 API。
- `deploy/nginx.conf.example` 供選用獨立後端的本機環境參考。需將 root 改為實際 static 目錄，並另行啟動 `python3 server/feedback.py`。勿與 run.py 同時佔用相同連接埠。
- `tests/` 包含專案測試及本版瀏覽器回歸測試。套件內的測試已調整為從本機載入 Playwright，預設連線至本機。舊版介面測試保留供參考。
- `static-dev.sha256` 為本版前端校驗清單。`SHA256SUMS` 涵蓋壓縮包內除清單本身外的檔案，解壓後可用 `shasum -a 256 -c SHA256SUMS` 核對。

## 選用測試

需 Node.js 20 或以上、npm 和 Chrome。先啟動本機服務，另開終端在同一目錄執行以下命令。Feedback 測試會在連接埠 17702 使用臨時資料庫。

```sh
python3 tests/feedback_test.py
npm test
npm install
npm run test:browser
```

使用非預設連接埠時，將 `WPS_BASE_URL` 設定為本機服務網址，末端不加斜線。測試只使用虛構資料。套件不包含 DEV 資料庫、使用者瀏覽器資料、伺服器登入資料、舊版發行包或 Git 歷史。
