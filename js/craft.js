// ตัวจำลองคราฟ: กฎของ Orb / Omen ล้วน ๆ ไม่แตะหน้าจอ (ทดสอบใน tests/craft.test.js)
// กฎมาจากคำอธิบายในไฟล์เกม + เลเวลขั้นต่ำจาก poe2db + ข้อยกเว้นเลเวลขั้นต่ำจาก poe2wiki (Perfect Exalted Orb › Mechanics)
// Desecrate / Omen: กฎจาก poe2wiki (Desecrated modifier, Omen of ... › Mechanics)
// เกมไม่เปิดเผยน้ำหนักของ mod: สุ่มชนิด mod เท่ากันทุกชนิด แล้วสุ่ม Tier เท่ากัน

import { canAuto, doAuto } from "./craftauto.js";
import { AFTER, PLUS, canPlus, doPlus } from "./craftplus.js";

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
  { name: "Omen of Homogenising Coronation", op: "regal", same: true }, { name: "Omen of Homogenising Exaltation", op: "exalt", same: true },
  { name: "Omen of Catalysing Exaltation", op: "exalt", cat: true },
  { name: "Omen of Light", op: "annul", light: true },
  { name: "Omen of Sinistral Necromancy", op: "bone", side: "p" }, { name: "Omen of Dextral Necromancy", op: "bone", side: "s" },
  { name: "Omen of the Sovereign", op: "bone", lich: "ulaman" }, { name: "Omen of the Liege", op: "bone", lich: "amanamu" }, { name: "Omen of the Blackblooded", op: "bone", lich: "kurgal" },
  { name: "Omen of Putrefaction", op: "bone", rot: true }, { name: "Omen of Abyssal Echoes", op: "reveal", again: true },
  { name: "Omen of the Blessed", op: "divine", bless: true }, { name: "Omen of Sanctification", op: "divine", sanct: true },
  { name: "Omen of Sinistral Annulment", op: "annul", side: "p" }, { name: "Omen of Dextral Annulment", op: "annul", side: "s" }, { name: "Omen of Greater Annulment", op: "annul", twice: true },
  { name: "Omen of Corruption", op: "vaal", change: true },
];
// ของใหม่ที่อ่านกฎจากคำอธิบายในไฟล์เกม (craftauto.js): orbs แสดงแยกหมวด, omens เข้ากลุ่มเดิม; กฎที่เปลี่ยนแทนของเดิม
export const AUTO = [];
export function learn({ orbs, omens }, hand) {
  AUTO.length = 0; for (let i = OMENS.length; i--;) if (OMENS[i].auto && !OMENS[i].was) OMENS.splice(i, 1);
  for (const o of [...orbs, ...omens]) {
    const old = hand.find((x) => x.name === o.name);
    if (old) { const was = old.was || { ...old }, min = was.min; for (const k of Object.keys(old)) delete old[k]; Object.assign(old, { ...o, ...(min != null ? { min } : {}), was }); } else if (omens.includes(o)) OMENS.push(o); else AUTO.push(o);
  }
}
export const orb = (name) => ORBS.find((o) => o.name === name);
// กระดูกที่ใช้ Desecrate: Gnawed ใช้ได้ถึง ilvl 64, Ancient การันตี mod เลเวล 40 ขึ้นไป
export const BONES = ["Jawbone", "Rib", "Collarbone"].flatMap((k) => [{ name: `Gnawed ${k}`, op: "bone", kind: k, max: 64 }, { name: `Preserved ${k}`, op: "bone", kind: k }, { name: `Ancient ${k}`, op: "bone", kind: k, min: 40 }])
  .concat({ name: "Altered Collarbone", op: "bone", kind: "Collarbone", odd: true }, { name: "Preserved Cranium", op: "bone", kind: "Cranium" });      // odd = มี mod Otherworldly ให้ลุ้นด้วย
export const boneKind = (tags) => tags.includes("jewel") ? "Cranium" : tags.some((x) => ["ring", "amulet", "belt"].includes(x)) ? "Collarbone" : tags.includes("armour") ? "Rib" : "Jawbone";
// Catalyst ของแหวน / สร้อย หรือจิวเวล (jewel) -> แท็กของ mod ที่มันเสริม
export const catalystTags = (desc = "", jewel = null) => { const m = /^Adds quality that enhances (.+?) modifiers on a (ring or amulet|jewel)/.exec(desc); if (m && jewel != null && jewel !== (m[2] === "jewel")) return null; return m && m[1].toLowerCase().split(/, | and /).map((s) => s.replace(/ /g, "_")); };
// จำนวน mod ต่อฝั่ง: Magic 1, Rare 3 (จิวเวล 2) + mod "+1 Suffix Modifier allowed"
const extra = (item, g) => item.mods.filter((m) => m.m.t === `+1 ${g === "p" ? "Prefix" : "Suffix"} Modifier allowed`).length;
export const limit = (item, g) => item.rarity === "n" ? 0 : (item.rarity === "m" ? 1 : item.cap || 3) + extra(item, g);

// แท็กแรกที่ตรงกับฐานเป็นตัวตัดสินว่า mod ลงได้ไหม
const spawns = (mod, tags) => { for (const [tag, w] of mod.w) if (tags.includes(tag)) return w > 0; return false; };

// des = เอาเฉพาะ mod ที่ออกจากการ Desecrate เท่านั้น (ปกติแนบไว้ที่ pool.des)
export function makePool(mods, base, ilvl, des = false) {
  return families(mods.filter((m) => !!m.d === des && spawns(m, base.t)), ilvl, (m) => des ? { id: `${m.g}~${m.t}`, d: true, h: m.h } : { id: m.g + m.f });
}
// mod ที่มีเฉพาะบนแหวน/สร้อย/เข็มขัดจาก Genesis Tree ไม่มีวันออกจาก Orb; tree = minion | caster
const TREE = { genesis_tree_minion: "minion", genesis_tree_caster: "caster" };
// แท็กพิเศษที่รู้จักแล้ว (แสดงในหมวดของมัน หรือเป็นของเก่าที่เกมไม่ใช้) นอกเหนือจากนี้ = ระบบใหม่หลังแพตช์
const KNOWN = new Set(["amanamu_mod", "kurgal_mod", "ulaman_mod", "amulet_elder", "amulet_shaper", "gloves_elder", "gloves_shaper", "berserking", "marksman", "soul", "destruction", "chronomancy", "decay", "breach_desecration", "genesis_tree_caster", "genesis_tree_minion", "kulemak_abyss_prefix", "kulemak_abyss_special_prefix", "watcher_abyss_suffix", "map", "trap", "fishing_rod"]);
const jewellery = (base) => base.t.some((x) => ["ring", "amulet", "belt"].includes(x));
// mod Otherworldly จากกระดูก Altered Collarbone
const oddPool = (mods, base, ilvl) => jewellery(base) ? families(mods.filter((m) => m.d && m.w.some(([x, w]) => x === "breach_desecration" && w > 0) && spawns(m, ["breach_desecration", ...base.t])), ilvl, (m) => ({ id: `${m.g}~${m.t}`, d: true, odd: true })) : [];
export function treePool(mods, base, ilvl, special = []) {
  const from = [...(jewellery(base) ? Object.entries(TREE) : []), ...special.filter((x) => !KNOWN.has(x)).map((x) => [x, `new:${x}`])];
  return from.flatMap(([tag, tree]) => families(mods.filter((m) => m.w.some(([x, w]) => x === tag && w > 0) && !spawns(m, base.t) && spawns(m, [tag, ...base.t])), ilvl, (m) => ({ id: `${m.g}~${tree}~${m.f}`, tree })));
}
function families(mods, ilvl, head) {
  const fam = new Map();
  for (const m of mods) {
    const h = head(m);
    if (!fam.has(h.id)) fam.set(h.id, { g: m.g, x: m.x, k: m.k || [], ...h, tiers: [] });
    fam.get(h.id).tiers.push(m);
  }
  const out = [];
  for (const f of fam.values()) {
    f.tiers.sort((a, b) => b.l - a.l);            // T1 = เลเวลสูงสุด
    f.open = f.tiers.map((m, i) => ({ m, tier: i + 1 })).filter((o) => o.m.l <= ilvl);
    if (f.open.length) out.push(f);
  }
  return out;
}
// more = { corrupt, blood } จากข้อมูลเกม: Enchant ของ Vaal Orb และ mod Bloodforged
export const fullPool = (mods, base, ilvl, more = {}) => Object.assign(makePool(mods, base, ilvl), { cls: base.c, ...(base.t.includes("jewel") ? { cap: 2 } : {}),
  corrupt: (more.corrupt || []).filter((e) => !!e.j === base.t.includes("jewel") && spawns(e, base.t)), blood: families((more.blood || []).filter((m) => spawns(m, base.t)), ilvl, (m) => ({ id: `s~${m.t}`, blood: true })), ilvl, kind: boneKind(base.t), des: makePool(mods, base, ilvl, true), odd: oddPool(mods, base, ilvl), tree: treePool(mods, base, ilvl, more.special) });
export const every = (pool) => [...pool, ...(pool.des || []), ...(pool.odd || [])];

export const newItem = (pool) => ({ rarity: "n", mods: [], ...(pool?.cap ? { cap: pool.cap } : {}) });
export const count = (item, g) => item.mods.reduce((n, m) => n + (m.fam.g === g), 0);
export const room = (item, g) => count(item, g) < limit(item, g);
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

const tagsOf = (item) => new Set(item.mods.flatMap((m) => m.fam.k || []));
// same = แท็กที่ mod ใหม่ต้องมีอย่างน้อย 1 อัน (ไม่มีแท็กเลย = สุ่มปกติ)
export function options(pool, item, side, same) {
  const p = side !== "s" && room(item, "p"), s = side !== "p" && room(item, "s");
  return pool.filter((f) => (f.g === "p" ? p : s) && !item.mods.some((m) => m.fam.x.some((x) => f.x.includes(x))) && (!same?.size || f.k.some((k) => same.has(k))));
}
// Catalyst คุณภาพ 20% ทำให้ mod ชนิดนั้นออกบ่อยขึ้น 5 เท่า (poe2wiki: Omen of Catalysing Exaltation)
function favour(list, tags, rng) {
  const w = list.map((f) => f.k.some((k) => tags.includes(k)) ? 5 : 1);
  let r = rng() * w.reduce((a, b) => a + b, 0);
  return list.find((_, i) => (r -= w[i]) < 0) ?? list.at(-1);
}
export function addMod(pool, item, rng, min = 0, side = null, same = null, fav = null) {
  const list = options(pool, item, side, same), f = fav && list.length ? favour(list, fav, rng) : pick(list, rng);
  if (!f) return false;
  item.mods.push(rollTier(f, min, rng));
  return true;
}
export function rollTier(f, min, rng) {
  const ok = f.open.filter((o) => o.m.l >= min);
  const o = pick(ok.length ? ok : [f.open[0]], rng);   // ทุก Tier ต่ำกว่าขั้นต่ำ -> เหลือ Tier สูงสุดไว้
  return { fam: f, m: o.m, tier: o.tier, roll: rng(), locked: false };
}
export const removable = (item, side, light) => item.mods.filter((m) => !m.locked && !m.mark && (!side || m.fam.g === side) && (!light || m.des));
export function removeMod(item, rng, side, lowest, light) {
  let c = removable(item, side, light);
  if (lowest) { const l = Math.min(...c.map((m) => m.m.l)); c = c.filter((m) => m.m.l === l); }
  const x = pick(c, rng);
  if (x) item.mods.splice(item.mods.indexOf(x), 1);
  return x;
}

export const omenFor = (op, names) => OMENS.filter((o) => o.op === op && names.includes(o.name));
export const merge = (omens) => ({ side: omens.find((o) => o.side)?.side ?? null, lich: omens.find((o) => o.lich)?.lich ?? null,
  ...Object.fromEntries(["twice", "lowest", "same", "cat", "light", "rot", "bless", "sanct", "change"].map((k) => [k, omens.some((o) => o[k])])) });

// ---------- Desecrate ----------
// mod ที่ยังไม่เปิด: กินช่อง Prefix / Suffix แต่ยังไม่มีกลุ่ม และนับเป็นเลเวล 1 (poe2wiki: Omen of Whittling)
const hidden = (g, how) => ({ fam: { id: `${g}?`, g, x: [], k: [] }, m: { t: "", l: 1 }, tier: 0, roll: 0, locked: false, des: true, hid: how });
export const crackable = (item) => item.mods.filter((m) => !m.des);        // mod จาก Desecrate ล็อกด้วย Fracturing Orb ไม่ได้
// ตัวเลือก 3 อันตอนเปิด: อย่างน้อย 1 อันเป็น mod เฉพาะ Desecrate ถ้าฐานและ ilvl นี้มี
function offers(item, m, pool, rng) {
  const taken = item.mods.filter((x) => x !== m).flatMap((x) => x.fam.x), { min = 0, lich, rot, odd } = m.hid;
  const fit = (l) => l.filter((f) => f.g === m.fam.g && !f.x.some((x) => taken.includes(x)));
  const only = rot ? [] : fit([...(pool.des || []), ...(odd ? pool.odd || [] : [])]).filter((f) => !lich || f.h === lich), out = [];
  if (only.length) out.push(pick(only, rng));
  const rest = [...fit(pool), ...only];
  while (out.length < 3) { const l = rest.filter((f) => !out.includes(f)); if (!l.length) break; out.push(pick(l, rng)); }
  return out.map((f) => ({ ...rollTier(f, lich ? 0 : min, rng), des: true }));
}
// เปิด mod ลำดับที่ i -> item.offer; again = สุ่มใหม่ได้อีก 1 ครั้ง (Omen of Abyssal Echoes)
export function reveal(item, i, pool, { again = false, rng = Math.random } = {}) {
  const m = item.mods[i];
  if (!m?.hid || item.offer) return false;
  const list = offers(item, m, pool, rng);
  if (!list.length) return false;
  item.offer = { i, list, again };
  return true;
}
export function reroll(item, pool, rng = Math.random) {
  if (!item.offer?.again) return false;
  item.offer = { ...item.offer, list: offers(item, item.mods[item.offer.i], pool, rng), again: false };
  return true;
}
export function take(item, n) { item.mods[item.offer.i] = item.offer.list[n]; item.offer = null; }

// ---------- Essence ----------
const CLASS = { Foci: "Focus", Quarterstaves: "Warstaff", Staves: "Staff", "Crest Shields": "CrestShield", "Tower Shields": "TowerShield", Boots: "Boots", Gloves: "Gloves" };
const classOf = (s) => CLASS[s] || s.replace(/s$/, "");
const flat = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
// Essence ที่ใช้กับไอเทมประเภทนี้ได้ พร้อม mod ที่การันตี; table = js/essences.js, desc = คำอธิบายในเกม
const grant = (s) => flat(s).replace(/^(notable|small) passive skills in radius also grant /, "");      // จิวเวล Time-Lost: ไฟล์เกมไม่มีคำนำหน้านี้
export function essencesFor(cls, pool, table, desc, base = "") {
  const known = new Map();
  for (const f of pool) f.tiers.forEach((m, i) => known.set(f.g + flat(m.t), { fam: f, m, tier: i + 1 }));
  return Object.entries(table).flatMap(([name, rows]) => {
    const d = desc[name] || "", mods = rows.filter((r) => r.c === base || classOf(r.c) === cls).map((r) => known.get(r.g + flat(r.t)) || known.get(r.g + grant(r.t))
      || (() => { const m = { t: r.t, l: r.l, g: r.g }; return { fam: { id: `${r.g}:${flat(r.t)}`, g: r.g, x: [flat(r.t)], tiers: [m], open: [{ m, tier: 1 }] }, m, tier: 1 }; })());
    if (!mods.length || !d.includes("guaranteed")) return [];
    return [{ name, op: d.startsWith("Removes") ? "essenceP" : "essence", mods: d.includes("Fractured") ? mods.map((m) => ({ ...m, frac: true })) : mods, ...(name.includes("Alloy") ? { alloy: true } : name.includes("Liquid") ? { alloy: true, liquid: true} : {}) }];
  });
}
const clash = (item, m) => item.mods.some((x) => x.fam.x.some((k) => m.fam.x.includes(k)));
// ฝั่งที่ต้องลบ: ถ้าฝั่งของ mod ใหม่เต็ม ต้องลบฝั่งนั้น
export const mustSide = (item, m) => item.rarity === "r" && !room(item, m.fam.g) ? m.fam.g : null;
export function essOptions(op, item, mods, side) {
  if (item.mods.some((m) => m.crafted)) return [];          // Crafted (Essence / Alloy / Liquid) มีได้ 1 อันต่อไอเทม (แพตช์ 0.5.0)
  return (Array.isArray(mods) ? mods : []).filter((m) => {
    if (clash(item, m)) return false;
    if (op === "essence") return true;
    const need = mustSide(item, m);
    return !(need && side && need !== side) && removable(item, need || side).length > 0;
  });
}

// ใช้ได้ไหมกับไอเทมตอนนี้ (true/false)
export function canUse(op, item, pool, omens = [], mods = null) {
  const { side, same, cat, light, twice, lich, bless, sanct } = merge(omens), r = item.rarity, need = same && twice ? 2 : 1, like = same ? tagsOf(item) : null;
  if (item.offer || item.pick || (item.dead && !AFTER.includes(op)) || (op !== "mark" && item.mods.some((m) => m.mark))) return false;            // Corrupted / Sanctified หรือกำลังเลือก mod อยู่
  switch (op) {
    case "transmute": return r === "n";
    case "augment": return r === "m" && options(pool, item, null).length > 0;
    case "alchemy": return r === "n" || r === "m";
    case "regal": return r === "m" && options(pool, { ...item, rarity: "r" }, side, like).length > 0;
    case "exalt": return r === "r" && (!cat || !!item.q) && options(pool, item, side, like).length >= need;
    case "chaos": return r === "r" && removable(item, side).length > 0;
    case "annul": return r !== "n" && removable(item, side, light).length > 0;
    case "essence": return r === "m" && essOptions(op, item, mods, null).length > 0;
    case "essenceP": return r === "r" && essOptions(op, item, mods, side).length > 0;
    case "divine": return bless ? !sanct && !!item.imp?.length : sanct ? r === "r" : item.mods.length > 0 || !!item.imp?.length;
    case "fracture": return r === "r" && crackable(item).length >= 4 && !item.mods.some((m) => m.locked);
    case "bone": return r === "r" && !item.mods.some((m) => m.des) && !(mods?.max < pool.ilvl) && !(lich && ["Rib", "Cranium"].includes(mods?.kind)) && (!!options(pool, item, side).length || removable(item, side).length > 0);
    case "auto": return canAuto(item, pool, mods);
    default: return canPlus(op, item, pool, mods);
  }
}

// แก้ item ในตัว คืน false ถ้าใช้ไม่ได้ (ไม่เสียของ)
export function apply(op, item, pool, { min = 0, omens = [], mods = null, rng = Math.random } = {}) {
  if (!canUse(op, item, pool, omens, mods)) return false;
  const { side, twice, lowest, same, cat, light, lich, rot, bless, sanct, change } = merge(omens), like = same ? tagsOf(item) : null;
  switch (op) {
    case "transmute": item.rarity = "m"; addMod(pool, item, rng, min); break;
    case "augment": addMod(pool, item, rng, min); break;
    case "regal": item.rarity = "r"; addMod(pool, item, rng, min, side, like); break;
    case "alchemy":
      item.rarity = "r"; item.mods = [];
      if (side) while (addMod(pool, item, rng, 0, side));
      while (item.mods.length < 4 && addMod(pool, item, rng));
      break;
    case "exalt": {
      const fav = cat ? item.q.k : null;
      addMod(pool, item, rng, min, side, like, fav); if (twice) addMod(pool, item, rng, min, side, like, fav);
      if (cat) item.q = null;
      break;
    }
    case "chaos": removeMod(item, rng, side, lowest); addMod(pool, item, rng, min); break;
    case "annul": removeMod(item, rng, side, lowest, light); if (twice) removeMod(item, rng, side, lowest, light); break;
    case "essence": case "essenceP": {
      const m = pick(essOptions(op, item, mods, side), rng);
      if (op === "essence") item.rarity = "r"; else removeMod(item, rng, mustSide(item, m) || side);
      item.mods.push({ ...m, roll: rng(), locked: !!m.frac, crafted: true });
      break;
    }
    case "divine":
      if (sanct) { for (const m of item.mods) m.sc = 0.78 + Math.floor(rng() * 45) / 100; item.dead = "sanct"; break; }   // คูณ 0.78-1.22 แยกทีละ mod
      if (item.imp) item.imp = item.imp.map(() => rng());
      if (!bless) for (const m of item.mods) if (!m.locked) { m.roll = rng(); m.rolls = null; }
      break;
    case "fracture": pick(crackable(item), rng).locked = true; break;
    case "bone": {
      if (rot) {                                         // แทนที่ทุก mod ด้วย mod ที่ยังไม่เปิดจนเต็ม แล้ว Corrupt
        item.mods = item.mods.filter((m) => m.locked);
        for (const g of ["p", "s"]) while (room(item, g)) item.mods.push(hidden(g, { rot }));
        item.dead = "corrupt"; break;
      }
      let g = side || (room(item, "p") && room(item, "s") ? pick(["p", "s"], rng) : room(item, "p") ? "p" : "s");
      if (!room(item, g)) g = removeMod(item, rng, side).fam.g;      // ช่องเต็ม: ลบ mod สุ่ม 1 อันก่อน
      item.mods.push(hidden(g, { min, lich, odd: mods?.odd }));
      break;
    }
    case "auto": doAuto(item, pool, mods, rng); break;
    default: doPlus(op, item, pool, mods, rng, change);
  }
  return true;
}

// "+(5-8) to Strength" + ค่าที่สุ่ม -> "+7 to Strength"
const RANGE = /\((-?[\d.]+)-(-?[\d.]+)\)/g;
const half = (v, d) => (Math.round((v + 1e-9) * 10 ** d) / 10 ** d).toFixed(d);
// rolls = ค่าแยกของแต่ละช่วงตัวเลข (ไอเทมจากเกม เช่น "10 ถึง 12") ไม่มี = ใช้ roll เดียวทุกช่วง
export const modText = (m, nth = 0) => m.m.t.split("\n").map((l) => {
  let hit = false;
  const s = l.replace(RANGE, (_, a, b) => {
    const d = Math.max(a.split(".")[1]?.length || 0, b.split(".")[1]?.length || 0), v = (+a + (+b - +a) * (m.rolls?.[nth++] ?? m.roll)).toFixed(d);
    hit = true;
    return m.sc ? half(v * m.sc, d) : v;
  });
  return m.sc && !hit ? s.replace(/\d+(\.\d+)?/, (v, f) => half(v * m.sc, f ? f.length - 1 : 0)) : s;      // mod ค่าตายตัว เช่น +3 เลเวลสกิล
}).join("\n");

// ---------- จำลองหลายพันรอบหาต้นทุน ----------
// goal = [{ id: ชนิด mod, tier: Tier ที่ยอมรับ (ตัวเลขน้อย = ดี) }]
const has = (item, g) => item.mods.some((m) => m.fam.id === g.id && m.tier <= g.tier);
export const done = (item, goal) => goal.every((g) => has(item, g));

export function goalError(goal, pool) {
  if (!goal.length) return "goalNone";
  const fams = goal.map((g) => every(pool).find((f) => f.id === g.id));
  if (fams.filter((f) => f?.d).length > 1) return "goalDes";
  if (fams.some((f, i) => !f || !f.open.some((o) => o.tier <= goal[i].tier))) return "goalIlvl";
  if (["p", "s"].some((g) => fams.filter((f) => f.g === g).length > (pool.cap || 3))) return "goalSide";
  for (let i = 0; i < fams.length; i++) for (let j = 0; j < i; j++) if (fams[i].x.some((x) => fams[j].x.includes(x))) return "goalClash";
  return null;
}

// แต่ละวิธีเล่น 1 ฐาน; use(ชื่อ Orb, [Omen]) คืน false เมื่อใช้ไม่ได้ · คืน true เมื่อได้ครบเป้า
const pre = ["", "Greater ", "Perfect "];
const small = (goal, pool) => { const s = goal.map((g) => g.id[0]); return s.length === 1 || (s.length === 2 && s[0] !== s[1]); };
// เป้าที่ยังขาดอยู่ฝั่งเดียวกันหมด -> บังคับฝั่งด้วย Omen ได้
function exaltOmen(item, goal) {
  const s = new Set(goal.filter((g) => !has(item, g)).map((g) => g.id[0]));
  return s.size === 1 ? [s.has("p") ? "Omen of Sinistral Exaltation" : "Omen of Dextral Exaltation"] : [];
}
// two = เหลือช่อง 2 ช่องขึ้นไปก็ใช้ Greater Exaltation เติมทีเดียว 2 mod
const fill = (use, ok, item, goal, lv, omen, two) => {
  while (!ok()) {
    const side = omen ? exaltOmen(item, goal) : [], g = side.length ? (side[0].includes("Sinistral") ? "p" : "s") : null;
    const free = g ? limit(item, g) - count(item, g) : limit(item, "p") + limit(item, "s") - item.mods.length;
    if (!use(pre[lv] + "Exalted Orb", two && free > 1 ? [...side, "Omen of Greater Exaltation"] : side)) return false;
  }
  return true;
};
function step(use, ok, item, goal, lv, omen, two) {
  use(pre[lv] + "Orb of Transmutation");
  if (!goal.some((g) => has(item, g))) use(pre[lv] + "Orb of Augmentation");
  if (ok()) return true;
  if (!goal.some((g) => has(item, g))) return false;        // ไม่ติดเลย เปลี่ยนฐานถูกกว่า
  use(pre[lv] + "Orb of Augmentation");
  if (ok()) return true;
  use(pre[lv] + "Regal Orb");
  return fill(use, ok, item, goal, lv, omen, two);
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
// Chaos โดยเลือกฝั่งที่ลบ: ฝั่งไหนได้ครบแล้วก็ลบแต่อีกฝั่ง
function erase(use, ok, item, goal, lv) {
  use("Orb of Alchemy");
  while (!ok()) {
    const miss = new Set(goal.filter((g) => !has(item, g)).map((g) => g.id[0]));
    if (!use(pre[lv] + "Chaos Orb", miss.size === 1 ? [`Omen of ${miss.has("p") ? "Sinistral" : "Dextral"} Erasure`] : [])
      && !use(pre[lv] + "Chaos Orb")) return false;
  }
  return true;
}
// Desecrate: ทำเป้าอื่นให้ครบก่อน แล้วใช้กระดูก + Omen เลือกฝั่ง (และเจ้าของ mod) เปิดหาเป้าสุดท้าย
const LICH = { ulaman: "Omen of the Sovereign", amanamu: "Omen of the Liege", kurgal: "Omen of the Blackblooded" };
function desecrate(use, ok, item, goal, lv, bone, mine, { h: lich, x }, how) {
  const rest = goal.filter((g) => g !== mine);
  if (rest.length) { if (!step(use, () => done(item, rest), item, rest, lv, true)) return false; if (item.rarity === "m") use(pre[lv] + "Regal Orb"); }
  else use("Orb of Alchemy");
  const omens = [`Omen of ${mine.id[0] === "p" ? "Sinistral" : "Dextral"} Necromancy`, ...(lich ? [LICH[lich]] : [])];
  while (!ok()) {
    if (item.mods.some((m) => m.fam.x.some((k) => x.includes(k)))) return false;      // มี mod กลุ่มเดียวกันขวางอยู่ เปิดยังไงก็ไม่ได้
    if (!use(bone, omens) || !use.reveal(mine, how === "boneE")) return false;
    if (ok()) return true;
    if (how !== "boneL" || !done(item, rest) || !use("Orb of Annulment", ["Omen of Light"])) return false;   // ไม่ได้: เปลี่ยนฐาน หรือลบแล้วลองใหม่
  }
  return true;
}
const three3 = [0, 1, 2];
const METHODS = [
  ...three3.map((lv) => ({ id: "magic" + lv, kind: "magic", lv, fits: small, play: (u, ok) => magic(u, ok, lv) })),
  { id: "alch", kind: "alch", play: (u, ok) => { u("Orb of Alchemy"); return ok(); } },
  ...three3.map((lv) => ({ id: "step" + lv, kind: "step", lv, play: (u, ok, i, g) => step(u, ok, i, g, lv, false) })),
  ...three3.map((lv) => ({ id: "stepo" + lv, kind: "stepo", lv, fits: (g) => g.length > 1, play: (u, ok, i, g) => step(u, ok, i, g, lv, true) })),
  ...[0, 1].map((lv) => ({ id: "stepg" + lv, kind: "stepg", lv, fits: (g) => g.length > 1, play: (u, ok, i, g) => step(u, ok, i, g, lv, true, true) })),
  ...[0, 1].map((lv) => ({ id: "erase" + lv, kind: "erase", lv, fits: (g) => new Set(g.map((x) => x.id[0])).size > 1, play: (u, ok, i, g) => erase(u, ok, i, g, lv) })),
  ...three3.map((lv) => ({ id: "chaos" + lv, kind: "chaos", lv, play: (u, ok) => chaos(u, ok, lv, []) })),
  ...three3.map((lv) => ({ id: "whit" + lv, kind: "whit", lv, play: (u, ok) => chaos(u, ok, lv, ["Omen of Whittling"]) })),
];
export function methodsFor(goal, pool, essences = [], priceOf = () => 0) {
  const fam = (g) => every(pool).find((f) => f.id === g.id), odds = (g) => fam(g).open.filter((o) => o.tier <= g.tier).length / fam(g).open.length;
  const only = goal.find((g) => fam(g)?.d), mine = only || (goal.length > 1 && fam(goal[0]) ? goal.toSorted((a, b) => odds(a) - odds(b))[0] : null), bones = [];
  if (pool.kind && mine) {
    const want = { x: fam(mine).x, h: ["Rib", "Cranium"].includes(pool.kind) ? null : fam(mine).h };
    for (const kind of ["bone", "boneE", "boneL"]) for (const lv of goal.length > 1 ? [0, 1] : [0]) for (const b of only ? [fam(only).odd ? "Altered" : "Preserved"] : ["Preserved", "Ancient"]) {
      const name = `${b} ${pool.kind}`; if (!BONES.some((x) => x.name === name)) continue;
      bones.push({ id: `${kind}${lv}${b}`, kind, lv, ess: name, play: (u, ok, i, gl) => desecrate(u, ok, i, gl, lv, name, gl.find((g) => g.id === mine.id), want, kind) });
    }
  }
  if (only) return bones;                                // mod นี้ออกจากการ Desecrate เท่านั้น
  const out = METHODS.filter((m) => !m.fits || m.fits(goal, pool));
  for (const g of goal) for (const op of ["essence", "essenceP"]) {
    // Essence ที่การันตีเป้านี้ได้แน่ (ทุก mod ที่มันให้ต้องผ่านเป้า) เอา 2 อันที่ถูกสุด
    const list = essences.filter((e) => e.op === op && e.mods.every((m) => m.fam.id === g.id && m.tier <= g.tier))
      .sort((a, b) => (priceOf(a.name) ?? Infinity) - (priceOf(b.name) ?? Infinity)).slice(0, 2);
    for (const e of list) for (const lv of goal.length > 1 ? [0, 1] : [0]) {
      out.push({ id: `${op}${lv}${e.name}`, kind: op, lv, ess: e.name, play: (u, ok, i, gl) => (op === "essence" ? essence : perfect)(u, ok, i, gl, lv, e.name, g) });
    }
  }
  return [...out, ...bones];
}

class Stop extends Error {}
// เล่นซ้ำจนได้ของครบ runs ชิ้น หรือหมดเวลา ms
// ต้นทุนเฉลี่ย = จ่ายทั้งหมด / ชิ้นที่สำเร็จ จึงไม่เอนเอียงแม้หมดเวลากลางรอบ
export function simulate(method, pool, goal, priceOf, { runs = 1000, ms = 400, baseCost = 0, essences = [], rng = Math.random, now = () => performance.now() } = {}) {
  const used = {}, costs = [], end = now() + ms, missing = new Set();
  const ess = new Map([...BONES, ...essences].map((e) => [e.name, e]));
  let total = 0, bases = 0, mine = 0, n = 0;
  const pay = (v) => { total += v; mine += v; };
  const charge = (x) => { used[x] = (used[x] || 0) + 1; const p = priceOf(x); if (p == null) missing.add(x); else pay(p); };
  try {
    while (costs.length < runs) {
      const item = newItem(pool);
      bases++; pay(baseCost);
      const ok = () => done(item, goal);
      const use = (name, omens = []) => {
        if ((++n & 255) === 0 && now() > end) throw new Stop();
        const o = orb(name) || ess.get(name);
        if (!apply(o.op, item, pool, { min: o.min || 0, mods: o.mods || o, omens: omens.map((x) => OMENS.find((y) => y.name === x)), rng })) return false;
        [name, ...omens].forEach(charge);
        return true;
      };
      use.reveal = (want, echo) => {
        if (!reveal(item, item.mods.findIndex((m) => m.hid), pool, { again: echo, rng })) return false;
        if (echo) charge("Omen of Abyssal Echoes");
        const hit = () => item.offer.list.findIndex((m) => m.fam.id === want.id && m.tier <= want.tier);
        if (hit() < 0) reroll(item, pool, rng);
        take(item, Math.max(0, hit()));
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
  const known = new Set([...[...ORBS, ...OMENS, ...BONES, ...PLUS].map((o) => o.name), ...essences, ...Object.keys(items).filter((n) => catalystTags(items[n]))]);
  return {
    fresh: [...new Set([...Object.keys(items), ...priced])].filter((n) => !(n in base)).sort(),
    changed: Object.keys(items).filter((n) => known.has(n) && n in base && items[n] !== base[n]),
    unsupported: Object.keys(items).filter((n) => n in base && !known.has(n)).sort(),
  };
}
