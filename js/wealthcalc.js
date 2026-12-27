// คำนวณมูลค่าคลัง (ล้วน ๆ ไม่แตะหน้าจอ)
// จุดบันทึก = { at: เวลา ms, p: ที่เก็บ, v: มูลค่าตอนนั้น (div), rows: [[คีย์, จำนวน, ราคาต่อชิ้นตอนนั้น]] }
export const DAY = 864e5, KEEP = 60 * DAY, MAX = 1500, JOIN = 10 * 60e3;
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);

// แถวผลแคป -> rows (รวมชิ้นซ้ำ ไม่เอาแถวที่ตัดออก); ใช้ราคากลางเสมอ จะได้เทียบกับวันอื่นได้
export function toRows(found) {
  const by = new Map();
  for (const r of found) if (!r.off) { const o = by.get(r.hit.k) || by.set(r.hit.k, [r.hit.k, 0, r.hit.v]).get(r.hit.k); o[1] += r.qty; }
  return [...by.values()];
}
export const mergeRows = (a, b) => { const by = new Map(a.map((r) => [r[0], [...r]])); for (const [k, q, v] of b) { const o = by.get(k); if (o) { o[1] += q; o[2] = v; } else by.set(k, [k, q, v]); } return [...by.values()]; };
const worth = (rows) => sum(rows, ([, q, v]) => q * v);

export const lastOf = (points, place) => points.findLast((x) => x.p === place);
export const places = (points) => [...new Set(points.map((x) => x.p))].map((p) => lastOf(points, p)).sort((a, b) => b.at - a.at);
// add = รวมกับครั้งล่าสุดของที่เดียวกัน (แคปหลายรอบเพราะจอเดียวไม่พอ)
export function record(points, place, rows, now, add = false) {
  const last = lastOf(points, place), join = add && last?.rows && now - last.at < JOIN, r = join ? mergeRows(last.rows, rows) : rows;
  return trim([...(join ? points.filter((x) => x !== last) : points), { at: now, p: place, v: worth(r), rows: r }].sort((a, b) => a.at - b.at), now);
}
// จุดเก่าเก็บแค่ยอดรวม แต่ครั้งล่าสุดของแต่ละที่ต้องอยู่ครบเสมอ
export function trim(points, now) {
  const last = new Set(places(points)), l = points.map((x) => last.has(x) || now - x.at < KEEP || !x.rows ? x : { at: x.at, p: x.p, v: x.v });
  return l.length <= MAX ? l : l.filter((x, i) => last.has(x) || i >= l.length - MAX);
}

// ราคาตอนนี้; ของที่ไม่มีราคาแล้วใช้ราคาตอนบันทึก
const today = (rows, priceOf) => sum(rows, ([k, q, v]) => q * (priceOf(k) ?? v));
export const nowValue = (x, priceOf) => x.rows ? today(x.rows, priceOf) : x.v;
export const totalNow = (points, priceOf) => sum(places(points), (x) => nowValue(x, priceOf));
// ยอดรวมทุกที่ ณ แต่ละครั้งที่บันทึก -> [[เวลา, div]]; ที่เก็บที่เพิ่มทีหลังนับยอดแรกย้อนไปด้วย เส้นจึงขยับเฉพาะตอนได้หรือเสียจริง
export function series(points) {
  const at = new Map(); for (const x of points) if (!at.has(x.p)) at.set(x.p, x.v);
  return points.map((x) => { at.set(x.p, x.v); return [x.at, sum([...at.values()], (v) => v)]; });
}
// เปลี่ยนไปเท่าไรตั้งแต่เวลา from: items = จากจำนวนของ, price = จากราคาตลาด
// ฐานของแต่ละที่ = ครั้งสุดท้ายก่อน from ถ้าไม่มีใช้ครั้งแรกของที่นั้น -> ที่เก็บที่เพิ่งเพิ่มไม่ถูกนับเป็นกำไร
export function gain(points, from, priceOf) {
  const out = { items: 0, price: 0, base: 0, since: Infinity, moved: [] }, by = new Map();
  for (const now of places(points)) {
    const old = points.findLast((x) => x.p === now.p && x.at <= from) || points.find((x) => x.p === now.p);
    if (!old.rows || !now.rows) continue;
    const then = new Map(old.rows.map((r) => [r[0], r])), cur = new Map(now.rows.map((r) => [r[0], r]));
    out.base += old.v; out.since = Math.min(out.since, old.at);
    for (const k of new Set([...then.keys(), ...cur.keys()])) {
      const a = then.get(k), b = cur.get(k), p = priceOf(k) ?? (b || a)[2], n = (b?.[1] || 0) - (a?.[1] || 0);
      out.items += n * p; if (a) out.price += a[1] * (p - a[2]);
      if (n) { const m = by.get(k) || by.set(k, { k, n: 0, v: 0 }).get(k); m.n += n; m.v += n * p; }
    }
  }
  out.moved = [...by.values()].filter((m) => m.n).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));      // ย้ายของข้ามที่เก็บหักล้างกันเอง
  out.total = out.items + out.price;
  return out;
}
export const midnight = (now) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime() - 1; };
