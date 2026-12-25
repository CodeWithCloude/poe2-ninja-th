r"""python build.py  -> สร้าง .exe แล้วติดตั้งลง %LOCALAPPDATA%\Programs พร้อมไอคอนบนเดสก์ท็อปและ Start Menu
--no-install = สร้างอย่างเดียว · --install-only = ติดตั้งจาก dist/ ที่สร้างไว้แล้ว
--zip = ทำไฟล์สำหรับแนบ GitHub Release จาก dist/ (แอปอัปเดตตัวเองจากไฟล์นี้)
ต้องมี: pip install pywebview pyinstaller pillow numpy"""
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parent
NAME = "POE2 Price Check"


def icon():
    from PIL import Image, ImageDraw
    im = Image.new("RGBA", (256, 256))
    d = ImageDraw.Draw(im)
    d.ellipse((8, 8, 248, 248), fill="#202729", outline="#e3dccb", width=12)
    d.line([(60, 168), (108, 112), (142, 142), (196, 78)], fill="#e08a4c", width=22, joint="curve")
    for x, y in ((60, 168), (196, 78)):
        d.ellipse((x - 11, y - 11, x + 11, y + 11), fill="#e08a4c")
    im.save(ROOT / "app.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])


def build():
    # PyInstaller แค่เตือนเมื่อไม่มีโมดูล แล้วได้ .exe ที่เปิดไม่ขึ้น จึงหยุดตั้งแต่ตรงนี้
    import clr  # noqa: F401
    import webview  # noqa: F401
    import PyInstaller.__main__
    data = [a for src, dst in (("index.html", "."), ("css", "css"), ("js", "js"), ("app.ico", "."), ("digits.json", "."))
            for a in ("--add-data", f"{ROOT / src};{dst}")]
    PyInstaller.__main__.run([str(ROOT / "app.py"), "--name", NAME, "--windowed", "--noconfirm", "--clean", "--icon", str(ROOT / "app.ico"),
                              "--distpath", str(ROOT / "dist"), "--workpath", str(ROOT / "build"), "--specpath", str(ROOT / "build"), *data])


def install():
    """คัดลอกไปโฟลเดอร์โปรแกรมของผู้ใช้ + ไอคอนบนเดสก์ท็อปและ Start Menu (ข้อมูลผู้ใช้อยู่คนละที่ ไม่ถูกแตะ)"""
    target = Path(os.environ["LOCALAPPDATA"]) / "Programs" / NAME
    if target.exists():
        try:
            urllib.request.urlopen(urllib.request.Request("http://localhost:8772/api/quit", data=b"{}", method="POST"), timeout=5).close()
        except OSError:
            pass        # ไม่ได้เปิดอยู่
        for _ in range(20):
            try:
                (target / f"{NAME}.exe").unlink(missing_ok=True)    # แอปเปิดอยู่จะลบไม่ได้: หยุดก่อนไฟล์อื่นหาย
                break
            except PermissionError:
                time.sleep(0.5)
        else:
            sys.exit("ปิดแอป POE2 Price Check ก่อน (คลิกขวาไอคอนข้างนาฬิกา > ปิดโปรแกรม) แล้วรันใหม่")
        shutil.rmtree(target)
    shutil.copytree(ROOT / "dist" / NAME, target)
    q = lambda v: str(v).replace("'", "''")  # noqa: E731
    ps = ("foreach ($d in 'Desktop','Programs') { $s=(New-Object -ComObject WScript.Shell).CreateShortcut("
          f"[IO.Path]::Combine([Environment]::GetFolderPath($d), '{NAME}.lnk'));"
          f"$s.TargetPath='{q(target / (NAME + '.exe'))}'; $s.WorkingDirectory='{q(target)}'; $s.Save() }}")
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], check=True)
    print("INSTALLED", target)


def release_zip():
    from update import VERSION
    f = shutil.make_archive(str(ROOT / "dist" / f"POE2-Price-Check-v{VERSION}"), "zip", ROOT / "dist", NAME)
    print("ZIP", f)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if "--zip" in sys.argv:
        sys.exit(release_zip())
    if "--install-only" not in sys.argv:
        icon()
        build()
    if "--no-install" not in sys.argv:
        install()
