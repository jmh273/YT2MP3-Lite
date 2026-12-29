# 新增 Chrome 插件（自動叫起 Lite）

## Why
使用者多半一次抓一支影片。現在要複製網址、切到 Lite、貼上、勾選才能下載，而且要先記得開 Lite。

## What Changes
- 新增 `extension/`：在 YouTube 影片頁按插件圖示就能選格式、音質並下載。
- Lite 沒開時，插件透過 Chrome native messaging 自動叫起 Lite（視窗縮到最小、不另開瀏覽器分頁）。
- `yt2mp3-lite.exe` 正常啟動時自動登錄 native host（只寫 HKCU）；開發環境用 `--register-extension`。
- 發行包多一個 `chrome-extension\` 資料夾。

不做：播放清單、搜尋、自動音量正規化、上架 Chrome 線上應用程式商店（政策禁止）。

下載核心沒有改動，完整版 repo（yt-mp3-tool）不需要同步。

## Capabilities

### New Capabilities
- `chrome-extension`: 插件的下載流程、排隊、進度與錯誤提示
- `native-host-launch`: Lite 的 native host 登錄與叫起

### Modified Capabilities
（無）

## Impact
- 新增 `extension/`、`backend/native_host.py`；修改 `backend/__main__.py`、`scripts/build.bat`、README 與發行說明。
- 不需要 Google 帳號或金鑰。
