"""ข้อมูลฐานไอเทม mod และคำอธิบายของคราฟ จาก RePoE (แกะจากไฟล์เกม) เช็กเวอร์ชันใหม่เอง แล้วย่อเก็บไว้ในเครื่อง"""
import json
import re
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from pathlib import Path

from ninja import clean

BASE = "https://repoe-fork.github.io/poe2/"
UA = {"User-Agent": "poe2-ninja-th/1.0"}
CHECK = 6 * 3600        # เช็กเวอร์ชันใหม่ทุก 6 ชั่วโมง
SKIP_CLASS = {"HiddenItem", "FishingRod", "TrapTool"}


def _open(path, method="GET"):
    return urllib.request.urlopen(urllib.request.Request(BASE + path, headers=UA, method=method), timeout=60)


def stamp(fmt):
    with _open("version.txt") as r:
        patch = r.read().decode().strip()
    with _open("mods.min.json", "HEAD") as r:
        date = r.headers.get("Last-Modified") or ""
    return {"patch": patch, "date": parsedate_to_datetime(date).timestamp() if date else 0, "format": fmt}


def _load(name, optional=()):
    try:
        with _open(name) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404 and name in optional:      # ไฟล์เสริมถูกถอดออก: ส่วนอื่นต้องอัปเดตต่อได้
            print("optional game file missing:", name)
            return {}
        raise


# แท็กภายในที่เกมไม่ได้โชว์เป็นชนิดของ mod
MAYBE = {"corrupt", "blood", "special", "words", "forms", "marks"}       # ของเฉพาะลีก อาจถูกตัดออกจากเกม ไม่ใช่ข้อมูลเสีย
HIDDEN = {"has_attack_mod", "flat_life_regen", "dot_multi", "drop"}


def compact(raw_mods, raw_items):
    mods, corrupt, blood = [], [], []
    for n, v in raw_mods.items():
        spawn = [[w["tag"], w["weight"]] for w in v.get("spawn_weights", [])]
        if v.get("text") and v.get("domain") in ("item", "misc", "conquerors") and any(w > 0 for _, w in spawn):
            row = {"t": clean(v["text"]), "x": v.get("groups") or [v.get("type")], "w": spawn}
            if v["generation_type"] == "corrupted":      # Enchant จาก Vaal Orb; u = ค่าหลังใช้ Orb of Sacrifice, j = ของจิวเวล
                up = (raw_mods.get(n.replace("Corruption", "CorruptionUpgrade", 1)) or {}).get("text")
                corrupt.append({**row, **({"u": clean(up)} if up else {}), **({"j": 1} if v["domain"] == "misc" else {})})
            elif v["domain"] == "conquerors" and v["generation_type"] == "suffix":      # Bloodforged จาก Bloodmark
                blood.append({**row, "f": v.get("type") or n, "g": "s", "l": v.get("required_level", 0), "k": []})
        if v.get("domain") not in ("item", "desecrated", "misc") or v.get("generation_type") not in ("prefix", "suffix") or v.get("is_essence_only"):
            continue
        if any(w["weight"] > 0 for w in v.get("spawn_weights", [])):
            tags = v.get("implicit_tags") or []
            lich = next((t[:-4] for t in tags if t in ("amanamu_mod", "kurgal_mod", "ulaman_mod")), None)
            mods.append({"f": v.get("type") or v["groups"][0], "x": v.get("groups") or [v.get("type")], "g": v["generation_type"][0],
                         "l": v.get("required_level", 0), "t": clean(v.get("text")),
                         "w": [[w["tag"], w["weight"]] for w in v["spawn_weights"]],
                         "k": [t for t in tags if t not in HIDDEN and not t.endswith("_mod")],      # ชนิดของ mod (life, fire, ...)
                         **({"d": 1} if v["domain"] == "desecrated" else {}), **({"h": lich} if lich else {})})
    # แท็กที่ไม่มีฐานไอเทมไหนมี = mod จากระบบพิเศษ (เช่น Genesis Tree) ออกจาก Orb ไม่ได้; แท็กที่แอปยังไม่รู้จักจะขึ้นเป็นหมวดใหม่ (js/craft.js)
    normal = {t for v in raw_items.values() for t in v.get("tags") or []}
    special = sorted({t for m in mods for t, w in m["w"] if w > 0} - normal)
    bases, items = {}, {}
    for v in raw_items.values():
        if v.get("release_state") != "released":
            continue
        name, desc = v.get("name"), clean((v.get("properties") or {}).get("description"))
        jewel = v.get("item_class") == "Jewel"
        if (jewel or v.get("domain") == "item" and v["item_class"] not in SKIP_CLASS and "not_for_sale" not in v["tags"]) and name and "DNT" not in name:
            bases.setdefault(name, {"n": name, "c": v["item_class"], "t": v["tags"], "l": v.get("drop_level", 0),
                                    "i": [clean(raw_mods[i].get("text")) for i in v.get("implicits", []) if (raw_mods.get(i) or {}).get("text")]})
        # ของที่แก้ mod บนไอเทมได้: ใช้บอกว่ามีของคราฟใหม่หรือกฎเปลี่ยน
        if v.get("item_class") in ("StackableCurrency", "Omen") and name and re.search(r"modif|Exalted|Chaos Orb|Essence|Desecrat|Sanctif", desc, re.I):
            items[name] = " ".join(desc.split())
    return {"bases": sorted(bases.values(), key=lambda b: (b["c"], b["l"], b["n"])), "mods": mods, "corrupt": corrupt, "blood": blood, "special": special, "items": items}


class GameData:
    """fmt = เลขรูปแบบไฟล์ย่อ เปลี่ยนโครงสร้างแล้วต้องเพิ่ม"""

    def __init__(self, folder, name="craft", fmt=5, sources=("mods.min.json", "base_items.min.json"), build=compact, optional=()):
        self.optional = optional
        self.file, self.fmt, self.sources, self.build = Path(folder) / f"{name}.json", fmt, sources, build
        self.lock = threading.Lock()
        self.data, self.checked = None, 0

    def get(self):
        with self.lock:
            if self.data and time.time() - self.checked < CHECK:
                return self.data
            if self.data is None:
                try:
                    self.data = json.loads(self.file.read_text(encoding="utf-8"))
                    if self.data["stamp"]["format"] != self.fmt:
                        self.data = None
                except (OSError, ValueError, KeyError):
                    self.data = None
            try:
                new = stamp(self.fmt)
                if self.data is None or self.data["stamp"] != new:
                    with ThreadPoolExecutor(4) as ex:
                        d = self.build(*ex.map(lambda n: _load(n, self.optional), self.sources))
                    if not all(v for k, v in d.items() if k not in MAYBE):
                        raise ValueError("ข้อมูลเกมว่างเปล่า รูปแบบอาจเปลี่ยน")
                    self.data = {"stamp": new, **d}
                    self.file.parent.mkdir(parents=True, exist_ok=True)
                    self.file.write_text(json.dumps(self.data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
                self.checked = time.time()
            except Exception as e:  # noqa: BLE001
                if self.data is None:
                    raise
                print("game data check failed, using cached copy:", ascii(e))
                self.checked = time.time() - CHECK + 300
            return self.data
