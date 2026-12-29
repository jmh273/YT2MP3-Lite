"""Chrome native messaging host：讓插件在 Lite 沒開時把它叫起來。

Chrome 啟動 host 時會把 `chrome-extension://<id>/` 當參數傳入，並用 stdin/stdout
交換「4 bytes 長度 + JSON」。stdout 只能有協定內容，這個模組因此不 import main，
也不 print。
"""
from __future__ import annotations

import json
import os
import pathlib
import struct
import subprocess
import sys
import urllib.request

HOST_NAME = "com.jmh273.yt2mp3_lite"
# 由 extension/manifest.json 的 key 決定；兩邊一致由 tests/test_native_host.py 守住。
EXTENSION_ID = "ldbomikgjhmjnacnggcngpchlkdfnfhg"
ORIGIN = f"chrome-extension://{EXTENSION_ID}/"
REGISTRY_KEY = rf"Software\Google\Chrome\NativeMessagingHosts\{HOST_NAME}"
PORT = 8010  # 插件的 host_permissions 寫死這個連接埠
MAX_MESSAGE = 64 * 1024


def is_native_call(argv: list[str]) -> bool:
    return any(a.startswith("chrome-extension://") for a in argv[1:])


# ── 協定 ─────────────────────────────────────────────────────────────────────
def read_message(stream) -> dict | None:
    header = stream.read(4)
    if len(header) < 4:
        return None
    (size,) = struct.unpack("=I", header)
    if size > MAX_MESSAGE:
        return None
    try:
        message = json.loads(stream.read(size).decode("utf-8"))
    except ValueError:
        return None
    return message if isinstance(message, dict) else None


def write_message(stream, message: dict) -> None:
    data = json.dumps(message).encode("utf-8")
    stream.write(struct.pack("=I", len(data)) + data)
    stream.flush()


# ── 叫起 Lite ────────────────────────────────────────────────────────────────
def lite_running() -> bool:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(f"http://127.0.0.1:{PORT}/version", timeout=1) as r:
            return "version" in json.load(r)
    except (OSError, ValueError):
        return False


def _program() -> list[str]:
    if getattr(sys, "frozen", False):
        return [sys.executable]
    return [sys.executable, str(pathlib.Path(__file__).with_name("__main__.py"))]


def launch_lite() -> None:
    env = {
        **os.environ,
        "YT2MP3_LITE_HOST": "127.0.0.1",
        "YT2MP3_LITE_PORT": str(PORT),
        "YT2MP3_LITE_NO_BROWSER": "1",
        "PYINSTALLER_RESET_ENVIRONMENT": "1",
    }
    startup = subprocess.STARTUPINFO()
    startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startup.wShowWindow = 7  # SW_SHOWMINNOACTIVE：縮到工作列，不搶焦點
    kwargs = dict(env=env, startupinfo=startup, cwd=str(pathlib.Path(_program()[-1]).parent))
    flags = subprocess.CREATE_NEW_CONSOLE
    try:
        # Chrome 若把 host 放在 job 裡，host 結束時會連帶關掉 Lite，所以要脫離
        subprocess.Popen(_program(), creationflags=flags | subprocess.CREATE_BREAKAWAY_FROM_JOB, **kwargs)
    except PermissionError:
        subprocess.Popen(_program(), creationflags=flags, **kwargs)


def run_host(stdin=None, stdout=None) -> int:
    stdin = stdin or sys.stdin.buffer
    stdout = stdout or sys.stdout.buffer
    message = read_message(stdin)
    if message is None or message.get("type") != "start":
        write_message(stdout, {"ok": False, "error": "unknown message"})
        return 1
    try:
        if not lite_running():
            launch_lite()
    except OSError as e:
        write_message(stdout, {"ok": False, "error": str(e)})
        return 1
    write_message(stdout, {"ok": True})
    return 0


# ── 登錄 ─────────────────────────────────────────────────────────────────────
def register(config_dir: pathlib.Path | None = None) -> pathlib.Path:
    """寫 host manifest 與 HKCU 登錄值，回傳 manifest 路徑。"""
    import winreg

    config_dir = config_dir or pathlib.Path.home() / ".yt2mp3-lite"
    config_dir.mkdir(parents=True, exist_ok=True)
    if getattr(sys, "frozen", False):
        path = pathlib.Path(sys.executable)
    else:
        # Chrome 只能執行 exe 或 bat，開發環境用 bat 包一層。cmd 以系統字碼頁讀 bat。
        path = config_dir / "native-host.bat"
        python, script = _program()
        path.write_text(f'@echo off\n"{python}" "{script}" %*\n', encoding="mbcs")
    manifest = config_dir / "native-host.json"
    manifest.write_text(json.dumps({
        "name": HOST_NAME,
        "description": "YT2MP3-Lite launcher",
        "path": str(path),
        "type": "stdio",
        "allowed_origins": [ORIGIN],
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, REGISTRY_KEY) as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, str(manifest))
    return manifest


def unregister() -> None:
    import winreg

    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, REGISTRY_KEY)
    except FileNotFoundError:
        pass
