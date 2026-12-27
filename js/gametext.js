// แปลข้อความของเกม (ชื่อของ สกิล โหนด mod) เป็นไทยทางการ ตอนแสดงผลเท่านั้น; ข้อมูลข้างในเป็นอังกฤษเสมอ
let D = null, on = true;
const cache = new Map(), said = new Map();      // said = ข้อความที่แสดงไปแล้ว -> ต้นฉบับอังกฤษ ใช้หาคำเฉพาะ
// กติกาตัวเลขต้องตรงกับ TOKEN ใน gametext.py
const TOKEN = /(?:(?<![\w)])[+-])?(?:\(-?[\d.]+--?[\d.]+\)|\d+(?:\.\d+)?)/g;
export const setDict = (d) => { D = d; cache.clear(); said.clear(); };
export const setThai = (x) => { on = x; said.clear(); };
export const hasDict = () => !!D;

const keyOf = (s) => s.replace(TOKEN, "#").toLowerCase().replace(/\s+/g, " ").trim();
function row(s) {
  const v = s.match(TOKEN) || [], key = keyOf(s);
  // เลขตายตัวในประโยคต้องตรงกัน
  const r = (D.lines[key] || []).find(([, slots]) => slots.length === v.length && !slots.some((x, i) => typeof x === "string" && x !== v[i]));
  return r && { r, v };
}
function line(s) {
  const f = row(s);
  if (f) return f.r[0].replace(/\{(\d+)\}/g, (m, n) => { const i = f.r[1].indexOf(+n); return i < 0 ? "" : f.v[i]; }).trim();
  if (s.startsWith("Bonded: ")) { const r = line(s.slice(8)); return r && `Bonded: ${r}`; }
  return null;
}
export function th(s) {
  if (!D || !s) return s;
  if (!cache.has(s)) cache.set(s, D.names[s] || line(s) || s.split("\n").map((l) => D.names[l] || line(l) || l).join("\n"));
  return cache.get(s);
}
export const gt = (s) => {
  const r = on ? th(s) : s;
  if (D?.marks && s && !said.has(r) && !D.names[s]) {
    const a = s.split("\n"), b = r.split("\n"); said.set(r, s);
    if (b.length > 1) { said.set(b.join(", "), s); if (a.length === b.length) b.forEach((x, i) => said.set(x, a[i])); }
  }
  return r;
};
// ---------- คำเฉพาะของเกม (js/words.js) ----------
export const gameWords = () => D?.words || {};
// ไฟล์เกมบอกไว้รายประโยคว่าคำไหนเป็นคำเฉพาะ -> [[คำ, รหัส]]
function marksOf(s) {
  const own = (x) => (on && row(x)?.r[2]) || D.marks[keyOf(x)] || null;
  return (own(s) || s.split("\n").flatMap((l) => own(l) || [])).map((i) => D.forms[i]);
}
// ข้อความบนจอ -> [[เริ่ม, จบ, รหัส]] หรือ null ถ้าไม่ใช่ประโยคจากเกม
export function wordsIn(text) {
  if (!D?.marks) return null;
  const s = text.trim(), out = []; let at = text.indexOf(s); if (!said.has(s)) return null;
  for (const [w, id] of marksOf(said.get(s))) {
    let i = text.indexOf(w, at); if (i < 0) i = text.indexOf(w); if (i < 0 || out.some(([a, b]) => i < b && a < i + w.length)) continue;
    out.push([i, i + w.length, id]); at = i + w.length;
  }
  return out.sort((a, b) => a[0] - b[0]);
}
// ข้อความสำหรับค้นหา: อังกฤษ + ไทย
export const hay = (...l) => l.filter(Boolean).map((s) => on && D ? `${s} ${th(s)}` : s).join(" ").toLowerCase();
// ชื่อที่ผู้ใช้พิมพ์ (ไทยหรืออังกฤษ) ตรงกับชื่อนี้ไหม
export const isName = (en, typed) => [en, gt(en)].some((x) => x.toLowerCase() === typed.trim().toLowerCase());
