// คำนวณแผน Build ล้วน ๆ ไม่แตะหน้าจอ (ทดสอบใน tests/planner.test.js)
import { priceBuild } from "./pricing.js";

export const SLOTS = [
  ["Weapon 1", "weapon"], ["Weapon 2", "off"], ["Weapon 1 Swap", "weapon"], ["Weapon 2 Swap", "off"], ["Helmet", "Helmet"], ["Body Armour", "Body Armour"], ["Gloves", "Gloves"], ["Boots", "Boots"],
  ["Amulet", "Amulet"], ["Ring 1", "Ring"], ["Ring 2", "Ring"], ["Belt", "Belt"], ["Flask 1", "flask"], ["Flask 2", "flask"], ["Charm 1", "charm"], ["Charm 2", "charm"], ["Charm 3", "charm"],
];
const OFF = ["TowerShield", "CrestShield", "Targe", "Buckler", "Focus", "Quiver", "Sceptre"];
const ONE = ["One Hand Sword", "One Hand Axe", "One Hand Mace", "Dagger", "Claw", "Flail", "Spear", "Wand"];
const TWO = ["Two Hand Sword", "Two Hand Axe", "Two Hand Mace", "Bow", "Crossbow", "Staff", "Warstaff", "Talisman"];
export const slotClasses = (kind) => kind === "weapon" ? [...ONE, ...TWO, "Sceptre"] : kind === "off" ? [...OFF, ...ONE] : [kind];
const CAT = { flask: "UniqueFlasks", charm: "UniqueCharms", jewel: "UniqueJewels" };

// Unique ที่ใส่ช่องนี้ได้ (มีราคาบน poe.ninja)
export function uniquesFor(kind, items, bases) {
  if (CAT[kind]) return items.filter((i) => i.cat === CAT[kind]);
  const cls = new Set(slotClasses(kind)), ok = new Set(bases.filter((b) => cls.has(b.c)).map((b) => b.n));
  return items.filter((i) => ["UniqueWeapons", "UniqueArmours", "UniqueAccessories"].includes(i.cat) && ok.has(i.b));
}

export const newPlan = (cls) => ({ id: "", name: "", cls: cls.n, asc: cls.asc[0].i, level: 90, gear: {}, jewels: [], extra: [], runes: [], skills: [], nodes: [] });

export function fromPob(b, data) {
  const cls = data.classes.find((c) => c.n === b.cls) || data.classes.find((c) => c.asc.some((a) => a.n === b.asc)) || data.classes[0];
  const p = newPlan(cls), known = new Set(data.nodes.map((n) => n.i)), runes = {};
  p.asc = (cls.asc.find((a) => a.n === b.asc) || cls.asc[0]).i;
  p.level = +b.level || 90;
  p.name = [b.asc || b.cls, b.main].filter(Boolean).join(" · ");
  for (const it of b.items) {
    for (const r of it.runes) runes[r] = (runes[r] || 0) + 1;
    if (it.rarity === "NORMAL") continue;
    const g = { u: it.rarity === "UNIQUE" || it.rarity === "RELIC", n: it.n, b: it.b, cor: it.cor, mods: it.mods.map((t) => ({ t })), price: null };
    if (SLOTS.some(([s]) => s === it.slot)) p.gear[it.slot] = g; else if (it.slot.includes("Jewel")) p.jewels.push(g); else if (it.slot === "extraSlot") p.extra.push(g);
  }
  p.runes = Object.entries(runes).map(([n, qty]) => ({ n, qty }));
  p.skills = b.skills.map((s) => ({ n: s.n, sup: [...s.sup] }));
  const all = b.nodes.filter((n) => known.has(n));
  p.nodes = all; p.lost = b.nodes.length - all.length;       // โหนดของแพตช์เก่าที่ไม่มีแล้ว
  return p;
}

export const gearList = (p) => [...SLOTS.map(([s]) => [s, p.gear[s]]).filter((x) => x[1]), ...p.jewels.map((g, i) => [`Jewel ${i + 1}`, g]), ...(p.extra || []).map((g, i) => [`Extra ${i + 1}`, g])];

export function pricePlan(p, items) {
  const manual = {}, list = gearList(p).map(([slot, g]) => {
    if (g.price != null) manual[`${slot}|${g.n}|${g.b}`] = g.price;
    return { slot, rarity: g.u ? "UNIQUE" : "RARE", n: g.n, b: g.b, cor: !!g.cor, runes: [] };
  });
  list.push({ slot: "", rarity: "NORMAL", n: "", b: "", runes: p.runes.flatMap((r) => Array(r.qty).fill(r.n)) });
  return priceBuild({ items: list, gems: p.skills.flatMap((s) => s.sup.map((n) => ({ n }))) }, items, { manual });
}

// ---------- รวม Stat ----------
const NUM = /([+-]?)\((-?[\d.]+)-(-?[\d.]+)\)|([+-]?)(\d+(?:\.\d+)?)/g;
export function parseLine(text) {
  const v = [];
  const k = text.replace(NUM, (_, s1, a, b, s2, n) => {
    const neg = (s1 || s2) === "-" ? -1 : 1;
    v.push(neg * (n != null ? +n : (+a + +b) / 2));
    return (s1 || s2) === "+" ? "+#" : "#";
  });
  return { k, v };
}
export function sumLines(lines) {
  const m = new Map();
  for (const l of lines) {
    const { k, v } = parseLine(l), key = v.length === 1 ? k : l;
    const e = m.get(key) || m.set(key, { k: key, sum: 0, n: 0, one: v.length === 1 }).get(key);
    e.n++; if (e.one) e.sum += v[0];
  }
  return [...m.values()].map((e) => ({ n: e.n, t: e.one ? e.k.replace(/\+?#/, (h) => { const x = +e.sum.toFixed(2); return h === "+#" && x >= 0 ? `+${x}` : `${x}`; }) : e.k }));
}
const RES = ["Fire", "Cold", "Lightning", "Chaos"], ATT = ["Strength", "Dexterity", "Intelligence"];
export function keyStats(lines, base = [0, 0, 0]) {
  const o = { life: 0, lifePct: 0, mana: 0, spirit: 0, move: 0, res: [0, 0, 0, 0], att: [...base] };
  for (const l of lines) {
    const { k, v: [v] } = parseLine(l); let m;
    if (k === "+# to maximum Life") o.life += v;
    else if (k === "#% increased maximum Life") o.lifePct += v;
    else if (k === "+# to maximum Mana") o.mana += v;
    else if (k === "+# to Spirit") o.spirit += v;
    else if (k === "#% increased Movement Speed") o.move += v;
    else if ((m = k.match(/^\+?#% to (.+) Resistances?$/)) && !m[1].includes("aximum")) RES.forEach((r, i) => { if (m[1].includes(r) || (m[1] === "all Elemental" && i < 3)) o.res[i] += v; });
    else if ((m = k.match(/^\+# to (.+)$/))) ATT.forEach((a, i) => { if (m[1] === "all Attributes" || m[1].split(" and ").includes(a)) o.att[i] += v; });
  }
  return o;
}
export function planLines(p, tree, items, find) {
  const lines = p.nodes.flatMap((i) => tree.byId.get(i)?.s || []);
  for (const [s, g] of gearList(p)) {
    if (s.endsWith("Swap") || s.startsWith("Extra")) continue;       // อาวุธชุดสอง และของที่ Squire ใส่ ไม่ได้ให้ Stat ตัวละคร
    const own = g.mods?.length ? g.mods.map((m) => m.t) : g.u ? find(items, g)?.hit.mods || [] : [];
    lines.push(...own.flatMap((t) => t.split("\n")));
  }
  return lines;
}

// ---------- Passive Tree ----------
export function makeTree(data) {
  const byId = new Map(data.nodes.map((n) => [n.i, n])), adj = new Map(data.nodes.map((n) => [n.i, []]));
  for (const [a, b] of data.edges) { adj.get(a)?.push(b); adj.get(b)?.push(a); }
  return { byId, adj };
}
export const ascTree = (cls, id) => cls.asc.find((a) => a.i === id)?.t || "";
const open = (n, asc) => n.k !== "r" && (!n.a || n.a === asc);
const seeds = (tree, cls, asc) => [cls.r, ...[...tree.byId.values()].filter((n) => n.a === asc && n.f && tree.adj.get(cls.r).includes(n.i)).map((n) => n.i)];

// เส้นทางสั้นสุดจากที่ลงไว้แล้วไปโหนดเป้าหมาย (ไม่รวมจุดที่มีอยู่)
export function pathTo(tree, cls, asc, taken, target) {
  if (!tree.byId.has(target) || !open(tree.byId.get(target), asc)) return [];
  const from = new Map(), q = [...seeds(tree, cls, asc), ...taken].filter((i) => tree.byId.has(i));
  for (const i of q) from.set(i, null);
  if (from.has(target)) return [];
  for (let h = 0; h < q.length; h++) for (const j of tree.adj.get(q[h])) {
    if (from.has(j) || !open(tree.byId.get(j), asc)) continue;
    from.set(j, q[h]);
    if (j === target) { const p = []; for (let c = j; from.get(c) !== null; c = from.get(c)) p.push(c); return p.reverse(); }
    q.push(j);
  }
  return [];
}
function reach(tree, cls, asc, taken) {
  const s = new Set(taken), q = seeds(tree, cls, asc), seen = new Set(q);
  for (let h = 0; h < q.length; h++) for (const j of tree.adj.get(q[h])) if (s.has(j) && !seen.has(j)) { seen.add(j); q.push(j); }
  return seen;
}
// เอาโหนดออก พร้อมโหนดที่ขาดจากต้นเพราะการเอาออกครั้งนี้ (ที่ลอยอยู่ก่อนแล้ว เช่นจาก Jewel ไม่แตะ)
export function removeNode(tree, cls, asc, taken, target) {
  const before = reach(tree, cls, asc, taken), left = taken.filter((i) => i !== target), after = reach(tree, cls, asc, left);
  return left.filter((i) => after.has(i) || !before.has(i));
}
export function points(tree, taken) {
  let main = 0, asc = 0;
  for (const i of taken) { const n = tree.byId.get(i); if (n && !n.f && n.k !== "r") n.a ? asc++ : main++; }
  return { main, asc };
}

// ---------- เทียบสองแผน ----------
const same = (a, b) => !!a && !!b && a.n === b.n && a.b === b.b && (a.u || JSON.stringify(a.mods?.map((m) => m.t)) === JSON.stringify(b.mods?.map((m) => m.t)));
export function comparePlans(a, b, items) {
  const pa = pricePlan(a, items), pb = pricePlan(b, items);
  const gear = SLOTS.map(([s]) => ({ slot: s, a: a.gear[s], b: b.gear[s] })).filter((r) => (r.a || r.b) && !same(r.a, r.b));
  for (const [slot, k] of [["Jewel", "jewels"], ["Extra", "extra"]]) {
    const r = [...(b[k] || [])], l = (a[k] || []).filter((x) => { const i = r.findIndex((y) => same(x, y)); if (i >= 0) r.splice(i, 1); return i < 0; });
    for (let i = 0; i < Math.max(l.length, r.length); i++) gear.push({ slot, a: l[i], b: r[i] });
  }
  // ของที่ B ต้องซื้อเพิ่ม: ใช้ของที่ A มีอยู่แล้วก่อน
  const have = {}; for (const r of pa.rows) have[`${r.n}|${r.b}`] = (have[`${r.n}|${r.b}`] || 0) + r.qty;
  let cost = 0, missing = 0;
  for (const r of pb.rows) {
    const k = `${r.n}|${r.b}`, used = Math.min(have[k] || 0, r.qty); have[k] = (have[k] || 0) - used;
    const need = r.qty - used; if (!need) continue;
    if (r.v == null) missing++; else cost += r.v / r.qty * need;
  }
  const only = (x, y) => x.filter((n) => !y.includes(n)), gems = (p) => [...new Set(p.skills.flatMap((s) => [s.n, ...s.sup]))];
  return { gear, cost, missing, totalA: pa.total, totalB: pb.total, gemsA: only(gems(a), gems(b)), gemsB: only(gems(b), gems(a)), nodesA: only(a.nodes, b.nodes), nodesB: only(b.nodes, a.nodes) };
}

// ---------- ประวัติราคารวม ----------
// hist = {คีย์: [[วัน, ราคา]]}, rows = แถวราคาของ Build -> [[วัน, รวม]] เฉพาะวันที่รู้ราคาครบทุกชิ้น
export function totalHistory(rows, hist) {
  const list = rows.filter((r) => r.hit), fixed = rows.reduce((s, r) => s + (r.hit ? 0 : r.v || 0), 0);
  if (!list.length || list.some((r) => !hist[r.hit.k]?.length)) return [];
  const from = Math.max(...list.map((r) => hist[r.hit.k][0][0])), to = Math.max(...list.map((r) => hist[r.hit.k].at(-1)[0])), out = [];
  for (let d = from; d <= to; d++) out.push([d, list.reduce((s, r) => s + r.qty * hist[r.hit.k].findLast((p) => p[0] <= d)[1], fixed)]);
  return out;
}
