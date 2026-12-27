"""python -m unittest discover tests"""
import base64
import hashlib
import io
import json
import sys
import tempfile
import urllib.error
import time
import unittest
import zipfile
import zlib
from pathlib import Path
from unittest import mock

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import gamedata  # noqa: E402
import gametext  # noqa: E402
import guaranteed  # noqa: E402
import pairs  # noqa: E402
import history  # noqa: E402
import icons  # noqa: E402
import menu  # noqa: E402
import ninja  # noqa: E402
import pob  # noqa: E402
import rate  # noqa: E402
import stack  # noqa: E402
import trade  # noqa: E402
import update  # noqa: E402


def enc(xml):
    return base64.urlsafe_b64encode(zlib.compress(xml.encode())).decode()


class Pob(unittest.TestCase):
    def test_real_build(self):
        b = pob.load((HERE / "fixtures" / "deadeye.txt").read_text())
        self.assertEqual((b["asc"], b["level"], len(b["items"])), ("Deadeye", "96", 20))
        self.assertIn(("From Nothing", "Diamond", True), [(i["n"], i["b"], i["cor"]) for i in b["items"]])

    def test_bad_input(self):
        for text, err in (("abc", "errPobCode"), ("", "errPobCode"), ("https://evil.test/x", "errPobLink"),
                          (enc("<a/>"), "errPobCode"), (enc('<!DOCTYPE x [<!ENTITY a "b">]><Build/>'), "errPobCode"),
                          (enc("<a>" + " " * 9_000_000 + "</a>"), "errPobBig")):
            with self.assertRaises(pob.PobError) as c:
                pob.load(text)
            self.assertEqual(str(c.exception), err)

    def test_links(self):
        raw = "https://poe.ninja/poe2/pob/raw/"
        for link, want in (("https://poe.ninja/poe2/profile/A-1/lg/character/Bob", raw + "profile/code/A-1/lg/Bob"),
                           ("https://poe.ninja/th/poe2/profile/A-1/lg/character/Bob", raw + "profile/code/A-1/lg/Bob"),
                           ("https://poe.ninja/pt-BR/poe2/pob/ab12", raw + "ab12"),
                           ("poe.ninja/poe2/builds/lg/character/A-1/B%C3%B6b?x=1#i=0", raw + "profile/code/A-1/lg/B%C3%B6b"),
                           ("https://poe.ninja/poe2/pob/ab12", raw + "ab12"), ("https://pobb.in/u/me/xY_1", "https://pobb.in/xY_1/raw"),
                           ("https://evil.test/poe.ninja/poe2/pob/a", None), ("eNrtabc", None)):
            self.assertEqual(pob.raw_url(link), want)
        with self.assertRaises(pob.PobError) as c:
            pob.raw_url("https://poe.ninja/poe2/builds/lg")
        self.assertEqual(str(c.exception), "errNinjaLink")


class Prices(unittest.TestCase):
    def test_failed_category_keeps_old_price(self):
        good = [(c, [{"k": c, "v": 1}], {"exalted": 300}) for c in ninja.EXCHANGE + ninja.STASH]
        bad = [("Currency", None, "timeout")] + [(c, [{"k": c, "v": 2}], None) for c, _, _ in good[1:]]
        with tempfile.TemporaryDirectory() as d:
            n = ninja.Ninja(d)
            with mock.patch.object(n, "_fetch", side_effect=[good, bad]):
                n.refresh("X")
                n.data["X"]["checked"] = 0
                s = n.refresh("X")
        self.assertEqual((s["cats"]["Currency"][0]["v"], s["cats"]["Runes"][0]["v"], s["failed"]), (1, 2, ["Currency"]))
        self.assertEqual(s["rates"], {"exalted": 300})

    def test_new_category_ignores_fresh_cache(self):
        rows = [(c, [{"k": c, "v": 1}], {"exalted": 300}) for c in ninja.EXCHANGE + ninja.STASH]
        with tempfile.TemporaryDirectory() as d:
            n = ninja.Ninja(d)
            with mock.patch.object(n, "_fetch", side_effect=[[r for r in rows if r[0] != "Forgemarks"], rows]) as f:
                for calls in (1, 2, 2):
                    s = n.refresh("X")
                    self.assertEqual(f.call_count, calls)
            self.assertEqual(list(s["cats"]), ninja.EXCHANGE + ninja.STASH)

    def test_menu_from_site(self):
        row = "{availableViews:[`%s`],hideFromSidebar:!%d,icon:`x`,title:{id:`a`,message:`%s`},type:`%s`,url:`u`}"
        js = ",".join([row % ("exchange", 1, c + " & x", c) for c in ninja.EXCHANGE + ["NewThing"]] + [row % ("exchange", 0, "h", "Hidden")]
                      + [row % ("stash", 1, c, c) for c in ninja.STASH])
        self.assertIsNone(menu.parse(js.replace("UncutGems", "Scarabs")))
        base = menu.ASSETS + "_astro/"
        web = {menu.PAGE.format("lg"): f'<a href="{base}a.mjs"><script src="https://evil.test/b.mjs">', base + "a.mjs": 'import"./b.mjs"', base + "b.mjs": js}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(menu, "_text", side_effect=web.__getitem__) as get:
            n = ninja.Ninja(d)
            for _ in range(2):
                n.menu.check("lg")
            self.assertEqual(get.call_count, 3)
            self.assertIn(["NewThing", "exchange", "NewThing & x"], n.menu.list)
            self.assertNotIn("Hidden", [c[0] for c in n.menu.list])
            self.assertEqual(ninja.Ninja(d).menu.list, n.menu.list)
            with mock.patch.object(ninja, "get_json", return_value={"lines": []}) as g:
                self.assertEqual(n.refresh("X")["failed"], [])
                self.assertTrue(any("exchange/current/overview" in c.args[0] and "type=NewThing" in c.args[0] for c in g.call_args_list))
            n.menu.next, get.side_effect = 0, OSError()
            n.menu.check("lg")
            self.assertIn("NewThing", [c[0] for c in n.menu.list])

    def test_pairs(self):
        d = {"pairs": [{"id": "exalted", "rate": 14.9, "volumePrimaryValue": 24, "history": [{"rate": 14.9}, {"rate": 9}, {"rate": 12}, {"rate": 13}, {"rate": 1}]}, {"id": "chaos", "rate": 1.78}, {"id": "divine"}, {"id": "mirror", "rate": 1}]}
        p = pairs.Pairs()
        with mock.patch.object(ninja, "get_json", return_value=d) as g:
            for _ in range(2):
                self.assertEqual(p.get("X Y", ["Essences:a", "Evil:b"], {"Essences:a"}), {"Essences:a": {"exalted": [14.9, 24, 9, 14.9], "chaos": [1.78, 0, 1.78, 1.78]}})
            self.assertEqual(g.call_count, 1)
            self.assertIn("league=X+Y&type=Essences&id=a", g.call_args.args[0])
            g.side_effect = OSError()
            self.assertEqual(p.get("X", ["Essences:a"], {"Essences:a"}), {})

    def test_market_ratio_from_game(self):
        im = Image.open(HERE / "fixtures" / "ratio.png").convert("RGB")     # ตัวเลขจากจอจริงสามภาพ
        got = [rate.number(im.crop((0, 22 * i, 190, 22 * i + 22)), 95, 22, 1080) for i in range(3)]
        self.assertEqual(got, [(4.42, 1), (14, 1), (61, 1)])
        self.assertIsNone(rate.number(Image.new("RGB", (190, 22)), 95, 22, 1080))

    def test_clean(self):
        self.assertEqual(ninja.clean("100% [Rune|Runes] [Fire]"), "100% Runes Fire")


class Game(unittest.TestCase):
    def test_keywords(self):
        en = {"Minion": {"term": "Minions", "definition": "Allies\r\n[Hit|hit]"}, "Empty": {"term": "", "definition": ""}, "Bad": {"term": "[DNT] x", "definition": "y"}}
        th = {"Minion": {"term": "มิเนียน", "definition": "เพื่อน"}}
        self.assertEqual(gametext.keywords(en, th), {"Minion": ["Minions", "Allies\n[Hit|hit]", "มิเนียน", "เพื่อน"]})
        e = [{}] * 3 + [{"passives": {}}]
        st = lambda k, t: [{"ids": ["a"], k: [{"string": t}]}]  # noqa: E731
        p = [x for v in e for x in (v, v)]
        d = gametext.compact(*p, st("English", "[Minion|Minions] deal {0} [Empty|x]"), st("Thai", "[Minion|มิเนียน] สร้าง {0}"), [], [], en, th, {})
        self.assertEqual((d["marks"], [d["forms"][i][0] for i in d["lines"]["minions deal # x"][0][2]]), ({"minions deal # x": [0]}, ["มิเนียน"]))

    def test_trade_stats(self):
        raw = {"result": [{"id": "explicit", "entries": [{"id": "explicit.stat_1", "text": "+# to Armour (Local)"}, {"id": "explicit.stat_2", "text": "# to Armour"}]},
                          {"id": "fractured", "entries": [{"id": "fractured.stat_2", "text": "# to Armour"}]}, {"id": "pseudo", "entries": [{"id": "pseudo.x", "text": "#"}]}]}
        self.assertEqual(trade.compact(raw), {"stats": {"# to armour": [["stat_1", 1], ["stat_2", 0]]}, "kinds": {"explicit": ["stat_1", "stat_2"], "fractured": ["stat_2"]}})
        self.assertRaises(ValueError, trade.compact, {"result": []})
        with tempfile.TemporaryDirectory() as d, mock.patch.object(trade.urllib.request, "urlopen", side_effect=OSError()) as g:
            t = trade.Trade(Path(d) / "x.json")
            self.assertEqual((t.get(), t.get(), g.call_count), ({"stats": {}, "kinds": {}}, {"stats": {}, "kinds": {}}, 1))

    def test_new_items_after_a_patch(self):
        page = '<table><tr><th>Pre/Suf</th></tr><tr><td>Rings</td><td>+(1—2) to <a>Life</a></td><td>Prefix</td><td>10</td></tr></table>'
        with tempfile.TemporaryDirectory() as d, mock.patch.object(guaranteed, "fetch", return_value=page) as g:
            x = guaranteed.Extra(Path(d) / "new.json", HERE.parent / "js")
            items = {"Swift Alloy": "a new guaranteed modifier", "Nova Alloy": "a new guaranteed modifier", "Nova Orb": "adds a modifier"}
            self.assertEqual(x.get(items), {})
            for _ in range(100):
                if not x.busy:
                    break
                time.sleep(0.02)
            want = {"Nova Alloy": [{"c": "Rings", "t": "+(1-2) to Life", "g": "p", "l": 10}]}
            self.assertEqual((x.get(items), g.call_count, guaranteed.Extra(Path(d) / "new.json", HERE.parent / "js").get(items)), (want, 1, want))

    def test_missing_optional_file_and_new_mod_source(self):
        gone = urllib.error.HTTPError("u", 404, "x", {}, None)
        with mock.patch.object(gamedata, "_open", side_effect=gone):
            self.assertEqual(gamedata._load("keywords.min.json", gametext.OPTIONAL), {})
            self.assertRaises(OSError, gamedata._load, "mods.min.json", gametext.OPTIONAL)
        mod = {"domain": "item", "generation_type": "prefix", "groups": ["A"], "type": "A", "text": "x", "spawn_weights": [{"tag": "ring", "weight": 0}, {"tag": "void_forge", "weight": 1}]}
        base = {"release_state": "released", "item_class": "Ring", "domain": "item", "name": "Iron Ring", "tags": ["ring", "default"]}
        self.assertEqual(gamedata.compact({"A1": mod}, {"r": base})["special"], ["void_forge"])

    def test_enchants_bloodforged_and_jewels(self):
        w = [{"tag": "ring", "weight": 1}]
        mods = {"CorruptionMana1": {"domain": "item", "generation_type": "corrupted", "groups": ["M"], "text": "+(1-2) Mana", "spawn_weights": w},
                "CorruptionUpgradeMana1": {"domain": "item", "generation_type": "unique", "text": "+(5-6) Mana", "spawn_weights": []},
                "Blood1": {"domain": "conquerors", "generation_type": "suffix", "groups": ["B"], "type": "B", "required_level": 65, "text": "Blood", "spawn_weights": w}}
        base = {"release_state": "released", "item_class": "Jewel", "domain": "misc", "name": "Diamond", "tags": ["jewel", "not_for_sale"], "implicits": ["none"]}
        d = gamedata.compact(mods, {"a": base, "b": {**base, "item_class": "Ring", "domain": "item", "name": "Hidden"}})
        self.assertEqual((d["corrupt"][0]["u"], d["blood"][0]["l"], d["mods"], [b["n"] for b in d["bases"]]), ("+(5-6) Mana", 65, [], ["Diamond"]))

    def test_rebuild_only_on_new_version_and_survives_outage(self):
        stat = {"domain": "item", "generation_type": "prefix", "groups": ["A"], "type": "A", "required_level": 1, "text": "+(1-2) [Life|Life]",
                "spawn_weights": [{"tag": "ring", "weight": 1}]}
        base = {"release_state": "released", "domain": "item", "item_class": "Ring", "tags": ["ring"], "name": "R", "implicits": []}
        files = {"mods.min.json": {"a": stat}, "base_items.min.json": {"r": base, "o": {"release_state": "released", "item_class": "StackableCurrency", "tags": [], "name": "Orb", "properties": {"description": "adds a modifier"}}}}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(gamedata, "_load", side_effect=files.get) as load, \
                mock.patch.object(gamedata, "stamp", side_effect=[{"patch": "1", "format": 1}] * 2 + [{"patch": "2", "format": 1}, OSError()]):
            g = gamedata.GameData(d)
            for loads in (2, 2, 4, 4):
                self.assertEqual(g.get()["mods"][0]["t"], "+(1-2) Life")
                self.assertEqual(load.call_count, loads)
                g.checked = 0
            self.assertEqual(g.data["stamp"]["patch"], "2")


class GameText(unittest.TestCase):
    def test_template(self):
        self.assertEqual(gametext.template("{0}% more per 10 Life", "ก {0}"), ("#% more per # life", ["ก {0}", [0, "10"]]))
        self.assertEqual(gametext.text("+{0} to [Life|Life]"), "{0} to Life")
        self.assertEqual(gametext.text("<size:37>{ปลดพันธะ}"), "ปลดพันธะ")


class Pictures(unittest.TestCase):
    def test_finds_icon_on_grid(self):
        import numpy as np
        from PIL import Image
        rng = np.random.default_rng(1)
        ic = icons.Icons("unused")
        for n in range(12):
            a = np.zeros((108, 108, 4), np.uint8)
            a[14:94, 14:94, :3] = np.kron(rng.integers(0, 255, (8, 8, 3)), np.ones((10, 10, 1)))
            a[14:94, 14:94, 3] = 255
            ic.im[f"u{n}"] = (Image.fromarray(a, "RGBA"), (1, 1))
        im = Image.new("RGB", (420, 160), (12, 14, 40))
        for u, x, y in (("u3", 53, 53), ("u7", 210, 0)):
            t = ic.im[u][0].resize((53, 53))
            im.paste(t, (x, y), t)
        got = ic.find(im, 1080)
        self.assertEqual(sorted(h["img"] for h in got), ["u3", "u7"])
        self.assertTrue(all(abs(h["x"] - {"u3": 53, "u7": 210}[h["img"]]) < 5 for h in got))
        self.assertEqual([h["img"] for h in ic.find(im, 1080, at=(230, 20))], ["u7"])
        self.assertEqual(ic.find(Image.new("RGB", (300, 200), (12, 14, 40)), 1080), [])

    def test_stack_count(self):
        import numpy as np
        from PIL import Image
        shapes = {d: (np.array(v).reshape(9, 6), r) for d, v, r in json.loads(stack.FILE.read_text())}
        self.assertEqual(sorted(shapes), list(range(10)))
        for want in (7, 16, 48, 203, 159):
            im, x = Image.new("RGB", (53, 53), (10, 12, 40)), 4
            for c in str(want):
                g, r = shapes[int(c)]
                w = max(3, round(11 * r))
                im.paste(Image.fromarray((g * 2.55).astype(np.uint8)).resize((w, 11), Image.BICUBIC).convert("RGB"), (x, 8))
                x += w + 1
            self.assertEqual(stack.count(im, 0, 0, 52.6), want)
        self.assertEqual(stack.count(Image.new("RGB", (53, 53), (10, 12, 40)), 0, 0, 52.6), 0)

    def test_icon_size(self):
        self.assertEqual(icons.cells("https://assets.poe.ninja/x.webp", (108, 108)), (1, 1))


class Update(unittest.TestCase):
    def setUp(self):
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            z.writestr(f"{update.NAME}/{update.NAME}.exe", "new")
        self.zip = b.getvalue()

    def release(self, tag="v99.0.0", **kw):
        a = {"name": "a.zip", "browser_download_url": update.ASSETS + "v99.0.0/a.zip", "size": len(self.zip), "digest": "sha256:" + hashlib.sha256(self.zip).hexdigest(), **kw}
        return json.dumps({"tag_name": tag, "assets": [a]}).encode()

    def run_with(self, folder, *replies):
        u = update.Updater(folder)
        with mock.patch("urllib.request.urlopen", side_effect=[io.BytesIO(r) for r in replies]):
            return u, u.info()["new"], (u.fetch() if len(replies) > 1 else None)

    def test_versions(self):
        self.assertGreater(update.key("1.10.0"), update.key("1.9.9"))
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(self.run_with(Path(d) / "app", self.release())[1], "99.0.0")
            self.assertIsNone(self.run_with(Path(d) / "app", self.release("v" + update.VERSION))[1])
            self.assertIsNone(self.run_with(Path(d) / "app", self.release(browser_download_url="https://evil.test/a.zip"))[1])
        self.assertIsNone(update.Updater(None).info()["new"])

    def test_fetch_checks_file(self):
        with tempfile.TemporaryDirectory() as d:
            new = self.run_with(Path(d) / "app", self.release(), self.zip)[2]
            self.assertEqual((new / f"{update.NAME}.exe").read_text(), "new")
            with self.assertRaises(ValueError):
                self.run_with(Path(d) / "app", self.release(digest="sha256:" + "0" * 64), self.zip)


class Hist(unittest.TestCase):
    def test_backfill_then_daily_close(self):
        item = {"k": "a", "v": 110, "ch": 10, "sp": [0, None, 5, 10]}
        with tempfile.TemporaryDirectory() as d:
            h = history.History(d)
            h.record("X", [item], now=100 * 86400)
            self.assertEqual(h.get("X", ["a", "zz"]), {"a": [[97, 100.0], [99, 105.0], [100, 110.0]]})
            h.record("X", [{**item, "v": 120}], now=100 * 86400 + 60)
            h.record("X", [{**item, "v": 130, "sp": [], "ch": None}], now=101 * 86400)
            self.assertEqual(history.History(d).get("X", ["a"])["a"][-3:], [[99, 105.0], [100, 120.0], [101, 130.0]])


if __name__ == "__main__":
    unittest.main()
