"""ดึงราคาและความนิยมของสาย POE2 จาก JSON API ที่ poe.ninja เปิดให้ใช้ + แคช + อัปเดตเบื้องหลัง"""
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from menu import Menu

BASE = "https://poe.ninja/poe2/api"
UA = {"User-Agent": "poe2-ninja-th/1.0", "Accept": "application/json"}
REFRESH = 600       # poe.ninja ตั้งอายุข้อมูลไว้ 10 นาที ดึงถี่กว่านี้ก็ได้ข้อมูลเดิม
RETRY = 60          # ถ้ามีหมวดที่ดึงพลาด ลองใหม่หลังจากนี้
KEEP_ALIVE = 1800   # หยุดอัปเดตลีกที่ไม่มีใครเปิดดูนานเกินนี้

# หมวดที่รู้จักตอนออกแอป รายชื่อจริงอ่านจากเมนูของเว็บ (menu.py)
EXCHANGE = ["Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences", "SoulCores",
            "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach", "Verisium", "Forgemarks"]
STASH = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels",
         "UniqueSanctumRelics", "UniqueTablets", "PrecursorTablets"]

_TAG = re.compile(r"\[(?:[^\]|]*\|)?([^\]|]*)\]")


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return json.load(r)


def clean(text):
    """[Rune|Runes] -> Runes"""
    return _TAG.sub(r"\1", str(text or "")).replace("\r", "").strip()


def _spark(s):
    s = s or {}
    return s.get("totalChange"), s.get("data") or []


def norm_exchange(cat, d):
    info = {i["id"]: i for i in d.get("items", [])}
    out = []
    for l in d.get("lines", []):
        i = info.get(l["id"])
        if not i or l.get("primaryValue") is None:
            continue
        ch, sp = _spark(l.get("sparkline"))
        out.append({"k": f"{cat}:{i['detailsId']}", "cat": cat, "n": i["name"], "img": i.get("image"),
                    "v": l["primaryValue"], "vol": l.get("volumePrimaryValue") or 0, "ch": ch, "sp": sp})
    return out


FMT = 2      # รูปแบบของรายการที่เก็บในแคช: เพิ่มฟิลด์แล้วต้องเพิ่มเลข แคชเก่าจะถูกดึงใหม่ทันทีแทนที่จะรอรอบถัดไป


def _texts(line, key):
    """บรรทัดจาก poe.ninja -> [[ข้อความ, 1 ถ้ามีเฉพาะบางชิ้น], ...]"""
    return [[clean(m["text"]), int(bool(m.get("optional")))] for m in line.get(key) or [] if m.get("text")]


def norm_stash(cat, d):
    """mods = implicit + explicit; gs = สกิลที่ไอเทมให้, pr = ค่าของไอเทม, rq = ความต้องการ, mo = ลำดับของ mod ที่มีเฉพาะบางชิ้น, fl = ข้อความบรรยาย"""
    out = []
    for l in d.get("lines", []):
        if l.get("primaryValue") is None:
            continue
        ch, sp = _spark(l.get("sparkLine") or l.get("sparkline"))
        mods = [clean(m["text"]) for g in ("implicitModifiers", "explicitModifiers") for m in l.get(g) or []]
        out.append({"k": f"{cat}:{l.get('detailsId')}:{l.get('id')}", "cat": cat, "n": l["name"],
                    "b": l.get("baseType") or "", "img": l.get("icon"), "v": l["primaryValue"],
                    "cnt": l.get("listingCount") or 0, "cor": bool(l.get("corrupted")),
                    "ch": ch, "sp": sp, "mods": mods, "lv": l.get("levelRequired"),
                    **{k: v for k, v in (("gs", _texts(l, "grantedSkillModifiers")), ("pr", _texts(l, "propertyModifiers")), ("rq", _texts(l, "requirementModifiers")),
                                         ("mo", [n for n, m in enumerate(m for g in ("implicitModifiers", "explicitModifiers") for m in l.get(g) or []) if m.get("optional")]),
                                         ("fl", clean(l.get("flavourText")))) if v}})
    return out


class Ninja:
    def __init__(self, cache_dir, on_update=None):
        self.on_update = on_update  # เรียกด้วย (ลีก, ราคาที่เพิ่งดึงได้)
        self.dir = Path(cache_dir)
        self.lock = threading.Lock()
        self.fetch_lock = threading.Lock()
        self.data = {}      # ลีก -> state
        self.seen = {}      # ลีก -> เวลาที่มีคนเปิดดูล่าสุด
        self.menu = Menu(cache_dir, [[c, "exchange", c] for c in EXCHANGE] + [[c, "stash", c] for c in STASH])
        self._meta = {}     # ชื่อ -> (เวลา, ข้อมูล)

    # ---------- ลีก + ความนิยมของสาย ----------
    def meta(self, name, ttl):
        hit = self._meta.get(name)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        try:
            d = get_json(f"{BASE}/data/{name}")
        except Exception:
            if hit:
                self._meta[name] = (time.time() - ttl + RETRY, hit[1])
                return hit[1]
            raise
        self._meta[name] = (time.time(), d)
        return d

    def leagues(self):
        return [{"name": l["name"], "url": l["url"], "hc": l.get("hardcore", False)}
                for l in self.meta("index-state", 3600)["economyLeagues"]]

    def classes(self):
        """สัดส่วนผู้เล่นแต่ละสาย (poe.ninja ให้มา 10 อันดับแรกต่อลีก)"""
        return [{"name": l["leagueName"], "url": l["leagueUrl"], "hc": l["hardcore"], "total": l["total"],
                 "stats": [{"c": s["class"], "p": s["percentage"], "t": s.get("trend", 0)} for s in l["statistics"]]}
                for l in self.meta("build-index-state", 1800)["leagueBuilds"]
                if not re.search(r"\(PL\d+\)", l["leagueName"])]

    # ---------- ราคา ----------
    def _fetch(self, league):
        q = urllib.parse.quote(league)

        def one(row):
            cat, stash = row[0], row[1] == "stash"
            path = "stash/current/item" if stash else "exchange/current"
            try:
                d = get_json(f"{BASE}/economy/{path}/overview?league={q}&type={cat}")
                return cat, (norm_stash if stash else norm_exchange)(cat, d), (d.get("core") or {}).get("rates")
            except Exception as e:  # noqa: BLE001 - หมวดเดียวพลาดต้องไม่ล้มทั้งชุด
                return cat, None, str(e)

        with ThreadPoolExecutor(4) as ex:
            return list(ex.map(one, list(self.menu.list)))

    def refresh(self, league):
        with self.fetch_lock:
            old = self.data.get(league) or self._load(league)
            new = old and {c[0] for c in self.menu.list} - set(old["cats"]) - set(old["failed"])      # เว็บเพิ่งเพิ่มหมวด
            if old and not new and old.get("fmt") == FMT and time.time() - old["checked"] < (RETRY if old["failed"] else REFRESH):
                self.data[league] = old
                return old
            cats, times = dict(old["cats"]) if old else {}, dict(old["times"]) if old else {}
            rates, failed, now = (old["rates"] if old else {}), [], time.time()
            got = self._fetch(league)
            for cat, items, extra in got:
                if items is None:
                    failed.append(cat)      # คงราคาเดิมของหมวดนี้ไว้ แล้วแจ้งบนหน้าจอ
                    continue
                cats[cat], times[cat] = items, now
                if cat == "Currency" and extra:
                    rates = extra
            cats = {c[0]: cats[c[0]] for c in got if c[0] in cats}       # เรียงตามเว็บ หมวดที่เว็บเลิกแล้วหายไปเอง
            ok = len(failed) < len(got)
            state = {"league": league, "checked": now, "updated": now if ok else (old or {}).get("updated", 0),
                     "rates": rates, "cats": cats, "times": times, "failed": failed, "fmt": FMT}
            with self.lock:
                self.data[league] = state
            if ok:
                self._save(league, state)
                if self.on_update:
                    try:
                        self.on_update(league, [i for c in cats if times.get(c) == now for i in cats[c]])
                    except Exception as e:  # noqa: BLE001 - ประวัติเสียต้องไม่ทำให้ราคาหาย
                        print("history failed:", ascii(e))
            return state

    def prices(self, league):
        self.seen[league] = time.time()
        with self.lock:
            s = self.data.get(league)
        return s or self.refresh(league)

    def loop(self):
        while True:
            time.sleep(5)
            for league, t in list(self.seen.items()):
                if time.time() - t > KEEP_ALIVE:
                    continue
                try:
                    self.menu.check(next((l["url"] for l in self.leagues() if l["name"] == league), "standard"))
                    self.refresh(league)
                except Exception as e:  # noqa: BLE001
                    print("refresh failed:", ascii(e))

    # ---------- แคชลงดิสก์: เปิดโปรแกรมมาเห็นราคาทันที ----------
    def _file(self, league):
        return self.dir / (re.sub(r"\W+", "_", league) + ".json")

    def _load(self, league):
        try:
            s = json.loads(self._file(league).read_text(encoding="utf-8"))
            return s if s.get("league") == league and "times" in s else None
        except (OSError, ValueError):
            return None

    def _save(self, league, state):
        self.dir.mkdir(parents=True, exist_ok=True)
        tmp = self._file(league).with_suffix(".tmp")
        tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self._file(league))
