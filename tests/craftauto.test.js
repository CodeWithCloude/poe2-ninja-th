import assert from "node:assert/strict";
import test from "node:test";
import { AUTO, BONES, OMENS, ORBS, apply, canUse, count, fullPool, learn, methodsFor, newItem, simulate } from "../js/craft.js";
import { newRules, readRule } from "../js/craftauto.js";
import { BASELINE } from "../js/craftbase.js";
import { PLUS } from "../js/craftplus.js";

test("อ่านคำอธิบายของเดิมทุกชิ้น ได้กฎตรงกับที่เขียนมือ", () => {
  let n = 0; const bad = [];
  for (const o of [...ORBS, ...BONES, ...PLUS, ...OMENS]) {
    if (!BASELINE[o.name]) continue; const { name, min, max, ...hand } = o, r = readRule(BASELINE[name]); n++;      // เลเวลขั้นต่ำ/สูงสุดไม่มีในคำอธิบาย
    const { min: _a, max: _b, ...got } = r?.rule || {}; try { assert.deepEqual(got, JSON.parse(JSON.stringify(hand))); assert.equal(r.omen, OMENS.includes(o)); } catch { bad.push([name, got, hand]); }
  }
  assert.deepEqual(bad, []); assert.ok(n >= 85, String(n));
});
test("ไม่เดา: ประโยคที่มีส่วนที่ไม่รู้จักต้องไม่ได้กฎ", () => {
  const hand = new Set([...ORBS, ...BONES, ...PLUS, ...OMENS].map((o) => o.name)), read = Object.keys(BASELINE).filter((k) => !hand.has(k) && readRule(BASELINE[k]));
  assert.deepEqual(read, ["Orb of Scouring"]);
  for (const s of ["", "Augments a Rare item with a new random modifier on Tuesdays", "Removes a random modifier and augments a Rare item with a new guaranteed modifier", "Augments a Rare item with a new random Void modifier", "While this item is active in your inventory your next Regal Orb will remove only prefix modifiers", "While this item is active in your inventory your next Nova Orb will add only prefix modifiers", "Augments a Normal item with a new random modifier"]) assert.equal(readRule(s), null, s);
});

const M = (f, g, k) => [1, 40].map((l) => ({ f, x: [f], g, l, t: `+(${l}-${l + 4}) ${f}`, w: [["ring", 1]], k })), mods = [...["a", "b", "c", "d"].flatMap((x) => M("p" + x, "p", ["life"])), ...["a", "b", "c", "d"].flatMap((x, i) => M("s" + x, "s", i < 2 ? ["fire"] : ["cold"]))];
const pool = fullPool(mods, { c: "Ring", t: ["ring"] }, 80), rng = (() => { let a = 5; return () => ((a = Math.imul(a, 1664525) + 1013904223 >>> 0) / 2 ** 32); })();
const orb = (d) => ({ name: "X", ...readRule(d).rule }), use = (d, it) => { const o = orb(d); return apply(o.op, it, pool, { mods: o, rng }); }, rare = () => { const it = newItem(); apply("alchemy", it, pool, { rng }); return it; };
test("ของแบบใหม่ทำงานตามที่เขียน", () => { for (let i = 0; i < 300; i++) {
  let it = rare(), keep = [...it.mods]; assert.ok(use("Removes two random modifiers and augments a Rare item with two new random modifiers", it)); assert.ok(it.mods.length === 4 && it.mods.filter((m) => keep.includes(m)).length === 2);
  it = rare(); const f = canUse("auto", it, pool, [], orb("Augments a Rare item with a new random Fire modifier")); if (f) { use("Augments a Rare item with a new random Fire modifier", it); assert.ok(it.mods.at(-1).fam.k.includes("fire")); }
  it = rare(); const p = count(it, "p"); if (p) { assert.ok(use("Removes a random prefix modifier and augments a Rare item with a new random suffix modifier", it) && count(it, "p") === p - 1); }
  it = rare(); assert.ok(use("Augments a Rare item with a new random modifier and Corrupts it", it) && it.mods.length === 5 && it.dead === "corrupt" && !canUse("exalt", it, pool));
  it = newItem(); assert.ok(use("Upgrades a Normal item to a Rare item with 6 random modifiers", it) && it.rarity === "r" && it.mods.length === 6);
  it = rare(); assert.ok(use("Removes all modifiers from an item", it) && it.rarity === "n" && !it.mods.length && !use("Removes all modifiers from an item", it));
} });
test("รวมของใหม่: แยก Omen บอกว่าไม่รู้เลเวลขั้นต่ำ และข้ามที่อ่านไม่ออก", () => {
  const r = newRules({ "Perfect Nova Orb": "Augments a Rare item with two new random modifiers", "Omen of Nova": "While this item is active in your inventory your next Orb of Annulment will remove the lowest level modifier", Odd: "Does something strange" }, ["Perfect Nova Orb", "Omen of Nova", "Odd"]);
  assert.deepEqual([r.read, r.orbs[0].unsure, r.omens[0].lowest], [["Perfect Nova Orb", "Omen of Nova"], true, true]);
});
test("ผลที่บอกตรงกับที่สุ่มได้ และกฎที่เปลี่ยนแทนของเดิมได้ถูก", async () => {
  const { outcomes } = await import("../js/outcome.js"), it = rare(), o = orb("Removes a random modifier and augments a Rare item with a new random Fire modifier"), r = outcomes(o, it, pool), got = {}, N = 6000;
  if (canUse("auto", it, pool, [], o)) { for (let i = 0; i < N; i++) { const c = { ...it, mods: [...it.mods] }; apply("auto", c, pool, { mods: o, rng }); if (c.mods.length === 4) { const m = c.mods.at(-1).fam.id; got[m] = (got[m] || 0) + 1 / N; } } for (const x of r.add) assert.ok(Math.abs(x.p - (got[x.f.id] || 0)) < 0.04, `${x.f.id} ${x.p} ${got[x.f.id]}`); }
  const regal = ORBS.find((x) => x.name === "Greater Regal Orb"), n = OMENS.length;
  learn(newRules({ "Greater Regal Orb": "Upgrades a Magic item to a Rare item, adding two modifiers", "Omen of Nova": "While this item is active in your inventory your next Orb of Annulment will remove the lowest level modifier", Nova: "Augments a Rare item with two new random modifiers" }, ["Greater Regal Orb", "Omen of Nova", "Nova"]), [...ORBS, ...OMENS]);
  assert.deepEqual([regal.op, regal.add.n, regal.min, OMENS.length, AUTO.map((x) => x.name)], ["auto", 2, 35, n + 1, ["Nova"]]);
  learn({ orbs: [], omens: [] }, []); assert.deepEqual([OMENS.length, AUTO.length], [n, 0]);
});
test("หาวิธีที่ถูกสุดใช้กฎที่เปลี่ยนแล้ว", () => {
  const regal = ORBS.find((x) => x.name === "Regal Orb"), old = { ...regal }, goal = [{ id: "ppa", tier: 2 }, { id: "ssa", tier: 2 }], run = () => { const m = methodsFor(goal, pool).find((x) => x.id === "step0"); return simulate(m, pool, goal, () => 1, { runs: 200, ms: 2000, rng }); };
  learn(newRules({ "Regal Orb": "Upgrades a Magic item to a Rare item, adding two modifiers" }, ["Regal Orb"]), ORBS); const r = run(); assert.ok(r.wins > 50 && r.used.some((x) => x.name === "Regal Orb"));
  for (const k of Object.keys(regal)) delete regal[k]; Object.assign(regal, old); assert.ok(run().wins > 50);
});
