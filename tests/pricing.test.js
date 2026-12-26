// node --test tests/
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { T } from "../js/i18n.js";
import { bestPair, checkAlert, classTable, findUnique, fromUnit, history, movers, priceBuild, plain, search, toUnit, parseCopied, unpriced } from "../js/pricing.js";
import { liveRate, swing } from "../js/pricing.js";

const u = (n, b, v, cor = false, cat = "UniqueJewels") => ({ k: n + b + v, cat, n, b, v, cor, cnt: 50, ch: 10, sp: [0, 10] });
const items = [u("Grand Spectrum", "Ruby", 32), u("Grand Spectrum", "Emerald", 3), u("From Nothing", "Diamond", 0.5, true), u("From Nothing", "Diamond", 0.2),
  { k: "r", cat: "Runes", n: "Iron Rune", v: 0.1, vol: 50, ch: -5, sp: [0, -5] }, { k: "g", cat: "LineageSupportGems", n: "Brutus' Brain", v: 2, vol: 50, ch: 0, sp: [] }];

test("Unique จับคู่ฐานและ Corrupted", () => {
  assert.equal(findUnique(items, { n: "Grand Spectrum", b: "Ruby", cor: true }).hit.v, 32);
  assert.equal(findUnique(items, { n: "From Nothing", b: "Diamond", cor: true }).hit.v, 0.5);
  const other = findUnique(items, { n: "Grand Spectrum", b: "Sapphire", cor: false });
  assert.deepEqual([other.hit.v, other.otherBase], [3, true]);
  assert.equal(findUnique(items, { n: "ไม่มี", b: "", cor: false }), null);
});
test("ราคารวม Build: นับ Rune ซ้ำ, ของที่มีแล้ว, ราคาที่กรอกเอง", () => {
  const b = { gems: [{ n: "Brutus' Brain" }, { n: "Fork" }], items: [
    { slot: "Ring 1", rarity: "RARE", n: "A", b: "Ring", runes: [] }, { slot: "Jewel", rarity: "UNIQUE", n: "Grand Spectrum", b: "Ruby", cor: false, runes: [] },
    { slot: "Body", rarity: "RARE", n: "C", b: "Coat", runes: ["Iron Rune", "Iron Rune"] }] };
  let p = priceBuild(b, items);
  assert.equal(p.total, 34.2); assert.equal(p.missing, 2); assert.equal(p.rows.length, 5);
  p = priceBuild(b, items, { own: { "Jewel|Grand Spectrum|Ruby": true }, manual: { "Ring 1|A|Ring": 5 } });
  assert.ok(Math.abs(p.total - 7.2) < 1e-9); assert.equal(p.owned, 32); assert.equal(p.missing, 1);
});
test("แปลงหน่วย ค้นหา ประวัติ พุ่ง/ร่วง", () => {
  const r = { exalted: 300, chaos: 25 };
  assert.equal(toUnit(2, "ex", r), 600); assert.equal(fromUnit(50, "chaos", r), 2);
  assert.equal(search(items, { q: "รูน" }).length, 1); assert.equal(search(items, { q: "grand ruby", min: 10 }).length, 1);
  assert.deepEqual(history({ v: 110, ch: 10, sp: [0, null, 10] }).map((x) => x && Math.round(x)), [100, null, 110]);
  assert.deepEqual(movers(items).down.map((i) => i.k), ["r"]);
});
test("ค้นหาไม่ต้องพิมพ์ ' หรือ ö และบอก Unique ที่ไม่มีราคา", () => {
  const l = [u("Atziri's Rule", "Staff", 1), u("Mjölner", "Maul", 9)];
  for (const q of ["atziris rule", "Atziri’s", "ATZIRI'S RULE"]) assert.equal(search(l, { q })[0]?.n, "Atziri's Rule", q);
  assert.equal(search(l, { q: "mjolner" }).length, 1); assert.equal(search([{ ...l[0], h: plain("Atziri's Rule") }], { q: "atziri's" }).length, 1);
  assert.equal(parseCopied("atziris rule", l)[0].n, "Atziri's Rule");
  const names = ["Atziri's Rule", "Wylund's Stake", "Guiding Palm"];
  assert.deepEqual(unpriced([u("Guiding Palm of the Eye", "Sceptre", 9)], names, "guiding"), []);
  assert.deepEqual(unpriced(l, names, "wylunds"), ["Wylund's Stake"]); assert.deepEqual(unpriced(l, names, "atziri"), []); assert.deepEqual(unpriced(l, names, "s"), []);
});
test("ขายเป็นเงินไหนคุ้มสุด", () => {
  const r = { exalted: 360, chaos: 25 };
  assert.equal(bestPair({ exalted: [14.9, 24], chaos: [1.78, 57], divine: [0.0934, 24] }, r, 11), "divine");
  assert.equal(bestPair({ exalted: [14.9, 24], chaos: [1.78, 57], divine: [0.0934, 24] }, r), "chaos");
  assert.equal(bestPair({ exalted: [14.9, 24], chaos: [1.78, 57], divine: [0.0934, 0.2] }, r, 11), "chaos");
  assert.equal(bestPair({ exalted: [36, 9], chaos: [2.5, 9] }, r), ""); assert.equal(bestPair({ exalted: [3, 9] }, r), "");
});
test("แจ้งเตือนครั้งเดียวจนกว่าจะหลุดเป้า", () => {
  const w = { dir: "below", target: 5, fired: false };
  assert.deepEqual(checkAlert(w, 4), { hit: true, fire: true });
  assert.deepEqual(checkAlert({ ...w, fired: true }, 4), { hit: true, fire: false });
  assert.equal(checkAlert({ ...w, target: null }, 4).hit, false);
});
test("เทียบสาย HC/SSF", () => {
  const l = (url, p) => ({ url, total: 1, stats: [{ c: "Titan", p, t: 1 }] });
  const r = classTable([l("x", 5), l("xhc", 10), l("xssf", 5)], "xhc").rows[0];
  assert.deepEqual([r.tagHc, r.tagSsf], [true, false]);
});
test("ข้อความครบสองภาษา และทุกคีย์ที่ใช้มีจริง", () => {
  for (const [k, v] of Object.entries(T)) { assert.equal(v.length, 2, k); assert.equal(typeof v[0], typeof v[1], k); }
  const src = readdirSync(new URL("../js/", import.meta.url)).map((f) => readFileSync(new URL("../js/" + f, import.meta.url), "utf8")).join("\n")
    + readFileSync(new URL("../pob.py", import.meta.url), "utf8") + readFileSync(new URL("../server.py", import.meta.url), "utf8");
  for (const k of ["magic", "alch", "step", "stepo", "chaos", "whit", "essence", "essenceP"]) assert.ok(T["m_" + k]);
  for (const k of ["gear", "skill", "tree", "stat", "vs"]) assert.ok(T["plan_" + k]);
  for (const k of ["goalNone", "goalIlvl", "goalSide", "goalClash"]) assert.ok(T[k]);
  for (const m of src.matchAll(/\bt\("(\w+)"[,)]|"(tab[A-Z]\w+|err[A-Z]\w+)"/g)) assert.ok(T[m[1] || m[2]], m[0]);
});

test("อ่านของที่คัดลอกมา", () => {
  const rare = "Item Class: Boots\r\nRarity: Rare\r\nDire Goad\r\nMonument Greaves\r\n--------\r\nArmour: 461 (augmented)\r\n--------\r\nItem Level: 82\r\n--------\r\n+48 to Strength (rune)\r\n--------\r\n+90 to maximum Mana\r\n";
  const uniq = "Rarity: Unique\nIrongrasp\nKnight Armour\n--------\nItem Level: 79\n--------\nIron Grip\n--------\nCorrupted\n";
  const [a, b] = parseCopied(rare + uniq, []);
  assert.deepEqual([a.rarity, a.n, a.b, a.cor, a.mods], ["RARE", "Dire Goad", "Monument Greaves", false, ["+48 to Strength", "+90 to maximum Mana"]]);
  assert.deepEqual([b.rarity, b.n, b.b, b.cor, b.mods], ["UNIQUE", "Irongrasp", "Knight Armour", true, ["Iron Grip"]]);
  const items = [{ cat: "UniqueArmours", n: "Irongrasp", b: "Knight Armour", v: 1, cor: false }];
  assert.equal(parseCopied(" irongrasp ", items)[0].b, "Knight Armour");
  assert.deepEqual([parseCopied("zzz", items), parseCopied("", items), parseCopied("Rarity: Currency\nX", items)], [[], [], []]);
});
test("อัตราตลาดจากหน้าค้าเงินตรา: ขาย ซื้อ แลกเงินกันเอง และเลขที่อ่านพลาด", () => {
  const rates = { exalted: 378, chaos: 25 }, ex = { k: "e", n: "Exalted Orb", v: 1 / 378 }, div = { k: "d", n: "Divine Orb", v: 1 }, gem = { k: "g", n: "Sione's Temper", v: 0.249 };
  assert.deepEqual(liveRate([61, 1], ex, gem, rates), { k: "g", m: "exalted", n: 61, v: 61 / 378 });
  assert.equal(liveRate([1, 70], gem, ex, rates).n, 70);
  assert.deepEqual([liveRate([378, 1], ex, div, rates).k, liveRate([1, 378], div, ex, rates).n], ["d", 378]);
  assert.equal(liveRate([1, 1], ex, gem, rates), null);
  assert.equal(liveRate([2, 1], gem, { k: "x", n: "Rune", v: 1 }, rates), null);
});
test("เตือนราคาแกว่งแรง", () => {
  assert.deepEqual(swing({ exalted: [96.3, 26, 46.5, 96.3], chaos: [6, 80, 5, 7] }), ["exalted", 46.5, 96.3]);
  assert.equal(swing({ exalted: [10, 26, 9, 11] }), null);
  assert.equal(swing({ exalted: [10, 0.2, 1, 11] }), null);
});
