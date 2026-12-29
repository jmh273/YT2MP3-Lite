"""Entry point for the bundled exe.

When invoked as `yt2mp3-lite.exe`, this module starts uvicorn against `main:app`
and (optionally) opens the user's browser to the app URL.

In dev (`python -m uvicorn main:app --reload`) this file is not used.
"""
import os
import sys
import webbrowser

import native_host


def _health_check() -> int:
    """Smoke check used by CI: print version and exit 0 without binding any port."""
    import main
    print(main.__version__)
    return 0


def main() -> int:
    if "--health-check" in sys.argv:
        return _health_check()
    # Chrome 插件叫起：要在 import uvicorn 之前處理，stdout 只能有協定內容
    if native_host.is_native_call(sys.argv):
        return native_host.run_host()
    if "--register-extension" in sys.argv:
        print(native_host.register())
        return 0
    if "--unregister-extension" in sys.argv:
        native_host.unregister()
        return 0

    import uvicorn

    if getattr(sys, "frozen", False):
        try:
            native_host.register()
        except OSError as e:
            print(f"[警告] Chrome 插件登錄失敗，插件無法自動開啟本程式：{e}", flush=True)

    host = os.environ.get("YT2MP3_LITE_HOST", "127.0.0.1")
    port = int(os.environ.get("YT2MP3_LITE_PORT", "8010"))
    open_browser = os.environ.get("YT2MP3_LITE_NO_BROWSER", "") == ""

    if open_browser:
        try:
            webbrowser.open(f"http://{host}:{port}/")
        except Exception:
            pass  # 沒瀏覽器不是 fatal

    uvicorn.run("main:app", host=host, port=port, log_level="info")
    return 0


if __name__ == "__main__":
    sys.exit(main())
