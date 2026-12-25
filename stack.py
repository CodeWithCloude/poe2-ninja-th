"""อ่านจำนวนในกอง: เลขขาวมุมซ้ายบนของช่อง ฟอนต์และตำแหน่งตายตัวตามขนาดช่อง
DIGITS = รูปเลขจริงจากเกมย่อเหลือ 6x9 (เก็บจากภาพช่องเก็บของกับหน้าแลกเงินตราจริง)"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = (6, 9)
FILE = Path(__file__).with_name("digits.json")
_known = None


def glyphs(img, x, y, cell, white=205):
    """รูปเลขแต่ละหลักจากซ้ายไปขวา (ก้อนสีขาวที่สูงและอยู่ระดับเดียวกับที่เกมวาง) -> [(ภาพ, กว้าง/สูง)]"""
    z = 150 / cell
    w, h = round(cell * 0.75 * z), round(cell * 0.5 * z)
    a = np.asarray(img.resize((w, h), Image.BICUBIC, box=(max(0, x), max(0, y), max(0, x) + w / z, max(0, y) + h / z))).min(2)
    on, seen, found = a > white, np.zeros((h, w), bool), []
    for sy in range(round(h * 0.32), round(h * 0.68), 3):       # แถวที่เลขต้องพาดผ่าน
        for sx in np.flatnonzero(on[sy] & ~seen[sy]):
            if seen[sy, sx]:
                continue
            seen[sy, sx], todo, px = True, [(sy, sx)], []
            while todo:
                cy, cx = todo.pop()
                px.append((cy, cx))
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and on[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        todo.append((ny, nx))
            p = np.array(px)
            (y0, x0), (y1, x1) = p.min(0), p.max(0) + 1
            if 24 <= y1 - y0 <= 48 and 10 <= y0 <= 36 and 6 <= x1 - x0 <= 42:
                found.append((x0, x1, y0, y1))
    out, edge = [], None
    for x0, x1, y0, y1 in sorted(found):
        if (edge is None and x0 > 26) or (edge is not None and x0 - edge > 13):
            break
        edge = x1
        g = np.asarray(Image.fromarray(a[y0:y1, x0:x1]).resize(SIZE, Image.BOX), np.float32) / 255
        out.append((g, (x1 - x0) / (y1 - y0)))
    return out


def digit(g, wide):
    global _known
    if _known is None:
        _known = [(d, np.array(v, np.float32).reshape(SIZE[1], SIZE[0]) / 100, r) for d, v, r in json.loads(FILE.read_text())]
    return min(((((g - k) ** 2).mean() ** 0.5 + abs(wide - r) * 0.5, d) for d, k, r in _known), default=(9, None))


def count(img, x, y, cell):
    """จำนวนในกอง หรือ 0 = ไม่มีเลข / อ่านไม่ชัด"""
    best = ""
    for white in (205, 165):        # ไอคอนสว่างต้องใช้เกณฑ์สูง เลขที่ขอบเบลอต้องใช้เกณฑ์ต่ำ เอาผลที่ได้ครบหลักกว่า
        got = [digit(*g) for g in glyphs(img, x, y, cell, white)]
        if len(best) < len(got) <= 4 and all(e <= 0.24 for e, _ in got) and got[0][1]:
            best = "".join(str(d) for _, d in got)
    return int(best or 0)
