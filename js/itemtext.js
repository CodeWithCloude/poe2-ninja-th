// อ่านไอเทม Rare / Magic จากข้อความ Ctrl+C (ไทยหรืออังกฤษ) -> ฐาน, Item Level, mod พร้อม Tier (ล้วน ๆ ไม่แตะหน้าจอ)
import { every, limit } from "./craft.js";

const TOKEN = /(?:(?<![\w)])[+-])?(?:\(-?[\d.]+--?[\d.]+\)|\d+(?:\.\d+)?)/g;      // กติกาเดียวกับ gametext.js
export const keyOf = (s) => s.replace(TOKEN, "#").toLowerCase().replace(/\s+/g, " ").trim();
const tight = (s) => s.toLowerCase().replace(/[\s'’]+/g, "");
const RARITY = [["r", /rare|แรร์/i], ["m", /magic|เมจิก/i], ["n", /normal|ธรรมดา/i]];
const KIND = [["implicit", /implicit|แฝง/i], ["fractured", /fractured|แตกร้าว/i], ["crafted", /crafted|คราฟ/i], ["desecrated", /desecrated|สามานย์/i], ["enchant", /enchant|เอนแชนท์/i], ["rune", /rune|augment|อักขระ|วัตถุ/i]];

// -> { rarity, name, base, ilvl, corrupted, lines: [{ t, kind }] } หรือ null; tr = แปลชื่อฐานเป็นไทย
export function readItem(text, bases, tr = (s) => s) {
  const parts = String(text).replace(/<[^<>]*>\{([^{}]*)\}/g, "$1").split(/^-{4,}\s*$/m).map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean)), head = parts[0] || [];
  if (parts.length < 2) return null;
  const tag = head.find((l) => /^(rarity|ความหายาก)\s*:/i.test(l)); if (!tag) return null;
  const rarity = RARITY.find(([, r]) => r.test(tag.split(":")[1]))?.[0], names = head.slice(head.indexOf(tag) + 1); if (!rarity || !names.length) return null;
  const last = tight(names.at(-1)); let base = null;
  for (const b of bases) for (const n of new Set([b.n, tr(b.n)])) {      // ของ Magic มีชื่อ mod ห่อชื่อฐาน เอาชื่อฐานที่ยาวสุดที่เจอ
    const k = tight(n); if ((rarity === "r" ? last === k : last.includes(k)) && k.length > (base?.k.length || 0)) base = { b, k };
  }
  if (!base) return null;
  const at = parts.findIndex((p) => p.some((l) => /^(item level|ไอเทมเลเวล)\s*:/i.test(l))), ilvl = at < 0 ? 0 : +parts[at].join(" ").match(/:\s*(\d+)/)[1];
  const out = { rarity, name: names.length > 1 ? names[0] : "", base: base.b.n, ilvl, corrupted: false, lines: [] };
  for (const l of parts.slice(Math.max(1, at + 1)).flat()) {
    if (l === "Corrupted" || (l.length < 25 && l.includes("มลทิน") && !/\d/.test(l))) { out.corrupted = true; continue; }
    const m = l.match(/^(.*?)\s*\(([^()\d]+)\)$/), kind = m && KIND.find(([, r]) => r.test(m[2]))?.[0];
    out.lines.push({ t: kind ? m[1] : l, kind: kind || "" });
  }
  return out;
}

const nums = (s) => (s.match(TOKEN) || []).map((x) => { const r = x.match(/\((-?[\d.]+)-(-?[\d.]+)\)/), neg = x[0] === "-" ? -1 : 1; return r ? [+r[1] * neg, +r[2] * neg] : [+x, +x]; });
const between = (v, [a, b]) => v >= Math.min(a, b) - 1e-9 && v <= Math.max(a, b) + 1e-9;
// ทุก mod ที่มีได้บนฐานนี้ ทุกแหล่ง; pool = fullPool ที่ ilvl 100
export const allFams = (pool, essences = []) => {
  const seen = new Map(); for (const f of [...every(pool), ...(pool.tree || []), ...(pool.blood || []), ...essences.flatMap((e) => e.mods.map((m) => m.fam))]) if (!seen.has(f.id)) seen.set(f.id, f);
  return [...seen.values()];
};
// ข้อความ mod -> [{ i: บรรทัดที่ใช้, fam, tier, m, roll, off }] ; off = ค่าอยู่นอกช่วงทุก Tier (Quality / Catalyst)
function index(fams, tr) {
  const by = new Map();
  for (const fam of fams) fam.tiers.forEach((m, k) => { for (const s of new Set([m.t, tr(m.t)])) {
    const ls = s.split("\n"), row = { fam, m, tier: k + 1, keys: ls.map(keyOf), nums: ls.map(nums) }; if (!row.keys[0]) continue;
    for (const key of new Set(row.keys)) { if (!by.has(key)) by.set(key, []); by.get(key).push(row); }
  } });
  return by;
}
function fits(row, lines, used, ilvl) {
  const i = [];
  for (let k = 0; k < row.keys.length; k++) { const j = lines.findIndex((l, n) => !used.has(n) && !i.includes(n) && l.key === row.keys[k] && l.nums.length === row.nums[k].length); if (j < 0) return null; i.push(j); }
  const bad = i.some((j, k) => lines[j].nums.some(([v], n) => !between(v, row.nums[k][n])));
  const rolls = i.flatMap((j, k) => row.nums[k].flatMap(([a, b], n) => a === b ? [] : [Math.max(0, Math.min(1, (lines[j].nums[n][0] - a) / (b - a)))])), roll = rolls.length ? rolls.reduce((x, y) => x + y, 0) / rolls.length : 0.5;
  const gap = bad ? Math.min(...i.flatMap((j, k) => lines[j].nums.map(([v], n) => { const r = row.nums[k][n]; return between(v, r) ? 0 : Math.min(Math.abs(v - r[0]), Math.abs(v - r[1])) / (Math.abs(r[1]) || 1); })).filter(Boolean)) : 0;
  return { i, fam: row.fam, m: row.m, tier: row.tier, roll, rolls, off: bad, cost: (bad ? 1 + gap : 0) + (row.m.l > ilvl ? 0.5 : 0) + (row.fam.tree || row.fam.d || row.fam.blood ? 0.01 : 0) + 0.02 };
}
// จับคู่ทั้งชิ้น: ไม่เกินจำนวนช่อง ไม่ซ้ำชนิด เหลือบรรทัดที่อ่านไม่ออกน้อยสุด
export function identify(item, pool, fams, implicits = [], tr = (s) => s) {
  const imp = new Set(implicits.flatMap((s) => [s, tr(s)]).flatMap((s) => s.split("\n")).map(keyOf)), by = index(fams, tr);
  const own = item.lines.filter((l) => !["implicit", "enchant", "rune"].includes(l.kind)).map((l) => ({ ...l, key: keyOf(l.t), nums: nums(l.t) }));
  const top = implicits.flatMap((s) => s.split("\n")).length, lines = own.filter((l, n) => !(n < top && !item.lines.some((x) => x.kind === "implicit") && imp.has(l.key)));      // เกมบางภาษาไม่เขียนกำกับ implicit: อยู่บนสุดเสมอ
  const cap = { rarity: item.rarity, mods: [], cap: pool.cap }, max = { p: limit(cap, "p"), s: limit(cap, "s") }, ilvl = item.ilvl || 100;
  let best = null, steps = 0;
  const go = (n, used, picks, cost) => {
    if (best && cost >= best.cost || ++steps > 20000) return;
    while (used.has(n)) n++;
    if (n >= lines.length) { best = { cost, picks: [...picks] }; return; }
    const list = (by.get(lines[n].key) || []).map((r) => fits(r, lines, used, ilvl)).filter((c) => c && c.i.includes(n)
      && picks.filter((x) => x.fam.g === c.fam.g).length < max[c.fam.g] && !picks.some((x) => x.fam.x.some((g) => c.fam.x.includes(g)))).sort((a, b) => a.cost - b.cost);
    const inside = list.filter((c) => !c.off);
    for (const c of inside.length ? inside.slice(0, 8) : list.slice(0, 2)) go(n + 1, new Set([...used, ...c.i]), [...picks, c], cost + c.cost + (c.fam.g === "p" && picks.some((x) => x.fam.g === "s") ? 0.05 : 0));      // เกมเรียง Prefix ก่อน
    go(n + 1, new Set([...used, n]), picks, cost + 3);
  };
  go(0, new Set(), [], 0);
  const picks = best?.picks || [];
  // ช่วงของ Tier ติดกันอาจทับกัน ค่าเดียวเป็นได้หลาย Tier
  for (const p of picks) if (!p.off) { const n = [...new Set((by.get(lines[p.i[0]].key) || []).filter((r) => r.fam === p.fam && r.tier !== p.tier).filter((r) => { const c = fits(r, lines, new Set(), ilvl); return c && !c.off; }).map((r) => r.tier))]; if (n.length) p.alt = n.map((x) => `T${x}`).join(", "); }
  const hit = new Set(picks.flatMap((p) => p.i));
  return { mods: picks.map((p) => ({ ...p, text: p.i.map((j) => lines[j].t).join("\n"), kind: lines[p.i[0]].kind || (p.fam.d ? "desecrated" : "") })), left: lines.filter((_, j) => !hit.has(j)).map((l) => l.t),
    open: { p: Math.max(0, max.p - picks.filter((p) => p.fam.g === "p").length), s: Math.max(0, max.s - picks.filter((p) => p.fam.g === "s").length) } };
}

// ---------- เว็บเทรด ----------
const GEAR = (c) => !["Ring", "Amulet", "Belt", "Quiver", "Jewel"].includes(c);
// mod -> ตัวกรองของเว็บเทรด [[{ id, value }]] (หลายตัว = ตัวใดตัวหนึ่ง) ต่อบรรทัด; [] = เว็บไม่มี mod นี้
export function tradeFilters(mod, cls, trade, ease = 0.9) {
  const out = [], en = mod.m.t.split("\n"), shown = mod.text.split("\n");
  const find = (key) => { const l = trade.stats[key] || [], loc = l.filter((x) => x[1] === (GEAR(cls) ? 1 : 0)); return (loc.length ? loc : l).map((x) => x[0]); };
  const whole = find(keyOf(en.join(" "))), rows = whole.length ? [[whole, shown.join(" "), 1]] : en.map((l, i) => {
    const k = keyOf(l), a = find(k); if (a.length) return [a, shown[i] ?? shown[0], 1];
    return k.includes("% reduced ") ? [find(k.replace("% reduced ", "% increased ")), shown[i] ?? shown[0], -1] : [[], "", 1];
  });
  for (const [ids, text, sign] of rows) {
    if (!ids.length) continue;
    const v = nums(text).map(([x]) => x), mid = v.length ? sign * v.reduce((a, b) => a + b, 0) / v.length : null, kind = mod.kind && (trade.kinds[mod.kind] || []).includes(ids[0]) ? mod.kind : "explicit";
    const near = mid == null ? null : Math.floor(Math.abs(mid) * ease * 10) / 10 * Math.sign(mid);
    out.push(ids.map((id) => ({ id: `${kind}.${id}`, ...(near == null ? {} : { value: mid < 0 ? { max: near } : { min: near } }) })));
  }
  return out;
}
export function tradeSearch(league, base, groups) {
  const flat = groups.flat(), and = flat.filter((g) => g.length === 1).map((g) => g[0]), any = flat.filter((g) => g.length > 1);
  const query = { status: { option: "any" }, ...(base ? { type: base } : {}), stats: [{ type: "and", filters: and }, ...any.map((filters) => ({ type: "count", value: { min: 1 }, filters }))] };
  return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }))}`;
}

// ---------- เก็บ / ส่งไอเทมข้ามหน้าต่าง ----------
export const pack = (base, ilvl, item) => ({ base, ilvl, rarity: item.rarity, dead: item.dead || null, imp: item.imp || null, mods: item.mods.map((m) => ({ id: m.fam.id, tier: m.tier, roll: m.roll, ...(m.rolls ? { rolls: m.rolls } : {}), ...(m.locked ? { locked: 1 } : {}), ...(m.crafted ? { crafted: 1 } : {}), ...(m.des ? { des: 1 } : {}) })) });
export function unpack(d, fams, item) {
  const by = new Map(fams.map((f) => [f.id, f]));
  return { ...item, rarity: ["n", "m", "r"].includes(d.rarity) ? d.rarity : "r", ...(d.dead ? { dead: d.dead } : {}), ...(d.imp ? { imp: d.imp } : {}), mods: (d.mods || []).flatMap((x) => {
    const fam = by.get(x.id), m = fam?.tiers[x.tier - 1]; return m ? [{ fam, m, tier: x.tier, roll: +x.roll || 0, ...(Array.isArray(x.rolls) ? { rolls: x.rolls.map(Number) } : {}), locked: !!x.locked, ...(x.crafted ? { crafted: true } : {}), ...(x.des || fam.d ? { des: true } : {}) }] : []; }) };
}
