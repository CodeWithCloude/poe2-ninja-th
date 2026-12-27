"""พจนานุกรมข้อความเกม อังกฤษ -> ไทยทางการ (RePoE มีไฟล์ของตัวเกมภาษาไทย รหัสเดียวกับไฟล์อังกฤษ)
names = ชื่อของ/สกิล/โหนด, lines = ประโยค mod ที่แทนตัวเลขด้วย # (วิธีจับคู่อยู่ใน js/gametext.js ต้องใช้กติกาตัวเลขเดียวกัน)"""
import re

from ninja import clean

_FILES = ("base_items.min.json", "skill_gems.min.json", "item_classes.min.json", "passive_skill_trees/Default.min.json",
          "stat_translations/stat_descriptions.min.json", "stat_translations/passive_skill_stat_descriptions.min.json", "keywords.min.json")
OPTIONAL = ("keywords.min.json", "Thai/keywords.min.json")      # ไม่มีไฟล์นี้ = ไม่มีคำอธิบายจากเกม แต่ข้อความไทยยังใช้ได้
UNIQUES = "uniques.min.json"      # ชื่อ Unique ทั้งเกม (เกมภาษาไทยก็ใช้ชื่ออังกฤษ)
SOURCES = tuple(p + f for f in _FILES for p in ("", "Thai/")) + (UNIQUES,)
THAI = re.compile(r"[\u0e00-\u0e7f]")
TOKEN = re.compile(r"\{\d+\}|(?:(?<![\w)])[+-])?(?:\(-?[\d.]+--?[\d.]+\)|\d+(?:\.\d+)?)")


TAG = re.compile(r"\[([^\[\]|]+)(?:\|([^\[\]]+))?\]")       # [รหัส|คำที่แสดง]


def text(s):
    s = clean(re.sub(r"<[^<>]*>\{([^{}]*)\}", r"\1", s or ""))
    return re.sub(r"[+-](?=\{\d+\})", "", s).strip()     # เครื่องหมายไปอยู่กับตัวเลขที่แสดง


def template(en, th):
    """-> (คีย์, [ประโยคไทย, [ช่องที่ k ของอังกฤษคือ {n} หรือเลขตายตัว]])"""
    slots = [int(m[1:-1]) if m[0] == "{" else m for m in TOKEN.findall(en)]
    return " ".join(TOKEN.sub("#", en).lower().split()), [th, slots]


def keywords(en, th):
    """พจนานุกรมคำเฉพาะของเกม -> {รหัส: [ชื่ออังกฤษ, คำอธิบายอังกฤษ, ชื่อไทย, คำอธิบายไทย]} (คำอธิบายยังมี [รหัส|คำ] ไว้ทำลิงก์)"""
    def tidy(v, k):
        s = re.sub(r"<[^<>]*>\{([^{}]*)\}", r"\1", v.get(k) or "").replace("\r", "").strip()
        return "" if "DNT" in s else s
    out = {}
    for k, v in en.items():
        if not isinstance(v, dict):
            continue
        row = [tidy(v, "term"), tidy(v, "definition"), tidy(th.get(k, {}), "term"), tidy(th.get(k, {}), "definition")]
        if row[0] and row[1]:
            out[k] = row
    return out


def compact(*d):
    *d, kw_en, kw_th, uniques = d
    words, forms, marks = keywords(kw_en, kw_th), {}, {}

    def found(raw):
        """คำเฉพาะในประโยคนี้ -> เลขลำดับใน forms"""
        return [forms.setdefault((clean(m[2] or m[1]), m[1]), len(forms)) for m in TAG.finditer(raw or "") if m[1] in words]
    names, lines = {}, {}
    pairs = list(zip(d[::2], d[1::2]))

    def name(en, th):
        en, th = text(en), text(th)
        if en and en != th and THAI.search(th) and "DNT" not in en:
            names.setdefault(en, th)

    (b_en, b_th), (g_en, g_th), (c_en, c_th), (t_en, t_th) = pairs[:4]
    for k, v in g_en.items():
        if k in g_th:
            name((v.get("base_item") or {}).get("display_name"), (g_th[k].get("base_item") or {}).get("display_name"))
    for k, v in b_en.items():
        if k in b_th and v.get("release_state") == "released":
            name(v.get("name"), b_th[k].get("name"))
            if v.get("item_class") in ("StackableCurrency", "Omen"):
                name(*(" ".join(clean((x.get("properties") or {}).get("description")).split()) for x in (v, b_th[k])))
    for k, v in c_en.items():
        if k in c_th:
            for en in (k, v.get("name")):
                name(en, c_th[k].get("name"))
    for k, v in t_en["passives"].items():
        if k in t_th["passives"]:
            name(v.get("name"), t_th["passives"][k].get("name"))

    def add(raw_en, raw_th):
        en, th = text(raw_en), text(raw_th)
        if en and found(raw_en):
            marks.setdefault(template(en, "")[0], found(raw_en))
        if en and th and en != th:
            key, val = template(en, th)
            if found(raw_th):
                val.append(found(raw_th))
            old = lines.setdefault(key, [])
            if not any(o[1] == val[1] for o in old):
                old.append(val)

    for en_list, th_list in pairs[4:]:
        th_by = {tuple(x["ids"]): x["Thai"] for x in th_list if x.get("Thai")}
        for x in en_list:
            th_rows = th_by.get(tuple(x["ids"])) or []
            for i, v in enumerate(x.get("English") or []):
                w = next((r for r in th_rows if r.get("condition") == v.get("condition") and r.get("index_handlers") == v.get("index_handlers")),
                         th_rows[i] if i < len(th_rows) else None)
                if not w:
                    continue
                en, th = v["string"], w["string"]
                add(en, th)
                a, b = en.split("\n"), th.split("\n")
                if len(a) == len(b) > 1:        # บางที่เก็บ mod แยกทีละบรรทัด
                    for p, q in zip(a, b):
                        add(p, q)
    lines.setdefault("# to any attribute", []).append(["ค่าคุณสมบัติใดก็ได้ {0}", [0]])      # ข้อความที่แอปเราเขียนเองใน Tree
    return {"names": names, "lines": lines, "words": words, "forms": [list(f) for f in forms], "marks": marks, "uniques": sorted({u["name"] for u in uniques.values() if u.get("name")})}
