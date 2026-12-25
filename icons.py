"""จับคู่รูปไอเทมบนจอกับไอคอนของ poe.ninja (ไม่ต้องอ่านตัวหนังสือ ใช้ได้กับเกมทุกภาษา)
วิธี: เลื่อนไอคอนทุกอันไปทั่วภาพย่อเพื่อหาจุดที่คล้าย แล้วเทียบละเอียดเฉพาะจุดนั้น (masked normalized correlation)"""
import base64
import hashlib
import json
import os
import re
import threading
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", str(max(2, (os.cpu_count() or 4) // 4)))      # เกมเปิดอยู่ อย่าแย่งทุกคอร์
import numpy as np  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402

UA = {"User-Agent": "poe2-ninja-th/1.0"}
CELL = 52.6 / 1080      # ขนาดช่องเก็บของในเกม ต่อความสูงจอ
EDGE = 40
FINE = 32               # พิกเซลต่อช่องตอนเทียบละเอียด
ACCEPT = 0.77           # วัดจากช่องเก็บของจำลอง: ถูก ~94% ผิด ~2%
ACCEPT_ODD = 0.85       # ขนาดอื่นที่ไม่ใช่ช่องเก็บของในเกม (หน้าเว็บ แท็บช่องเล็ก) ต้องเหมือนกว่า
HOSTS = ("https://assets.poe.ninja/", "https://web.poecdn.com/")


def cells(url, size):
    """ไอคอนกว้างกี่ช่อง สูงกี่ช่อง"""
    m = re.search(r"/gen/image/([A-Za-z0-9_-]+)/", url)
    if m:
        try:
            d = json.loads(base64.urlsafe_b64decode(m.group(1) + "=" * (-len(m.group(1)) % 4)))[2]
            return int(d["w"]), int(d["h"])
        except (ValueError, KeyError, IndexError, TypeError):
            pass
    return max(1, round(size[0] / 78)), max(1, round(size[1] / 78))


def _norm(im, w, h):
    """-> (T' ปรับค่าเฉลี่ย 0 ความยาว 1, หน้ากาก) ขนาด h*w*3"""
    a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32)
    m = np.repeat((a[..., 3:] > 110).astype(np.float32), 3, axis=2)
    n = m.sum()
    if n < 60:
        return None
    t = a[..., :3] * m
    t = (t - t.sum() / n) * m
    s = np.sqrt((t * t).sum())
    return (t / s, m) if s > 1 else None


class Icons:
    def __init__(self, folder):
        self.dir, self.lock = Path(folder), threading.Lock()
        self.im, self.coarse, self.fine, self.todo = {}, {}, {}, 0

    def _file(self, url):
        return self.dir / (hashlib.sha1(url.encode()).hexdigest()[:20] + ".img")

    def _one(self, url):
        f = self._file(url)
        try:
            if not f.is_file():
                with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                    data = r.read(2_000_000)
                tmp = f.with_suffix(".tmp")
                tmp.write_bytes(data)
                tmp.replace(f)
            im = Image.open(f).convert("RGBA")
            im.load()
            return url, im, cells(url, im.size)
        except (OSError, ValueError):
            f.unlink(missing_ok=True)
            return url, None, None

    def load(self, urls):
        """โหลดไอคอนที่ยังไม่มี (ครั้งแรกดาวน์โหลด ครั้งต่อไปอ่านจากเครื่อง)"""
        with self.lock:      # find() ใช้กุญแจเดียวกัน จึงไม่ชนกัน
            want = [u for u in dict.fromkeys(urls) if u and u.startswith(HOSTS) and u not in self.im]
            if not want:
                return
            self.dir.mkdir(parents=True, exist_ok=True)
            self.todo = len(want)
            with ThreadPoolExecutor(8) as ex:
                for url, im, wh in ex.map(self._one, want):
                    self.todo -= 1
                    if im:
                        self.im[url] = (im, wh)
            self.todo, self.coarse = 0, {}

    def _coarse(self, wh):
        if wh not in self.coarse:
            c = 12 if wh[0] * wh[1] <= 2 else 6
            urls, ts, ms = [], [], []
            for u, (im, x) in self.im.items():
                r = _norm(im, wh[0] * c, wh[1] * c) if x == wh else None
                if r:
                    urls.append(u)
                    ts.append(r[0].ravel())
                    ms.append(r[1].ravel())
            self.coarse[wh] = (c, urls, np.array(ts, np.float32), np.array(ms, np.float32))
        return self.coarse[wh]

    def _fine(self, u, w, h):
        if u not in self.fine:
            r = _norm(self.im[u][0], w, h)
            self.fine[u] = r and (r[0].ravel(), r[1].ravel(), float(r[1].sum()))
        return self.fine[u]

    def _peaks(self, img, cell):
        """จุดที่น่าจะใช่จากภาพย่อ -> [(คะแนน, x, y, ขนาด, [url])] หน่วยพิกเซลของภาพเดิม"""
        out = []
        for wh in sorted({x for _, x in self.im.values()}):
            c, urls, T, M = self._coarse(wh)
            f, tw, th = c / cell, wh[0] * c, wh[1] * c
            W, H = round(img.width * f), round(img.height * f)
            if not urls or W < tw or H < th:
                continue
            a = np.asarray(img.resize((W, H), Image.BOX), np.float32)
            win = np.lib.stride_tricks.sliding_window_view(a, (th, tw), axis=(0, 1)).transpose(0, 1, 3, 4, 2)
            ny, nx = win.shape[:2]
            n = M.sum(1)
            best, who = np.empty((ny, nx), np.float32), np.empty((ny, nx, 6), np.int32)
            step = max(1, 4_000_000 // (nx * T.shape[1]))
            for y in range(0, ny, step):
                P = win[y:y + step].reshape(-1, T.shape[1])
                s1 = P @ M.T
                var = (P * P) @ M.T - s1 * s1 / n
                sc = (P @ T.T) / np.sqrt(np.maximum(var, n * 60))       # พื้นเรียบ ๆ ไม่นับ
                k = np.argpartition(-sc, min(5, sc.shape[1] - 1), axis=1)[:, :6]
                if k.shape[1] < 6:
                    k = np.pad(k, ((0, 0), (0, 6 - k.shape[1])), mode="edge")
                rows = P.shape[0] // nx
                who[y:y + rows] = k.reshape(rows, nx, 6)
                best[y:y + rows] = sc.max(1).reshape(rows, nx)
            r = c // 3
            for y, x in zip(*np.where(best > 0.55)):
                if best[y, x] >= best[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1].max():
                    out.append((float(best[y, x]), x / f, y / f, wh, [urls[i] for i in dict.fromkeys(who[y, x])]))
        return sorted(out, key=lambda p: -p[0])[:160]

    def _refine(self, img, cell, peak):
        """เทียบละเอียดสองรอบ: หาตำแหน่ง แล้วขยับทีละเศษพิกเซลรอบตำแหน่งนั้น; img มีขอบ EDGE เผื่อไว้แล้ว"""
        _, x, y, wh, urls = peak
        f, tw, th, pad = FINE / cell, wh[0] * FINE, wh[1] * FINE, 4
        big = 1 if tw * th <= 4 * FINE * FINE else 2

        def score(x0, y0, pad, step, urls):
            box = (EDGE + x0 - pad / f, EDGE + y0 - pad / f, EDGE + x0 + (tw + pad) / f, EDGE + y0 + (th + pad) / f)
            a = np.asarray(img.resize((tw + 2 * pad, th + 2 * pad), Image.BICUBIC, box=box), np.float32)
            win = np.lib.stride_tricks.sliding_window_view(a, (th, tw), axis=(0, 1))[::step, ::step].transpose(0, 1, 3, 4, 2)
            nx = win.shape[1]
            P = win.reshape(win.shape[0] * nx, -1)
            P2, out = P * P, []
            for u in urls:
                r = self._fine(u, tw, th)
                if r:
                    t, m, n = r
                    s1 = P @ m
                    sc = (P @ t) / np.sqrt(np.maximum(P2 @ m - s1 * s1 / n, n * 60))
                    i = int(sc.argmax())
                    out.append((float(sc[i]), u, x0 + (i % nx * step - pad) / f, y0 + (i // nx * step - pad) / f))
            return sorted(out, reverse=True)

        top = score(x, y, pad, big, urls)
        if not top or top[0][0] < 0.6:
            return 0, None, 0, 0, (0, None)
        best = {}
        for dx in (-0.5, 0, 0.5):
            for dy in (-0.5, 0, 0.5):
                for r in score(top[0][2] + dx / f, top[0][3] + dy / f, 0, 1, [t[1] for t in top[:2]]):
                    if r[0] > best.get(r[1], (0,))[0]:
                        best[r[1]] = r
        rank = sorted(best.values(), reverse=True)
        return (*rank[0], rank[1][:2] if len(rank) > 1 else (0, None))

    def find(self, img, height, at=None):
        """img = ภาพ RGB, height = ความสูงจอที่แคปมา, at = จุดที่คลิก (เอาเฉพาะชิ้นที่ทับจุดนั้น)
        -> [{"img": url, "s": คะแนน, "x","y","w","h", "alt": url ที่คล้ายจนแยกไม่ออก}]"""
        img = img.convert("RGB")
        wide = ImageOps.expand(img, EDGE)
        base, found = height * CELL, []
        tries = [[base], [base / 2], [base * k for k in (0.75, 0.87, 1.15, 1.35, 1.6, 2.1, 2.5)]]
        with self.lock:
            for group in tries:
                for cell in group:
                    if len(group) > 1 and img.width * img.height > 500_000 or cell < base and img.width * img.height > 1_000_000:       # ครอบกว้าง: ไม่ลองทุกขนาด
                        continue
                    for p in self._peaks(img, cell):
                        w, h = p[3][0] * cell, p[3][1] * cell
                        if at and not (p[1] - 6 <= at[0] <= p[1] + w + 6 and p[2] - 6 <= at[1] <= p[2] + h + 6):
                            continue
                        sc, u, x, y, alt = self._refine(wide, cell, p)
                        if sc >= (ACCEPT if cell == base else ACCEPT_ODD):
                            found.append({"img": u, "s": round(sc, 3), "x": round(x), "y": round(y), "w": round(w), "h": round(h),
                                          "alt": alt[1] if sc - alt[0] < 0.015 else None})     # รูปแทบเหมือนกัน แยกไม่ออก
                if found and img.width * img.height > 90_000:       # ภาพเล็ก: ลองทุกขนาดแล้วเอาที่เหมือนสุด
                    break
        out = []
        for f in sorted(found, key=lambda f: -f["s"] - 0.01 * (f["w"] * f["h"]) ** 0.5 / base):
            cx, cy = f["x"] + f["w"] / 2, f["y"] + f["h"] / 2
            if not any(o["x"] < cx < o["x"] + o["w"] and o["y"] < cy < o["y"] + o["h"]
                       or f["x"] < o["x"] + o["w"] / 2 < f["x"] + f["w"] and f["y"] < o["y"] + o["h"] / 2 < f["y"] + f["h"] for o in out):
                out.append(f)
        return out
