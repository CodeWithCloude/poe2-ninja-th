"""ฐานข้อมูลไอเทมและสกิลทั้งเกม (RePoE อังกฤษ + ไทยทางการ) ย่อสำหรับแท็บ "ไอเทม" และ "สกิล"
ข้อจำกัดของแหล่งข้อมูล: ไฟล์เกมไม่มี mod ของ Unique (หน้าเว็บเติมจาก poe.ninja) ไม่มีเลเวลตัวละครที่เจมแต่ละเลเวลต้องใช้
และยังมีของที่ไม่ได้ออกในเกมจริงปนอยู่ (ไฟล์เกมไม่ได้บอกว่าชิ้นไหน)"""
import json
import re

from gametext import THAI, text
from ninja import clean

_TH = lambda *names: tuple(p + n for n in names for p in ("", "Thai/"))      # noqa: E731
ITEM_SOURCES = _TH("base_items.min.json", "item_classes.min.json", "augments.min.json", "flavour.min.json") + ("mods.min.json", "uniques.min.json", "skill_gems.min.json")
SKILL_SOURCES = _TH("skill_gems.min.json", "skills.min.json", "gem_tags.min.json", "cost_types.min.json", "item_classes.min.json") + ("stat_value_handlers.min.json",)
JUNK = re.compile(r"DNT|UNUSED|Coming Soon|Removed Skill|Unknown", re.I)
def ART(p):
    """ที่อยู่รูปในไฟล์เกม -> ส่วนกลางของลิงก์รูป (js/dbtext.js icon()); บางรายการมีแต่โฟลเดอร์ ไม่มีชื่อไฟล์ = ไม่มีรูป"""
    p = re.sub(r"^Art/|\.dds$", "", p or "")
    return "" if not p or p.endswith("/") else p

# หมวดใหญ่ -> คลาสไอเทมของเกม; คลาสที่ไม่อยู่ในนี้และไม่ถูกข้ามจะไปอยู่หมวด other เอง (คลาสใหม่หลังแพตช์จึงไม่หาย)
GROUPS = (
    ("gWeapon1", ("Claw", "Dagger", "Wand", "One Hand Sword", "One Hand Axe", "One Hand Mace", "Sceptre", "Spear", "Flail")),
    ("gWeapon2", ("Bow", "Crossbow", "Staff", "Warstaff", "Two Hand Sword", "Two Hand Axe", "Two Hand Mace", "Talisman", "TrapTool", "FishingRod")),
    ("gOffhand", ("Quiver", "TowerShield", "Targe", "CrestShield", "Buckler", "Focus")),
    ("gArmour", ("Helmet", "Body Armour", "Gloves", "Boots")),
    ("gJewellery", ("Amulet", "Ring", "Belt")),
    ("gFlask", ("LifeFlask", "ManaFlask", "UtilityFlask")),
    ("gJewel", ("Jewel",)),
    ("gSocket", ("SoulCore",)),
    ("gCurrency", ("StackableCurrency", "Currency", "Omen", "UncutSkillGemStackable", "UncutSupportGemStackable", "UncutReservationGemStackable")),
    ("gEndgame", ("Map", "TowerAugmentation", "PinnacleKeyStackable", "Breachstone", "VaultKey", "Relic", "SanctumSpecialRelic", "ItemisedSanctum",
                  "UltimatumKey", "ExpeditionLogbook", "Expedition2Logbooks", "AtlasCurrency", "BrequelFruit", "IncursionArm", "IncursionLeg", "IncursionItem")),
    ("gQuest", ("QuestItem", "InstanceLocalItem")),
)
# ไม่ใช่ไอเทมที่มีรายละเอียด (ตัวแทนภายใน / ของร้านค้า) หรืออยู่ในแท็บสกิลแล้ว
SKIP = {"HiddenItem", "Microtransaction", "GiftBox", "ConventionTreasure", "Active Skill Gem", "Support Skill Gem", "Meta Skill Gem"}


def _pair(en, th):
    """[อังกฤษ, ไทย] ตัดมาร์กอัปแล้ว; ไทยว่างหรือเหมือนอังกฤษ = เก็บช่องเดียว"""
    en, th = text(en), text(th)
    return [en, th] if th and th != en else [en]


def _lines(s):
    return [x for x in text(s).split("\n") if x]


def _range(v):
    return v if not isinstance(v, dict) else v["min"] if v.get("min") == v.get("max") else [v.get("min"), v.get("max")]


HIDDEN_DMG = re.compile(r"local_weapon_implicit_hidden_(?:%_base_damage_is_(\w+)|added_(minimum|maximum)_(\w+)_damage)$")


def damage(p, stats):
    """ความเสียหายฐานของอาวุธ -> [[ชนิด, ต่ำสุด, สูงสุด], ...]
    เกมเก็บเป็นกายภาพแล้วมี implicit ที่ไม่แสดงข้อความบอกว่ากี่ % เป็นธาตุ หรือบวกธาตุเพิ่ม"""
    lo, hi, out, add = p.get("physical_damage_min", 0), p.get("physical_damage_max", 0), [], {}
    left = 100
    for s in stats:
        m = HIDDEN_DMG.match(s.get("id") or "")
        if m and m[1]:
            pct = min(left, s.get("min", 0))
            left -= pct
            out.append([m[1], lo * pct / 100, hi * pct / 100])
        elif m:
            add.setdefault(m[3], [0, 0])[m[2] == "maximum"] = s.get("min", 0)
    rows = ([["physical", lo * left / 100, hi * left / 100]] if left and hi else []) + out + [[k, a, b] for k, (a, b) in add.items() if b]
    return [[k, int(a) if float(a).is_integer() else a, int(b) if float(b).is_integer() else b] for k, a, b in rows]


def compact_items(base, th_base, classes, th_classes, aug, th_aug, flavour, th_flavour, mods, uniques, gems):
    grouped = {c for _, cs in GROUPS for c in cs}
    rows, seen, used = [], set(), set()
    for k, v in base.items():
        name, cls = text(v.get("name")), v.get("item_class")
        if v.get("release_state") != "released" or not name or JUNK.search(name) or cls in SKIP:
            continue
        tv, p, tp = th_base.get(k) or {}, v.get("properties") or {}, (th_base.get(k) or {}).get("properties") or {}
        row = {"n": name, "c": cls, "l": v.get("drop_level", 0), "i": ART((v.get("visual_identity") or {}).get("dds_file")),
               "z": [v.get("inventory_width", 1), v.get("inventory_height", 1)]}
        th = text(tv.get("name"))
        if THAI.search(th):
            row["t"] = th
        req = v.get("requirements") or {}
        if any(req.get(x) for x in ("level", "strength", "dexterity", "intelligence")):
            row["q"] = [req.get(x, 0) for x in ("level", "strength", "dexterity", "intelligence")]
        props = {x: _range(y) for x, y in p.items() if x not in ("description", "directions", "stack_size", "stack_size_currency_tab", "full_stack_turns_into") and y not in (None, "")}
        if props:
            row["p"] = props
        if p.get("stack_size", 1) > 1:
            row["s"] = p["stack_size"]
        for key, field in (("d", "description"), ("use", "directions")):
            if text(p.get(field)):
                row[key] = _pair(p[field], tp.get(field))
        imp = [clean(mods[i].get("text")) for i in v.get("implicits") or [] if (mods.get(i) or {}).get("text")]
        if imp:
            row["m"] = imp
        if "physical_damage_max" in p:
            row["dmg"] = damage(p, [s for i in v.get("implicits") or [] for s in (mods.get(i) or {}).get("stats") or []])
        grant = [text((gems.get(g) or {}).get("base_item", {}).get("display_name")) or g.rsplit("/", 1)[-1] for g in v.get("skills_granted") or []]
        if grant:
            row["g"] = grant
        a, ta = aug.get(k), th_aug.get(k) or {}
        if a:      # ของฝังช่อง: ผลต่างกันตามชนิดไอเทมที่ฝัง
            row["a"] = [[_pair(", ".join(c.get("target") or [n]), ", ".join((ta.get("categories") or {}).get(n, {}).get("target") or [])),
                         [x for s in c.get("stat_text") or [] for x in _lines(s)],
                         [x for s in (ta.get("categories") or {}).get(n, {}).get("stat_text") or [] for x in _lines(s)]] for n, c in a["categories"].items()]
            row["ai"] = [a.get("required_level", 0), _pair(a.get("type_name"), ta.get("type_name")), _pair(a.get("limit"), ta.get("limit"))]
        key = json.dumps(row, sort_keys=True, ensure_ascii=False)
        if key not in seen:      # ไฟล์เกมมีรายการซ้ำที่เหมือนกันทุกค่า เก็บชิ้นเดียว
            seen.add(key)
            used.add(cls)
            rows.append(row)
    rows.sort(key=lambda r: (r["c"], r["l"], r["n"]))
    groups = [[g, [c for c in cs if c in used]] for g, cs in GROUPS] + [["gOther", sorted(used - grouped)]]
    names = {c: _pair(classes.get(c, {}).get("name") or c, th_classes.get(c, {}).get("name")) for c in used | {u.get("item_class") for u in uniques.values()} if c}
    uniq = {}
    for u in uniques.values():
        if u.get("name") and not u.get("is_alternate_art") and not JUNK.search(u["name"]):
            vid = (u.get("visual_identity") or {}).get("id")
            row = {"n": u["name"], "c": u.get("item_class"), "i": ART((u.get("visual_identity") or {}).get("dds_file"))}
            if flavour.get(vid):
                row["f"] = _pair(flavour[vid], th_flavour.get(vid))
            uniq.setdefault(u["name"], row)
    return {"groups": [g for g in groups if g[1]], "classes": names, "items": rows, "uniques": sorted(uniq.values(), key=lambda r: (r["c"] or "", r["n"]))}


# ---------- สกิล ----------
NUM = re.compile(r"\d+(?:\.\d+)?")


def pack(texts):
    """ข้อความของแต่ละเลเวล -> ข้อความเดียว (ถ้าเหมือนกันหมด) หรือ {p: ชิ้นข้อความ, v: [ตัวเลขของแต่ละเลเวล]} ถ้าต่างกันแค่ตัวเลข
    ไม่งั้นเก็บทั้งรายการ; แกะคืนด้วย unpack() ใน js/skilltext.js ต้องได้ข้อความเดิมทุกตัวอักษร"""
    if len(set(texts)) == 1:
        return texts[0]
    parts = [NUM.split(s) for s in texts]
    if any(p != parts[0] for p in parts):
        return list(texts)
    return {"p": parts[0], "v": [NUM.findall(s) for s in texts]}


def series(vals):
    """ค่าของแต่ละเลเวล -> ค่าเดียวถ้าเท่ากันหมด"""
    return vals[0] if all(v == vals[0] for v in vals) else vals


def _stat_lines(ss, levels):
    """ข้อความของชุดค่านี้ เรียงตามลำดับที่เกมแสดง -> [pack(...), ...]"""
    st = ss.get("static") or {}
    fixed, per = st.get("stat_text") or {}, [(ss.get("per_level") or {}).get(str(l), {}).get("stat_text") or {} for l in levels]
    keys = list(dict.fromkeys([k for k in st.get("tooltip_order") or [] if k in fixed or any(k in p for p in per)] + list(fixed) + [k for p in per for k in p]))
    out = []
    for k in keys:
        row = pack(["\n".join(_lines(p.get(k, fixed.get(k, "")))) for p in per])
        if row:
            out.append(row)
    return out


def _quality(ss, handlers):
    """ผลจากคุณภาพ 20% -> (บรรทัด, จำนวนบรรทัดที่ไฟล์เกมไม่มีค่าให้เติม)
    ค่าในไฟล์ = ต่อคุณภาพ 1% คูณ 1000; ชื่อหลัง / คือวิธีแปลงหน่วยของเกม (stat_value_handlers)"""
    out, lost, st = [], 0, ss.get("static") or {}
    for q in (st.get("quality_stats") or []) + (st.get("alt_quality_stats") or []):
        bad = []

        def fill(m, stats=q.get("stats") or {}, bad=bad):
            sid, _, how = m[1].partition("/")
            h = handlers.get(how) if how else {}
            if stats.get(sid) is None or h is None or h.get("type", "int") != "int":
                bad.append(m[1])
                return m[0]
            x = stats[sid] * 20 / 1000 * h.get("multiplier", 1) / h.get("divisor", 1) + h.get("addend", 0)
            if "precision" in h:
                return f"{x:.{h['precision']}f}" if h.get("fixed") else f"{round(x, h['precision']):g}"
            return f"{x:g}"
        line = re.sub(r"\{([^{}]+)\}", fill, q.get("stat") or "")
        if bad:
            lost += 1
        else:
            out.append(" ".join(_lines(line)))
    return out, lost


def _part(sk, tk, cls_names):
    a, ta = sk.get("active_skill") or {}, tk.get("active_skill") or {}
    levels = sorted(int(l) for l in sk.get("per_level") or {}) or [1]
    rows = [{**(sk.get("static") or {}), **sk["per_level"].get(str(l), {})} for l in levels]
    part = {"lv": levels}
    if a.get("display_name"):
        part["n"] = _pair(a["display_name"], ta.get("display_name"))
    if text(a.get("description")):
        part["d"] = _pair(a["description"], ta.get("description"))
    types = a.get("types") or []
    if sk.get("cast_time"):
        part["ct"] = sk["cast_time"]
    if "Attack" in types:
        part["atk"] = 1
    if a.get("weapon_restrictions"):
        part["wr"] = [cls_names(c) for c in a["weapon_restrictions"]]
    x = {}
    for f in ("cooldown", "stored_uses", "attack_speed_multiplier", "attack_time", "cost_multiplier"):
        if any(f in r for r in rows):
            x[f] = series([r.get(f) for r in rows])
    for f in ("costs", "reservations"):
        kinds = list(dict.fromkeys(k for r in rows for k in r.get(f) or {}))
        if kinds:
            x[f] = {k: series([(r.get(f) or {}).get(k) for r in rows]) for k in kinds}
    if x:
        part["x"] = x
    sets = []
    for ss, ts in zip(sk.get("stat_sets") or [], tk.get("stat_sets") or []):
        label = ss.get("label")
        if label and not label[2]:      # ชุดที่เกมตั้งไว้ไม่ให้แสดง (label "Hidden")
            continue
        s, st = {}, ss.get("static") or {}
        if label:
            s["l"] = _pair(label[0], (ts.get("label") or label)[1])
        per = [(ss.get("per_level") or {}).get(str(l), {}) for l in levels]
        for key, f in (("dm", "damage_multiplier"), ("crit", "crit_chance")):
            vals = [p.get(f, st.get(f)) for p in per]
            if any(v is not None for v in vals):
                s[key] = series(vals)
        en, th = _stat_lines(ss, levels), _stat_lines(ts, levels)
        if en:
            s["e"] = en
            if th and th != en:
                s["t"] = th
        if s:
            sets.append(s)
    if sets:
        part["sets"] = sets
    return part


def compact_skills(gems, th_gems, skills, th_skills, tags, th_tags, costs, th_costs, classes, th_classes, handlers):
    shown = {k: text((v.get("base_item") or {}).get("display_name")) for k, v in gems.items()}
    cls_names = lambda c: _pair(classes.get(c, {}).get("name") or c, th_classes.get(c, {}).get("name"))      # noqa: E731
    rows, seen = [], set()
    for k, v in gems.items():
        name, tv = shown[k], th_gems.get(k) or {}
        if not name or JUNK.search(name) or v["base_item"].get("release_state") != "released":
            continue
        parts = [_part(skills[s], th_skills.get(s) or {}, cls_names) for s in v.get("grants_skills") or [] if s in skills]
        row = {"n": name, "k": {"active": "a", "support": "s", "spirit": "p"}.get(v.get("gem_type"), "a"), "c": v.get("color") or "w",
               "i": ART(v.get("icon_dds_file")), "g": [t for t in v.get("tags") or [] if tags.get(t)], "parts": parts}
        th = text((tv.get("base_item") or {}).get("display_name"))
        if THAI.search(th):
            row["t"] = th
        if v.get("crafting_level"):
            row["tier"] = v["crafting_level"]
        if v.get("crafting_types"):
            row["ct"] = [_pair(a, b) for a, b in zip(v["crafting_types"], tv.get("crafting_types") or v["crafting_types"])]
        w = v.get("requirement_weights") or {}
        if any(w.values()):
            row["r"] = [w.get(x, 0) for x in ("strength", "dexterity", "intelligence")]
        if v.get("is_lineage"):
            row["lin"] = 1
        desc = v.get("support_text") or next((p["d"][0] for p in parts if p.get("d")), "")
        if desc:
            row["d"] = _pair(desc, tv.get("support_text") or next((p["d"][-1] for p in parts if p.get("d")), ""))
        for p in parts:      # คำอธิบายของสกิลย่อยที่ซ้ำกับของเจมไม่ต้องเก็บสองรอบ
            if p.get("d") and row.get("d") and p["d"][0] == row["d"][0]:
                del p["d"]
        rec = list(dict.fromkeys(shown[s] for s in v.get("recommended_supports") or [] if shown.get(s) and not JUNK.search(shown[s])))
        if rec:
            row["rec"] = rec
        qs = [[_quality(ss, handlers) for s in v.get("grants_skills") or [] for ss in src.get(s, {}).get("stat_sets") or []] for src in (skills, th_skills)]
        q_en, q_th = (list(dict.fromkeys(x for lines, _ in q for x in lines)) for q in qs)
        if q_en:
            row["q"] = [q_en, q_th] if q_th and q_th != q_en else [q_en]
        if any(lost for _, lost in qs[0]):
            row["qx"] = max(lost for _, lost in qs[0])      # บรรทัดคุณภาพที่ไฟล์เกมไม่มีค่า: หน้าเว็บบอกจำนวนไว้
        key = json.dumps(row, sort_keys=True, ensure_ascii=False)
        if key not in seen:
            seen.add(key)
            rows.append(row)
    rows.sort(key=lambda r: (r["n"], r.get("tier", 0)))
    return {"skills": rows,
            "tags": {k: _pair(v, th_tags.get(k)) for k, v in tags.items() if v},
            "costs": {k: _pair(v.get("format_text"), (th_costs.get(k) or {}).get("format_text")) for k, v in costs.items()}}
