// อ่านคำอธิบายของคราฟจากไฟล์เกมแล้วสร้างกฎเอง: ของใหม่หลังแพตช์ใช้จำลองได้โดยไม่ต้องรอแอปเวอร์ชันใหม่
// หลัก: ต้องเข้าใจทั้งประโยค มีคำที่ไม่รู้จักแม้คำเดียว = null (ไม่เดา) · ทดสอบกับของเดิมทุกชิ้นใน tests/craftauto.test.js
import { addMod, options, removable, removeMod } from "./craft.js";
import { fitsClass } from "./craftplus.js";

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }, R = { normal: "n", magic: "m", rare: "r" };
const TAGS = { fire: "fire", cold: "cold", lightning: "lightning", chaos: "chaos", physical: "physical", elemental: "elemental", life: "life", mana: "mana", attack: "attack", caster: "caster", speed: "speed", critical: "critical", attribute: "attribute", resistance: "resistance", minion: "minion", defence: "defences", defences: "defences", ailment: "ailment", damage: "damage" };
const N = "(a|an|one|two|three|four|five|six|\\d+)", ITEM = "an? (normal|magic|rare)(?: or (magic|rare))? item", MODS = `(?:${N} )?(?:new )?(?:random )?(?:(prefix|suffix|${Object.keys(TAGS).join("|")}) )?modifiers?`;
const mods = (n, what) => ({ n: n == null ? 1 : NUM[n] || +n, side: { prefix: "p", suffix: "s" }[what] || null, tag: TAGS[what] || null });
const plain = (m) => m.n === 1 && !m.side && !m.tag;
const from = (...x) => x.filter(Boolean).map((k) => R[k]);
const CLASS = { weapon: "weapon", armour: "armour", quiver: "Quiver", belt: "Belt", amulet: "Amulet", ring: "Ring", jewel: "Jewel" };
// "an Amulet, Ring or Belt" -> ["Amulet", "Ring", "Belt"] หรือ null
function classes(s) {
  const l = s.replace(/^an? /, "").replace(/ item$/, "").split(/, | or /).map((x) => CLASS[x]); return l.every(Boolean) ? l : null;
}
const BONE = { weapon: "Jawbone", armour: "Rib", Amulet: "Collarbone", Jewel: "Cranium" };
const el = (s) => s[0].toUpperCase() + s.slice(1);

function orbRule(s) {
  let m; const is = (re) => (m = s.match(new RegExp(`^${re}$`)));
  if (is(`upgrades ${ITEM} to an? (magic|rare) item(?:,? (with|adding) ${MODS})?`)) {
    const f = from(m[1], m[2]), to = R[m[3]], add = m[4] ? mods(m[5], m[6]) : null, reset = m[4] === "with" && f.includes("m");
    if (add && plain(add) && f.join() === "n" && to === "m") return { op: "transmute" };
    if (add && plain(add) && f.join() === "m" && to === "r" && m[4] === "adding") return { op: "regal" };
    if (add?.n === 4 && !add.side && !add.tag && reset && to === "r" && f.join() === "n,m") return { op: "alchemy" };
    return { op: "auto", from: f, to, reset, add };
  }
  if (is(`augments ${ITEM} with ${MODS}`)) { const f = from(m[1], m[2]), add = mods(m[3], m[4]); return plain(add) && f.length === 1 && f[0] !== "n" ? { op: f[0] === "r" ? "exalt" : "augment" } : f.includes("n") ? null : { op: "auto", from: f, add }; }
  if (is(`removes ${MODS} and augments ${ITEM} with ${MODS}`)) { const del = mods(m[1], m[2]), f = from(m[3], m[4]), add = mods(m[5], m[6]); return plain(del) && plain(add) && f.join() === "r" ? { op: "chaos" } : f.includes("n") ? null : { op: "auto", from: f, del, add }; }
  if (is(`removes ${MODS} from (?:an item|${ITEM})`)) { const del = mods(m[1], m[2]), f = m[3] ? from(m[3], m[4]) : ["m", "r"]; return plain(del) && !m[3] ? { op: "annul" } : { op: "auto", from: f, del }; }
  if (is("removes all modifiers from an item")) return { op: "auto", from: ["m", "r"], to: "n", del: { n: Infinity, side: null, tag: null } };
  if (is("randomises the numeric values of modifiers on an item")) return { op: "divine" };
  if (is("fracture a random modifier on a rare item with at least 4 fracturable modifiers, locking it in place")) return { op: "fracture" };
  if (is("desecrates (a rare .+?)( with a chance for otherworldly modifiers)?")) { const c = classes(m[1].replace("rare ", "")), kind = c && BONE[c[0]]; return kind ? { op: "bone", kind, ...(m[2] ? { odd: true } : {}) } : null; }
  if (is("applies a (greater |perfect )?forgemark in place of a modifier of your choice on (.+)")) { const on = classes(m[2]); return on && { op: "mark", on, ...({ "greater ": { min: 35 }, "perfect ": { min: 50 } }[m[1]] || {}) }; }
  if (is("applies a bloodmark in place of a suffix modifier of your choice on (.+)")) { const on = classes(m[1]); return on && { op: "mark", on, blood: true }; }
  if (is("apply an upgrading forgemark to a modifier of your choice on (.+), allowing you to upgrade the tier of the modifier at the reforging bench")) { const on = classes(m[1]); return on && { op: "mark", on, up: true, max: 35 }; }
  if (is("transforms a random ((?:fire|cold|lightning)(?:, (?:fire|cold|lightning))*(?: or (?:fire|cold|lightning))?) resistance modifier on an item to an equivalent (fire|cold|lightning|chaos) resistance modifier")) {
    const src = m[1].split(/, | or /), all = ["fire", "cold", "lightning"].filter((x) => x !== m[2]); return all.every((x) => src.includes(x)) ? { op: "flux", to: el(m[2]) } : null;
  }
  if (is("modifies an item unpredictably and corrupts it")) return { op: "vaal" };
  if (is("modifies a corrupted equipment or jewel item unpredictably or destroys it")) return { op: "arch" };
  if (is("upgrades a corruption enchantment on a rare (.+) and removes a random modifier")) { const on = classes(m[1]); return on && { op: "sacrifice", on }; }
  if (is("allows an item to foresee the result of the next currency item used on it modifying the item in any way removes the ability to foresee")) return { op: "lock" };
  return null;
}

const TARGET = { "regal orb": "regal", "exalted orb": "exalt", "chaos orb": "chaos", "orb of annulment": "annul", "orb of alchemy": "alchemy", "divine orb": "divine", "vaal orb": "vaal", "desecration attempt": "bone", "weapon or jewellery desecration attempt": "bone", "alloy, perfect or corrupted essence": "essenceP" };
const EFFECT = [      // [ประโยค, ใช้กับของชนิดไหนได้, กฎ]
  [/^add only (prefix|suffix) modifiers$/, ["regal", "exalt", "bone"], (m) => ({ side: m[1][0] })], [/^remove only (prefix|suffix) modifiers$/, ["chaos", "annul", "essenceP"], (m) => ({ side: m[1][0] })],
  [/^result in the maximum number of (prefix|suffix) modifiers$/, ["alchemy"], (m) => ({ side: m[1][0] })], [/^add two random modifiers$/, ["exalt"], () => ({ twice: true })], [/^remove two modifiers$/, ["annul"], () => ({ twice: true })],
  [/^remove the lowest level modifier$/, ["chaos", "annul"], () => ({ lowest: true })], [/^add a modifier of the same type as an existing modifier on the item$/, ["regal", "exalt"], () => ({ same: true })],
  [/^consume all catalyst quality to increase the chance of the corresponding type of modifier$/, ["exalt"], () => ({ cat: true })], [/^remove only desecrated modifiers$/, ["annul"], () => ({ light: true })],
  [/^guarantee a random (ulaman|amanamu|kurgal) modifier$/, ["bone"], (m) => ({ lich: m[1] })], [/^replace all modifiers on the item creating an item with up to 6 unrevealed modifiers and corrupting the item$/, ["bone"], () => ({ rot: true })],
  [/^only reroll implicit modifiers$/, ["divine"], () => ({ bless: true })], [/^always result in change$/, ["vaal"], () => ({ change: true })],
];
function omenRule(s) {
  if (/^the next time you reveal desecrated modifiers you can reroll the options once$/.test(s)) return { op: "reveal", again: true };
  if (/^your next divine orb used on a rare item will sanctify it$/.test(s)) return { op: "divine", sanct: true };
  const m = s.match(/^your next (.+?) will (.+)$/), op = m && TARGET[m[1]]; if (!op) return null;
  for (const [re, ops, rule] of EFFECT) { const x = m[2].match(re); if (x) return ops.includes(op) ? { op, ...rule(x) } : null; }
  return null;
}
// คำอธิบาย -> { omen, rule } หรือ null ถ้าไม่เข้าใจทั้งประโยค
export function readRule(desc) {
  let s = String(desc || "").toLowerCase().replace(/\s+/g, " ").trim().replace(/\.$/, "");
  const o = s.match(/^while this item is active in your inventory (.+)$/); if (o) { const rule = omenRule(o[1]); return rule && { omen: true, rule }; }
  const rule = orbRule(s); if (rule) return { omen: false, rule };
  const c = s.match(/^(.+) and corrupts it$/), base = c && orbRule(c[1]), turn = { exalt: { from: ["r"], add: mods() }, augment: { from: ["m"], add: mods() }, chaos: { from: ["r"], del: mods(), add: mods() }, annul: { from: ["m", "r"], del: mods() } };
  return base && (base.op === "auto" || turn[base.op]) ? { omen: false, rule: { ...(turn[base.op] || base), op: "auto", corrupt: true } } : null;
}

// ---------- ใช้กฎที่อ่านได้ (op "auto") ----------
const tags = (x) => x.tag ? new Set([x.tag]) : null;
export const targets = (item, d) => removable(item, d.side).filter((m) => !d.tag || m.fam.k?.includes(d.tag));
const after = (item, o) => ({ ...item, rarity: o.to || item.rarity, mods: o.reset ? [] : item.mods });
export const adds = (item, pool, o) => options(pool, after(item, o), o.add.side, tags(o.add));
export function canAuto(item, pool, o) {
  if (!o?.from?.includes(item.rarity) || (o.on && !fitsClass(o, pool.cls))) return false;
  if (o.del && !targets(item, o.del).length) return false;
  return o.del || !o.add || adds(item, pool, o).length > 0;
}
export function doAuto(item, pool, o, rng) {
  if (o.del) for (let i = 0; i < o.del.n; i++) { const l = targets(item, o.del); if (!l.length) break; if (o.del.tag) item.mods.splice(item.mods.indexOf(l[Math.floor(rng() * l.length)]), 1); else removeMod(item, rng, o.del.side); }
  if (o.reset) item.mods = [];
  if (o.to && !(o.to === "n" && item.mods.length)) item.rarity = o.to;
  if (o.add) for (let i = 0; i < o.add.n && addMod(pool, item, rng, o.min || 0, o.add.side, tags(o.add)); i++);
  if (o.corrupt) item.dead = "corrupt";
}
// ของในไฟล์เกมที่แอปยังไม่รู้จักหรือคำอธิบายเปลี่ยน -> { orbs, omens, read: ชื่อที่อ่านออก }
export function newRules(items, names) {
  const out = { orbs: [], omens: [], read: [] };
  for (const name of names) {
    const r = readRule(items[name]); if (!r) continue;
    out.read.push(name); (r.omen ? out.omens : out.orbs).push({ name, ...r.rule, auto: true, ...(/^(Greater|Perfect|Gnawed|Preserved|Ancient) /.test(name) && r.rule.min == null ? { unsure: true } : {}) });
  }
  return out;
}
