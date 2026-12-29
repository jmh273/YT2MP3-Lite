"""Chrome 插件的 native host：協定、叫起、登錄。登錄測試用假的 winreg，不碰真的登錄檔。"""
import base64
import hashlib
import io
import json
import pathlib
import struct
import subprocess
import sys
import types

import pytest

import native_host

REPO = pathlib.Path(__file__).resolve().parents[2]


def frame(message) -> io.BytesIO:
    data = json.dumps(message).encode()
    return io.BytesIO(struct.pack("=I", len(data)) + data)


def call(message):
    out = io.BytesIO()
    code = native_host.run_host(frame(message), out)
    out.seek(0)
    return code, native_host.read_message(out)


def test_extension_id_matches_manifest_key():
    manifest = json.loads((REPO / "extension" / "manifest.json").read_text(encoding="utf-8"))
    digest = hashlib.sha256(base64.b64decode(manifest["key"])).hexdigest()[:32]
    assert "".join(chr(ord("a") + int(c, 16)) for c in digest) == native_host.EXTENSION_ID
    background = (REPO / "extension" / "background.js").read_text(encoding="utf-8")
    assert f"'{native_host.HOST_NAME}'" in background


def test_is_native_call():
    assert native_host.is_native_call(["x.exe", native_host.ORIGIN, "--parent-window=0"])
    assert not native_host.is_native_call(["x.exe"])
    assert not native_host.is_native_call(["x.exe", "--health-check"])


@pytest.mark.parametrize("running,launches", [(False, 1), (True, 0)])
def test_start_launches_only_when_not_running(monkeypatch, running, launches):
    calls = []
    monkeypatch.setattr(native_host, "lite_running", lambda: running)
    monkeypatch.setattr(native_host, "launch_lite", lambda: calls.append(1))
    assert call({"type": "start"}) == (0, {"ok": True})
    assert len(calls) == launches


def test_launch_failure_and_bad_message_are_reported(monkeypatch):
    def boom():
        raise OSError("nope")

    monkeypatch.setattr(native_host, "lite_running", lambda: False)
    monkeypatch.setattr(native_host, "launch_lite", boom)
    assert call({"type": "start"})[1]["ok"] is False
    assert call({"type": "other"})[1]["ok"] is False
    out = io.BytesIO()
    assert native_host.run_host(io.BytesIO(b""), out) == 1


def test_launch_falls_back_when_breakaway_denied(monkeypatch):
    seen = []

    def fake_popen(args, creationflags, env, **_kw):
        seen.append((creationflags, env))
        if creationflags & subprocess.CREATE_BREAKAWAY_FROM_JOB:
            raise PermissionError

    monkeypatch.setattr(native_host.subprocess, "Popen", fake_popen)
    native_host.launch_lite()
    assert len(seen) == 2
    assert seen[1][1]["YT2MP3_LITE_NO_BROWSER"] == "1"
    assert seen[1][1]["YT2MP3_LITE_PORT"] == "8010"


def test_register_writes_manifest_and_hkcu(tmp_path, monkeypatch):
    values = {}

    class Key:
        def __init__(self, path): self.path = path
        def __enter__(self): return self
        def __exit__(self, *a): return False

    fake = types.SimpleNamespace(
        HKEY_CURRENT_USER="HKCU", REG_SZ=1,
        CreateKey=lambda root, path: Key((root, path)),
        SetValueEx=lambda key, name, _r, _t, value: values.__setitem__(key.path, value),
    )
    monkeypatch.setitem(sys.modules, "winreg", fake)

    manifest = native_host.register(tmp_path)
    data = json.loads(manifest.read_text(encoding="utf-8"))
    assert values == {("HKCU", native_host.REGISTRY_KEY): str(manifest)}
    assert data["allowed_origins"] == [native_host.ORIGIN]
    assert pathlib.Path(data["path"]).suffix == ".bat" and pathlib.Path(data["path"]).is_file()

    exe = tmp_path / "搬家後" / "yt2mp3-lite.exe"
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(exe))
    data = json.loads(native_host.register(tmp_path).read_text(encoding="utf-8"))
    assert data["path"] == str(exe)
