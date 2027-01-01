// ตัวช่วยคำนวณของแท็บไอเทม / สกิล ไม่แตะหน้าจอ (ทดสอบใน tests/dbtext.test.js) รูปแบบข้อมูลดูที่ dbdata.py
export const ART = "https://repoe-fork.github.io/poe2/Art/";
export const icon = (i) => i ? `${ART}${i.split("/").map(encodeURIComponent).join("/")}.webp` : "";
// [อังกฤษ, ไทย] -> ข้อความตามภาษา (ไม่มีไทยใช้อังกฤษ)
export const pick = (pair, th) => (th && pair?.[1]) || pair?.[0] || "";
const trim = (x, d) => String(+(+x).toFixed(d));
export const secs = (ms) => trim(ms / 1000, 3);                // ไม่ปัด: 125 ms = 0.125 วินาที
export const pct = (v) => trim(v / 100, 2);                 // 700 -> 7 (%)
export const aps = (ms) => trim(1000 / ms, 2);               // เวลาโจมตี (ms) -> ครั้งต่อวินาที
export const metres = (v) => trim(v / 10, 1);
export const range = (v) => Array.isArray(v) ? `${v[0]}–${v[1]}` : String(v);
// ค่าใช้สกิลแบบ "ต่อนาที" ในไฟล์เกม แสดงเป็นต่อวินาที ทศนิยม 1 ตำแหน่งเหมือนในเกม
export const costValue = (kind, v) => kind.endsWith("PerMinute") ? trim(v / 60, 1) : String(v);

// ---------- ค่าตามเลเวลของสกิล ----------
// lv = เลเวลที่มีข้อมูล -> ตำแหน่งของเลเวลที่ใกล้ที่สุดซึ่งไม่เกิน level
export function levelIndex(lv, level) {
  let i = 0;
  for (let k = 0; k < lv.length; k++) if (lv[k] <= level) i = k;
  return i;
}
// ค่าเดียวทุกเลเวล หรือรายการค่าต่อเลเวล
export const at = (s, i) => Array.isArray(s) ? s[Math.min(i, s.length - 1)] : s;
// คู่กับ pack() ใน dbdata.py: ข้อความเดียว / {p: ชิ้นข้อความ, v: ตัวเลขต่อเลเวล} / รายการข้อความต่อเลเวล
export function unpack(e, i) {
  if (typeof e === "string") return e;
  if (Array.isArray(e)) return e[Math.min(i, e.length - 1)] ?? "";
  const v = e.v[Math.min(i, e.v.length - 1)];
  return e.p.map((s, k) => s + (v[k] ?? "")).join("");
}
export const maxLevel = (skill) => Math.max(1, ...skill.parts.map((p) => p.lv[p.lv.length - 1]));

// ---------- ค้นหา ----------
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’‘`]/g, "");
export const hayOf = (...parts) => plain(parts.flat(Infinity).filter(Boolean).join(" "));
// ข้อความอังกฤษ + คำแปล (tr) ของแต่ละบรรทัด ให้ค้นได้ทั้งสองภาษา
export const withThai = (list, tr) => (list || []).filter(Boolean).flatMap((s) => { const x = tr(s); return x && x !== s ? [s, x] : [s]; });
// ทุกคำที่พิมพ์ต้องอยู่ในข้อความ
export const matches = (hay, q) => plain(q).trim().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));

// เรียงผลค้นหา: ชื่อตรงทั้งคำ > ชื่อขึ้นต้นด้วยคำค้น > ชื่อมีคำค้น > เจอแค่ในคำอธิบาย (ลำดับเดิมในแต่ละกลุ่มไม่เปลี่ยน)
export function nameFirst(list, q, names) {
  const w = plain(q).trim().replace(/\s+/g, " ");
  if (!w) return list;
  const rank = (r) => Math.min(...names(r).filter(Boolean).map((n) => { const h = plain(n); return h === w ? 0 : h.startsWith(w) ? 1 : matches(h, q) ? 2 : 3; }), 3);
  return list.map((r, i) => [rank(r), i, r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
// "Level (14-18) Perfect Draw" จาก poe.ninja -> { name, lv: "14-18", max: 18 }; รูปแบบอื่นคืนทั้งข้อความเป็นชื่อ
export function grant(text) {
  const m = /^Level \(?(\d+)(?:-(\d+))?\)? (.+)$/.exec(text);
  return m ? { name: m[3], lv: m[2] ? `${m[1]}-${m[2]}` : m[1], max: +(m[2] || m[1]) } : { name: text, lv: "", max: 0 };
}
// "Physical Damage: (248-298)-(416-499)" -> [ป้าย, ค่า]
export const labelled = (text) => { const i = text.indexOf(": "); return i < 0 ? [text, ""] : [text.slice(0, i), text.slice(i + 2)]; };

// ราคาจาก poe.ninja แยกตามชื่อ: Unique แยกจากของทั่วไป เพราะชื่อซ้ำกันได้
export function priceIndex(items) {
  const base = new Map(), uniq = new Map();
  for (const i of items) {
    const m = i.cat?.startsWith("Unique") ? uniq : base;
    if (!m.has(i.n)) m.set(i.n, []);
    m.get(i.n).push(i);
  }
  return { base, uniq };
}

// Unique บน poe.ninja ที่ไฟล์เกมยังไม่มี -> แถวใหม่ { n, c, img }
// หมวด: ชั้นของฐาน (เช่น "One Hand Mace") ถ้าหมวด Unique ของไฟล์เกมมีชื่อที่เป็นส่วนหนึ่งของมัน (เช่น "Mace") ใช้ชื่อนั้น จะได้อยู่หมวดเดียวกับชิ้นอื่น; ไม่รู้จักฐานเลย -> ""
export function missingUniques(D, uniq) {
  const known = new Set(D.uniques.map((u) => u.n)), ucls = [...new Set(D.uniques.map((u) => u.c))], base = new Map(D.items.map((r) => [r.n, r.c]));
  const out = [];
  for (const [n, list] of uniq) {
    if (known.has(n)) continue;
    const c = list.map((i) => base.get(i.b)).find(Boolean) || "";
    out.push({ n, c: ucls.includes(c) ? c : ucls.find((u) => c.split(" ").includes(u)) || c, img: list.find((i) => i.img)?.img || "" });
  }
  return out;
}
