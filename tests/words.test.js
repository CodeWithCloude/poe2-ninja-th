import assert from "node:assert/strict";
import test from "node:test";
import { gt, setDict, setThai, wordsIn } from "../js/gametext.js";
import { OWN, TERMS } from "../js/glossary.js";
import { termsIn } from "../js/words.js";

setDict({ names: { "Iron Rune": "อักขระเหล็ก" }, words: { Minion: ["Minions", "x", "มิเนียน", "y"], Fire: ["Fire", "x", "ไฟ", "y"] }, forms: [["Minions", "Minion"], ["มิเนียน", "Minion"], ["ไฟ", "Fire"], ["Fire", "Fire"]],
  marks: { "minions deal #% fire damage": [0, 3] }, lines: { "minions deal #% fire damage": [["มิเนียน ทำไฟ {0}%", [0], [1, 2]]], "# life": [["ชีวิต {0}", [0]]] } });
const cut = (s) => wordsIn(s)?.map(([a, b, id]) => [s.slice(a, b), id]);
test("คำเฉพาะในประโยค mod ตามที่ไฟล์เกมระบุ ทั้งสองภาษา", () => {
  const s = gt("Minions deal 5% Fire Damage"); assert.deepEqual(cut(s), [["มิเนียน", "Minion"], ["ไฟ", "Fire"]]);
  assert.deepEqual(cut(gt("Minions deal 5% Fire Damage\n+3 Life").split("\n").join(", ")), [["มิเนียน", "Minion"], ["ไฟ", "Fire"]]);
  assert.deepEqual([cut(gt("+3 Life")), cut("ข้อความของแอป มิเนียน"), cut(gt("Iron Rune"))], [[], undefined, undefined]);
  setThai(false); assert.deepEqual(cut(gt("Minions deal 5% Fire Damage")), [["Minions", "Minion"], ["Fire", "Fire"]]); setThai(true);
});
test("คำในหน้าแอป: ไม่ติดกลางคำอื่น", () => {
  const f = (s) => termsIn(s).map(([a, b, id]) => [s.slice(a, b), id]);
  assert.deepEqual(f("ได้จาก Genesis Tree เท่านั้น · มิเนียน"), [["Genesis Tree", "GenesisTree"], ["มิเนียน", "Minion"]]);
  assert.deepEqual(f("Ulaman · ilvl 65 · T3"), [["Ulaman", "AbyssLord"], ["ilvl", "ItemLevel"], ["T3", "Tier"]]);
  assert.deepEqual(f("Magically Rarely Tiered T1x"), []);
});
test("ลิงก์ในคำอธิบายที่เขียนเองไม่ชี้ไปที่ว่าง", () => {
  const game = ["ContainsBreach", "BreachWombgift", "Hiveblood", "Minion", "Catalyst", "Abyssalify", "Bloodmark", "Forgemark", "Fracture", "ItemRarity", "Crafted", "Resistances", "Corrupted"];      // มีคำอธิบายในไฟล์เกมจริง
  for (const [id, v] of Object.entries(OWN)) { assert.equal(v.length, 4, id); for (const s of v.slice(2)) for (const [, k] of s.matchAll(/\[(\w+)\|/g)) assert.ok(OWN[k] || game.includes(k), `${id} -> ${k}`); }
  assert.ok(Object.keys(TERMS).length > 20);
});
