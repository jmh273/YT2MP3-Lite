# chrome-extension Specification

## Purpose

讓使用者在 YouTube 影片頁直接把目前這支影片交給本機的 Lite 下載，不必切換畫面貼網址；下載本身仍由 Lite 執行，插件只負責下指令與回報狀態。

## Requirements

### Requirement: 從影片頁直接下載
插件 SHALL 在 YouTube 單支影片頁（一般影片、Shorts、直播存檔、YouTube Music、youtu.be）提供格式與音質選擇及下載。網址帶有播放清單時 MUST 只下載目前這一支。格式與音質 MUST 記住上次的選擇。

#### Scenario: 播放清單中的影片
- **WHEN** 目前網址為 `https://www.youtube.com/watch?v=ID&list=XYZ` 且使用者按下載
- **THEN** 送給 Lite 的網址為 `https://www.youtube.com/watch?v=ID`

#### Scenario: 不是影片頁
- **WHEN** 目前分頁不是 YouTube 影片
- **THEN** 下載鈕為停用狀態

### Requirement: 一次下載一支
插件 SHALL 依按下的順序逐支下載；同一支影片尚未完成時 MUST NOT 重複排入。

#### Scenario: 連續按兩支
- **WHEN** 第一支還在下載時使用者排入第二支
- **THEN** 第二支等第一支結束後才送給 Lite

### Requirement: 關閉彈出視窗仍繼續
關閉插件彈出視窗 MUST NOT 中斷下載；重新開啟時 SHALL 顯示目前進度。有未完成工作時圖示 SHALL 顯示數量，有失敗時 SHALL 顯示「!」。

#### Scenario: 關閉後重開
- **WHEN** 下載中關閉彈出視窗再打開
- **THEN** 看到同一個工作的目前進度

### Requirement: 錯誤提示可行動
下載失敗、Lite 叫不起來、下載途中 Lite 被關閉時，插件 SHALL 以繁體中文說明原因與下一步；MP4 實際畫質低於選擇時 SHALL 標示。

#### Scenario: 尚未開過 Lite
- **WHEN** 電腦上沒有登錄 native host 且 Lite 未執行
- **THEN** 顯示請先手動開啟一次 `yt2mp3-lite.exe`
