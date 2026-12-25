"""อัปเดตตัวแอปจาก GitHub Releases: เช็กเอง ผู้ใช้กดปุ่มเดียว ดาวน์โหลด ตรวจ sha256 แล้วสลับโฟลเดอร์ตอนแอปปิด"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

VERSION = "1.2.0"       # ต้องตรงกับชื่อ tag ของ Release (v1.1.0)
REPO = "CodeWithCloude/poe2-ninja-th"
NAME = "POE2 Price Check"
LATEST = f"https://api.github.com/repos/{REPO}/releases/latest"
ASSETS = f"https://github.com/{REPO}/releases/download/"
UA = {"User-Agent": "poe2-ninja-th/" + VERSION}
CHECK = 6 * 3600

# รอแอปปิด -> เก็บของเดิมไว้ -> ย้ายของใหม่เข้าแทน; พลาดเมื่อไรเอาของเดิมคืน แล้วเปิดแอปเสมอ (ข้อความในไฟล์เป็น ASCII เพราะ PowerShell 5 อ่าน UTF-8 เพี้ยน)
SWAP = r"""param([int]$ProcId, [string]$New, [string]$Target, [string]$Exe)
$old = "$Target.old"
try { Wait-Process -Id $ProcId -Timeout 60 -ErrorAction Stop } catch { if (Get-Process -Id $ProcId -ErrorAction SilentlyContinue) { exit 1 } }
if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force -ErrorAction SilentlyContinue }
$moved = $false
foreach ($i in 1..40) { try { [IO.Directory]::Move($Target, $old); $moved = $true; break } catch { Start-Sleep -Milliseconds 500 } }
if ($moved) {
  try { [IO.Directory]::Move($New, $Target) } catch { if (-not (Test-Path -LiteralPath $Target)) { [IO.Directory]::Move($old, $Target) } }
}
Start-Process -FilePath (Join-Path $Target $Exe) -WorkingDirectory $Target
if ($moved) { Start-Sleep 3; Remove-Item -LiteralPath $old -Recurse -Force -ErrorAction SilentlyContinue }
"""


def key(v):
    return tuple(int(x) for x in re.findall(r"\d+", v)[:3])


class Updater:
    def __init__(self, folder=None, quit_app=lambda: None):
        """folder = โฟลเดอร์ที่แอปติดตั้งอยู่; None = รันจากโค้ด ไม่มีอะไรให้อัปเดต"""
        self.folder = Path(folder) if folder else None
        self.quit_app, self.lock = quit_app, threading.Lock()
        self.latest, self.checked, self.state, self.done = None, 0, "", 0

    def check(self):
        with self.lock:
            if time.time() - self.checked < CHECK:
                return
            self.checked = time.time()
            try:
                with urllib.request.urlopen(urllib.request.Request(LATEST, headers={**UA, "Accept": "application/vnd.github+json"}), timeout=15) as r:
                    d = json.load(r)
                a = next(a for a in d["assets"] if a["name"].endswith(".zip"))
                if not a["browser_download_url"].startswith(ASSETS) or not (a.get("digest") or "").startswith("sha256:"):
                    raise ValueError("unexpected asset")
                self.latest = {"v": d["tag_name"].lstrip("v"), "url": a["browser_download_url"], "size": a["size"], "sha": a["digest"][7:]}
            except (OSError, ValueError, KeyError, StopIteration) as e:
                print("update check failed:", ascii(e))
                self.checked = time.time() - CHECK + 900

    def info(self):
        if self.folder:
            self.check()
        new = self.folder and self.latest and key(self.latest["v"]) > key(VERSION)
        return {"v": VERSION, "new": self.latest["v"] if new else None, "state": self.state, "done": self.done,
                "page": f"https://github.com/{REPO}/releases"}

    def start(self):
        if self.info()["new"] and self.state not in ("load", "swap"):
            self.state, self.done = "load", 0
            threading.Thread(target=self._run, daemon=True).start()

    def _run(self):
        try:
            self.swap(self.fetch())
            self.state = "swap"
            self.quit_app()
        except Exception as e:  # noqa: BLE001 - พลาดตรงไหนแอปเดิมต้องใช้ต่อได้
            print("update failed:", ascii(e))
            self.state = "fail"

    def fetch(self):
        """ดาวน์โหลด + ตรวจ + แตกไฟล์ไว้ข้างโฟลเดอร์แอป (ไดรฟ์เดียวกัน ย้ายได้ทันที) -> โฟลเดอร์แอปตัวใหม่"""
        work = self.folder.with_name(self.folder.name + ".update")
        shutil.rmtree(work, ignore_errors=True)
        work.mkdir()
        z, h = work / "app.zip", hashlib.sha256()
        with urllib.request.urlopen(urllib.request.Request(self.latest["url"], headers=UA), timeout=60) as r, open(z, "wb") as f:
            got = 0
            while part := r.read(1 << 18):
                got += len(part)
                if got > self.latest["size"]:
                    raise ValueError("too large")
                h.update(part)
                f.write(part)
                self.done = round(got / self.latest["size"] * 100)
        if h.hexdigest() != self.latest["sha"]:
            raise ValueError("checksum mismatch")
        with zipfile.ZipFile(z) as zf:
            zf.extractall(work)
        z.unlink()
        if not (work / NAME / f"{NAME}.exe").is_file():
            raise ValueError("app missing in zip")
        return work / NAME

    def swap(self, new):
        script = new.parent / "swap.ps1"
        script.write_text(SWAP, encoding="ascii")
        subprocess.Popen(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", str(script),
                          "-ProcId", str(os.getpid()), "-New", str(new), "-Target", str(self.folder), "-Exe", f"{NAME}.exe"],
                         cwd=str(self.folder.parent), creationflags=subprocess.CREATE_NO_WINDOW, close_fds=True)


def installed():
    """โฟลเดอร์ของ .exe ที่กำลังรัน; เก็บกวาดของค้างจากการอัปเดตรอบก่อน"""
    if not getattr(sys, "frozen", False):
        return None
    d = Path(sys.executable).resolve().parent
    if d.name.endswith(".old"):
        return None
    shutil.rmtree(d.with_name(d.name + ".update"), ignore_errors=True)
    return d
