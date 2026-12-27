"""python tools/essences.py -> js/essences.js : Essence และ Alloy ไหนให้ mod อะไรกับไอเทมประเภทไหน (จาก poe2db.tw)
รันเฉพาะหลังแพตช์ใหม่ ไม่ได้เรียกตอนใช้แอป"""
import html
import json
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def text(s):
    s = html.unescape(re.sub(r"<br\s*/?>", "\n", s))
    s = re.sub(r"<[^>]+>", "", s).replace("—", "-").replace("\xa0", " ")
    s = "\n".join(re.sub(r"\s+", " ", x).strip() for x in s.split("\n"))
    return re.sub(r"\(\s*(-?[\d.]+)\s*-\s*(-?[\d.]+)\s*\)", r"(\1-\2)", s).strip()


def page(name):
    url = "https://poe2db.tw/us/" + name.replace(" ", "_").replace("'", "")
    for n in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "poe2-ninja-th/1.0"}), timeout=30) as r:
                body = r.read().decode("utf-8")
            break
        except OSError:
            if n == 2:
                return name, None
            time.sleep(3)
    time.sleep(0.5)
    rows = []
    for t in re.findall(r"<table.*?</table>", body, re.S):
        if "Pre/Suf" not in t:
            continue
        for tr in re.findall(r"<tr.*?</tr>", t, re.S):
            td = [text(x) for x in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
            if len(td) >= 4 and td[2] in ("Prefix", "Suffix"):
                rows.append({"c": td[0], "t": td[1], "g": td[2][0].lower(), "l": int(td[3] or 0)})
    return name, rows


def liquid(name):
    """Liquid Emotion: บรรทัด "Ruby Suffix: ..." ในกล่องไอเทม; แบบ Ancient ใช้กับ Time-Lost"""
    url = "https://poe2db.tw/us/" + name.replace(" ", "_").replace("'", "")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "poe2-ninja-th/1.0"}), timeout=30) as r:
        body = text(re.sub(r"<(script|style).*?</\1>", "", r.read().decode("utf-8"), flags=re.S).replace("</div>", "\n"))
    time.sleep(0.5)
    rows = {}
    head = r"(Ruby|Emerald|Sapphire|Diamond) (Prefix|Suffix): "
    end = r"\n(?:Ruby|Emerald|Sapphire|Diamond) (?:Prefix|Suffix): |\n\s*\n|\nCan be used|\nRight click"
    for b, side, t in re.findall(f"^{head}(.+?)(?={end})", body, re.M | re.S):
        rows[b, side, t] = {"c": ("Time-Lost " if name.startswith("Ancient") else "") + b, "t": re.sub(r"\s*local [a-z ]+\[\d+\]", "", " ".join(t.split())), "g": side[0].lower(), "l": 0}
    return name, list(rows.values())


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    items = json.loads((ROOT / "userdata" / "craft.json").read_text(encoding="utf-8"))["items"]
    if "--liquids" not in sys.argv:
        essences(items)
    liquids(items)


def essences(items):
    names = sorted(n for n, d in items.items() if ("Essence" in n or "Alloy" in n) and "guaranteed" in d)
    with ThreadPoolExecutor(3) as ex:
        got = dict(ex.map(page, names))
    bad = [n for n, r in got.items() if not r]
    out = {n: r for n, r in got.items() if r}
    (ROOT / "js" / "essences.js").write_text("// สร้างจาก tools/essences.py (ข้อมูลจาก poe2db.tw) อย่าแก้มือ\nexport const ESSENCES = "
                                             + json.dumps(out, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"') + ";\n", encoding="utf-8", newline="\n")
    print(len(out), "essences; no table:", bad)
    print(sorted({r["c"] for v in out.values() for r in v}))


def liquids(items):
    names = sorted(n for n, d in items.items() if "Liquid" in n and "Jewel" in d and "guaranteed" in d)
    with ThreadPoolExecutor(3) as ex:
        liq = dict(ex.map(liquid, names))
    (ROOT / "js" / "liquids.js").write_text("// สร้างจาก tools/essences.py (ข้อมูลจาก poe2db.tw) อย่าแก้มือ\nexport const LIQUIDS = "
                                            + json.dumps({n: r for n, r in liq.items() if r}, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"') + ";\n", encoding="utf-8", newline="\n")
    print(len(liq), "liquids; no table:", [n for n, r in liq.items() if not r])


if __name__ == "__main__":
    main()
