import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { comparePlans, fromPob, keyStats, makeTree, newPlan, parseLine, pathTo, points, pricePlan, removeNode, sumLines, totalHistory } from "../js/planner.js";

const nd = (i, k = "", a = "", f = 0) => ({ i, k, a, f, s: [], n: "" + i });
// 1(ต้น) - 2 - 3 - 4, 1 - 5 - 4, 9 = ต้นคลาสอื่นที่เป็นทางลัด 2-9-7, 6(asc เริ่ม) - 8, 20 = asc อื่น
const T = makeTree({ nodes: [nd(1, "r"), nd(2), nd(3), nd(4, "n"), nd(5), nd(7), nd(9, "r"), nd(6, "", "A1", 1), nd(8, "n", "A1"), nd(20, "", "B1", 1)], edges: [[1, 2], [2, 3], [3, 4], [1, 5], [5, 4], [2, 9], [9, 7], [1, 6], [6, 8], [1, 20]] });
const C = { n: "X", r: 1, asc: [{ i: "A1", n: "AA", t: "A1" }] };

test("เส้นทาง Tree สั้นสุด ไม่ผ่านต้นคลาสอื่นหรือ Ascendancy อื่น", () => {
  assert.deepEqual(pathTo(T, C, "A1", [], 4), [5, 4]);
  assert.deepEqual(pathTo(T, C, "A1", [2, 3], 4), [4]);
  assert.deepEqual([pathTo(T, C, "A1", [], 7), pathTo(T, C, "A1", [], 20), pathTo(T, C, "A1", [], 8)], [[], [], [8]]);
  assert.deepEqual(points(T, [2, 5, 8]), { main: 2, asc: 1 });
});
test("เอาโหนดออกแล้วที่ขาดต้นหลุดตาม แต่ที่ลอยอยู่ก่อนไม่หาย", () => {
  assert.deepEqual(removeNode(T, C, "A1", [2, 3, 4, 7], 2), [7]);
  assert.deepEqual(removeNode(T, C, "A1", [2, 3, 4, 5], 2), [3, 4, 5]);
});
test("รวม Stat", () => {
  assert.deepEqual(parseLine("-(10-20)% to x"), { k: "#% to x", v: [-15] });
  assert.deepEqual(sumLines(["10% increased Damage", "5% increased Damage", "+(5-7) to maximum Life", "Adds 1 to 5 Fire", "Adds 1 to 5 Fire"]),
    [{ n: 2, t: "15% increased Damage" }, { n: 1, t: "+6 to maximum Life" }, { n: 2, t: "Adds 1 to 5 Fire" }]);
  const k = keyStats(["+20% to all Elemental Resistances", "+10% to Fire and Cold Resistances", "+5% to maximum Fire Resistance", "+17% to Chaos Resistance", "+(30-40) to maximum Life", "8% increased maximum Life", "+5 to all Attributes", "+10 to Strength and Dexterity"], [1, 2, 3]);
  assert.deepEqual([k.res, k.life, k.lifePct, k.att], [[30, 30, 20, 17], 35, 8, [16, 17, 8]]);
});
const it = (n, b, v, cat = "UniqueJewels") => ({ k: n, cat, n, b, v, cor: false, cnt: 9, mods: [] });
const items = [it("U1", "B", 5), it("U2", "B", 8), { k: "l", cat: "LineageSupportGems", n: "L", v: 3, vol: 9 }, { k: "r", cat: "Runes", n: "R", v: 1, vol: 9 }];
const plan = (o) => ({ ...newPlan(C), ...o });
test("ราคาแผน และส่วนต่างเมื่ออัปเกรด", () => {
  const u = (n) => ({ u: true, n, b: "B", cor: false, mods: [] }), rare = { u: false, n: "x", b: "Ring", mods: [{ t: "a" }], price: 2 };
  const a = plan({ gear: { Helmet: u("U1"), "Ring 1": rare }, jewels: [u("U2")], runes: [{ n: "R", qty: 2 }], nodes: [2, 3] });
  const b = plan({ gear: { Helmet: u("U2"), "Ring 1": rare }, jewels: [u("U2")], runes: [{ n: "R", qty: 3 }], skills: [{ n: "S", sup: ["L"] }], nodes: [2, 5] });
  assert.equal(pricePlan(a, items).total, 17);
  const d = comparePlans(a, b, items);
  assert.deepEqual([d.cost, d.missing, d.gear.length, d.gemsB, d.nodesA, d.nodesB], [12, 0, 1, ["S", "L"], [3], [5]]);
  assert.equal(comparePlans(a, a, items).cost, 0);
});
test("ประวัติราคารวม เริ่มวันที่รู้ครบและเติมวันที่ขาด", () => {
  const rows = [{ hit: { k: "a" }, qty: 2 }, { hit: { k: "b" }, qty: 1 }, { v: 10 }];
  assert.deepEqual(totalHistory(rows, { a: [[1, 1], [3, 2]], b: [[2, 5]] }), [[2, 17], [3, 19]]);
  assert.deepEqual(totalHistory(rows, { a: [[1, 1]] }), []);
});
test("นำเข้า PoB", () => {
  const p = fromPob({ cls: "X", asc: "AA", level: "92", main: "M", nodes: [2, 999], skills: [{ n: "S", sup: ["L"] }], items: [{ slot: "Helmet", rarity: "UNIQUE", n: "U1", b: "B", cor: true, runes: ["R", "R"], mods: ["+1 a"] }, { slot: "Jewel", rarity: "RARE", n: "J", b: "Ruby", runes: [], mods: [] }] }, { classes: [C], nodes: [nd(2)] });
  assert.deepEqual([p.asc, p.level, p.nodes, p.lost, p.runes, p.gear.Helmet.n, p.jewels.length], ["A1", 92, [2], 1, [{ n: "R", qty: 2 }], "U1", 1]);
});
test("Tree จริง: ทุก Notable เดินถึงได้ทุกคลาส", { skip: !existsSync(new URL("../userdata/plan.json", import.meta.url)) }, () => {
  const d = JSON.parse(readFileSync(new URL("../userdata/plan.json", import.meta.url), "utf8")), tree = makeTree(d);
  for (const c of d.classes) for (const a of c.asc) {
    assert.ok(tree.byId.get(c.r), c.n);
    const q = [c.r], seen = new Set(q); for (let h = 0; h < q.length; h++) for (const j of tree.adj.get(q[h])) { const n = tree.byId.get(j); if (!seen.has(j) && n.k !== "r" && (!n.a || n.a === a.t)) { seen.add(j); q.push(j); } }
    assert.ok([...seen].filter((i) => tree.byId.get(i).a === a.t).length > 10, a.n); assert.ok(seen.size > 4000, a.n);
  }
});
