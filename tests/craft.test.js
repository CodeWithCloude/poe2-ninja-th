import assert from "node:assert/strict";
import test from "node:test";
import { OMENS, ORBS, apply, canUse, count, essencesFor, goalError, makePool, methodsFor, modText, newItem, omenFor, orb, simulate, unknownItems } from "../js/craft.js";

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
const EDATA = { "Ess Low": [{ c: "Rings", t: "+(40-44) p1", g: "p", l: 40 }], "Ess Odd": [{ c: "Rings", t: "weird thing", g: "s", l: 1 }], "Ess Bow": [{ c: "Bows", t: "x", g: "s", l: 1 }], "Perfect Ess": [{ c: "Rings", t: "+(60-64)  P1", g: "p", l: 60 }] };
const EDESC = { "Ess Low": "Upgrades a Magic item, adding a guaranteed modifier", "Ess Odd": "Upgrades with a guaranteed modifier", "Ess Bow": "Upgrades guaranteed", "Perfect Ess": "Removes a random modifier and augments with a new guaranteed modifier" };
const ess = essencesFor("Ring", pool, EDATA, EDESC), E = (n) => ess.find((e) => e.name === n);
test("Essence การันตี mod ลบถูกฝั่ง และไม่ซ้ำกลุ่ม", () => {
  assert.deepEqual(ess.map((e) => [e.name, e.op, e.mods[0].tier]), [["Ess Low", "essence", 3], ["Ess Odd", "essence", 1], ["Perfect Ess", "essenceP", 2]]);
  many(() => {
    const it = newItem(), use = (e) => apply(e.op, it, pool, { mods: e.mods, rng });
    assert.ok(!use(E("Ess Low"))); apply("transmute", it, pool, { rng });
    const dup = it.mods[0].fam.id === "pp1"; assert.equal(use(E("Ess Low")), !dup); if (dup) return;
    assert.deepEqual([it.rarity, it.mods.length, it.mods.at(-1).fam.id], ["r", 2, "pp1"]);
    assert.ok(!use(E("Perfect Ess")));
    it.mods.pop(); while (apply("exalt", it, pool, { rng })); if (it.mods.some((m) => m.fam.id === "pp1")) return;
    const suf = it.mods.filter((m) => m.fam.g === "s"); assert.ok(use(E("Perfect Ess")));
    assert.deepEqual([count(it, "p"), count(it, "s"), suf.every((m) => it.mods.includes(m))], [3, 3, true]);
  });
});
test("ทุกวิธีจบได้ ราคาที่ขาดถูกแจ้ง และเป้าที่เป็นไปไม่ได้ถูกปฏิเสธ", () => {
  const goal = [{ id: "pp1", tier: 3 }, { id: "ss2", tier: 4 }], list = methodsFor(goal, pool, ess, () => 1);
  assert.deepEqual([...new Set(list.map((m) => m.kind))], ["magic", "alch", "step", "stepo", "chaos", "whit", "essence", "essenceP"]);
  assert.ok(!methodsFor([{ id: "pp1", tier: 1 }], pool, ess).some((m) => m.ess));
  for (const m of list) {
    const r = simulate(m, pool, goal, (n) => n === "Orb of Alchemy" ? null : 1, { runs: 50, ms: 3000, rng, essences: ess });
    assert.ok(r.wins === 50, m.id); assert.equal(r.missing.length > 0, ["alch", "chaos", "whit"].includes(m.kind), m.id);
    if (m.kind === "stepo" || m.kind === "whit") assert.ok(r.used.some((u) => u.name.startsWith("Omen")), m.id);
  }
  const one = simulate(methodsFor([{ id: "pp1", tier: 3 }], pool, ess).find((m) => m.kind === "essence"), pool, [{ id: "pp1", tier: 3 }], () => 1, { runs: 500, ms: 1e4, essences: ess });
  assert.ok(one.bases < 1.3, `${one.id} ${one.bases} ${JSON.stringify(one.used)}`);
  const e = (...ids) => goalError(ids.map((id) => ({ id, tier: 4 })), pool);
  assert.deepEqual([e(), e("pp1"), e("pp0", "ptwin"), e("pp1", "pp2", "pp3", "pp4"), goalError([{ id: "pp1", tier: 1 }], pool)], ["goalNone", null, "goalClash", "goalSide", "goalIlvl"]);
});
test("จับของคราฟใหม่และกฎที่เปลี่ยน", () => {
  const base = Object.fromEntries([...ORBS, ...OMENS].map((o) => [o.name, "a"])); base["Essence of X"] = "e";
  const u = unknownItems({ ...base, "Chaos Orb": "b", "New Orb": "n" }, base, ["Hot Omen", "Chaos Orb"]);
  assert.deepEqual(u, { fresh: ["Hot Omen", "New Orb"], changed: ["Chaos Orb"], unsupported: ["Essence of X"] });
});

test("รายการ mod ทั้งหมด: นับเฉพาะที่ออกได้ โอกาสรวมเป็น 100 และแยก mod ที่มีแต่ Essence", async () => {
  const { modRows } = await import("../js/modlist.js"), full = makePool(mods, { t: ["ring", "default"] }, 100);
  for (const ilvl of [100, 40, 1]) {
    const r = modRows(full, ilvl, ess), sum = r.fams.flatMap((f) => f.tiers).reduce((a, x) => a + x.p, 0);
    assert.equal(r.live, makePool(mods, { t: ["ring", "default"] }, ilvl).length); if (r.live) assert.ok(Math.abs(sum - 100) < 1e-6);
  }
  assert.deepEqual(modRows(full, 100, ess).only.map((o) => o.ess), ["Ess Odd"]);
});
