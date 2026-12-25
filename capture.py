"""ปุ่มลัดทั้งเครื่อง + หน้าจอนิ่งให้ลากครอบ (ถ่ายภาพจออย่างเดียว ไม่ส่งปุ่มหรือแตะตัวเกม)"""
import ctypes
import threading
from ctypes import wintypes

user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32
KEYS = {f"F{n}": 0x6F + n for n in range(2, 11)}


class Hotkey:
    """ลงทะเบียนครั้งละปุ่ม เปลี่ยนปุ่มได้ตอนโปรแกรมเปิดอยู่"""

    def __init__(self, callback):
        self.callback, self.tid, self.key = callback, 0, ""

    def set(self, key):
        """คืน True ถ้าใช้ปุ่มนี้ได้ (key ว่าง = ปิดปุ่มลัด)"""
        if key == self.key:
            return True
        if self.tid:
            user32.PostThreadMessageW(self.tid, 0x0012, 0, 0)       # WM_QUIT
            self.tid = 0
        self.key = ""
        if key not in KEYS:
            return key == ""
        ready, ok = threading.Event(), []

        def loop():
            tid = kernel32.GetCurrentThreadId()
            good = bool(user32.RegisterHotKey(None, 1, 0x4000, KEYS[key]))
            if good:
                self.tid = tid
            ok.append(good)
            msg = wintypes.MSG()
            user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 0)   # สร้างคิวข้อความก่อนบอกว่าพร้อม
            ready.set()
            while good and user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                if msg.message == 0x0312:
                    self.callback()
            if good:
                user32.UnregisterHotKey(None, 1)

        threading.Thread(target=loop, daemon=True).start()
        ready.wait(3)
        if ok and ok[0]:
            self.key = key
        return bool(ok and ok[0])


class Overlay:
    """เรียกบนเธรดหน้าต่างเท่านั้น; done(png, ความสูงจอ, จุดคลิกหรือ None, กรอบบนจอ)"""

    def __init__(self):
        self.form = None

    def open(self, hint, done):
        if self.form is not None:
            return
        import clr
        clr.AddReference("System.Windows.Forms")
        clr.AddReference("System.Drawing")
        from System import Array, Byte
        from System.Drawing import Bitmap, Color, Font, Graphics, Pen, Rectangle, SolidBrush
        from System.Drawing.Imaging import ImageFormat, PixelFormat
        from System.IO import MemoryStream
        from System.Reflection import BindingFlags
        from System.Windows.Forms import Cursor, Cursors, Form, FormBorderStyle, FormStartPosition, Keys, MouseButtons, Screen
        area = Screen.FromPoint(Cursor.Position).Bounds
        shot = Bitmap(area.Width, area.Height, PixelFormat.Format24bppRgb)
        g = Graphics.FromImage(shot)
        g.CopyFromScreen(area.Location, type(area.Location)(0, 0), area.Size)
        g.Dispose()
        form = self.form = Form()
        form.FormBorderStyle = getattr(FormBorderStyle, "None")
        form.StartPosition, form.Bounds = FormStartPosition.Manual, area
        form.ShowInTaskbar, form.TopMost, form.KeyPreview, form.Cursor = False, True, True, Cursors.Cross
        clr.GetClrType(Form).GetProperty("DoubleBuffered", BindingFlags.NonPublic | BindingFlags.Instance).SetValue(form, True)
        shade, pen, ink, back = SolidBrush(Color.FromArgb(120, 0, 0, 0)), Pen(Color.FromArgb(227, 220, 203), 2.0), SolidBrush(Color.White), SolidBrush(Color.FromArgb(230, 24, 30, 32))
        font, st = Font("Leelawadee UI", 13.0), {"a": None, "b": None}

        def rect():
            (x0, y0), (x1, y1) = st["a"], st["b"]
            return Rectangle(min(x0, x1), min(y0, y1), abs(x1 - x0), abs(y1 - y0))

        def paint(_s, e):
            e.Graphics.DrawImageUnscaled(shot, 0, 0)
            r = rect() if st["a"] else Rectangle(0, 0, 0, 0)
            for q in ((0, 0, area.Width, r.Top), (0, r.Bottom, area.Width, area.Height - r.Bottom),
                      (0, r.Top, r.Left, r.Height), (r.Right, r.Top, area.Width - r.Right, r.Height)):
                e.Graphics.FillRectangle(shade, Rectangle(*q))
            if st["a"]:
                e.Graphics.DrawRectangle(pen, r)
            else:
                size = e.Graphics.MeasureString(hint, font)
                x = (area.Width - size.Width) / 2
                e.Graphics.FillRectangle(back, Rectangle(int(x) - 14, 26, int(size.Width) + 28, int(size.Height) + 14))
                e.Graphics.DrawString(hint, font, ink, x, 33.0)

        def close():
            if self.form is not None:
                self.form = None
                form.Close()
                form.Dispose()
                shot.Dispose()

        def down(_s, e):
            if e.Button == MouseButtons.Left:
                st["a"] = st["b"] = (e.X, e.Y)
            else:
                close()

        def move(_s, e):
            if st["a"]:
                st["b"] = (e.X, e.Y)
                form.Invalidate()

        def up(_s, e):
            if not st["a"] or e.Button != MouseButtons.Left:
                return
            r, at = rect(), None
            if r.Width < 12 or r.Height < 12:       # คลิกเฉย ๆ = ดูชิ้นที่คลิก
                at, r = st["a"], Rectangle(0, 0, area.Width, area.Height)
            r.Intersect(Rectangle(0, 0, area.Width, area.Height))
            part, ms = shot.Clone(r, shot.PixelFormat), MemoryStream()
            part.Save(ms, ImageFormat.Png)
            part.Dispose()
            png = bytes(Array[Byte](ms.ToArray()))
            near = (area.X + (at[0] if at else r.Left), area.Y + (at[1] if at else r.Top), 0 if at else r.Width, area.X, area.Y, area.Width, area.Height)
            close()
            threading.Thread(target=done, args=(png, area.Height, at, near), daemon=True).start()

        def key(_s, e):
            if e.KeyCode == Keys.Escape:
                close()

        form.Paint += paint
        form.MouseDown += down
        form.MouseMove += move
        form.MouseUp += up
        form.KeyDown += key
        form.Show()
        form.Activate()
        user32.SetForegroundWindow(form.Handle.ToInt64())
