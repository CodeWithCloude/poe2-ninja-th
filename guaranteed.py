"""Essence / Alloy / Liquid Emotion ให้ mod อะไรกับไอเทมประเภทไหน (จาก poe2db.tw)
ตารางหลักอยู่ใน js/essences.js, js/liquids.js (สร้างด้วย tools/essences.py) · Extra ดึงเฉพาะชื่อที่ตารางยังไม่มี = ของใหม่หลังแพตช์"""
import html
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RETRY, LIMIT = 24 * 3600, 30      # ชิ้นที่หาไม่เจอลองใหม่วันละครั้ง, ไม่เกินกี่หน้าต่อรอบ


def is_table(name, desc):
    """ของที่การันตี mod และมีตารางแยกตามประเภทไอเทม"""
    return ("Essence" in name or "Alloy" in name) and "guaranteed" in desc


def is_liquid(name, desc):
    return "Liquid" in name and "Jewel" in desc and "guaranteed" in desc


def text(s):
    s = html.unescape(re.sub(r"<br\s*/?>", "\n", s))
    s = re.sub(r"<[^>]+>", "", s).replace("—", "-").replace("\xa0", " ")
    s = "\n".join(re.sub(r"\s+", " ", x).strip() for x in s.split("\n"))
    return re.sub(r"\(\s*(-?[\d.]+)\s*-\s*(-?[\d.]+)\s*\)", r"(\1-\2)", s).strip()


def fetch(name):
    url = "https://poe2db.tw/us/" + urllib.parse.quote(name.replace(" ", "_").replace("'", ""), safe="")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "poe2-ninja-th/1.0"}), timeout=30) as r:
        return r.read(3_000_000).decode("utf-8", "replace")


def table(body):
    """ตาราง Class | Modifier | Pre/Suf | Required Level"""
    rows = []
    for t in re.findall(r"<table.*?</table>", body, re.S):
        if "Pre/Suf" not in t:
            continue
        for tr in re.findall(r"<tr.*?</tr>", t, re.S):
            td = [text(x) for x in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
            if len(td) >= 4 and td[2] in ("Prefix", "Suffix"):
                rows.append({"c": td[0], "t": td[1], "g": td[2][0].lower(), "l": int(td[3]) if td[3].isdigit() else 0})
    return rows


def liquid(body, ancient):
    """บรรทัด "Ruby Suffix: ..." ในกล่องไอเทม; แบบ Ancient ใช้กับ Time-Lost"""
    body = text(re.sub(r"<(script|style).*?</\1>", "", body, flags=re.S).replace("</div>", "\n"))
    head = r"(Ruby|Emerald|Sapphire|Diamond) (Prefix|Suffix): "
    end = r"\n(?:Ruby|Emerald|Sapphire|Diamond) (?:Prefix|Suffix): |\n\s*\n|\nCan be used|\nRight click"
    rows = {}
    for b, side, t in re.findall(f"^{head}(.+?)(?={end})", body, re.M | re.S):
        rows[b, side, t] = {"c": ("Time-Lost " if ancient else "") + b, "t": re.sub(r"\s*local [a-z ]+\[\d+\]", "", " ".join(t.split())), "g": side[0].lower(), "l": 0}
    return list(rows.values())


def rows(name, desc):
    body = fetch(name)
    return liquid(body, name.startswith("Ancient")) if is_liquid(name, desc) else table(body)


class Extra:
    """ของใหม่ที่ตารางในแอปยังไม่มี: ดึงเบื้องหลัง เก็บไว้ในเครื่อง แล้วแท็บจำลองคราฟใช้ได้เลย"""

    def __init__(self, file, js):
        self.file, self.lock = Path(file), threading.Lock()
        self.known = {n for f in ("essences.js", "liquids.js") for n in re.findall(r'(?:^|\{)"([^"]+)":\[', (Path(js) / f).read_text(encoding="utf-8"), re.M)}
        try:
            self.got = json.loads(self.file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.got = {}
        self.busy = False

    def get(self, items):
        want = [n for n, d in items.items() if n not in self.known and (is_table(n, d) or is_liquid(n, d))]
        todo = [n for n in want if not self.got.get(n, {}).get("rows") and time.time() - self.got.get(n, {}).get("at", 0) > RETRY][:LIMIT]
        with self.lock:
            if todo and not self.busy:
                self.busy = True
                threading.Thread(target=self.run, args=(todo, items), daemon=True).start()
        return {n: self.got[n]["rows"] for n in want if self.got.get(n, {}).get("rows")}

    def run(self, names, items):
        def one(n):
            try:
                return n, rows(n, items[n])
            except (OSError, ValueError) as e:
                print("new craft item failed:", ascii(n), ascii(e))
                return n, []
        try:
            with ThreadPoolExecutor(2) as ex:
                for n, r in ex.map(one, names):
                    self.got[n] = {"at": time.time(), "rows": r}
            self.file.parent.mkdir(parents=True, exist_ok=True)
            self.file.write_text(json.dumps(self.got, ensure_ascii=False), encoding="utf-8")
        except OSError as e:
            print("new craft items not saved:", ascii(e))
        finally:
            self.busy = False
