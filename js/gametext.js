// แปลข้อความของเกม (ชื่อของ สกิล โหนด mod) เป็นไทยทางการ ตอนแสดงผลเท่านั้น; ข้อมูลข้างในเป็นอังกฤษเสมอ
let D = null, on = true;
const cache = new Map();
// กติกาตัวเลขต้องตรงกับ TOKEN ใน gametext.py
const TOKEN = /(?:(?<![\w)])[+-])?(?:\(-?[\d.]+--?[\d.]+\)|\d+(?:\.\d+)?)/g;
export const setDict = (d) => { D = d; cache.clear(); };
export const setThai = (x) => { on = x; };
export const hasDict = () => !!D;

function line(s) {
  const v = s.match(TOKEN) || [], key = s.replace(TOKEN, "#").toLowerCase().replace(/\s+/g, " ").trim();
  // เลขตายตัวในประโยคต้องตรงกัน
  for (const [th, slots] of D.lines[key] || []) {
    if (slots.length !== v.length || slots.some((x, i) => typeof x === "string" && x !== v[i])) continue;
    return th.replace(/\{(\d+)\}/g, (m, n) => { const i = slots.indexOf(+n); return i < 0 ? "" : v[i]; }).trim();
  }
  if (s.startsWith("Bonded: ")) { const r = line(s.slice(8)); return r && `Bonded: ${r}`; }
  return null;
}
export function th(s) {
  if (!D || !s) return s;
  if (!cache.has(s)) cache.set(s, D.names[s] || line(s) || s.split("\n").map((l) => D.names[l] || line(l) || l).join("\n"));
  return cache.get(s);
}
export const gt = (s) => on ? th(s) : s;
// ข้อความสำหรับค้นหา: อังกฤษ + ไทย
export const hay = (...l) => l.filter(Boolean).map((s) => on && D ? `${s} ${th(s)}` : s).join(" ").toLowerCase();
// ชื่อที่ผู้ใช้พิมพ์ (ไทยหรืออังกฤษ) ตรงกับชื่อนี้ไหม
export const isName = (en, typed) => [en, gt(en)].some((x) => x.toLowerCase() === typed.trim().toLowerCase());
