"""ย่อข้อมูลสำหรับวางแผน Build: Passive Tree, คลาส และ Gem (จาก RePoE)"""
import math
import re

from ninja import clean

SOURCES = ("passive_skill_trees/Default.min.json", "stat_translations/passive_skill_stat_descriptions.min.json",
           "stat_translations/stat_descriptions.min.json", "characters.min.json", "ascendancies.min.json", "skill_gems.min.json")
JUNK = re.compile(r"DNT|Coming Soon|Removed Skill|Unknown", re.I)


def stat_texter(desc):
    """{stat: ค่า} -> บรรทัดภาษาอังกฤษแบบในเกม"""
    by_id = {}
    for d in desc:
        for i in d.get("ids", []):
            by_id.setdefault(i, d)

    def fits(cond, v):
        lo, hi = (cond or {}).get("min"), (cond or {}).get("max")
        return (lo is None or v >= lo) and (hi is None or v <= hi)

    def value(x, handlers):
        if "negate" in handlers:
            x = -x
        if "per_minute_to_per_second" in handlers:
            x = round(x / 60, 1)
        if "divide_by_one_hundred" in handlers:
            x = x / 100
        return int(x) if float(x).is_integer() else x

    def text(stats):
        out, done = [], set()
        for sid in stats:
            d = by_id.get(sid)
            if sid in done or not d:
                continue
            vals = [stats.get(i, 0) for i in d["ids"]]
            done.update(d["ids"])
            for v in d.get("English", []):
                conds = v.get("condition") or []
                if not all(fits(c, x) for c, x in zip(conds, vals)):
                    continue
                s, fmt, hs = v["string"], v.get("format") or [], v.get("index_handlers") or []
                for k, raw in enumerate(vals):
                    x = value(raw, hs[k] if k < len(hs) else [])
                    f = fmt[k] if k < len(fmt) else "#"
                    s = s.replace("{%d}" % k, "" if f == "ignore" else f"+{x}" if f == "+#" and x >= 0 else str(x))
                out += [x for x in clean(s).split("\n") if x]
                break
        return out

    return text


def compact(tree, passive_desc, desc, chars, ascs, gems):
    text = stat_texter(passive_desc + desc)
    P, radii, per = tree["passives"], tree["orbit_radii"], tree["skills_per_orbit"]
    roots = {int(r) for r in tree["roots"]}
    nodes, links = {}, set()
    for g in tree["groups"]:
        for gp in g["passives"]:
            p = P.get(str(gp["hash"]))
            # is_icon_only = รูปตกแต่งกลางวง มีเส้นเชื่อมแต่ลงแต้มไม่ได้
            if not p or p["is_icon_only"] or "DNT" in (p["name"] or ""):
                continue
            h, r = int(gp["hash"]), radii[gp["radius"]]
            a = 2 * math.pi * gp["position_clockwise"] / (per[gp["radius"]] or 1)
            kind = "r" if h in roots else "k" if p["is_keystone"] else "n" if p["is_notable"] else "j" if p["is_jewel_socket"] else ""
            nodes[h] = {"i": h, "x": round(g["x"] + r * math.sin(a)), "y": round(g["y"] - r * math.cos(a)), "k": kind, "n": clean(p["name"]),
                        "s": text(p.get("stats") or {}), "a": p.get("ascendancy") or "", "f": int(p["is_ascendancy_starting_node"] or p["is_free"]),
                        "o": [round(g["x"]), round(g["y"]), r]}
            links |= {tuple(sorted((h, int(c)))) for c in gp.get("connections", [])}
    edges = [e for e in links if e[0] in nodes and e[1] in nodes]
    linked = {i for e in edges for i in e}
    # ต้นคลาสมี 6 จุด: คลาสที่ค่าพลังเริ่มต้นเหมือนกันใช้จุดเดียวกัน (จุดของ Shadow ชื่อ SIX)
    named = {("Shadow" if P[str(r)]["name"] == "SIX" else P[str(r)]["name"].title()): r for r in roots}
    attrs = {c["name"]: tuple(c["base_stats"][k] for k in ("strength", "dexterity", "intelligence")) for c in chars}
    start = {attrs[n]: r for n, r in named.items()}
    classes = []
    for c in chars:
        asc = [{"n": v["name"], "i": k, "t": (v.get("overrides_ascendancy") or [k])[0]} for k, v in ascs.items()
               if re.sub(r"\d+b?$", "", k) == c["name"] and not v.get("disabled") and "DNT" not in v["name"]]
        if asc:
            classes.append({"n": c["name"], "r": start[attrs[c["name"]]], "s": attrs[c["name"]], "asc": asc})
    shown = {k: (v.get("base_item") or {}).get("display_name") or "" for k, v in gems.items()}
    skills, supports = {}, set()
    for k, v in gems.items():
        if not shown[k] or JUNK.search(shown[k]) or v["base_item"].get("release_state") != "released":
            continue
        if v["gem_type"] == "support":
            supports.add(shown[k])
        else:
            rec = [shown[s] for s in v.get("recommended_supports", []) if shown.get(s) and not JUNK.search(shown[s])]
            old = skills.get(shown[k])
            if not old or len(rec) > len(old["r"]):
                skills[shown[k]] = {"n": shown[k], "r": list(dict.fromkeys(rec)), "p": int("persistent" in v.get("tags", []))}
    return {"nodes": [n for i, n in nodes.items() if i in linked], "edges": edges, "classes": sorted(classes, key=lambda c: c["n"]),
            "skills": sorted(skills.values(), key=lambda s: s["n"]), "supports": sorted(supports)}
