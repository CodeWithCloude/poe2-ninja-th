import assert from "node:assert/strict";
import test from "node:test";
import { BONES, OMENS, ORBS, apply, boneKind, canUse, catalystTags, count, essencesFor, fullPool, goalError, makePool, methodsFor, modText, newItem, omenFor, orb, reroll, reveal, simulate, take, treePool, unknownItems } from "../js/craft.js";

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
  assert.deepEqual([...new Set(list.map((m) => m.kind))], ["magic", "alch", "step", "stepo", "stepg", "erase", "chaos", "whit", "essence", "essenceP"]);
  assert.ok(!methodsFor([{ id: "pp1", tier: 1 }], pool, ess).some((m) => m.ess));
  for (const m of list) {
    const r = simulate(m, pool, goal, (n) => n === "Orb of Alchemy" ? null : 1, { runs: 50, ms: 3000, rng, essences: ess });
    assert.ok(r.wins === 50, m.id); assert.equal(r.missing.length > 0, ["alch", "erase", "chaos", "whit"].includes(m.kind), m.id);
    if (["stepg", "erase"].includes(m.kind) || m.kind === "stepo" || m.kind === "whit") assert.ok(r.used.some((u) => u.name.startsWith("Omen")), m.id);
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

test("mod จาก Genesis Tree: แยกหมวด ไม่ปนกับที่ Orb ออก และตามชนิดเครื่องประดับ", () => {
  const T = "genesis_tree_minion", l = [...mods, mod("md", "p", 13, [["belt", 0], [T, 1], ["default", 0]]), mod("md", "p", 82, [["belt", 0], [T, 1], ["default", 0]]),
    mod("both", "s", 1, [["ring", 1], ["genesis_tree_caster", 1], ["default", 0]]), { ...mod("ow", "s", 1, [["amulet", 0], ["breach_desecration", 1], ["default", 0]]), d: 1 }];
  const of = (tags, ilvl = 80) => treePool(l, { t: [...tags, "default"] }, ilvl).map((f) => [f.id, f.tree, f.tiers.length, f.open.length]);
  assert.deepEqual(of(["ring"]), [["p~minion~md", "minion", 2, 1]]);
  assert.deepEqual([of(["belt"]), of(["amulet"]).length, of(["gloves"])], [[["s~caster~both", "caster", 1, 1]], 2, []]);
  const p = fullPool(l, { t: ["ring", "default"] }, 80);
  assert.ok(![...p, ...p.des].some((f) => f.tree || f.id === "pmd"));
  assert.deepEqual([p.odd.map((f) => [f.g, f.odd]), fullPool(l, { t: ["amulet", "default"] }, 80).odd.length], [[["s", true]], 0]);
});

// ---------- Desecrate และ Omen ที่เหลือ ----------
const K = (m, ...k) => ({ ...m, k });
const dmods = [...mods.map((m) => K(m, m.g === "p" ? "life" : "fire")), ...["ulaman", "amanamu", "kurgal"].flatMap((h) => ["p", "s"].map((g) => ({ ...K(mod("d" + h + g, g, 65), "cold"), d: 1, h })))];
const dp = fullPool(dmods, { t: ["ring", "default"] }, 70), bone = (n) => BONES.find((b) => b.name === `${n} Collarbone`), kinds = (...n) => n.flatMap(omen);
const full = () => { const it = newItem(); apply("alchemy", it, dp, { rng }); while (apply("exalt", it, dp, { rng })); return it; };
const useBone = (it, b, om = [], p = dp) => apply("bone", it, p, { mods: b, min: b.min || 0, omens: om, rng });
test("กระดูก: ตรงฐาน ตรง ilvl มี mod Desecrate ได้ 1 อัน และ mod เฉพาะไม่ปนกับ mod ปกติ", () => {
  assert.deepEqual([["ring"], ["armour"], ["wand"]].map(boneKind), ["Collarbone", "Rib", "Jawbone"]);
  assert.ok(!dp.some((f) => f.d) && dp.des.length === 6);
  many(() => {
    const it = full(); assert.ok(!canUse("bone", it, dp, [], bone("Gnawed")));
    assert.ok(useBone(it, bone("Preserved"), kinds("Dextral Necromancy")));
    assert.deepEqual([count(it, "p"), count(it, "s"), it.mods.at(-1).fam.g], [3, 3, "s"]);
    assert.ok(!useBone(it, bone("Preserved")));
    const keep = it.mods.filter((m) => m.m.l > 1); apply("chaos", it, dp, { rng, omens: kinds("Whittling") });
    assert.ok(keep.every((m) => it.mods.includes(m)));      // ยังไม่เปิด = เลเวล 1
  });
});
test("เปิด mod: 3 ตัวเลือกไม่ซ้ำ มี mod เฉพาะอย่างน้อย 1 Omen เจ้าของ mod กันเจ้าอื่น สุ่มใหม่ได้ครั้งเดียว", () => many(() => {
  const it = full(); it.mods.length = 5; useBone(it, bone("Ancient"), kinds("the Liege"));
  const i = it.mods.findIndex((m) => m.hid); assert.ok(reveal(it, i, dp, { again: true, rng }));
  const good = () => { const l = it.offer.list, g = it.mods[i].fam.g; assert.equal(new Set(l.map((m) => m.fam.id)).size, l.length);
    assert.ok(l.some((m) => m.fam.h === "amanamu") && l.every((m) => m.fam.g === g && (!m.fam.d || m.fam.h === "amanamu"))); };
  good(); assert.ok(!canUse("exalt", it, dp) && !canUse("divine", it, dp)); assert.ok(reroll(it, dp, rng)); good(); assert.ok(!reroll(it, dp, rng));
  take(it, 0); assert.ok(it.mods[i].des && !it.offer);
  const rest = it.mods.filter((m) => !m.des); assert.ok(apply("annul", it, dp, { rng, omens: kinds("Light") })); assert.deepEqual(it.mods, rest);
  assert.ok(!canUse("annul", it, dp, kinds("Light")));
}));
test("Ancient ตัด Tier ต่ำกว่า 40 · ฐานที่ไม่มี mod เฉพาะก็เปิดได้", () => many(() => {
  const p = fullPool(mods, { t: ["ring", "default"] }, 70), it = newItem(); apply("alchemy", it, p, { rng }); useBone(it, bone("Ancient"), [], p);
  reveal(it, it.mods.findIndex((m) => m.hid), p, { rng }); assert.equal(it.offer.list.length, 3);
  assert.ok(it.offer.list.every((m) => m.m.l >= 40 || m.m.l === m.fam.open[0].m.l));
}));
test("Putrefaction, Sanctification, Blessed, Homogenising, Catalysing และ Fracture", () => {
  let hit = 0;
  many(() => {
    let it = full(); useBone(it, bone("Preserved"), kinds("Putrefaction")); assert.ok(it.mods.length === 6 && it.mods.every((m) => m.hid) && !canUse("chaos", it, dp));
    for (let i = 0; i < 6; i++) { reveal(it, i, dp, { rng }); assert.ok(it.offer.list.every((m) => !m.fam.d)); take(it, 0); }
    it = full(); const before = it.mods.map((m) => m.roll); it.imp = [0.5];
    apply("divine", it, dp, { rng, omens: kinds("the Blessed") }); assert.ok(it.imp[0] !== 0.5); assert.deepEqual(it.mods.map((m) => m.roll), before);
    apply("divine", it, dp, { rng, omens: kinds("Sanctification") }); assert.deepEqual(it.mods.map((m) => m.roll), before);
    assert.ok(it.mods.every((m) => m.sc >= 0.78 && m.sc <= 1.22) && !canUse("divine", it, dp));
    it = newItem(); it.rarity = "r"; const f = dp.find((x) => x.id === "pp1"), one = () => ({ fam: f, m: f.open[0].m, tier: 2, roll: 0, locked: false }); it.mods = [one()];
    assert.ok(apply("exalt", it, dp, { rng, omens: kinds("Homogenising Exaltation") })); assert.equal(count(it, "p"), 2);
    it.mods = [one()]; assert.ok(!canUse("exalt", it, dp, kinds("Catalysing Exaltation")));
    it.q = { n: "x", k: ["fire"] }; apply("exalt", it, dp, { rng, omens: kinds("Catalysing Exaltation") }); hit += count(it, "s"); assert.equal(it.q, null);
    it = newItem(); apply("alchemy", it, dp, { rng }); apply("annul", it, dp, { rng }); useBone(it, bone("Preserved")); assert.ok(it.mods.length === 4 && !canUse("fracture", it, dp));
  });
  assert.ok(hit > 330, String(hit));      // 7*5 / (7*5 + 5 หรือ 6) = ~86%
  assert.equal(modText({ m: { t: "+3 to Level of x" }, roll: 0, sc: 1.17 }), "+4 to Level of x"); assert.equal(modText({ m: { t: "+3 to Level of x" }, roll: 0, sc: 1.16 }), "+3 to Level of x");
  assert.deepEqual(catalystTags("Adds quality that enhances Armour, Evasion and Energy Shield modifiers on a ring or amulet Replaces"), ["armour", "evasion", "energy_shield"]);
});
test("หาวิธีสำหรับ mod เฉพาะ Desecrate: ใช้กระดูกเท่านั้น คิดค่า Omen ครบ", () => {
  const d = dp.des.find((f) => f.h === "ulaman" && f.g === "s"), goal = [{ id: "pp1", tier: 4 }, { id: d.id, tier: 1 }], list = methodsFor(goal, dp);
  assert.deepEqual([...new Set(list.map((m) => m.kind))], ["bone", "boneE", "boneL"]);
  for (const m of list) {
    const r = simulate(m, dp, goal, () => 1, { runs: 50, ms: 4000, rng }), n = r.used.map((u) => u.name);
    assert.equal(r.wins, 50, m.id); assert.ok(n.includes("Omen of the Sovereign") && n.includes("Omen of Dextral Necromancy") && n.includes("Omen of Abyssal Echoes") === (m.kind === "boneE"), m.id);
  }
  assert.equal(goalError(dp.des.slice(0, 2).map((f) => ({ id: f.id, tier: 1 })), dp), "goalDes");
  assert.equal(goalError([{ id: d.id, tier: 1 }], fullPool(dmods, { t: ["ring", "default"] }, 60)), "goalIlvl");
});

// ---------- ปุ่ม ? : ผลที่บอกต้องตรงกับที่สุ่มได้จริง ----------
test("ออก mod อะไรได้: ตรงกับผลสุ่มจริงทั้งรายชื่อและโอกาส", async () => {
  const { outcomes } = await import("../js/outcome.js"), odd = { ...K(mod("weird", "s", 1, [["amulet", 0], ["breach_desecration", 1], ["default", 0]]), "x"), d: 1 };
  const pl = fullPool([...dmods, odd], { t: ["ring", "default"] }, 70), N = 6000, copy = (it) => ({ ...it, mods: [...it.mods] });
  const four = () => { const it = newItem(); apply("alchemy", it, pl, { rng }); return it; };
  const near = (a, b, m) => { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) assert.ok(Math.abs((a[k] || 0) - (b[k] || 0)) < 0.035, `${m} ${k} ${a[k]} ${b[k]}`); };
  const told = (r, g) => Object.fromEntries(r.add.filter((x) => !g || x.g === g).map((x) => [x.f.id, x.p]));
  for (const [o, names] of [[orb("Exalted Orb"), []], [orb("Exalted Orb"), ["Omen of Dextral Exaltation"]], [orb("Exalted Orb"), ["Omen of Homogenising Exaltation"]], [orb("Perfect Chaos Orb"), []], [orb("Chaos Orb"), ["Omen of Whittling"]]]) {
    const it = four(), r = outcomes(o, it, pl, names), got = {}; assert.ok(r.own);
    for (let i = 0; i < N; i++) { const c = copy(it); apply(o.op, c, pl, { min: o.min, omens: omenFor(o.op, names), rng }); const m = c.mods.at(-1), x = r.add.find((y) => y.f.id === m.fam.id); assert.ok(x?.tiers.some((y) => y.tier === m.tier)); got[m.fam.id] = (got[m.fam.id] || 0) + 1 / N; }
    near(told(r), got, o.name + names);
  }
  for (const [b, names] of [["Preserved Collarbone", ["Omen of Dextral Necromancy"]], ["Preserved Collarbone", ["Omen of Dextral Necromancy", "Omen of the Liege"]], ["Altered Collarbone", ["Omen of Dextral Necromancy"]]]) {
    const it = four(), o = BONES.find((x) => x.name === b), r = outcomes(o, it, pl, names), got = {};
    for (let i = 0; i < N; i++) { const c = copy(it); apply("bone", c, pl, { mods: o, min: o.min || 0, omens: omenFor("bone", names), rng }); reveal(c, c.mods.findIndex((m) => m.hid), pl, { rng }); for (const m of c.offer.list) got[m.fam.id] = (got[m.fam.id] || 0) + 1 / N; }
    near(told(r, "s"), got, b + names); assert.equal(b[1] === "l", !!got["s~" + odd.t]);
  }
  const lord = outcomes(OMENS.find((o) => o.lich === "kurgal"), newItem(), pl), sure = lord.add.filter((x) => x.only);
  assert.ok(!lord.own && sure.length === 2 && sure.every((x) => x.f.h === "kurgal" && x.p === 1));
  for (const o of [...ORBS, ...OMENS, ...BONES.filter((b) => b.kind === "Collarbone")]) for (const it of [newItem(), four()]) for (const x of [...outcomes(o, it, pl).add, ...outcomes(o, it, pl).lose]) assert.ok(x.p > 0 && x.p <= 1 + 1e-9, o.name);
});

// ---------- Reforge, Flux, Corrupt, จิวเวล ----------
test("Forgemark / Bloodmark: เลือก mod เอง ได้ฝั่งเดิม ล็อก ทำได้ครั้งเดียว", async () => {
  const { PLUS, putMark, reforge, markable } = await import("../js/craftplus.js"), P = (n) => PLUS.find((o) => o.name === n), more = { blood: [{ t: "Blood", x: ["Blood"], w: [["ring", 1]], f: "B", g: "s", l: 65 }], corrupt: [] };
  const base = { c: "Ring", t: ["ring", "default"] }, p = fullPool(mods, base, 82, more), low = fullPool(mods, base, 60, more), use = (it, n, pl = p) => apply("mark", it, pl, { mods: P(n), min: P(n).min, rng });
  const four = (pl = p) => { const it = newItem(pl); apply("alchemy", it, pl, { rng }); return it; };
  assert.ok(!use(four(), "Vermilion Gold") && use(four(low), "Vermilion Gold", low) && !use(four(), "Crimson Iron") && !use(four(low), "Bloodvial of Rithva", low));
  many(() => {
    const it = four(), g = it.mods[0].fam.g, keep = it.mods.slice(2);
    assert.ok(use(it, "Eternal Gold") && !canUse("chaos", it, p)); assert.ok(putMark(it, 0));
    assert.ok(!canUse("exalt", it, p) && use(it, "Eternal Gold") && putMark(it, 1) && reforge(it, p, rng));
    assert.ok(it.mods.length === 4 && it.mods[0].fam.g === g && it.mods[0].locked && it.mods[1].locked && keep.every((m) => it.mods.includes(m)));
    assert.ok(it.mods.slice(0, 2).every((m) => m.m.l >= 50 || m.tier === 1) && !use(it, "Eternal Gold"));
  });
  const it = four(); if (!it.mods.some((m) => m.fam.g === "s")) return;
  assert.ok(use(it, "Bloodvial of Rithva") && markable(it, it.pick).every((m) => m.fam.g === "s")); putMark(it, it.mods.findIndex((m) => m.fam.g === "s"));
  assert.ok(!use(it, "Bloodvial of Rithva") && reforge(it, p, rng) && it.mods.some((m) => m.m.t === "Blood" && m.locked));
});
test("Flux เปลี่ยนธาตุ Tier เดิม ไม่ทำให้มีธาตุซ้ำ", async () => {
  const { PLUS } = await import("../js/craftplus.js"), R = ["Fire", "Cold", "Lightning"].flatMap((e) => [1, 40, 60].map((l) => mod(e + "Resistance", "s", l))).concat(mod("ChaosResistance", "s", 1), mod("ChaosResistance", "s", 40));
  const p = fullPool(R, { c: "Ring", t: ["ring", "default"] }, 82), fam = (e) => p.find((f) => f.id === `s${e}Resistance`), put = (...l) => ({ rarity: "r", mods: l.map(([e, t]) => ({ fam: fam(e), m: fam(e).tiers[t - 1], tier: t, roll: 0.5 })) }), flux = (n, it) => apply("flux", it, p, { mods: PLUS.find((o) => o.name === n), rng });
  const it = put(["Cold", 2]); assert.ok(flux("Blazing Flux", it)); assert.deepEqual([it.mods[0].fam.id, it.mods[0].tier, it.mods[0].roll !== 0.5], ["sFireResistance", 2, true]);
  assert.ok(!flux("Blazing Flux", put(["Fire", 1])) && !flux("Blazing Flux", put(["Fire", 1], ["Cold", 1])));
  const v = put(["Fire", 3]); assert.ok(flux("Void Flux", v) && v.mods[0].tier === 2);
  // ตารางจาก poe2wiki: ธาตุ T8..T1 -> Chaos; ต้านทานคู่
  const { fluxed } = await import("../js/craftplus.js"), pair = (e, h) => ({ ...mod(e + "AndChaosDamageResistance", "s", 65), d: 1, h }), L = [...Array(8).keys()].map((i) => 1 + i * 10);
  const q = fullPool([...L.map((l) => mod("ColdResistance", "s", l)), ...L.slice(0, 6).map((l) => mod("ChaosResistance", "s", l)), pair("Cold", "kurgal"), pair("Fire", "amanamu")], { c: "Ring", t: ["ring", "default"] }, 82), cold = q.find((f) => f.id === "sColdResistance");
  assert.deepEqual([8, 7, 6, 5, 4, 3, 2, 1].map((n) => fluxed({ m: cold.tiers[n - 1], tier: n }, q, "Chaos").tier), [6, 5, 4, 3, 3, 2, 2, 1]);
  const two = { m: q.des.find((f) => f.tiers[0].f.startsWith("Cold")).tiers[0], tier: 1 };
  assert.deepEqual([fluxed(two, q, "Chaos").fam.id, fluxed(two, q, "Chaos").tier, fluxed(two, q, "Fire").m.f, fluxed(two, q, "Cold")], ["sChaosResistance", 1, "FireAndChaosDamageResistance", null]);
});
test("Vaal Orb, Architect's Orb, Orb of Sacrifice", async () => {
  const { PLUS, vaalOdds } = await import("../js/craftplus.js"), corrupt = ["A", "B", "C"].map((x) => ({ t: `+(1-2) ${x}`, u: `+(5-6) ${x}`, x: [x], w: [["default", 1]] })), O = (n) => PLUS.find((o) => o.name.startsWith(n)), P = (c) => fullPool(mods, { c, t: ["ring", "default"] }, 82, { corrupt });
  const ring = P("Ring"), bow = P("Bow"), use = (it, n, p = ring, om = []) => apply(O(n).op, it, p, { mods: O(n), omens: om, rng }), four = () => { const it = newItem(); apply("alchemy", it, ring, { rng }); return it; };
  assert.deepEqual([vaalOdds(four(), ring), vaalOdds(four(), bow).length, vaalOdds(four(), bow, true).map(([k, x]) => [k, +x.toFixed(2)])], [[["ench", 0.25], ["roll", 0.25], ["none", 0.5]], 4, [["ench", 0.33], ["roll", 0.33], ["socket", 0.33]]]);
  const J = Object.assign(P("Jewel"), { cap: 2 }), size = new Set();
  assert.deepEqual([vaalOdds(four(), J).map(([k]) => k), vaalOdds(four(), P("Wand")).map(([k]) => k)], [["ench", "roll", "affix", "none"], ["ench", "roll", "qual", "none"]]);
  many(() => { const it = newItem(J); apply("alchemy", it, J, { rng }); use(it, "Vaal", J); if (it.vaal === "affix") size.add(it.mods.length); }); assert.deepEqual([...size].sort(), [3, 5]);
  const got = {}; let kept = 0, tried = 0;
  many(() => {
    const it = four(); assert.ok(!canUse("arch", it, ring, [], O("Arch"))); use(it, "Vaal"); got[it.vaal] = (got[it.vaal] || 0) + 1;
    assert.ok(it.dead === "corrupt" && !canUse("exalt", it, ring) && !use(it, "Vaal") && it.mods.length === 4);
    if (it.vaal !== "ench") return;
    assert.ok(use(it, "Kamasa") && it.ench[0].t.startsWith("+(5-6)") && it.mods.length === 3 && !use(it, "Kamasa") && !use(it, "Kopec"));
    tried++; use(it, "Arch"); if (it.dead === "gone") return; kept++; assert.ok(it.ench.length === 2 && it.ench[0].x[0] !== it.ench[1].x[0] && !use(it, "Arch"));
  });
  assert.ok(Math.abs(got.none / 400 - 0.5) < 0.1 && Math.abs(got.ench / 400 - 0.25) < 0.08 && kept > tried * 0.25 && kept < tried * 0.75);
});
test("จิวเวล: ฝั่งละ 2 mod, +1 ช่องจาก Contempt, Liquid จับคู่ตามฐาน และ Hinekora's Lock ให้ผลเดิม", async () => {
  const { foreseen } = await import("../js/craftplus.js"), J = mods.map((m) => ({ ...m, w: [["strjewel", 1], ["default", 0]] })), base = { c: "Jewel", t: ["jewel", "strjewel", "default"] }, p = fullPool(J, base, 82);
  const T = { "Potent Liquid Contempt": [{ c: "Ruby", t: "+1 Suffix Modifier allowed", g: "p", l: 0 }, { c: "Emerald", t: "x", g: "p", l: 0 }] }, ess = essencesFor("Jewel", p, T, { "Potent Liquid Contempt": "Removes a random modifer and Augments with a new guaranteed Crafted Fractured modifier" }, "Ruby");
  assert.deepEqual([ess.length, ess[0].mods.length, ess[0].mods[0].frac, p.kind, p.cap], [1, 1, true, "Cranium", 2]);
  many(() => {
    const it = newItem(p); apply("alchemy", it, p, { rng }); assert.deepEqual([count(it, "p"), count(it, "s"), canUse("exalt", it, p)], [2, 2, false]);
    apply("essenceP", it, p, { mods: ess[0].mods, rng }); assert.ok(it.mods.at(-1).locked);
    while (apply("exalt", it, p, { rng })); assert.deepEqual([count(it, "p"), count(it, "s")], [2, 3]);
  });
  assert.equal(goalError(["pp0", "pp1", "pp2"].map((id) => ({ id, tier: 4 })), p), "goalSide");
  const roll = () => { const it = newItem(p); apply("alchemy", it, p, { rng: foreseen(42, "Orb of Alchemy") }); return it.mods.map((m) => m.fam.id + m.tier).join(); };
  assert.ok(roll() === roll() && foreseen(42, "a")() !== foreseen(42, "b")());
});
test("Crafted mod มีได้ 1 อัน: ใช้ Essence ซ้ำไม่ได้จนกว่าอันเดิมหาย", () => many(() => {
  const it = rare(); if (!apply("essenceP", it, pool, { mods: E("Perfect Ess").mods, rng })) return;
  assert.ok(it.mods.at(-1).crafted && !canUse("essenceP", it, pool, [], E("Perfect Ess").mods));
  const other = [{ ...E("Ess Odd").mods[0] }]; assert.ok(!canUse("essenceP", it, pool, [], other));
  it.mods.pop(); assert.ok(canUse("essenceP", it, pool, [], other));
}));
test("mod จากระบบใหม่ที่แอปยังไม่รู้จัก ขึ้นเป็นหมวดใหม่ ไม่หายไปเงียบ ๆ", async () => {
  const { modList, sourceName } = await import("../js/modlist.js"), l = [...mods, mod("nova", "p", 1, [["belt", 0], ["void_forge", 1], ["default", 0]]), mod("old", "p", 1, [["soul", 1], ["default", 0]])];
  const p = (c) => fullPool(l, { c, t: [c.toLowerCase(), "default"] }, 80, { special: ["soul", "void_forge"] });
  assert.deepEqual([p("Ring").tree.map((f) => [f.id, f.tree]), p("Belt").tree, sourceName("new:void_forge")], [[["p~new:void_forge~nova", "new:void_forge"]], [], "Void forge"]);
  assert.ok(modList(p("Ring"), 80, [], "", false).includes("Void forge") && !p("Ring").some((f) => f.id === "pnova"));
});
