import assert from "node:assert/strict";
import test from "node:test";
import { METHODS, OMENS, ORBS, apply, canUse, count, goalError, makePool, modText, newItem, omenFor, orb, simulate, unknownItems } from "../js/craft.js";

const mod = (f, g, l, w = [["ring", 1], ["default", 0]], x = [f]) => ({ f, x, g, l, t: `+(${l}-${l + 4}) ${f}`, w });
const mods = [];
for (const g of ["p", "s"]) for (let i = 0; i < 6; i++) for (const l of [1, 40, 60, 80]) mods.push(mod(g + i, g, l));
mods.push(mod("light", "s", 30), mod("sword", "p", 1, [["sword", 1], ["default", 0]]), mod("blocked", "p", 1, [["ring", 0], ["default", 1]]), mod("twin", "p", 1, undefined, ["p0"]));
const pool = makePool(mods, { t: ["ring", "default"] }, 70);
const rng = (() => { let a = 7; return () => ((a = Math.imul(a, 1664525) + 1013904223 >>> 0) / 2 ** 32); })();
const omen = (n) => OMENS.filter((o) => o.name === "Omen of " + n);
const rare = () => { const it = newItem(); apply("alchemy", it, pool, { rng }); return it; };
const many = (f) => { for (let i = 0; i < 400; i++) f(); };

test("แท็กแรกที่ตรงตัดสินว่า mod ลงได้ และ ilvl ตัด Tier", () => {
  assert.ok(!pool.some((f) => ["psword", "pblocked"].includes(f.id)));
  assert.deepEqual(pool.find((f) => f.id === "pp1").open.map((o) => o.tier), [2, 3, 4]);
});
test("ขีดจำกัดช่องและกลุ่ม mod ไม่ซ้ำ", () => many(() => {
  const it = newItem();
  assert.ok(!canUse("augment", it, pool) && apply("transmute", it, pool, { rng }));
  assert.equal(it.mods.length, 1);
  apply("augment", it, pool, { rng }); assert.equal(it.mods.length, 2);
  assert.ok(!apply("augment", it, pool, { rng }) && count(it, "p") === 1);
  apply("regal", it, pool, { rng }); while (apply("exalt", it, pool, { rng }));
  assert.deepEqual([it.rarity, count(it, "p"), count(it, "s")], ["r", 3, 3]);
  const g = it.mods.flatMap((m) => m.fam.x); assert.equal(new Set(g).size, g.length);
}));
test("Orb แบบ Perfect ตัด Tier ต่ำ แต่คง Tier สูงสุดของ mod ที่ไปไม่ถึง", () => {
  const seen = new Set();
  many(() => { const it = newItem(); apply("transmute", it, pool, { min: orb("Perfect Exalted Orb").min, rng }); seen.add(it.mods[0].fam.id + it.mods[0].m.l); });
  assert.ok(seen.has("slight30") && seen.has("pp160") && !seen.has("pp140") && !seen.has("pp11"));
});
test("Omen", () => many(() => {
  let it = newItem(); apply("alchemy", it, pool, { rng, omens: omen("Sinistral Alchemy") });
  assert.deepEqual([count(it, "p"), count(it, "s")], [3, 1]);
  assert.ok(!canUse("exalt", it, pool, omen("Sinistral Exaltation")));
  apply("exalt", it, pool, { rng, omens: [...omen("Dextral Exaltation"), ...omen("Greater Exaltation")] }); assert.equal(count(it, "s"), 3);
  const low = Math.min(...it.mods.map((m) => m.m.l)), n = it.mods.filter((m) => m.m.l > low);
  apply("chaos", it, pool, { rng, omens: omen("Whittling") }); assert.ok(n.every((m) => it.mods.includes(m)) && it.mods.length === 6);
  it = rare(); const p = count(it, "p"); if (p) { apply("annul", it, pool, { rng, omens: omen("Sinistral Annulment") }); assert.equal(count(it, "p"), p - 1); }
  assert.deepEqual(omenFor("chaos", ["Omen of Whittling", "Omen of Dextral Exaltation"]).map((o) => o.op), ["chaos"]);
}));
test("Fracture ล็อก mod และ Divine ไม่แตะ", () => many(() => {
  const it = rare(); apply("fracture", it, pool, { rng });
  const l = it.mods.find((m) => m.locked), roll = l.roll;
  assert.ok(!canUse("fracture", it, pool)); apply("divine", it, pool, { rng });
  for (let i = 0; i < 15; i++) apply("chaos", it, pool, { rng });
  while (apply("annul", it, pool, { rng })); assert.deepEqual([it.mods, l.roll], [[l], roll]);
}));
test("ค่าที่สุ่มอยู่ในช่วงและคงทศนิยม", () => {
  assert.equal(modText({ m: { t: "(1.01-2.01)% x\n+(5-9) y" }, roll: 0.5 }), "1.51% x\n+7 y");
  assert.equal(modText({ m: { t: "-(10-20) z" }, roll: 1 }), "-20 z");
});
test("ต้นทุนเฉลี่ยตรงกับค่าที่คำนวณด้วยมือ", () => {
  // Transmute ฐานละ 1: 13 ชนิด (p0-5, twin, s0-5, light = 14) โอกาสได้ pp1 = 1/14 ต่อครั้ง ไม่ Augment
  const one = { id: "x", play: (use, ok) => { use("Orb of Transmutation"); return ok(); } };
  const r = simulate(one, pool, [{ id: "pp1", tier: 4 }], () => 2, { runs: 20000, ms: 1e9, baseCost: 1, rng, now: () => 0 });
  assert.equal(pool.length, 14); assert.ok(Math.abs(r.avg - 42) < 1.5, String(r.avg)); assert.ok(Math.abs(r.bases - 14) < 0.5);
});
test("ทุกวิธีจบได้ ราคาที่ขาดถูกแจ้ง และเป้าที่เป็นไปไม่ได้ถูกปฏิเสธ", () => {
  const goal = [{ id: "pp1", tier: 3 }, { id: "ss2", tier: 4 }];
  for (const m of METHODS) { const r = simulate(m, pool, goal, (n) => n === "Orb of Alchemy" ? null : 1, { runs: 50, ms: 3000, rng }); assert.ok(r.wins > 0, m.id); assert.equal(r.missing.length > 0, ["alch", "chaos0", "chaos1", "chaos2"].includes(m.id)); }
  const e = (...ids) => goalError(ids.map((id) => ({ id, tier: 4 })), pool);
  assert.deepEqual([e(), e("pp1"), e("pp0", "ptwin"), e("pp1", "pp2", "pp3", "pp4"), goalError([{ id: "pp1", tier: 1 }], pool)], ["goalNone", null, "goalClash", "goalSide", "goalIlvl"]);
});
test("จับของคราฟใหม่และกฎที่เปลี่ยน", () => {
  const base = Object.fromEntries([...ORBS, ...OMENS].map((o) => [o.name, "a"])); base["Essence of X"] = "e";
  const u = unknownItems({ ...base, "Chaos Orb": "b", "New Orb": "n" }, base, ["Hot Omen", "Chaos Orb"]);
  assert.deepEqual(u, { fresh: ["Hot Omen", "New Orb"], changed: ["Chaos Orb"], unsupported: ["Essence of X"] });
});
