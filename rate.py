"""อ่าน "อัตราตลาด" จากหน้าค้าเงินตราในเกม (ราคาสด ณ ตอนนั้น; poe.ninja เป็นค่าเฉลี่ยของวัน)
ยึดตำแหน่งจากไอคอนสองช่อง แล้วอ่านเลขระหว่างกลางด้วยฟอนต์ชุดเดียวกับ stack.py"""
import numpy as np
from PIL import Image

import stack

TOP, BOTTOM = 0.17, 0.27        # แถบของจอที่มีอัตราและสองช่อง ต่อความสูงจอ
GAP, MID, UP = 499, 357, 22     # ที่จอสูง 1080: ระยะระหว่างไอคอน, ไอคอนซ้ายถึงกลางตัวเลข, ตัวเลขอยู่เหนือไอคอน
ZOOM = 6


def slots(strip, height, icons):
    """ไอคอนช่อง "ที่ต้องการ" กับ "ที่มี" -> (ซ้าย, ขวา) หรือ None
    ลายพื้นหลังอาจแย่งจุดค้นหาไป เจอช่องหนึ่งแล้วจึงค้นอีกช่องเฉพาะตำแหน่งที่ควรอยู่"""
    u, best = height / 1080, None
    for h in sorted((h for h in icons.find(strip, height, shop=True) if h["shop"] and h["s"] >= 0.85), key=lambda h: -h["s"])[:4]:
        for side in (1, -1):
            x, y = h["x"] + side * GAP * u, h["y"]
            if x < 0 or x + 39 * u > strip.width:
                continue
            for m in (14, 12.4, 10.8):      # เหลื่อมทีละครึ่งพิกเซลของภาพย่อ
                box = [round(v) for v in (max(0, x - m * u), max(0, y - m * u), x + (39 + m) * u, y + (39 + m) * u)]
                for o in icons.find(strip.crop(box), height, shop=True):
                    o["x"], o["y"] = o["x"] + box[0], o["y"] + box[1]
                    if o["s"] >= 0.75 and abs(o["x"] - x) < 8 * u and abs(o["y"] - y) < 6 * u and (not best or h["s"] + o["s"] > best[0]):
                        best = (h["s"] + o["s"], (h, o) if side > 0 else (o, h))
                if best:
                    return best[1]
    return None


def _blobs(a, on):
    seen, out = np.zeros(on.shape, bool), []
    h, w = on.shape
    for sy, sx in zip(*np.where(on)):
        if seen[sy, sx]:
            continue
        seen[sy, sx], todo, px = True, [(sy, sx)], []
        while todo:
            y, x = todo.pop()
            px.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and on[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    todo.append((ny, nx))
        p = np.array(px)
        (y0, x0), (y1, x1) = p.min(0), p.max(0) + 1
        out.append((int(x0), int(y0), int(x1), int(y1)))
    return sorted(out)


def _text(a, level):
    """ภาพเทาขยายแล้ว -> "61:1" หรือ "" ถ้ามีตัวที่ไม่แน่ใจ"""
    out, dots = [], []
    for x0, y0, x1, y1 in _blobs(a, a > level):
        w, h = x1 - x0, y1 - y0
        if 60 <= h <= 90 and 16 <= w <= 76:
            err, d = stack.digit(np.asarray(Image.fromarray(a[y0:y1, x0:x1]).resize(stack.SIZE, Image.BOX), np.float32) / 255, w / h)
            if err > 0.36:
                return ""
            out.append((x0, str(d), y1))
        elif 8 <= h <= 18 and 8 <= w <= 20:
            dots.append((x0, y0, y1))
    if not out:
        return ""
    base = float(np.median([y for _, _, y in out]))
    for x, y0, y1 in dots:
        pair = any(abs(o[0] - x) < 5 and 20 < abs(o[1] - y0) < 55 for o in dots)
        if pair and y1 < base - 20:
            out.append((x, ":", 0))
        elif not pair and abs(y1 - base) < 8 and out[0][0] < x:
            out.append((x, ".", 0))
    return "".join(c for _, c, _ in sorted(out))


def number(img, x, y, height):
    """อัตราที่กึ่งกลาง x, ขอบบนของไอคอน y -> (ต้องการ, มี) หรือ None"""
    u = height / 1080
    b = img.crop([round(v) for v in (x - 88 * u, y - UP * u, x + 88 * u, y)]).convert("L")
    a = np.asarray(b.resize((round(176 * ZOOM), round(22 * ZOOM)), Image.BICUBIC))
    votes = {}
    for level in (100, 120, 140):
        p = _text(a, level).split(":")
        try:
            r = tuple(float(v) for v in p)
        except ValueError:
            continue
        if len(r) == 2 and min(r) > 0:
            votes[r] = votes.get(r, 0) + 1
    best = max(votes, key=votes.get, default=None)
    return best if best and votes[best] >= 2 else None


def read(strip, height, icons):
    """strip = แถบ TOP..BOTTOM ของจอ -> {"rate": [ต้องการ, มี], "hits": [ไอคอนซ้าย, ขวา]} หรือ {}"""
    two = slots(strip, height, icons)
    r = two and number(strip, two[0]["x"] + MID * height / 1080, two[0]["y"], height)
    return {"rate": r, "hits": two} if r else {}
