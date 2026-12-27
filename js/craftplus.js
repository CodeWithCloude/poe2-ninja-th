// กฎของคราฟนอกเหนือจาก Orb ปกติ: Reforge (Forgemark / Bloodmark), Flux, Vaal Orb, Architect's Orb, Orb of Sacrifice, Hinekora's Lock
// กฎจากคำอธิบายในไฟล์เกม + poe2wiki / poe2crafting.com (1.0) · โอกาส Vaal Orb 4 ผลเท่ากันมาจากผู้เล่นทดสอบ GGG ไม่เคยประกาศ
import { addMod, count, every, removable, removeMod, rollTier } from "./craft.js";

const ARMOUR = ["Body Armour", "Boots", "Gloves", "Helmet", "Buckler", "Focus", "CrestShield", "Targe", "TowerShield"], SMALL = ["Amulet", "Ring", "Belt", "Quiver", "Jewel"];
// ของชนิดนี้ใช้กับไอเทมประเภทไหน
const ON = { weapon: (c) => !ARMOUR.includes(c) && !SMALL.includes(c), armour: (c) => ARMOUR.includes(c), Quiver: 0, Belt: 0, Amulet: 0, Ring: 0, Jewel: 0 };
export const fitsClass = (o, cls) => o.on.some((k) => ON[k] ? ON[k](cls) : k === cls);
const W = ["weapon", "Quiver"], A = ["armour", "Belt"], J = ["Amulet", "Ring"];
const mark = (on, names) => names.map((name, i) => ({ name, op: "mark", on, ...[{ max: 64 }, { min: 35 }, { min: 50 }][i] }));
export const PLUS = [
  ...mark(W, ["Crimson Iron", "Sanguine Iron", "Sovereign Iron"]), ...mark(A, ["Scarlet Hide", "Incurable Hide", "Undying Hide"]), ...mark(J, ["Vermilion Gold", "Auric Gold", "Eternal Gold"]),
  { name: "Raw Bloodstone", op: "mark", on: ["Jewel"] },
  { name: "Sanguar Resin", op: "mark", on: W, up: true, max: 35 }, { name: "Sanguar Thread", op: "mark", on: A, up: true, max: 35 }, { name: "Sanguar Oil", op: "mark", on: J, up: true, max: 35 },
  { name: "Bloodvial of Komaki", op: "mark", on: ["weapon"], blood: true }, { name: "Bloodvial of Eldra", op: "mark", on: ["armour"], blood: true }, { name: "Bloodvial of Rithva", op: "mark", on: J, blood: true }, { name: "Bloodvial of Sevira", op: "mark", on: ["Amulet", "Belt"], blood: true },
  { name: "Blazing Flux", op: "flux", to: "Fire" }, { name: "Chilling Flux", op: "flux", to: "Cold" }, { name: "Crackling Flux", op: "flux", to: "Lightning" }, { name: "Void Flux", op: "flux", to: "Chaos" },
  { name: "Vaal Orb", op: "vaal" }, { name: "Architect's Orb", op: "arch" },
  { name: "Kamasa's Orb of Sacrifice", op: "sacrifice", on: ["Amulet", "Ring", "Belt"] }, { name: "Kopec's Orb of Sacrifice", op: "sacrifice", on: ["armour"] }, { name: "Yaomac's Orb of Sacrifice", op: "sacrifice", on: W }, { name: "Yugul's Orb of Sacrifice", op: "sacrifice", on: ["Jewel"] },
  { name: "Hinekora's Lock", op: "lock" },
];
export const plusFor = (cls) => PLUS.filter((o) => !o.on || fitsClass(o, cls));
// ผล "ช่องเพิ่ม" ของ Vaal Orb: อาวุธเวทได้ Quality ±10 แทน เครื่องประดับ ซองธนู และจิวเวลไม่มี
const bonus = (cls) => ["Wand", "Staff", "Sceptre"].includes(cls) ? "qual" : ON.weapon(cls) || ON.armour(cls) ? "socket" : null;

// ---------- Reforge ----------
export const marked = (item) => item.mods.filter((m) => m.mark);
// mod ที่ทำเครื่องหมายได้ด้วยของชิ้นนี้
export const markable = (item, o) => item.mods.filter((m) => !m.mark && !m.hid && !m.locked && (!o.blood || m.fam.g === "s") && (!o.up || (m.tier > 1 && m.fam.tiers.length >= m.tier)));
export function putMark(item, i) {
  const o = item.pick, m = item.mods[i];
  if (!o || !markable(item, o).includes(m)) return false;
  item.mods[i] = o.up ? { ...m, mark: { up: true } } : { fam: { id: `${m.fam.g}?`, g: m.fam.g, x: [], k: [] }, m: { t: "", l: 1 }, tier: 0, roll: 0, locked: false, mark: { min: o.min || 0, blood: !!o.blood } };
  item.pick = null;
  return true;
}
// mod ที่เครื่องหมายนี้กลายเป็นได้; rest = mod อื่นบนไอเทม
export function forged(pool, rest, g, blood) {
  const taken = new Set(rest.flatMap((m) => m.fam.x));
  return (blood ? pool.blood || [] : pool).filter((f) => f.g === g && !f.x.some((x) => taken.has(x)));
}
// เปลี่ยนทุกเครื่องหมายพร้อมกัน ผลที่ได้ล็อก (Fractured)
export function reforge(item, pool, rng = Math.random) {
  if (!marked(item).length || item.pick || item.dead) return false;
  for (const m of marked(item)) {
    const i = item.mods.indexOf(m);
    if (m.mark.up) { item.mods[i] = { ...m, rolls: null, m: m.fam.tiers[m.tier - 2], tier: m.tier - 1, mark: undefined, locked: true }; continue; }
    const l = forged(pool, item.mods.filter((x) => x !== m), m.fam.g, m.mark.blood);
    if (l.length) item.mods[i] = { ...rollTier(l[Math.floor(rng() * l.length)], m.mark.min, rng), locked: true }; else item.mods.splice(i, 1);
  }
  return true;
}

// ---------- Flux ----------
// poe2wiki (Flux, Void Flux): ธาตุ -> ธาตุ Tier เดิม · ธาตุ -> Chaos: T8–T5 ดีขึ้น 2 ขั้น, T4–T3 ดีขึ้น 1, T2–T1 เท่าเดิม
// ต้านทานคู่ (ธาตุ + Chaos) แปลงธาตุได้ และเป็น Chaos T1 · ค่าตัวเลขสุ่มใหม่ · ไม่เกิด mod ซ้ำชนิด · mod ที่ล็อกไม่มีแหล่งยืนยัน จึงไม่ให้ใช้
const PAIR = "AndChaosDamageResistance", toChaos = (t) => t >= 5 ? t - 2 : t >= 3 ? t - 1 : t;
export function fluxed(m, pool, to) {
  const [, el, pair] = /^(Fire|Cold|Lightning)(AndChaosDamage)?Resistance$/.exec(m.m.f || "") || []; if (!el || el === to) return null;
  const want = to === "Chaos" || !pair ? `${to}Resistance` : to + PAIR, fam = every(pool).find((x) => x.tiers[0].f === want); if (!fam) return null;
  const tier = Math.min(fam.tiers.length, pair ? 1 : to === "Chaos" ? toChaos(m.tier) : m.tier);
  return { ...m, fam, m: fam.tiers[tier - 1], tier };
}
export const fluxable = (item, pool, to) => item.mods.filter((m) => { const n = !m.locked && fluxed(m, pool, to); return n && !item.mods.some((x) => x !== m && x.fam.x.some((k) => n.fam.x.includes(k))); });

// ---------- Corrupt ----------
export const enchants = (item, pool) => (pool.corrupt || []).filter((e) => !(item.ench || []).some((o) => o.x.some((x) => e.x.includes(x))));
// ผลของ Vaal Orb ที่เป็นไปได้ -> [[ผล, โอกาส]]; ผลที่ของชนิดนี้ไม่มี = ไม่เปลี่ยน; change = Omen of Corruption
export function vaalOdds(item, pool, change) {
  const can = [["ench", enchants(item, pool).length > 0], ["roll", removable(item).length > 0], [pool.cap ? "affix" : bonus(pool.cls), pool.cap || bonus(pool.cls)]], yes = can.filter(([, ok]) => ok).map(([k]) => k);
  return change && yes.length ? yes.map((k) => [k, 1 / yes.length]) : [...yes.map((k) => [k, 0.25]), ["none", 1 - yes.length * 0.25]];
}
// จิวเวล: เพิ่มหรือลบ mod 1 อัน ไม่สนลิมิต และอาจเลื่อนความหายาก (ไม่มีแหล่งบอกสัดส่วนเพิ่ม/ลบ คิดเท่ากัน)
function affix(item, pool, rng) {
  if (rng() < 0.5 && removeMod(item, rng)) return;
  const l = pool.filter((f) => !item.mods.some((m) => m.fam.x.some((x) => f.x.includes(x)))); if (!l.length) return;
  item.mods.push(rollTier(l[Math.floor(rng() * l.length)], 0, rng));
  if (item.rarity === "n") item.rarity = "m"; else if (["p", "s"].some((g) => count(item, g) > 1)) item.rarity = "r";
}
const upgradable = (item) => (item.ench || []).filter((e) => e.u && !e.up);
const enchant = (item, pool, rng) => { const l = enchants(item, pool), e = l[Math.floor(rng() * l.length)]; item.ench = [...(item.ench || []), { ...e, roll: rng() }]; };
export const AFTER = ["arch", "sacrifice"];       // ใช้กับของที่ Corrupt แล้ว

export function canPlus(op, item, pool, o) {
  if (o?.on && !fitsClass(o, pool.cls)) return false;
  switch (op) {
    case "mark": return item.rarity === "r" && !(o.max < pool.ilvl) && !item.mods.some((m) => m.locked || (o.blood && m.mark?.blood)) && !(o.blood && !pool.blood?.length) && markable(item, o).length > 0;
    case "flux": return item.rarity !== "n" && fluxable(item, pool, o.to).length > 0;
    case "vaal": return true;
    case "arch": return item.dead === "corrupt" && !item.twice && enchants(item, pool).length > 0;
    case "sacrifice": return item.dead === "corrupt" && item.rarity === "r" && upgradable(item).length > 0 && removable(item).length > 0;
    case "lock": return item.fore == null;
    default: return false;
  }
}
export function doPlus(op, item, pool, o, rng, change) {
  switch (op) {
    case "mark": item.pick = o; break;
    case "flux": { const l = fluxable(item, pool, o.to), m = l[Math.floor(rng() * l.length)]; item.mods[item.mods.indexOf(m)] = { ...fluxed(m, pool, o.to), roll: rng(), rolls: null }; break; }
    case "vaal": {
      let r = rng(); const got = vaalOdds(item, pool, change).find(([, p]) => (r -= p) < 0)?.[0] || "none";
      if (got === "ench") enchant(item, pool, rng);
      else if (got === "socket") item.sock = true;
      else if (got === "affix") affix(item, pool, rng);
      else if (got === "roll") { const n = 1 + Math.floor(rng() * 3); let k = 0; while (k < n && removeMod(item, rng)) k++; while (k-- > 0) addMod(pool, item, rng); }
      item.vaal = got; item.dead = "corrupt"; break;
    }
    case "arch": if (rng() < 0.5) { item.dead = "gone"; break; } enchant(item, pool, rng); item.twice = true; break;
    case "sacrifice": { const l = upgradable(item), e = l[Math.floor(rng() * l.length)]; item.ench = item.ench.map((x) => x === e ? { ...e, t: e.u, up: true } : x); removeMod(item, rng); break; }
    case "lock": item.fore = Math.floor(rng() * 2 ** 31); break;
  }
}
// Hinekora's Lock: ผลถูกกำหนดไว้แล้ว ใช้ของชิ้นเดิมได้ผลเดิมเสมอ
export function foreseen(seed, name) {
  let a = seed; for (const c of name) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
