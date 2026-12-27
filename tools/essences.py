"""python tools/essences.py -> js/essences.js, js/liquids.js : Essence / Alloy / Liquid ไหนให้ mod อะไรกับไอเทมประเภทไหน (จาก poe2db.tw)
รันหลังแพตช์ใหม่เพื่อเก็บลงแอปถาวร ระหว่างนั้นแอปดึงของใหม่เอง (guaranteed.py) · --liquids = เฉพาะ Liquid"""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import guaranteed  # noqa: E402


def write(items, want, file, const):
    names = sorted(n for n, d in items.items() if want(n, d))

    def one(n):
        for k in range(3):
            try:
                r = guaranteed.rows(n, items[n])
                time.sleep(0.5)
                return n, r
            except OSError:
                time.sleep(3 * (k + 1))
        return n, []
    with ThreadPoolExecutor(3) as ex:
        got = dict(ex.map(one, names))
    bad = [n for n, r in got.items() if not r]
    if bad and "--force" not in sys.argv:
        sys.exit(f"{file}: ดึงไม่ได้ {bad} ไม่เขียนทับของเดิม (--force = เขียนเท่าที่ได้)")
    (ROOT / "js" / file).write_text(f"// สร้างจาก tools/essences.py (ข้อมูลจาก poe2db.tw) อย่าแก้มือ\nexport const {const} = "
                                    + json.dumps({n: r for n, r in got.items() if r}, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"') + ";\n", encoding="utf-8", newline="\n")
    print(file, len(got) - len(bad), "ชิ้น")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    craft = json.loads((ROOT / "userdata" / "craft.json").read_text(encoding="utf-8"))["items"]
    if "--liquids" not in sys.argv:
        write(craft, guaranteed.is_table, "essences.js", "ESSENCES")
    write(craft, guaranteed.is_liquid, "liquids.js", "LIQUIDS")
