// ตัวจำลองคราฟ: กฎของ Orb / Omen ล้วน ๆ ไม่แตะหน้าจอ (ทดสอบใน tests/craft.test.js)
// กฎมาจากคำอธิบายในไฟล์เกม + เลเวลขั้นต่ำจาก poe2db + ข้อยกเว้นเลเวลขั้นต่ำจาก poe2wiki (Perfect Exalted Orb › Mechanics)
// เกมไม่เปิดเผยน้ำหนักของ mod: สุ่มชนิด mod เท่ากันทุกชนิด แล้วสุ่ม Tier เท่ากัน

const tier = (name, op, min) => ({ name, op, min });
const three = (name, op, g, p) => [tier(name, op, 0), tier(`Greater ${name}`, op, g), tier(`Perfect ${name}`, op, p)];
export const ORBS = [
  ...three("Orb of Transmutation", "transmute", 44, 70), ...three("Orb of Augmentation", "augment", 44, 70),
  ...three("Regal Orb", "regal", 35, 50), ...three("Exalted Orb", "exalt", 35, 50), ...three("Chaos Orb", "chaos", 35, 50),
  tier("Orb of Alchemy", "alchemy", 0), tier("Orb of Annulment", "annul", 0), tier("Divine Orb", "divine", 0), tier("Fracturing Orb", "fracture", 0),
];
export const OMENS = [
  { name: "Omen of Sinistral Coronation", op: "regal", side: "p" }, { name: "Omen of Dextral Coronation", op: "regal", side: "s" },
  { name: "Omen of Sinistral Exaltation", op: "exalt", side: "p" }, { name: "Omen of Dextral Exaltation", op: "exalt", side: "s" }, { name: "Omen of Greater Exaltation", op: "exalt", twice: true },
  { name: "Omen of Sinistral Crystallisation", op: "essenceP", side: "p" }, { name: "Omen of Dextral Crystallisation", op: "essenceP", side: "s" },
  { name: "Omen of Sinistral Alchemy", op: "alchemy", side: "p" }, { name: "Omen of Dextral Alchemy", op: "alchemy", side: "s" },
  { name: "Omen of Sinistral Erasure", op: "chaos", side: "p" }, { name: "Omen of Dextral Erasure", op: "chaos", side: "s" }, { name: "Omen of Whittling", op: "chaos", lowest: true },
  { name: "Omen of Sinistral Annulment", op: "annul", side: "p" }, { name: "Omen of Dextral Annulment", op: "annul", side: "s" }, { name: "Omen of Greater Annulment", op: "annul", twice: true },
];
export const orb = (name) => ORBS.find((o) => o.name === name);
const LIMIT = { n: 0, m: 1, r: 3 };

// แท็กแรกที่ตรงกับฐานเป็นตัวตัดสินว่า mod ลงได้ไหม
const spawns = (mod, tags) => { for (const [tag, w] of mod.w) if (tags.includes(tag)) return w > 0; return false; };

export function makePool(mods, base, ilvl) {
  const fam = new Map();
  for (const m of mods) {
    if (!spawns(m, base.t)) continue;
    const id = m.g + m.f;
    if (!fam.has(id)) fam.set(id, { id, g: m.g, x: m.x, tiers: [] });
    fam.get(id).tiers.push(m);
  }
  const out = [];
  for (const f of fam.values()) {
    f.tiers.sort((a, b) => b.l - a.l);            // T1 = เลเวลสูงสุด
    f.open = f.tiers.map((m, i) => ({ m, tier: i + 1 })).filter((o) => o.m.l <= ilvl);
    if (f.open.length) out.push(f);
  }
  return out;
}

export const newItem = () => ({ rarity: "n", mods: [] });
export const count = (item, g) => item.mods.reduce((n, m) => n + (m.fam.g === g), 0);
const room = (item, g, max = LIMIT[item.rarity]) => count(item, g) < max;
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

function options(pool, item, side) {
  const p = side !== "s" && room(item, "p"), s = side !== "p" && room(item, "s");
  return pool.filter((f) => (f.g === "p" ? p : s) && !item.mods.some((m) => m.fam.x.some((x) => f.x.includes(x))));
}
function addMod(pool, item, rng, min = 0, side = null) {
  const f = pick(options(pool, item, side), rng);
  if (!f) return false;
  const ok = f.open.filter((o) => o.m.l >= min);
  const o = pick(ok.length ? ok : [f.open[0]], rng);   // ทุก Tier ต่ำกว่าขั้นต่ำ -> เหลือ Tier สูงสุดไว้
  item.mods.push({ fam: f, m: o.m, tier: o.tier, roll: rng(), locked: false });
  return true;
}
const removable = (item, side) => item.mods.filter((m) => !m.locked && (!side || m.fam.g === side));
function removeMod(item, rng, side, lowest) {
  let c = removable(item, side);
  if (lowest) { const l = Math.min(...c.map((m) => m.m.l)); c = c.filter((m) => m.m.l === l); }
  const x = pick(c, rng);
  if (x) item.mods.splice(item.mods.indexOf(x), 1);
  return !!x;
}

export const omenFor = (op, names) => OMENS.filter((o) => o.op === op && names.includes(o.name));
const merge = (omens) => ({ side: omens.find((o) => o.side)?.side ?? null, twice: omens.some((o) => o.twice), lowest: omens.some((o) => o.lowest) });

// ---------- Essence ----------
const CLASS = { Foci: "Focus", Quarterstaves: "Warstaff", Staves: "Staff", "Crest Shields": "CrestShield", "Tower Shields": "TowerShield", Boots: "Boots", Gloves: "Gloves" };
const classOf = (s) => CLASS[s] || s.replace(/s$/, "");
const flat = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
// Essence ที่ใช้กับไอเทมประเภทนี้ได้ พร้อม mod ที่การันตี; table = js/essences.js, desc = คำอธิบายในเกม
export function essencesFor(cls, pool, table, desc) {
  const known = new Map();
  for (const f of pool) f.tiers.forEach((m, i) => known.set(f.g + flat(m.t), { fam: f, m, tier: i + 1 }));
  return Object.entries(table).flatMap(([name, rows]) => {
    const d = desc[name] || "", mods = rows.filter((r) => classOf(r.c) === cls).map((r) => known.get(r.g + flat(r.t))
      || (() => { const m = { t: r.t, l: r.l, g: r.g }; return { fam: { id: `${r.g}:${flat(r.t)}`, g: r.g, x: [flat(r.t)], tiers: [m], open: [{ m, tier: 1 }] }, m, tier: 1 }; })());
    if (!mods.length || !d.includes("guaranteed")) return [];
    return [{ name, op: d.startsWith("Removes") ? "essenceP" : "essence", mods }];
  });
}
const clash = (item, m) => item.mods.some((x) => x.fam.x.some((k) => m.fam.x.includes(k)));
// ฝั่งที่ต้องลบ: ถ้าฝั่งของ mod ใหม่เต็ม ต้องลบฝั่งนั้น
const mustSide = (item, m) => count(item, m.fam.g) >= 3 ? m.fam.g : null;
function essOptions(op, item, mods, side) {
  return (mods || []).filter((m) => {
    if (clash(item, m)) return false;
    if (op === "essence") return true;
    const need = mustSide(item, m);
    return !(need && side && need !== side) && removable(item, need || side).length > 0;
  });
}

// ใช้ได้ไหมกับไอเทมตอนนี้ (true/false)
export function canUse(op, item, pool, omens = [], mods = null) {
  const { side } = merge(omens), r = item.rarity;
  switch (op) {
    case "transmute": return r === "n";
    case "augment": return r === "m" && options(pool, item, null).length > 0;
    case "alchemy": return r === "n" || r === "m";
    case "regal": return r === "m" && options(pool, { ...item, rarity: "r" }, side).length > 0;
    case "exalt": return r === "r" && options(pool, item, side).length > 0;
    case "chaos": return r === "r" && removable(item, side).length > 0;
    case "annul": return r !== "n" && removable(item, side).length > 0;
    case "essence": return r === "m" && essOptions(op, item, mods, null).length > 0;
    case "essenceP": return r === "r" && essOptions(op, item, mods, side).length > 0;
    case "divine": return item.mods.length > 0;
    case "fracture": return r === "r" && item.mods.length >= 4 && !item.mods.some((m) => m.locked);
    default: return false;
  }
}

// แก้ item ในตัว คืน false ถ้าใช้ไม่ได้ (ไม่เสียของ)
export function apply(op, item, pool, { min = 0, omens = [], mods = null, rng = Math.random } = {}) {
  if (!canUse(op, item, pool, omens, mods)) return false;
  const { side, twice, lowest } = merge(omens);
  switch (op) {
    case "transmute": item.rarity = "m"; addMod(pool, item, rng, min); break;
    case "augment": addMod(pool, item, rng, min); break;
    case "regal": item.rarity = "r"; addMod(pool, item, rng, min, side); break;
    case "alchemy":
      item.rarity = "r"; item.mods = [];
      if (side) for (let i = 0; i < 3; i++) addMod(pool, item, rng, 0, side);
      while (item.mods.length < 4 && addMod(pool, item, rng));
      break;
    case "exalt": addMod(pool, item, rng, min, side); if (twice) addMod(pool, item, rng, min, side); break;
    case "chaos": removeMod(item, rng, side, lowest); addMod(pool, item, rng, min); break;
    case "annul": removeMod(item, rng, side); if (twice) removeMod(item, rng, side); break;
    case "essence": case "essenceP": {
      const m = pick(essOptions(op, item, mods, side), rng);
      if (op === "essence") item.rarity = "r"; else removeMod(item, rng, mustSide(item, m) || side);
      item.mods.push({ ...m, roll: rng(), locked: false });
      break;
    }
    case "divine": for (const m of item.mods) if (!m.locked) m.roll = rng(); break;
    case "fracture": pick(item.mods, rng).locked = true; break;
  }
  return true;
}

// "+(5-8) to Strength" + ค่าที่สุ่ม -> "+7 to Strength"
export const modText = (m) => m.m.t.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => {
  const d = Math.max(a.split(".")[1]?.length || 0, b.split(".")[1]?.length || 0);
  return (+a + (+b - +a) * m.roll).toFixed(d);
});

// ---------- จำลองหลายพันรอบหาต้นทุน ----------
// goal = [{ id: ชนิด mod, tier: Tier ที่ยอมรับ (ตัวเลขน้อย = ดี) }]
const has = (item, g) => item.mods.some((m) => m.fam.id === g.id && m.tier <= g.tier);
export const done = (item, goal) => goal.every((g) => has(item, g));

export function goalError(goal, pool) {
  if (!goal.length) return "goalNone";
  const fams = goal.map((g) => pool.find((f) => f.id === g.id));
  if (fams.some((f, i) => !f || !f.open.some((o) => o.tier <= goal[i].tier))) return "goalIlvl";
  if (fams.filter((f) => f.g === "p").length > 3 || fams.filter((f) => f.g === "s").length > 3) return "goalSide";
  for (let i = 0; i < fams.length; i++) for (let j = 0; j < i; j++) if (fams[i].x.some((x) => fams[j].x.includes(x))) return "goalClash";
  return null;
}

// แต่ละวิธีเล่น 1 ฐาน; use(ชื่อ Orb, [Omen]) คืน false เมื่อใช้ไม่ได้ · คืน true เมื่อได้ครบเป้า
const pre = ["", "Greater ", "Perfect "];
const small = (goal, pool) => { const s = goal.map((g) => pool.find((f) => f.id === g.id).g); return s.length === 1 || (s.length === 2 && s[0] !== s[1]); };
// เป้าที่ยังขาดอยู่ฝั่งเดียวกันหมด -> บังคับฝั่งด้วย Omen ได้
function exaltOmen(item, goal) {
  const s = new Set(goal.filter((g) => !has(item, g)).map((g) => g.id[0]));
  return s.size === 1 ? [s.has("p") ? "Omen of Sinistral Exaltation" : "Omen of Dextral Exaltation"] : [];
}
const fill = (use, ok, item, goal, lv, omen) => { while (!ok()) if (!use(pre[lv] + "Exalted Orb", omen ? exaltOmen(item, goal) : [])) return false; return true; };
function step(use, ok, item, goal, lv, omen) {
  use(pre[lv] + "Orb of Transmutation");
  if (!goal.some((g) => has(item, g))) use(pre[lv] + "Orb of Augmentation");
  if (ok()) return true;
  if (!goal.some((g) => has(item, g))) return false;        // ไม่ติดเลย เปลี่ยนฐานถูกกว่า
  use(pre[lv] + "Orb of Augmentation");
  if (ok()) return true;
  use(pre[lv] + "Regal Orb");
  return fill(use, ok, item, goal, lv, omen);
}
const magic = (use, ok, lv) => { use(pre[lv] + "Orb of Transmutation"); if (!ok()) use(pre[lv] + "Orb of Augmentation"); return ok(); };
const chaos = (use, ok, lv, omens) => { use("Orb of Alchemy"); while (!ok()) if (!use(pre[lv] + "Chaos Orb", omens)) return false; return true; };
// Essence ธรรมดา: ทำของฟ้าให้ติดเป้าอื่นก่อน แล้วใช้ Essence การันตีเป้าของมัน
function essence(use, ok, item, goal, lv, ess, mine) {
  const rest = goal.filter((g) => g.id !== mine.id), hit = () => rest.some((g) => has(item, g));
  use(pre[lv] + "Orb of Transmutation");
  if (ok()) return true;
  if (rest.length && !hit()) use(pre[lv] + "Orb of Augmentation");
  if (rest.length && !hit()) return false;
  return use(ess) && fill(use, ok, item, goal, lv, true);
}
// Essence แบบแทนที่ mod: ทำเป้าอื่นให้ครบก่อน แล้วค่อยลุ้นว่าจะไม่ลบของดี
function perfect(use, ok, item, goal, lv, ess, mine) {
  const rest = goal.filter((g) => g.id !== mine.id);
  if (rest.length) { if (!step(use, () => done(item, rest), item, rest, lv, true)) return false; if (item.rarity === "m") use(pre[lv] + "Regal Orb"); }
  else use("Orb of Alchemy");
  return use(ess) && ok();
}
const three3 = [0, 1, 2];
const METHODS = [
  ...three3.map((lv) => ({ id: "magic" + lv, kind: "magic", lv, fits: small, play: (u, ok) => magic(u, ok, lv) })),
  { id: "alch", kind: "alch", play: (u, ok) => { u("Orb of Alchemy"); return ok(); } },
  ...three3.map((lv) => ({ id: "step" + lv, kind: "step", lv, play: (u, ok, i, g) => step(u, ok, i, g, lv, false) })),
  ...three3.map((lv) => ({ id: "stepo" + lv, kind: "stepo", lv, fits: (g) => g.length > 1, play: (u, ok, i, g) => step(u, ok, i, g, lv, true) })),
  ...three3.map((lv) => ({ id: "chaos" + lv, kind: "chaos", lv, play: (u, ok) => chaos(u, ok, lv, []) })),
  ...three3.map((lv) => ({ id: "whit" + lv, kind: "whit", lv, play: (u, ok) => chaos(u, ok, lv, ["Omen of Whittling"]) })),
];
export function methodsFor(goal, pool, essences = [], priceOf = () => 0) {
  const out = METHODS.filter((m) => !m.fits || m.fits(goal, pool));
  for (const g of goal) for (const op of ["essence", "essenceP"]) {
    // Essence ที่การันตีเป้านี้ได้แน่ (ทุก mod ที่มันให้ต้องผ่านเป้า) เอา 2 อันที่ถูกสุด
    const list = essences.filter((e) => e.op === op && e.mods.every((m) => m.fam.id === g.id && m.tier <= g.tier))
      .sort((a, b) => (priceOf(a.name) ?? Infinity) - (priceOf(b.name) ?? Infinity)).slice(0, 2);
    for (const e of list) for (const lv of goal.length > 1 ? [0, 1] : [0]) {
      out.push({ id: `${op}${lv}${e.name}`, kind: op, lv, ess: e.name, play: (u, ok, i, gl) => (op === "essence" ? essence : perfect)(u, ok, i, gl, lv, e.name, g) });
    }
  }
  return out;
}

class Stop extends Error {}
// เล่นซ้ำจนได้ของครบ runs ชิ้น หรือหมดเวลา ms
// ต้นทุนเฉลี่ย = จ่ายทั้งหมด / ชิ้นที่สำเร็จ จึงไม่เอนเอียงแม้หมดเวลากลางรอบ
export function simulate(method, pool, goal, priceOf, { runs = 1000, ms = 400, baseCost = 0, essences = [], rng = Math.random, now = () => performance.now() } = {}) {
  const used = {}, costs = [], end = now() + ms, missing = new Set();
  const ess = new Map(essences.map((e) => [e.name, e]));
  let total = 0, bases = 0, mine = 0, n = 0;
  const pay = (v) => { total += v; mine += v; };
  try {
    while (costs.length < runs) {
      const item = newItem();
      bases++; pay(baseCost);
      const ok = () => done(item, goal);
      const use = (name, omens = []) => {
        if ((++n & 255) === 0 && now() > end) throw new Stop();
        const o = orb(name) || ess.get(name);
        if (!apply(o.op, item, pool, { min: o.min || 0, mods: o.mods, omens: omens.map((x) => OMENS.find((y) => y.name === x)), rng })) return false;
        for (const x of [name, ...omens]) {
          used[x] = (used[x] || 0) + 1;
          const p = priceOf(x);
          if (p == null) missing.add(x); else pay(p);
        }
        return true;
      };
      if (method.play(use, ok, item, goal)) { costs.push(mine); mine = 0; }
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; }
  const wins = costs.length;
  costs.sort((a, b) => a - b);
  const q = (p) => costs[Math.min(wins - 1, Math.floor(p * wins))];
  return { id: method.id, wins, enough: wins >= 30, avg: wins ? total / wins : null, median: q(0.5), p90: q(0.9), bases: bases / wins,
    used: Object.entries(used).map(([name, c]) => ({ name, n: c / wins })), missing: [...missing] };
}

// ---------- ของคราฟที่ตัวจำลองยังไม่รู้จัก ----------
// base = คำอธิบายตอนที่เขียนกฎไว้ (js/craftbase.js)
export function unknownItems(items, base, priced = [], essences = []) {
  const known = new Set([...[...ORBS, ...OMENS].map((o) => o.name), ...essences]);
  return {
    fresh: [...new Set([...Object.keys(items), ...priced])].filter((n) => !(n in base)).sort(),
    changed: Object.keys(items).filter((n) => known.has(n) && n in base && items[n] !== base[n]),
    unsupported: Object.keys(items).filter((n) => n in base && !known.has(n)).sort(),
  };
}
