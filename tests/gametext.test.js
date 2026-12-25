import assert from "node:assert/strict";
import test from "node:test";
import { gt, hay, isName, setDict, setThai } from "../js/gametext.js";
import { search } from "../js/pricing.js";

setDict({ names: { "Iron Rune": "อักขระเหล็ก" }, lines: {
  "#% increased attack speed": [["เพิ่มความเร็ว {0}%", [0]]], "adds # to # fire damage": [["ไฟ {0} ถึง {1}", [0, 1]]],
  "# to maximum life": [["ชีวิต {0}", [0]]], "gain # per # life": [["ผิด", [0, "5"]], ["ได้ {0} ต่อชีวิต 10", [0, "10"]]], "b # then #": [["{1} ก่อน {0}", [0, 1]]] } });
test("แปลข้อความเกม", () => {
  assert.equal(gt("Iron Rune"), "อักขระเหล็ก");
  assert.equal(gt("25% increased Attack Speed"), "เพิ่มความเร็ว 25%");
  assert.equal(gt("Adds 1 to (4-9) Fire Damage"), "ไฟ 1 ถึง (4-9)");
  assert.equal(gt("+(80-99) to maximum Life\n-5 to maximum Life"), "ชีวิต +(80-99)\nชีวิต -5");
  assert.equal(gt("Gain 3 per 10 Life"), "ได้ 3 ต่อชีวิต 10");
  assert.equal(gt("Gain 3 per 7 Life"), "Gain 3 per 7 Life");
  assert.equal(gt("B 1 then 2"), "2 ก่อน 1");
  assert.equal(gt("Bonded: +5 to maximum Life"), "Bonded: ชีวิต +5");
  assert.equal(gt("Mageblood"), "Mageblood");
});
test("ค้นหาได้สองภาษา และสลับอังกฤษแล้วไม่แปล", () => {
  const items = [{ cat: "Runes", n: "Iron Rune", v: 1, h: hay("Iron Rune") }];
  for (const q of ["อักขระ", "iron", "รูน"]) assert.equal(search(items, { q }).length, 1, q);
  assert.ok(isName("Iron Rune", " อักขระเหล็ก ") && isName("Iron Rune", "iron rune"));
  setThai(false); assert.equal(gt("Iron Rune"), "Iron Rune"); setThai(true);
});
