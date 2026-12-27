import assert from "node:assert/strict";
import test from "node:test";
import { fullPool, modText } from "../js/craft.js";
import { allFams, identify, pack, readItem, tradeFilters, tradeSearch, unpack } from "../js/itemtext.js";

const W = (...w) => [...w.map((x) => [x, 1]), ["default", 0]], M = (f, g, l, t, w = W("ring"), o = {}) => ({ f, x: [f], g, l, t, w, k: [], ...o });
const mods = [M("Life", "p", 1, "+(10-19) to maximum Life"), M("Life", "p", 40, "+(20-29) to maximum Life"), M("Phys", "p", 1, "Adds (1-2) to (4-6) Physical Damage"), M("Phys", "p", 30, "Adds (2-3) to (5-8) Physical Damage"),
  M("Hyb", "p", 1, "+(5-9) to maximum Life\n(3-5)% increased Mana"), M("Cold", "s", 1, "+(6-10)% to Cold Resistance"), M("Slow", "s", 1, "(10-20)% reduced Slow on you"), M("Min", "p", 13, "Minions deal (7-9)% increased Damage", W("genesis_tree_minion")), M("Des", "s", 65, "+(13-17)% to Fire and Chaos", W("ring"), { d: 1, h: "ulaman" })];
const bases = [{ n: "Ring", c: "Ring", t: ["ring", "default"], i: [] }, { n: "Sapphire Ring", c: "Ring", t: ["ring", "default"], i: ["+(20-30)% to Cold Resistance"] }], TH = { "Sapphire Ring": "แหวนน้ำเงิน", "Ring": "แหวน" };
const line = { "maximum life": 1 }, tr = (s) => TH[s] || s.split("\n").map((l) => l.replace(/^(.+) to maximum Life$/, "ชีวิต $1").replace(/^(.+) to Cold Resistance$/, "น้ำแข็ง $1")).join("\n");
const pool = fullPool(mods, bases[1], 100), fams = allFams(pool), D = "--------";
const read = (l, o = {}) => { const r = readItem([`Item Class: Rings`, `Rarity: ${o.r || "Rare"}`, ...(o.name || ["Rune Circle", "Sapphire Ring"]), D, "Item Level: 80", D, "+22% to Cold Resistance", D, ...l].join("\r\n"), bases, tr); return { r, f: identify(r, pool, fams, bases[1].i, tr) }; };
const got = (f) => f.mods.map((m) => [m.fam.f || m.m.f, m.tier]);

test("อ่านไอเทม: implicit ไม่ปนกับ mod, Tier, ช่องว่าง, แหล่งพิเศษ และบรรทัดที่ไม่รู้จัก", () => {
  const { r, f } = read(["Minions deal 8% increased Damage", "+25 to maximum Life", "+8% to Cold Resistance", "+15% to Fire and Chaos (desecrated)", "Something new 5%", "Corrupted"]);
  assert.deepEqual([r.base, r.ilvl, r.corrupted, r.name], ["Sapphire Ring", 80, true, "Rune Circle"]);
  assert.deepEqual([got(f), f.left, f.open, f.mods[0].fam.tree, f.mods[3].kind], [[["Min", 1], ["Life", 1], ["Cold", 1], ["Des", 1]], ["Something new 5%"], { p: 1, s: 1 }, "minion", "desecrated"]);
});
test("mod สองบรรทัด ค่าเกินช่วง ค่าที่เป็นได้สอง Tier และข้อความไทย", () => {
  assert.deepEqual(got(read(["+7 to maximum Life", "4% increased Mana"]).f), [["Hyb", 1]]);
  const off = read(["+33 to maximum Life"]).f.mods[0]; assert.deepEqual([off.tier, off.off], [1, true]);
  const two = read(["Adds 2 to 6 Physical Damage"]).f.mods[0]; assert.ok(two.alt); assert.equal(modText(read(["Adds 3 to 5 Physical Damage"]).f.mods[0]), "Adds 3 to 5 Physical Damage");
  const r = readItem(["ชนิด: แหวน", "ความหายาก: แรร์", "Rune Circle", "แหวนน้ำเงิน", D, "ไอเทมเลเวล: 80", D, "น้ำแข็ง +22%", D, "ชีวิต +25", "น้ำแข็ง +9%"].join("\n"), bases, tr);
  assert.deepEqual([r.base, got(identify(r, pool, fams, bases[1].i, tr))], ["Sapphire Ring", [["Life", 1], ["Cold", 1]]]);
  assert.equal(read(["+25 to maximum Life"], { r: "Magic", name: ["Healthy Sapphire Ring of Ice"] }).r.base, "Sapphire Ring");
  assert.deepEqual([readItem("สวัสดี", bases), readItem(`Rarity: Currency\nOrb\n${D}\nx`, bases)], [null, null]);
});
test("ลิงก์เว็บเทรด: Local, ชนิด mod, reduced เป็นค่าติดลบ และ mod ที่เว็บไม่มี", () => {
  const trade = { stats: { "# to maximum life": [["stat_1", 0]], "adds # to # physical damage": [["stat_2", 1], ["stat_3", 0]], "#% increased slow on you": [["stat_4", 0]], "#% to fire and chaos": [["stat_5", 0]] }, kinds: { explicit: ["stat_1"], desecrated: ["stat_5"] } };
  const { f } = read(["+25 to maximum Life", "Adds 3 to 5 Physical Damage", "15% reduced Slow on you", "+15% to Fire and Chaos"]), g = f.mods.map((m) => tradeFilters(m, "Ring", trade));
  assert.deepEqual(g.flat(2), [{ id: "explicit.stat_1", value: { min: 22.5 } }, { id: "explicit.stat_3", value: { min: 3.6 } }, { id: "explicit.stat_4", value: { max: -13.5 } }, { id: "desecrated.stat_5", value: { min: 13.5 } }]);
  assert.equal(tradeFilters(f.mods[1], "Bow", trade)[0][0].id, "explicit.stat_2");
  assert.deepEqual(tradeFilters(read(["+8% to Cold Resistance"]).f.mods[0], "Ring", trade), []);
  const q = JSON.parse(new URL(tradeSearch("A B", "Sapphire Ring", g)).searchParams.get("q")).query; assert.deepEqual([q.type, q.stats[0].filters.length], ["Sapphire Ring", 4]);
});
test("เก็บแล้วเปิดกลับได้ไอเทมเดิม ข้อมูลเสียถูกข้าม", () => {
  const { f } = read(["+25 to maximum Life", "Adds 3 to 5 Physical Damage"]), item = { rarity: "r", mods: f.mods }, d = JSON.parse(JSON.stringify(pack("Sapphire Ring", 80, item)));
  assert.deepEqual(unpack(d, fams, { mods: [] }).mods.map((m) => modText(m)), ["+25 to maximum Life", "Adds 3 to 5 Physical Damage"]);
  assert.equal(unpack({ rarity: "x", mods: [{ id: "nope", tier: 1 }, { id: "pLife", tier: 99 }] }, fams, {}).mods.length, 0);
});
