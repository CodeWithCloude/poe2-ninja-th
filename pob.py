"""อ่าน Build จาก Path of Building 2: PoB code, ลิงก์ pobb.in หรือลิงก์ตัวละคร poe.ninja -> รายการของ (ราคาคิดฝั่งหน้าเว็บจากราคาล่าสุด)"""
import base64
import binascii
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zlib

MAX_XML = 8_000_000
UA = {"User-Agent": "poe2-ninja-th/1.0"}


class PobError(ValueError):
    """code = คีย์ข้อความในหน้าเว็บ (js/i18n.js)"""


def raw_url(s):
    """ลิงก์ที่รองรับ -> ที่อยู่ PoB code; None = ไม่ใช่ลิงก์ที่รู้จัก"""
    m = re.search(r"pobb\.in/(?:u/[^/\s]+/)?([A-Za-z0-9_-]+)", s)
    if m:
        return f"https://pobb.in/{m.group(1)}/raw"
    # poe.ninja เปิด /poe2/pob/raw/ ไว้ให้โปรแกรมดึง (ที่เดียวกับที่ปุ่ม pob2:// และตัว PoB ใช้)
    m = re.match(r"(?:https?://)?(?:www\.)?poe\.ninja/(?:[a-z]{2}(?:-[a-z]{2,4})?/)?poe2/([^?#\s]+)", s, re.I)      # เปิดเว็บภาษาอื่นมีรหัสภาษาคั่น เช่น /th/poe2/
    if not m:
        return None
    p = [urllib.parse.quote(urllib.parse.unquote(x), safe="") for x in m.group(1).strip("/").split("/")]
    if len(p) == 5 and p[0] == "profile" and p[3] == "character":
        path = ["profile", "code", p[1], p[2], p[4]]
    elif len(p) == 5 and p[0] == "builds" and p[2] == "character":
        path = ["profile", "code", p[3], p[1], p[4]]
    elif len(p) == 2 and p[0] == "pob":
        path = [p[1]]
    else:
        raise PobError("errNinjaLink")
    return "https://poe.ninja/poe2/pob/raw/" + "/".join(path)


def fetch_code(text):
    s = str(text or "").strip()
    url = raw_url(s)
    if not url:
        if re.match(r"https?://", s):
            raise PobError("errPobLink")
        return s
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.read(3_000_000).decode("utf-8")
    except (urllib.error.URLError, TimeoutError) as e:
        raise PobError("errNinjaChar" if "poe.ninja" in url else "errPobFetch") from e


def decode(code):
    s = re.sub(r"\s+", "", code).replace("-", "+").replace("_", "/")
    try:
        raw = base64.b64decode(s + "=" * (-len(s) % 4), validate=True)
        z = zlib.decompressobj()
        xml = z.decompress(raw, MAX_XML)
        if z.unconsumed_tail:
            raise PobError("errPobBig")
    except (binascii.Error, zlib.error) as e:
        raise PobError("errPobCode") from e
    text = xml.decode("utf-8", "replace")
    if "<!DOCTYPE" in text or "<!ENTITY" in text:
        raise PobError("errPobCode")
    return text


def parse_item(text):
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    it = {"rarity": "", "n": "", "b": "", "cor": False, "runes": [], "mods": []}
    at = next((i for i, l in enumerate(lines) if l.startswith("Implicits:")), len(lines))
    for i, l in enumerate(lines):
        if l.startswith("Rarity:"):
            it["rarity"] = l.split(":", 1)[1].strip().upper()
            it["n"] = lines[i + 1] if i + 1 < len(lines) else ""
            if it["rarity"] in ("UNIQUE", "RARE", "RELIC") and i + 2 < len(lines):
                it["b"] = lines[i + 2]
        elif l.startswith("Rune:"):
            r = l.split(":", 1)[1].strip()
            if r and r != "None":
                it["runes"].append(r)
        elif l == "Corrupted":
            it["cor"] = True
        elif i > at and l not in ("Mirrored", "Sanctified"):
            it["mods"].append(re.sub(r"\{[^}]*\}", "", l).strip())
    return it


def _active(root, tag, attr):
    """ชุดที่ผู้เล่นเลือกใช้อยู่ (PoB หนึ่งไฟล์มีได้หลายชุด)"""
    sets = root.findall(tag) if root is not None else []
    want = root.get(attr) if root is not None else None
    return next((s for s in sets if s.get("id") == want), sets[0] if sets else root)


def parse(xml):
    try:
        doc = ET.fromstring(xml)
    except ET.ParseError as e:
        raise PobError("errPobCode") from e
    build = doc.find("Build")
    if build is None:
        raise PobError("errPobCode")
    stats = {s.get("stat"): s.get("value") for s in build.findall("PlayerStat")}

    def num(*keys):
        for k in keys:
            try:
                v = float(stats[k])
            except (KeyError, TypeError, ValueError):
                continue
            if v and v == v and abs(v) != float("inf"):
                return v
        return None

    items_root = doc.find("Items")
    by_id = {i.get("id"): parse_item(i.text) for i in items_root.findall("Item")} if items_root is not None else {}
    items, used = [], set()

    def add(slot, item_id):
        if item_id in by_id and item_id not in used:
            used.add(item_id)
            items.append({"slot": slot, **by_id[item_id]})

    iset = _active(items_root, "ItemSet", "activeItemSet")
    for s in iset.findall("Slot") if iset is not None else []:
        add(s.get("name") or "", s.get("itemId"))

    tree = doc.find("Tree")
    specs, nodes = tree.findall("Spec") if tree is not None else [], []
    if specs:
        try:
            spec = specs[int(tree.get("activeSpec") or 1) - 1]
        except (ValueError, IndexError):
            spec = specs[0]
        nodes = [int(x) for x in re.findall(r"\d+", spec.get("nodes") or "")]
        for s in spec.iter("Socket"):
            add("Jewel", s.get("itemId"))

    skills, gems = doc.find("Skills"), []
    sset = _active(skills, "SkillSet", "activeSkillSet")
    groups = sset.findall("Skill") if sset is not None else []
    for g in groups:
        gems += [{"n": x.get("nameSpec") or "", "sup": "Support" in (x.get("gemId") or x.get("skillId") or "")}
                 for x in g.findall("Gem") if x.get("enabled") != "false"]
    linked = []
    for g in groups:
        on = [(x.get("nameSpec") or "", "Support" in (x.get("gemId") or x.get("skillId") or "")) for x in g.findall("Gem") if x.get("enabled") != "false"]
        sup = [n for n, s in on if s]
        linked += [{"n": n, "sup": sup if k == 0 else []} for k, n in enumerate(n for n, s in on if not s and n)]
    try:
        main_gems = groups[int(build.get("mainSocketGroup") or 1) - 1].findall("Gem")
    except (ValueError, IndexError):
        main_gems = []
    main = next((x.get("nameSpec") for x in main_gems
                 if "Support" not in (x.get("gemId") or x.get("skillId") or "")), "")
    asc = build.get("ascendClassName") or ""
    return {"cls": build.get("className") or "", "asc": "" if asc == "None" else asc,
            "level": build.get("level") or "", "main": main or "",
            "dps": num("FullDPS", "CombinedDPS", "TotalDPS"), "life": num("Life"), "es": num("EnergyShield"),
            "ehp": num("TotalEHP"), "items": items, "gems": gems, "skills": linked, "nodes": nodes}


def load(text):
    return parse(decode(fetch_code(text)))
