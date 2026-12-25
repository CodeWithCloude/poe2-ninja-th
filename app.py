"""แอป Windows: เปิดเซิร์ฟเวอร์ในตัว แล้วแสดงหน้าเดิมในหน้าต่างของแอปเอง"""
import ctypes
import threading
import urllib.request

import webview

import server

TITLE = "POE2 เช็กราคา"
APP_ID = "CodeWithCloude.POE2NinjaTH" + ("" if server.PORT == 8772 else f".{server.PORT}")
user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32


class Api:
    """เรียกจากหน้าเว็บผ่าน window.pywebview.api"""

    def __init__(self):
        self._window = None
        self._tray = None
        self._stay = False      # ปิดหน้าต่างแล้วอยู่ต่อข้างนาฬิกา
        self._labels = ("Open", "Quit", "")
        self._told = False

    def pin(self, on):
        # ตั้งค่าหน้าต่างหลังตอบกลับหน้าเว็บแล้ว ไม่งั้นสองฝั่งรอกันเอง
        threading.Timer(0.1, setattr, (self._window, "on_top", bool(on))).start()

    def _ui(self, f):
        """รันบนเธรดหน้าต่าง: ไอคอนข้างนาฬิกาต้องอยู่เธรดที่รับเมาส์ได้"""
        from System import Action
        self._window.native.BeginInvoke(Action(f))

    def tray(self, stay, open_text, quit_text, note):
        self._stay, self._labels = bool(stay), (str(open_text), str(quit_text), str(note))
        self._ui(self._build_tray)

    def _build_tray(self):
        import clr
        clr.AddReference("System.Windows.Forms")
        clr.AddReference("System.Drawing")
        from System.Drawing import Icon, SystemIcons
        from System.Windows.Forms import ContextMenuStrip, NotifyIcon
        if self._tray is None:
            self._tray = NotifyIcon()
            ico = server.ROOT / "app.ico"
            self._tray.Icon = Icon(str(ico)) if ico.is_file() else SystemIcons.Information
            self._tray.Text = TITLE
            self._tray.DoubleClick += lambda *_: self._show()
            self._tray.BalloonTipClicked += lambda *_: self._show()
        menu = ContextMenuStrip()
        menu.Items.Add(self._labels[0]).Click += lambda *_: self._show()
        menu.Items.Add(self._labels[1]).Click += lambda *_: self._quit()
        self._tray.ContextMenuStrip = menu
        self._tray.Visible = True

    def _balloon(self, title, text):
        from System.Windows.Forms import ToolTipIcon
        self._build_tray()
        self._tray.ShowBalloonTip(10000, str(title)[:60], str(text)[:250], getattr(ToolTipIcon, "None"))

    def notify(self, title, text):
        self._ui(lambda: self._balloon(title, text))

    def _show(self):
        self._window.show()
        self._window.restore()
        h = user32.FindWindowW(None, TITLE)
        user32.SetForegroundWindow(h)

    def _quit(self):
        self._stay = False
        self._window.destroy()

    def _closing(self):
        """คืน False = ไม่ปิด แค่ซ่อน"""
        if not self._stay:
            return True
        self._window.hide()
        if not self._told and self._labels[2]:
            self._told = True
            self.notify(TITLE, self._labels[2])
        return False

    def _close(self):
        if self._tray is not None:
            self._tray.Visible = False
            self._tray.Dispose()


def focus_running():
    """ให้ตัวที่เปิดอยู่ (อาจซ่อนข้างนาฬิกา) แสดงหน้าต่าง"""
    user32.AllowSetForegroundWindow(-1)
    try:
        urllib.request.urlopen(urllib.request.Request(server.URL + "api/show", data=b"{}", method="POST"), timeout=5).close()
    except OSError:
        pass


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
    api._window.events.closing += api._closing
    api._window.events.closed += api._close
    server.on_show.append(api._show)
    icon = server.ROOT / "app.ico"
    webview.start(private_mode=False, storage_path=str(server.USER / "webview"), icon=str(icon) if icon.is_file() else None)
    return None


if __name__ == "__main__":
    main()
