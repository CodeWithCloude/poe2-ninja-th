"""แอป Windows: เปิดเซิร์ฟเวอร์ในตัว แล้วแสดงหน้าเดิมในหน้าต่างของแอปเอง"""
import ctypes
import threading
import urllib.request

import webview

import server

TITLE = "POE2 เช็กราคา"
APP_ID = "CodeWithCloude.POE2NinjaTH"
user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32


class Api:
    """เรียกจากหน้าเว็บผ่าน window.pywebview.api"""

    def __init__(self):
        self._window = None
        self._tray = None

    def pin(self, on):
        # ตั้งค่าหน้าต่างหลังตอบกลับหน้าเว็บแล้ว ไม่งั้นสองฝั่งรอกันเอง
        threading.Timer(0.1, setattr, (self._window, "on_top", bool(on))).start()

    def notify(self, title, text):
        import clr
        clr.AddReference("System.Windows.Forms")
        clr.AddReference("System.Drawing")
        from System.Drawing import Icon, SystemIcons
        from System.Windows.Forms import NotifyIcon, ToolTipIcon
        if self._tray is None:
            self._tray = NotifyIcon()
            ico = server.ROOT / "app.ico"
            self._tray.Icon = Icon(str(ico)) if ico.is_file() else SystemIcons.Information
            self._tray.Text = TITLE
        self._tray.Visible = True
        self._tray.ShowBalloonTip(10000, str(title)[:60], str(text)[:250], getattr(ToolTipIcon, "None"))

    def _close(self):
        if self._tray is not None:
            self._tray.Visible = False
            self._tray.Dispose()


def focus_running():
    h = user32.FindWindowW(None, TITLE)
    if h:
        user32.ShowWindow(h, 9)
        user32.SetForegroundWindow(h)


def start_server():
    """คืน True ถ้าหน้าเว็บของโปรแกรมนี้พร้อมใช้ที่พอร์ตประจำ (รวมกรณีเปิด server.py ค้างไว้)"""
    try:
        srv = server.Server(("127.0.0.1", server.PORT), server.Handler)
    except OSError:
        try:
            with urllib.request.urlopen(server.URL, timeout=5) as r:
                return TITLE in r.read().decode("utf-8", "replace")
        except OSError:
            return False
    threading.Thread(target=server.ninja.loop, daemon=True).start()
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return True


def main():
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    kernel32.CreateMutexW(None, False, APP_ID)
    if kernel32.GetLastError() == 183:      # เปิดอยู่แล้ว
        return focus_running()
    if not start_server():
        user32.MessageBoxW(None, f"พอร์ต {server.PORT} ถูกโปรแกรมอื่นใช้อยู่ ปิดโปรแกรมนั้นแล้วเปิดใหม่", TITLE, 0x10)
        return None
    api = Api()
    api._window = webview.create_window(TITLE, server.URL, js_api=api, width=1180, height=820, min_size=(420, 500),
                                        background_color="#202729", text_select=True)
    api._window.events.closed += api._close
    icon = server.ROOT / "app.ico"
    webview.start(private_mode=False, storage_path=str(server.USER / "webview"), icon=str(icon) if icon.is_file() else None)
    return None


if __name__ == "__main__":
    main()
