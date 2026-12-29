# 設計

## Context
插件不能執行 Python 或 exe，所以只當遙控器；下載仍由 Lite 的 `POST /download` 執行。

## Decisions
1. **native host 就是 `yt2mp3-lite.exe` 本身**。Chrome 會把 `chrome-extension://<id>/` 當參數傳入，`__main__.py` 看到就進 host 模式。這個判斷放在 import uvicorn 之前，避免啟動變慢，也避免其他輸出弄壞 stdout 協定。不另外打包第二支 exe。
2. **host 只負責叫起，不傳下載資料**。確認 `/version` 沒回應就啟動 Lite 並立即回覆；等待就緒、下載、進度都由插件走 HTTP。
3. **正常啟動時自動登錄**。非工程師只要開過一次 Lite 即可；搬移資料夾後再開一次就會修正路徑。開發環境不自動登錄，避免蓋掉安裝版。
4. **插件 ID 固定**：manifest 帶公開金鑰 `key`，私鑰產生後即丟棄（不上架，用不到）。
5. **插件端排隊，一次一支**。後端每個工作各自掃描流水號、各自計算同時下載數；連按數支會撞號，也會超過同時下載上限。排隊即可避免，不必動下載核心。
6. **背景程式持有佇列**，狀態存 `chrome.storage.session`。關掉彈出視窗仍繼續；背景程式若被關閉，下次開啟插件時接回。
7. **權限最小**：`activeTab`、`storage`、`nativeMessaging`，加上 `http://127.0.0.1:8010/*`。

## Risks
- Lite 網頁與插件同時下載時，流水號仍可能相同（不會覆蓋檔案）。
- 連接埠固定 8010；自訂 `YT2MP3_LITE_PORT` 的人不能用插件。
