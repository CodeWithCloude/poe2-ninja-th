// จับคู่ผลแคปจอกับรายการราคา (ล้วน ๆ ไม่แตะหน้าจอ ทดสอบใน tests/match.test.js)
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\u0e00-\u0e7f]+/g, " ").trim();
const tight = (s) => norm(s).replaceAll(" ", "");

export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, c[j]); }
    if (low > max) return max + 1;
    p = c;
  }
  return p[b.length];
}

// ข้อความหนึ่งบรรทัด -> ชื่อที่ตรงที่สุด; names = Map(ชื่อย่อ -> ชื่อจริง)
function nameOf(text, names) {
  const full = ` ${norm(text)} `, qty = full.match(/^ (\d{1,4}) ?x? (?=\D)| x ?(\d{1,4}) $/);
  const body = tight(full.replace(/^ \d+ ?x? (?=\D)| x ?\d+ $/, " "));
  if (body.length < 4) return null;
  const n = Math.max(1, +(qty?.[1] || qty?.[2] || 1));
  if (names.has(body)) return { n: names.get(body), qty: n };
  let best = null;
  for (const [k, name] of names) if (k.length >= 7 && k.length > (best?.k.length || 0) && full.includes(` ${norm(name)} `)) best = { k, name };
  if (best) return { n: best.name, qty: n };
  const max = body.length < 7 ? 0 : Math.floor(body.length * 0.16);
  let d = max + 1, hit = null;
  for (const [k, name] of names) { const x = distance(body, k, d - 1); if (x < d) { d = x; hit = name; } }
  return hit && { n: hit, qty: n };
}

// ข้อความจาก Ctrl+C ในเกม (ทุกภาษา: ดูจากโครง ไม่ดูคำ) -> {row} หรือ {name} ถ้าไม่มีราคากลาง; tr = แปลชื่ออังกฤษเป็นไทย
export function fromCopied(items, text, tr = (s) => s) {
  const parts = text.replace(/<[^<>]*>\{([^{}]*)\}/g, "$1").split(/^-{4,}\s*$/m).map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean));
  const head = parts[0] || [], body = parts.slice(1).flat();
  if (parts.length < 2 || !head.length) return null;
  const eq = (n, l) => { const x = tight(l); return !!x && (tight(n) === x || tight(tr(n)) === x); };
  let all = [];
  for (const l of head) if ((all = items.filter((i) => eq(i.n, l))).length) break;
  if (!all.length) {      // หินหยาบ: ชื่อบน poe.ninja มีเลเวลต่อท้าย
    const lv = body.map((l) => l.match(/:\s*(\d+)\s*(?:\(.*\))?$/)?.[1]).filter(Boolean);
    all = items.filter((i) => { const m = i.n.match(/^(.*) \(Level (\d+)\)$/); return m && lv.includes(m[2]) && head.some((l) => eq(m[1], l)); });
  }
  if (!all.length) return { name: head.filter((l) => !l.includes(":")).join(" · ") || head.at(-1) };
  const base = all.filter((i) => i.b && head.some((l) => eq(i.b, l))), pool = base.length ? base : all;
  const cor = pool.filter((i) => i.cor === body.some((l) => l === "Corrupted" || (l.length < 25 && l.includes("มลทิน") && !/\d/.test(l))));
  const stack = pool[0].cnt == null && (parts[1] || []).join(" ").match(/(\d[\d,]*)\s*\/\s*\d/);
  return { row: { items: all, hit: cheapest(cor.length ? cor : pool), qty: stack ? +stack[1].replaceAll(",", "") || 1 : 1, by: "text", sure: true } };
}

const cheapest = (l) => l.toSorted((a, b) => a.cor - b.cor || a.v - b.v)[0];
// -> [{ items: [ตัวเลือก], hit: ตัวที่เลือกให้, qty, by: "name"|"pic", box, sure }]
export function matchScan(items, { lines = [], hits = [], at = null }) {
  const names = new Map(), out = [];
  for (const i of items) names.set(tight(i.n), i.n);
  lines.forEach((l, k) => {
    if (at && l.d > 260) return;
    const m = nameOf(l.t, names); if (!m) return;
    const all = items.filter((i) => i.n === m.n), next = lines.filter((x) => x !== l && Math.abs(x.y - l.y) < l.h * 3.2 && Math.abs(x.x + x.w / 2 - l.x - l.w / 2) < 160).map((x) => tight(x.t));
    const base = all.filter((i) => i.b && next.some((t) => t.includes(tight(i.b))));      // ชื่อฐานอยู่บรรทัดถัดไป
    const same = out.find((o) => o.hit.n === m.n);
    if (same) { same.qty += m.qty; return; }
    out.push({ items: all, hit: cheapest(base.length ? base : all), qty: m.qty, by: "name", box: l, sure: true, d: l.d ?? 0, k });
  });
  for (const h of hits) {
    const all = items.filter((i) => i.img && (i.img === h.img || i.img === h.alt)), main = all.filter((i) => i.img === h.img);
    if (!main.length) continue;
    const known = out.find((o) => o.by === "name" && all.some((i) => i.n === o.hit.n));
    if (known) { known.pic = true; continue; }
    const same = out.find((o) => o.by === "pic" && o.img === h.img);
    if (same) { same.qty++; same.boxes.push(h); continue; }
    out.push({ items: all, hit: cheapest(main), qty: 1, by: "pic", img: h.img, box: h, boxes: [h], sure: new Set(all.map((i) => i.n)).size === 1, d: 0 });
  }
  // คลิกที่ไอเทม: รูปที่คลิกโดนมาก่อน แล้วชื่อที่ใกล้สุด
  return at ? out.sort((a, b) => (b.by === "pic") - (a.by === "pic") || a.d - b.d) : out.sort((a, b) => b.hit.v * b.qty - a.hit.v * a.qty);
}
export const scanTotal = (rows) => rows.reduce((s, r) => s + (r.off ? 0 : r.hit.v * r.qty), 0);
