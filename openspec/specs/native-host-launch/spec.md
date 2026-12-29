# native-host-launch Specification

## Purpose

Lite 沒有開啟時，讓 Chrome 插件能透過 native messaging 自動叫起本機的 Lite，使用者不必先手動啟動程式，也不必自己設定登錄。

## Requirements

### Requirement: 自動叫起 Lite
插件要求時，若 Lite 未執行，系統 SHALL 在背景啟動 Lite，MUST NOT 另開瀏覽器分頁；Lite 已在執行時 MUST NOT 再啟動一份。被叫起的 Lite MUST 在插件或瀏覽器關閉後繼續執行。

#### Scenario: Lite 未執行
- **WHEN** 使用者按下載而 Lite 未執行
- **THEN** Lite 啟動並完成下載

#### Scenario: Lite 已執行
- **WHEN** 使用者按下載而 Lite 已在執行
- **THEN** 不會啟動第二份

### Requirement: 登錄 native host
發行版正常啟動時 SHALL 自動登錄 native host，只寫入目前使用者的設定，且只允許本插件呼叫。登錄失敗 MUST NOT 影響 Lite 啟動。SHALL 提供 `--register-extension` 與 `--unregister-extension`。

#### Scenario: 移動安裝資料夾
- **WHEN** 使用者搬移資料夾後重新開啟 Lite
- **THEN** 登錄的路徑更新為新位置
