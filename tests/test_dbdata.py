"""ฐานข้อมูลไอเทม / สกิล (dbdata.py): ย่อข้อความต่อเลเวล ความเสียหายของอาวุธ ผลจากคุณภาพ และการจัดหมวด"""
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import dbdata  # noqa: E402


def unpack(e, i):
    """แบบเดียวกับ unpack() ใน js/dbtext.js"""
    if isinstance(e, str):
        return e
    if isinstance(e, list):
        return e[i]
    return "".join(s + (e["v"][i][k] if k < len(e["v"][i]) else "") for k, s in enumerate(e["p"]))


class Pack(unittest.TestCase):
    def test_roundtrip(self):
        cases = [["Deals 9 to 13 Fire Damage", "Deals 12 to 18 Fire Damage", "Deals 1.5 to 20 Fire Damage"],
                 ["same", "same"], ["", "3% more", "6% more"], ["Limit 2 patches", "Limit 2 patches", "Limit 3 patches"],
                 ["เพิ่ม 3%", "เพิ่ม 10%"], ["radius 2.4 metres", "radius 3 metres"]]
        for texts in cases:
            e = dbdata.pack(texts)
            self.assertEqual([unpack(e, i) for i in range(len(texts))], texts)
        self.assertEqual(dbdata.pack(["same", "same"]), "same")
        self.assertIsInstance(dbdata.pack(["a 1", "a 2"]), dict)
        self.assertIsInstance(dbdata.pack(["", "a 2"]), list)      # รูปประโยคต่างกัน เก็บทั้งรายการ

    def test_series(self):
        self.assertEqual(dbdata.series([5, 5, 5]), 5)
        self.assertEqual(dbdata.series([5, 6]), [5, 6])


class Art(unittest.TestCase):
    def test_paths(self):
        self.assertEqual(dbdata.ART("Art/2DItems/Rings/IronRing.dds"), "2DItems/Rings/IronRing")
        self.assertEqual([dbdata.ART("Art/2DArt/SkillIcons/4k/.dds"), dbdata.ART(None), dbdata.ART("")], ["", "", ""])


class NinjaUnique(unittest.TestCase):
    """ของ Unique จาก poe.ninja: เก็บสกิลที่ให้ ค่าของไอเทม และความต้องการไว้ด้วย (ninja.norm_stash)"""

    def test_fields(self):
        import ninja
        line = {"id": 1, "detailsId": "makoto", "name": "Makoto", "baseType": "Cursed Blade", "primaryValue": 5, "levelRequired": 65, "flavourText": "A deal\r\nwas struck.",
                "implicitModifiers": [{"text": "(10-20)% increased [ParriedDebuff|Parried Debuff] Magnitude", "optional": False}],
                "explicitModifiers": [{"text": "Fangs inflict [Bleeding]", "optional": True}],
                "propertyModifiers": [{"text": "[Physical] Damage: (248-298)-(416-499)", "optional": False}, {"text": "[Chaos] Damage: 19-29", "optional": True}],
                "requirementModifiers": [{"text": "[Strength|Str]: (47-79)", "optional": False}],
                "grantedSkillModifiers": [{"text": "Level (14-18) Perfect Draw", "optional": False}]}
        i = ninja.norm_stash("UniqueWeapons", {"lines": [line, {"id": 2, "name": "Plain", "primaryValue": 1}]})
        self.assertEqual(i[0]["mods"], ["(10-20)% increased Parried Debuff Magnitude", "Fangs inflict Bleeding"])
        self.assertEqual((i[0]["gs"], i[0]["rq"], i[0]["mo"], i[0]["fl"]), ([["Level (14-18) Perfect Draw", 0]], [["Str: (47-79)", 0]], [1], "A deal\nwas struck."))
        self.assertEqual(i[0]["pr"], [["Physical Damage: (248-298)-(416-499)", 0], ["Chaos Damage: 19-29", 1]])
        self.assertFalse({"gs", "pr", "rq", "mo", "fl"} & set(i[1]))      # ไม่มีข้อมูล = ไม่มีคีย์


class Damage(unittest.TestCase):
    P = {"physical_damage_min": 10, "physical_damage_max": 20}

    def test_types(self):
        hid = "local_weapon_implicit_hidden_"
        self.assertEqual(dbdata.damage(self.P, []), [["physical", 10, 20]])
        self.assertEqual(dbdata.damage(self.P, [{"id": hid + "%_base_damage_is_fire", "min": 100}]), [["fire", 10, 20]])
        self.assertEqual(dbdata.damage({"physical_damage_min": 11, "physical_damage_max": 18}, [{"id": hid + "%_base_damage_is_fire", "min": 50}]),
                         [["physical", 5.5, 9], ["fire", 5.5, 9]])
        self.assertEqual(dbdata.damage(self.P, [{"id": hid + "added_minimum_chaos_damage", "min": 7}, {"id": hid + "added_maximum_chaos_damage", "min": 19}]),
                         [["physical", 10, 20], ["chaos", 7, 19]])
        self.assertEqual(dbdata.damage({"physical_damage_min": 0, "physical_damage_max": 0}, []), [])


class Quality(unittest.TestCase):
    H = {"negate": {"multiplier": -1.0, "type": "int"}, "divide_by_ten_1dp_if_required": {"divisor": 10.0, "precision": 1, "type": "int"},
         "milliseconds_to_seconds_1dp": {"divisor": 1000.0, "precision": 1, "fixed": True, "type": "int"}, "canonical_line": {"type": "string"}}

    def q(self, stat, stats, alt=False):
        return dbdata._quality({"static": {"alt_quality_stats" if alt else "quality_stats": [{"stat": stat, "stats": stats}]}}, self.H)

    def test_values(self):
        self.assertEqual(self.q("+{a}% chance to fire 2 additional [Projectile|Projectiles]", {"a": 500}), (["+10% chance to fire 2 additional Projectiles"], 0))
        self.assertEqual(self.q("{a/negate}% reduced penalty", {"a": -1000}), (["20% reduced penalty"], 0))
        self.assertEqual(self.q("+{a/divide_by_ten_1dp_if_required} metres", {"a": 200}), (["+0.4 metres"], 0))
        self.assertEqual(self.q("linger {a/milliseconds_to_seconds_1dp} seconds", {"a": 100000}), (["linger 2.0 seconds"], 0))
        self.assertEqual(self.q("two\nlines {a}", {"a": 50}, alt=True), (["two lines 1"], 0))

    def test_missing_is_counted_not_shown(self):
        for stat, stats in (("{a}% more", {}), ("{a/unknown_handler}", {"a": 1}), ("{a/canonical_line}", {"a": 1})):
            self.assertEqual(self.q(stat, stats), ([], 1))


class Items(unittest.TestCase):
    def build(self):
        item = lambda name, cls, **kw: {"name": name, "item_class": cls, "release_state": "released", "drop_level": 1, "implicits": [], "properties": {},  # noqa: E731
                                        "visual_identity": {"dds_file": "Art/2DItems/X.dds", "id": "X"}, **kw}
        base = {"a": item("Iron Ring", "Ring", implicits=["m1", "hidden"]), "a2": item("Iron Ring", "Ring", implicits=["m1", "hidden"]),
                "b": item("[DNT] Test", "Ring"), "c": item("Fireball", "Active Skill Gem"), "d": item("New Thing", "BrandNewClass"),
                "e": item("Old", "Ring", release_state="unreleased"),
                "f": item("Orb", "StackableCurrency", properties={"description": "Use [Rune|Runes]", "directions": "Right click", "stack_size": 20})}
        th = {"f": {"name": "<size:37>{ออร์บ}", "properties": {"description": "ใช้[Rune|อักขระ]", "directions": "คลิกขวา"}}}
        mods = {"m1": {"text": "+(5-10) to [Strength]"}, "hidden": {"text": "", "stats": []}}
        uniq = {"1": {"name": "Astramentis", "item_class": "Amulet", "visual_identity": {"dds_file": "Art/U.dds", "id": "U1"}},
                "2": {"name": "Astramentis", "item_class": "Amulet", "is_alternate_art": True, "visual_identity": {"dds_file": "Art/U2.dds", "id": "U2"}}}
        return dbdata.compact_items(base, th, {"Ring": {"name": "Rings"}}, {"Ring": {"name": "แหวน"}}, {}, {}, {"U1": "Flavour"}, {"U1": "ภาษาไทย"}, mods, uniq, {})

    def test_rows(self):
        d = self.build()
        self.assertEqual([r["n"] for r in d["items"]], ["New Thing", "Iron Ring", "Orb"])      # ซ้ำกันเหลือชิ้นเดียว; DNT, เจม, ยังไม่ออก ไม่เอา
        ring = next(r for r in d["items"] if r["n"] == "Iron Ring")
        self.assertEqual((ring["m"], ring["i"]), (["+(5-10) to Strength"], "2DItems/X"))
        orb = next(r for r in d["items"] if r["n"] == "Orb")
        self.assertEqual((orb["t"], orb["d"], orb["use"], orb["s"]), ("ออร์บ", ["Use Runes", "ใช้อักขระ"], ["Right click", "คลิกขวา"], 20))
        self.assertNotIn("u", orb)      # u = ธง Unique ของหน้าเว็บ ห้ามชนกับข้อมูล

    def test_groups(self):
        d = self.build()
        g = dict(d["groups"])
        self.assertEqual((g["gJewellery"], g["gCurrency"], g["gOther"]), (["Ring"], ["StackableCurrency"], ["BrandNewClass"]))      # คลาสใหม่ไม่หาย
        self.assertEqual(d["classes"]["Ring"], ["Rings", "แหวน"])
        self.assertEqual(d["uniques"], [{"n": "Astramentis", "c": "Amulet", "i": "U", "f": ["Flavour", "ภาษาไทย"]}])


class Skills(unittest.TestCase):
    def build(self):
        def skill(lang):
            dmg = "Deals {} to {} [Fire] Damage" if lang == "en" else "สร้างความเสียหาย [Fire|ไฟ] {} ถึง {}"
            return {"active_skill": {"display_name": "Fireball" if lang == "en" else "บอลไฟ", "description": "Launch" if lang == "en" else "ปล่อย", "types": ["Spell"], "weapon_restrictions": []},
                    "cast_time": 1200, "static": {}, "per_level": {"1": {"costs": {"Mana": 10}}, "2": {"costs": {"Mana": 12}}},
                    "stat_sets": [{"label": ["Projectile", "Projectile" if lang == "en" else "โพรเจกไทล์", True, True, True],
                                   "static": {"crit_chance": 700, "stat_text": {"r": "Radius 1.7"}, "tooltip_order": ["d", "r"], "quality_stats": [{"stat": "+{q}% chance", "stats": {"q": 500}}]},
                                   "per_level": {"1": {"stat_text": {"d": dmg.format(9, 13)}}, "2": {"stat_text": {"d": dmg.format(12, 18)}}}},
                                  {"label": ["Hidden", "Hidden", False, False, True], "static": {"stat_text": {"x": "secret"}}, "per_level": {"1": {}, "2": {}}}]}
        gem = lambda name, **kw: {"base_item": {"display_name": name, "release_state": "released"}, "gem_type": "active", "color": "b", "tags": ["fire", "grants_active_skill"],  # noqa: E731
                                  "grants_skills": ["FB"], "requirement_weights": {"strength": 0, "dexterity": 0, "intelligence": 100}, "crafting_level": 3, **kw}
        gems = {"g1": gem("Fireball", recommended_supports=["g3", "g2"]), "g2": gem("Coming Soon"), "g3": gem("Brutality I", gem_type="support", support_text="Supports"), "g4": gem("Fireball", recommended_supports=["g3", "g2"])}
        th_gems = {k: {"base_item": {"display_name": "<size:37>{บอลไฟ}"}} for k in ("g1", "g4")}
        return dbdata.compact_skills(gems, th_gems, {"FB": skill("en")}, {"FB": skill("th")}, {"fire": "[Fire]", "grants_active_skill": None}, {"fire": "[Fire|ไฟ]"},
                                     {"Mana": {"format_text": "{0} Mana"}}, {"Mana": {"format_text": "มานา {0}"}}, {}, {}, {})

    def test_gems(self):
        d = self.build()
        self.assertEqual([r["n"] for r in d["skills"]], ["Brutality I", "Fireball"])      # Coming Soon ไม่เอา; g1 กับ g4 เหมือนกันทุกค่า เหลือตัวเดียว
        fb = d["skills"][1]
        self.assertEqual((fb["t"], fb["k"], fb["g"], fb["tier"], fb["r"], fb["rec"], fb["q"]), ("บอลไฟ", "a", ["fire"], 3, [0, 0, 100], ["Brutality I"], [["+10% chance"]]))
        self.assertEqual(fb["d"], ["Launch", "ปล่อย"])
        self.assertEqual(d["skills"][0]["k"], "s")
        self.assertEqual((d["tags"], d["costs"]), ({"fire": ["Fire", "ไฟ"]}, {"Mana": ["{0} Mana", "มานา {0}"]}))

    def test_levels(self):
        part = self.build()["skills"][1]["parts"][0]
        self.assertEqual((part["lv"], part["ct"], part["x"]), ([1, 2], 1200, {"costs": {"Mana": [10, 12]}}))
        self.assertEqual(len(part["sets"]), 1)      # ชุดที่เกมซ่อนไม่แสดง
        s = part["sets"][0]
        self.assertEqual((s["l"], s["crit"]), (["Projectile", "โพรเจกไทล์"], 700))
        self.assertEqual([unpack(e, 1) for e in s["e"]], ["Deals 12 to 18 Fire Damage", "Radius 1.7"])      # เรียงตาม tooltip_order
        self.assertEqual(unpack(s["t"][0], 0), "สร้างความเสียหาย ไฟ 9 ถึง 13")


if __name__ == "__main__":
    unittest.main()
