"""เก็บราคาวันละค่าต่อชิ้นไว้เอง (poe.ninja ให้ย้อนหลังแค่ 7 วัน)"""
import json
import re
import threading
import time
from pathlib import Path

KEEP = 200      # วัน


def spark_days(item, today):
    """กราฟ 7 วันของ poe.ninja (% สะสม) -> [[วัน, ราคา]] ใช้เติมวันก่อนที่จะเริ่มเก็บเอง"""
    ch, sp = item.get("ch"), item.get("sp") or []
    if ch is None or ch <= -100:
        return []
    base, n = item["v"] / (1 + ch / 100), len(sp)
    return [[today - (n - 1 - k), base * (1 + p / 100)] for k, p in enumerate(sp[:-1]) if p is not None]


class History:
    def __init__(self, folder):
        self.dir, self.lock, self.data = Path(folder), threading.Lock(), {}

    def _file(self, league):
        return self.dir / (re.sub(r"\W+", "_", league) + ".json")

    def _get(self, league):
        if league not in self.data:
            try:
                self.data[league] = json.loads(self._file(league).read_text(encoding="utf-8"))
            except (OSError, ValueError):
                self.data[league] = {}
        return self.data[league]

    def record(self, league, items, now=None):
        today = int((now or time.time()) // 86400)
        with self.lock:
            d = self._get(league)
            for i in items:
                old = d.get(i["k"], [])
                have = {p[0] for p in old}
                rows = old + [p for p in spark_days(i, today) if p[0] not in have]
                rows = [p for p in rows if today - KEEP < p[0] < today] + [[today, i["v"]]]
                d[i["k"]] = [[a, float(f"{b:.5g}")] for a, b in sorted(rows)]
            self.dir.mkdir(parents=True, exist_ok=True)
            tmp = self._file(league).with_suffix(".tmp")
            tmp.write_text(json.dumps(d, separators=(",", ":")), encoding="utf-8")
            tmp.replace(self._file(league))

    def get(self, league, keys):
        with self.lock:
            d = self._get(league)
            return {k: d[k] for k in keys if k in d}
