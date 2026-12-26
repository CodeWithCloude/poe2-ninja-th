"""แคปจอ -> ชื่อที่อ่านได้ (OCR) + ไอเทมที่รูปตรงกัน; ราคาและการจับคู่ชื่อทำที่ js/match.js"""
import base64
import io
import itertools
import threading

from PIL import Image

import icons
import ocr
import rate


class Scanner:
    def __init__(self, folder):
        self.icons, self.shots, self.ids = icons.Icons(folder), {}, itertools.count(1)

    def warm(self, _league, items):
        """มีราคาใหม่ -> เตรียมรูปไอเทมไว้เบื้องหลัง"""
        urls = [i["img"] for i in items if i.get("img")]
        threading.Thread(target=self.icons.load, args=(urls,), daemon=True).start()

    def add(self, png, height=0, at=None, strip=None):
        """png = ภาพที่ครอบมา, height = ความสูงจอ (ใช้รู้ขนาดช่องเก็บของ), at = จุดที่คลิกในภาพ, strip = แถบอัตราตลาดของทั้งจอ (rate.py)"""
        im = Image.open(io.BytesIO(png))
        if im.width * im.height > 40_000_000:
            raise ValueError("image too large")
        if not strip and im.height >= 700 and im.width > im.height * 1.3:       # วางภาพทั้งจอเข้ามา
            buf, h = io.BytesIO(), im.height
            im.convert("RGB").crop((0, round(h * rate.TOP), im.width, round(h * rate.BOTTOM))).save(buf, "PNG")
            strip = buf.getvalue()
        n = str(next(self.ids))
        self.shots = dict([*self.shots.items()][-8:])
        if strip:       # ชื่อ n + "r" ให้หน้าเว็บขอภาพไปอ่านชื่อไทยได้
            self.shots[n + "r"] = {"im": Image.open(io.BytesIO(strip)).convert("RGB"), "height": height or im.height, "png": strip}
        self.shots[n] = {"im": im.convert("RGB"), "height": height or im.height, "at": at, "png": png}
        return n

    def names(self, n):
        s = self.shots[n]
        im, at, box = s["im"], s["at"], (0, 0)
        if at:      # คลิกจุดเดียว: อ่านเฉพาะรอบ ๆ
            box = (max(0, at[0] - 420), max(0, at[1] - 330))
            im = im.crop((*box, min(im.width, at[0] + 420), min(im.height, at[1] + 330)))
        lines = ocr.read(im)
        for li in lines:
            li["x"] += box[0]
            li["y"] += box[1]
            if at:
                li["d"] = round(max(li["x"] - at[0], at[0] - li["x"] - li["w"], 0) + max(li["y"] - at[1], at[1] - li["y"] - li["h"], 0))
        return {"lines": lines, "w": s["im"].width, "h": s["im"].height, "at": at}

    def pictures(self, n, items):
        if not self.icons.im and not self.icons.todo:
            self.warm("", items())
        if self.icons.todo or not self.icons.im:
            return {"wait": self.icons.todo or 1}
        s = self.shots[n]
        im, at, box = s["im"], s["at"], (0, 0)
        if at:
            r = round(s["height"] * icons.CELL * 5)
            box = (max(0, at[0] - r), max(0, at[1] - r))
            im = im.crop((*box, min(im.width, at[0] + r), min(im.height, at[1] + r)))
        hits = self.icons.find(im, s["height"], at and (at[0] - box[0], at[1] - box[1]))
        for h in hits:
            h["x"] += box[0]
            h["y"] += box[1]
        return {"hits": hits}

    def rate(self, n):
        s = self.shots.get(n + "r")
        return rate.read(s["im"], s["height"], self.icons) if s and self.icons.im and not self.icons.todo else {}


def from_browser(body):
    """ภาพที่วางหรือเลือกจากหน้าเว็บ (data URL)"""
    return base64.b64decode(str(body["png"]).split(",")[-1], validate=True), int(body.get("height") or 0)
