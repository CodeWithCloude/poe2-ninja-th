"""รายชื่อหมวดราคาจากเมนูของ poe.ninja: หมวดใหม่ขึ้นในแอปเอง ไม่ต้องรออัปเดตแอป
เมนูอยู่ในไฟล์ .mjs ของหน้าเว็บ (ชื่อไฟล์เปลี่ยนทุกครั้งที่เว็บอัปเดต) จึงไล่หาจากหน้าเศรษฐกิจ อ่านเป็นข้อความเท่านั้น ไม่รันโค้ด"""
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PAGE = "https://poe.ninja/poe2/economy/{}/currency"
ASSETS = "https://assets.poe.ninja/"
UA = {"User-Agent": "poe2-ninja-th/1.0"}
CHECK, RETRY = 24 * 3600, 3600
MAX_FILES = 150
NEED = {"Currency", "UncutGems", "UniqueWeapons"}      # มีครบ = เมนูของ POE2 จริง ไม่ใช่ของ POE1


def _text(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read(3_000_000).decode("utf-8", "replace")


def parse(js):
    """-> [[รหัส, "exchange" | "stash", ชื่ออังกฤษ]] หรือ None ถ้าไม่ใช่ไฟล์เมนู"""
    out = []
    for part in js.split("availableViews:")[1:]:
        view = re.match(r"\[[`\"'](exchange|stash)[`\"']", part)
        kind = re.search(r"\btype:[`\"'](\w{1,40})[`\"']", part)
        name = re.search(r"\bmessage:[`\"']([^`\"'<>]{1,60})[`\"']", part)
        if view and kind and "hideFromSidebar:!0" not in part[:kind.start()]:
            out.append([kind[1], view[1], name[1] if name else kind[1]])
    return out if len(out) >= 10 and NEED <= {c[0] for c in out} else None


def find(league_url):
    html, seen = _text(PAGE.format(urllib.parse.quote(league_url))), set()
    todo = re.findall(re.escape(ASSETS) + r"[\w./-]+\.mjs", html)
    while todo and len(seen) < MAX_FILES:
        new = [u for u in dict.fromkeys(todo) if u not in seen and u.startswith(ASSETS)][:MAX_FILES - len(seen)]
        seen.update(new)
        with ThreadPoolExecutor(6) as ex:
            texts = list(ex.map(_text, new))
        for t in texts:
            if "availableViews:" in t and (m := parse(t)):
                return m
        todo = [urllib.parse.urljoin(u, m) for u, t in zip(new, texts) for m in re.findall(r"[\"'`](\./[\w.-]+\.mjs)[\"'`]", t)]
    raise ValueError("ไม่พบเมนูในหน้าเว็บ")


class Menu:
    """default = หมวดที่รู้จักตอนออกแอป ใช้เมื่ออ่านเมนูไม่ได้และไม่เคยอ่านได้มาก่อน"""

    def __init__(self, folder, default):
        self.file, self.list, self.next, self.busy = Path(folder) / "menu.json", default, 0, threading.Lock()
        try:
            d = json.loads(self.file.read_text(encoding="utf-8"))
            if NEED <= {c[0] for c in d["list"]}:
                # แอปรุ่นใหม่อาจรู้จักหมวดมากกว่าที่จำไว้ -> เช็กใหม่ทันที
                self.list, self.next = d["list"], d["at"] + CHECK if {c[0] for c in default} <= {c[0] for c in d["list"]} else 0
        except (OSError, ValueError, KeyError, TypeError, IndexError):
            pass

    def check(self, league_url):
        """เรียกได้บ่อย ๆ จากลูปเบื้องหลัง ทำจริงวันละครั้ง"""
        if time.time() < self.next or not self.busy.acquire(blocking=False):
            return
        try:
            self.list = find(league_url)
            self.next = time.time() + CHECK
            self.file.parent.mkdir(parents=True, exist_ok=True)
            self.file.write_text(json.dumps({"at": time.time(), "list": self.list}, ensure_ascii=False), encoding="utf-8")
        except Exception as e:  # noqa: BLE001 - อ่านเมนูไม่ได้ก็ใช้รายชื่อเดิมต่อ
            print("menu check failed:", ascii(e))
            self.next = time.time() + RETRY
        finally:
            self.busy.release()
