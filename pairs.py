"""ราคาตรงของแต่ละคู่เงิน (Exalted / Chaos / Divine) เหมือนหน้าค้าเงินตราในเกม
ราคาหลักของ poe.ninja มาจากคู่ที่ซื้อขายมากสุดแล้วแปลงหน่วย จึงอาจห่างจากราคาที่ขายเป็น Exalted ได้มาก"""
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

import ninja

KEEP, LIMIT = 600, 40
MONEY = ("exalted", "chaos", "divine")


def read(d):
    """-> {เงิน: [ราคาต่อชิ้น, มูลค่าที่ซื้อขายใน 1 วัน (divine)]}"""
    return {p["id"]: [p["rate"], p.get("volumePrimaryValue") or 0] for p in d.get("pairs") or [] if p.get("id") in MONEY and p.get("rate")}


class Pairs:
    def __init__(self):
        self.hit = {}       # (ลีก, คีย์) -> (เวลา, ผล)

    def _one(self, league, key):
        old = self.hit.get((league, key))
        if old and time.time() - old[0] < KEEP:
            return key, old[1]
        cat, name = key.split(":", 1)
        q = urllib.parse.urlencode({"league": league, "type": cat, "id": name})
        try:
            r = read(ninja.get_json(f"{ninja.BASE}/economy/exchange/current/details?{q}"))
        except Exception as e:  # noqa: BLE001 - ชิ้นเดียวพลาดต้องไม่ล้มทั้งชุด
            print("pairs failed:", ascii(e))
            return key, old and old[1]
        self.hit[league, key] = (time.time(), r)
        return key, r

    def get(self, league, keys, known):
        """known = คีย์ของหมวดแลกเงินตราที่มีจริง กันเรียกอย่างอื่น"""
        want = [k for k in dict.fromkeys(keys) if k in known][:LIMIT]
        with ThreadPoolExecutor(4) as ex:
            return {k: r for k, r in ex.map(lambda k: self._one(league, k), want) if r}
