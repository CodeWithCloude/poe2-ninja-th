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

// ---------- ชื่อไทย: Windows OCR อ่านอังกฤษแม่น Tesseract อ่านไทยแม่น จึงใช้คู่กันทีละบรรทัด ----------
const TH = /[\u0e00-\u0e7f]/;
const thai = (s) => s.replace(/[^\u0e00-\u0e7f]/g, "").replace(/ํา/g, "ำ").replace(/[\u0e47-\u0e4e]/g, "");      // ตัดวรรณยุกต์ OCR พลาดบ่อย
const latin = (s) => tight(s.replace(/[\u0e00-\u0e7f]/g, " "));
// จำนวนตัวที่ผิดของ a เมื่อหาเป็นส่วนหนึ่งของ text
export function within(a, text) {
  let p = Array(text.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= text.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === text[j - 1] ? 0 : 1)); p = c; }
  return Math.min(...p);
}
const near = (a, text) => within(a, text) <= Math.floor(a.length * 0.2);
function rowsOf(lines, thLines) {
  const left = new Set(thLines), rows = lines.map((l) => {
    const m = [...left].filter((b) => Math.abs(b.y + b.h / 2 - l.y - l.h / 2) < Math.max(l.h, b.h) * 0.7 && b.x < l.x + l.w && l.x < b.x + b.w);
    m.forEach((b) => left.delete(b));
    return { ...l, th: m.map((b) => b.t) };
  });
  return [...rows, ...[...left].map((b) => ({ ...b, th: [b.t], t: b.t }))];
}
function thaiName(row, local) {
  let best = null, top = 0;
  for (const seg of row.th) for (const c of local) {        // อ่านได้หลายรอบ ดูทีละรอบ
    const t = thai(seg), e = `${latin(row.t)} ${latin(seg)}`; if (t.length < 3) break;
    if (c.len <= top || !near(c.th, t)) continue;
    const fit = c.len - 3 * within(c.th, t) - (c.en ? within(c.en, e) : 0);      // ชื่อยาวกว่าดี แต่ต้องไม่แลกกับตัวที่ผิด
    if (fit <= top) continue;
    // ชื่อไทยล้วนต้องเป็นเนื้อหาหลักของบรรทัด ไม่ใช่คำที่บังเอิญอยู่ในประโยค
    if (c.en ? near(c.en, e) : c.th.length >= 4 && c.th.length >= t.length * 0.6) { best = c; top = fit; }
  }
  return best;
}
// ป้ายชื่อข้างไอคอน: รูปเป็นหลัก เปลี่ยนตามชื่อเฉพาะเมื่อชื่ออื่นตรงกว่าชัดเจน; weak = รูปไม่ชัด ต้องมีชื่อยืนยัน
function labelled(text, guess, weak, local) {
  const t = thai(text) + latin(text); if (t.length < 5) return weak ? null : guess;
  const gap = (n) => { const c = local.find((x) => x.n === n), k = c ? c.th + c.en : tight(n); return distance(k, t, 99) / Math.max(k.length, t.length); };
  let best = null, d = 1;
  for (const c of local) { const x = distance(c.th + c.en, t, 99) / Math.max(c.len, t.length); if (x < d) { d = x; best = c.n; } }
  const own = gap(guess);
  if (own <= 0.35 && own <= d + 0.15) return guess;
  return d <= 0.3 && d + 0.1 < own ? best : weak ? null : guess;
}
// บรรทัดนี้อยู่บนไอคอน หรือเป็นป้ายชื่อของไอคอนที่รู้แล้ว ไม่ต้องอ่านซ้ำ
export const covered = (l, hits) => hits.some((h) => !h.weak && l.x + l.w / 2 > h.x && l.x + l.w / 2 < h.x + h.w * (h.shop ? 5.6 : 1) && l.y + l.h / 2 > h.y - h.h * 0.2 && l.y + l.h / 2 < h.y + h.h * 1.2);
// จุดไม่ชัดที่ติดกับไอคอนอื่นในแถวเดียวกัน = ลายพื้นหลังที่ไปอ่านป้ายชื่อของไอคอนนั้น (คอลัมน์จริงห่างกว่านี้เพราะมีชื่อคั่น)
const beside = (h, o) => o !== h && o.shop && Math.abs(o.y - h.y) < h.h * 0.6 && Math.abs(o.x - h.x) < h.w * 3;
const amount = (r) => +(`${r.th.join(" ")} ${r.t}`.match(/(?:^|\s)(\d{1,4}) ?x(?=\s|[A-Z\u0e00-\u0e7f])/)?.[1] || 0);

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
export function matchScan(items, { lines: read = [], thai: readTh = [], hits = [], at = null }, tr = (s) => s) {
  const names = new Map(), out = [];
  for (const i of items) names.set(tight(i.n), i.n);
  const local = [...new Set(items.map((i) => i.n))].map((n) => [n, tr(n)]).filter(([, l]) => TH.test(l))
    .map(([n, l]) => ({ n, th: thai(l), en: latin(l), len: thai(l).length + latin(l).length }));
  const lines = rowsOf(read, readTh).filter((l) => !covered(l, hits));
  lines.forEach((l, k) => {
    if (at && l.d > 260) return;
    const e = nameOf(l.t, names), c = thaiName(l, local);
    const m = c && (!e || c.len > tight(e.n).length) ? { n: c.n, qty: amount(l) || 1 } : e && { n: e.n, qty: amount(l) || e.qty }; if (!m) return;
    // เห็นแค่ส่วนอังกฤษ แต่บรรทัดยังมีคำอื่นต่อท้าย อาจเป็นตัว "ชั้นสูง" / "ไร้ที่ติ" ที่ราคาต่างกันมาก ให้ผู้ใช้เลือก
    const kin = m.n === c?.n ? [] : local.filter((x) => x.en === tight(m.n)), tail = kin.length && (readTh.length && !l.th.length || l.th.some((x) => TH.test(x) || latin(x).length > tight(m.n).length + 4) || latin(l.t).length > tight(m.n).length + 3);
    const all = items.filter((i) => i.n === m.n || (tail && kin.some((x) => x.n === i.n))), next = lines.filter((x) => x !== l && Math.abs(x.y - l.y) < l.h * 3.2 && Math.abs(x.x + x.w / 2 - l.x - l.w / 2) < 160).map((x) => tight(x.t));
    const base = all.filter((i) => i.b && next.some((t) => t.includes(tight(i.b))));      // ชื่อฐานอยู่บรรทัดถัดไป
    const mine = all.filter((i) => i.n === m.n), same = out.find((o) => o.hit.n === m.n);
    if (same) { same.qty += m.qty; return; }
    out.push({ items: all, hit: cheapest(base.length ? base : mine), qty: m.qty, by: "name", box: l, sure: !tail, d: l.d ?? 0, k });
  });
  const labels = [];
  for (const h of hits) {
    if (h.weak && hits.some((o) => !o.weak && beside(h, o))) continue;
    // มีชื่อข้างไอคอน (หน้าแลกเงินตรา): เชื่อชื่อก่อนรูป เพราะอักขระหลายแบบรูปแทบเหมือนกัน
    const guess = items.find((i) => i.img === h.img)?.n;
    const label = h.th && guess ? labelled(h.th, guess, h.weak, local) : null;
    if (!guess || (h.weak && !label)) continue;
    if (h.weak && labels.some(([o, n]) => n === label && beside(h, o))) continue;
    if (label) labels.push([h, label]);
    const all = items.filter((i) => label && label !== guess ? i.n === label : i.img && (i.img === h.img || i.img === h.alt)), main = label && label !== guess ? all : all.filter((i) => i.img === h.img);
    if (!main.length) continue;
    // Orb ชั้นสูง/ไร้ที่ติใช้รูปเดียวกัน เกมบอกชั้นด้วยเลขโรมัน
    const tiers = main.filter((i) => i.cnt == null && /^(Greater|Perfect) /.test(i.n)), want = { 2: "Greater ", 3: "Perfect " }[h.tier] || "";
    const pick = tiers.length ? main.filter((i) => want ? i.n.startsWith(want) : !/^(Greater|Perfect) /.test(i.n)) : [];
    const best = pick.length === 1 ? pick : main, qty = main[0].cnt == null && h.n || 1;
    const known = out.find((o) => o.by === "name" && (pick.length === 1 ? pick : all).some((i) => i.n === o.hit.n));
    if (known) { known.count = (known.count || 0) + qty; known.qty = Math.max(known.qty, known.count); continue; }
    const same = out.find((o) => o.by === "pic" && o.img === main[0].img && o.hit === cheapest(best));
    if (same) { same.qty += qty; same.boxes.push(h); continue; }
    out.push({ items: all, hit: cheapest(best), qty, by: "pic", img: main[0].img, box: h, boxes: [h], sure: pick.length === 1 || new Set(all.map((i) => i.n)).size === 1, d: 0 });
  }
  // คลิกที่ไอเทม: รูปที่คลิกโดนมาก่อน แล้วชื่อที่ใกล้สุด
  return at ? out.sort((a, b) => (b.by === "pic") - (a.by === "pic") || a.d - b.d) : out.sort((a, b) => b.hit.v * b.qty - a.hit.v * a.qty);
}
// live = ราคาที่อ่านจากหน้าค้าเงินตราในเกม (pricing.js liveRate) ใช้แทนราคากลางของชิ้นนั้น
export const rowValue = (r, live) => (live?.k === r.hit.k ? live.v : r.hit.v) * r.qty;
export const scanTotal = (rows, live) => rows.reduce((s, r) => s + (r.off ? 0 : rowValue(r, live)), 0);
