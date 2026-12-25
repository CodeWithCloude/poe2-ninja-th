"""python -m unittest discover tests"""
import base64
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import gamedata  # noqa: E402
import history  # noqa: E402
import ninja  # noqa: E402
import pob  # noqa: E402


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

    def test_clean(self):
        self.assertEqual(ninja.clean("100% [Rune|Runes] [Fire]"), "100% Runes Fire")


class Game(unittest.TestCase):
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
