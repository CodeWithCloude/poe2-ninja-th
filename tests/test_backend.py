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


if __name__ == "__main__":
    unittest.main()
