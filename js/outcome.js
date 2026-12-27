// ของคราฟชิ้นนี้ทำให้ออก mod อะไรได้บ้าง และโอกาสเท่าไร (กฎเดียวกับ craft.js ที่ใช้สุ่มจริง ไม่แตะหน้าจอ)
import { BONES, OMENS, canUse, catalystTags, count, crackable, essOptions, limit, merge, mustSide, omenFor, options, removable } from "./craft.js";
import { adds, targets } from "./craftauto.js";
import { enchants, fluxable, fluxed, forged, markable, vaalOdds } from "./craftplus.js";

const RARITY = { transmute: "m", augment: "m" };
// Tier ที่ออกได้เมื่อมีเลเวลขั้นต่ำ (กฎเดียวกับ rollTier)
const tiersOf = (f, min) => { const ok = f.open.filter((o) => o.m.l >= min); return ok.length ? ok : [f.open[0]]; };
const row = (f, p, min = 0) => ({ f, g: f.g, p, tiers: tiersOf(f, min) });
const even = (list, min, weight = () => 1) => { const sum = list.reduce((a, f) => a + weight(f), 0); return list.map((f) => row(f, weight(f) / sum, min)); };
const without = (item, m) => ({ ...item, mods: item.mods.filter((x) => x !== m) });
// เฉลี่ยผลของทุกกรณีที่ลบ mod ออกได้
function mixed(cases) {
  const sum = new Map();
  for (const rows of cases) for (const r of rows) { const o = sum.get(r.f.id) || sum.set(r.f.id, { ...r, p: 0 }).get(r.f.id); o.p += r.p / cases.length; }
  return [...sum.values()];
}
const lose = (list) => list.map((m) => ({ m, p: 1 / list.length }));

// ตัวเลือก 1 ฝั่งตอนเปิด mod จากกระดูก: โอกาสที่จะเห็นใน 3 ตัวเลือก (กฎเดียวกับ offers)
function boneSide(item, pool, g, { lich, rot, odd, min }) {
  const taken = new Set(item.mods.flatMap((m) => m.fam.x)), fit = (l) => l.filter((f) => f.g === g && !f.x.some((x) => taken.has(x)));
  const only = rot ? [] : fit([...(pool.des || []), ...(odd ? pool.odd || [] : [])]).filter((f) => !lich || f.h === lich), rest = fit(pool);
  const n = rest.length + only.length, more = Math.min(1, only.length ? 2 / Math.max(1, n - 1) : 3 / Math.max(1, n)), low = lich ? 0 : min;
  return [...only.map((f) => ({ ...row(f, 1 / only.length + (1 - 1 / only.length) * more, low), only: true })), ...rest.map((f) => row(f, more, low))];
}

// o = Orb / Omen / กระดูก / Essence; names = Omen ที่ติ๊กไว้
// -> { own: คิดจากไอเทมที่กำลังทำ (ไม่ใช่ของเปล่า), add: [{ f, g, p, tiers, only }], lose: [{ m, p }], op, side,
//      ups: [{ from, to, p }] เปลี่ยนค่า, odds: [[ผล, โอกาส]], ench: [{ e, p }] Enchant }
export function outcomes(o, item, pool, names = []) {
  const omen = OMENS.includes(o), op = o.op === "reveal" ? "bone" : o.op, omens = omen ? (o.op === "reveal" ? [] : [o]) : o.alloy ? [] : omenFor(op, names);
  const c = merge(omens), tool = op !== "bone" ? o.mods || o : omen ? BONES.find((b) => b.kind === pool.kind && !b.max && !b.min && !b.odd) : o, min = o.min || 0;
  const own = item.mods.length > 0 && canUse(op, item, pool, omens, tool) && !(omen && op === "essenceP");
  const it = own ? { ...item, rarity: op === "auto" ? item.rarity : RARITY[op] || "r" } : { rarity: RARITY[op] || (op === "auto" ? o.from[0] : "r"), mods: [], q: item.q, cap: pool.cap, ...(item.dead === "corrupt" ? { ench: item.ench } : {}) }, out = { own, op, side: c.side, add: [], lose: [], ups: [], odds: [], ench: [] };
  const like = c.same ? new Set(it.mods.flatMap((m) => m.fam.k || [])) : null;
  switch (op) {
    case "transmute": case "augment": case "regal": case "exalt":
      out.add = even(options(pool, it, c.side, like), min, c.cat && it.q ? (f) => f.k.some((k) => it.q.k.includes(k)) ? 5 : 1 : undefined); break;
    case "alchemy": out.add = even(options(pool, { rarity: "r", mods: [], cap: pool.cap }, c.side), 0); break;
    case "chaos": {
      let l = removable(it, c.side); if (c.lowest) { const low = Math.min(...l.map((m) => m.m.l)); l = l.filter((m) => m.m.l === low); }
      out.lose = lose(l); out.add = l.length ? mixed(l.map((m) => even(options(pool, without(it, m), null), min))) : even(options(pool, it, null), min); break;
    }
    case "annul": out.lose = lose(removable(it, c.side, c.light)); break;
    case "fracture": out.lose = lose(crackable(it)); break;
    case "essence": case "essenceP": {
      const l = omen ? [] : own ? essOptions(op, it, o.mods, c.side) : o.mods;
      out.add = l.map((m) => ({ f: m.fam, g: m.fam.g, p: 1 / l.length, tiers: [{ m: m.m, tier: m.tier }] }));
      if (op === "essenceP" && l.length) { const sum = new Map(); for (const m of l) { const r = removable(it, mustSide(it, m) || c.side); for (const x of r) sum.set(x, (sum.get(x) || 0) + 1 / r.length / l.length); } out.lose = [...sum].map(([m, p]) => ({ m, p })); }
      break;
    }
    case "bone": {
      const how = { lich: c.lich, rot: c.rot, odd: o.odd, min };
      if (c.rot) { out.add = ["p", "s"].flatMap((g) => boneSide({ mods: it.mods.filter((m) => m.locked) }, pool, g, how)); break; }
      for (const g of c.side ? [c.side] : ["p", "s"]) {
        const full = (x) => count(it, x) >= limit(it, x);
        if (full(g) && !c.side && !full(g === "p" ? "s" : "p")) continue;                 // ฝั่งนี้เต็มแต่อีกฝั่งว่าง: ลงอีกฝั่งเสมอ
        const cut = full(g) ? removable(it, g) : [];
        out.add.push(...(cut.length ? mixed(cut.map((m) => boneSide(without(it, m), pool, g, how))) : boneSide(it, pool, g, how)));
        out.lose.push(...cut.map((m) => ({ m, p: 1 / (c.side ? cut.length : removable(it).length) })));
      }
      break;
    }
    case "mark": {
      const l = markable(it, o);
      if (o.up) { out.ups = l.map((m) => ({ from: { m }, to: { m: { ...m, m: m.fam.tiers[m.tier - 2], tier: m.tier - 1 } } })); break; }
      for (const g of o.blood ? ["s"] : ["p", "s"]) { const x = l.filter((m) => m.fam.g === g); out.add.push(...(own ? mixed(x.map((m) => even(forged(pool, without(it, m).mods, g, o.blood), min))) : even(forged(pool, [], g, o.blood), min))); }
      break;
    }
    case "flux": { const l = fluxable(it, pool, o.to); out.ups = l.map((m) => ({ from: { m }, to: { t: fluxed(m, pool, o.to).m.t }, p: 1 / l.length })); break; }
    case "vaal": case "arch": {
      out.odds = op === "arch" ? [["ench", 0.5], ["gone", 0.5]] : vaalOdds(own ? it : { ...it, mods: [{ fam: { g: "p", x: [] } }] }, pool, c.change);
      const l = enchants(it, pool), p = out.odds.find(([k]) => k === "ench")?.[1] || 0; out.ench = p ? l.map((e) => ({ e, p: p / l.length })) : []; break;
    }
    case "auto": {
      const base = own || o.from.includes("n") ? it : { ...it, rarity: o.from.at(-1) };
      const l = o.del ? targets(base, o.del) : []; out.lose = l.map((m) => ({ m, p: Math.min(1, o.del.n / l.length) }));
      if (o.add) out.add = l.length && !o.reset ? mixed(l.map((m) => even(adds(without(base, m), pool, o), min))) : even(adds(base, pool, o), min);
      break;
    }
    case "sacrifice": { const l = (item.ench || []).filter((e) => e.u && !e.up); out.ups = (l.length ? l : pool.corrupt.filter((e) => e.u)).map((e) => ({ from: { t: e.t }, to: { t: e.u }, ...(l.length ? { p: 1 / l.length } : {}) })); if (own) out.lose = lose(removable(it)); break; }
  }
  out.add.sort((a, b) => !!b.only - !!a.only || b.p - a.p);
  return out;
}
// Catalyst: mod ชนิดที่ถูกเสริม
export const boosted = (desc, pool) => { const k = catalystTags(desc, !!pool.cap) || []; return pool.filter((f) => f.k.some((x) => k.includes(x))); };
