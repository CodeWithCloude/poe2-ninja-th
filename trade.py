"""รหัส mod ของเว็บเทรดทางการ (รายการสาธารณะ /api/trade2/data/stats) ใช้ทำลิงก์ค้นหาที่กรอก mod ให้แล้ว
แอปไม่ค้นหรือดึงราคาจากเว็บเทรดเอง แค่เปิดหน้าเว็บให้ผู้ใช้"""
import json
import re
import threading
import time
import urllib.request
from pathlib import Path

URL = "https://www.pathofexile.com/api/trade2/data/stats"
KEEP, RETRY = 24 * 3600, 600
KINDS = ("explicit", "implicit", "fractured", "crafted", "desecrated", "enchant")


def compact(d):
    """-> {"stats": {ประโยคอังกฤษที่แทนเลขด้วย #: [[stat_123, local]]}, "kinds": {explicit: [stat_123, ...]}}"""
    stats, kinds = {}, {}
    for g in d["result"]:
        if g.get("id") not in KINDS:
            continue
        for e in g["entries"]:
            sid = e["id"].split(".", 1)[1]
            text = e["text"]
            local = text.endswith(" (Local)")
            key = " ".join(re.sub(r"[+-]?#", "#", text.removesuffix(" (Local)")).lower().split())
            kinds.setdefault(g["id"], []).append(sid)
            row = [sid, 1 if local else 0]
            if row not in stats.setdefault(key, []):
                stats[key].append(row)
    if not stats:
        raise ValueError("trade stats empty")
    return {"stats": stats, "kinds": kinds}


class Trade:
    def __init__(self, file):
        self.file, self.lock, self.next = Path(file), threading.Lock(), 0
        try:
            self.data = json.loads(self.file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.data = None

    def get(self):
        with self.lock:
            if time.time() < self.next:
                return self.data or {"stats": {}, "kinds": {}}
            try:
                with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "poe2-ninja-th/1.0"}), timeout=30) as r:
                    self.data = compact(json.load(r))
                self.file.parent.mkdir(parents=True, exist_ok=True)
                self.file.write_text(json.dumps(self.data), encoding="utf-8")
                self.next = time.time() + KEEP
            except (OSError, ValueError, KeyError, TypeError) as e:
                print("trade stats failed:", ascii(e))
                self.next = time.time() + RETRY
            return self.data or {"stats": {}, "kinds": {}}
