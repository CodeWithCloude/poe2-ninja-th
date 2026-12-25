// อ่านตัวหนังสือไทยจากภาพแคปจอด้วย Tesseract.js (ทำในเครื่อง ไม่ส่งภาพออกไปไหน; ครั้งแรกโหลดตัวอ่านจาก jsDelivr)
const SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const SUM = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";
const ZOOM = 2;
let ready = null;

function worker() {
  ready ||= (async () => {
    if (!window.Tesseract) await new Promise((ok, no) => {
      const s = Object.assign(document.createElement("script"), { src: SRC, integrity: SUM, crossOrigin: "anonymous", onload: ok, onerror: () => no(new Error("load")) });
      document.head.append(s);
    });
    return window.Tesseract.createWorker("tha+eng", 1);
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

// ตัดภาพส่วนหนึ่ง ขยาย และทำให้เป็นตัวดำพื้นขาว
function cut(b, x, y, w, h) {
  const c = Object.assign(document.createElement("canvas"), { width: w * ZOOM, height: h * ZOOM }), g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(b, x, y, w, h, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  let mean = 0;
  for (let i = 0; i < p.length; i += 4) { p[i] = p[i + 1] = p[i + 2] = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]; mean += p[i]; }
  if (mean / (p.length / 4) < 110) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i];
  g.putImageData(d, 0, 0);
  return c;
}

// lines = บรรทัดที่ Windows OCR เจอ (ตำแหน่งแม่นแม้อ่านไทยไม่ออก), at = จุดที่คลิก -> [{ t, x, y, w, h, d }]
export async function readThai(url, lines, at) {
  const w = await worker(), b = await createImageBitmap(await (await fetch(url)).blob()), out = [];
  const far = (l) => at ? Math.max(l.x - at[0], at[0] - l.x - l.w, 0) + Math.max(l.y - at[1], at[1] - l.y - l.h, 0) : undefined;
  const add = (t, x, y, w, h) => { const l = { t: t.trim(), x, y, w, h }; if (l.t.length > 2) out.push({ ...l, d: far(l) }); };
  const mode = (m) => w.setParameters({ tessedit_pageseg_mode: m, preserve_interword_spaces: "1" });
  await mode("7");        // ทีละบรรทัด
  const list = lines.filter((l) => l.t.length > 3 && l.h < 60 && l.w > 30).sort((p, q) => (p.d || 0) - (q.d || 0)).slice(0, 16);
  for (const l of list) {
    // เผื่อด้านขวาไว้มาก: Windows มักตัดคำไทยท้ายชื่อ เช่น "ไร้ที่ติ" ทิ้ง
    const px = Math.round(l.h * 0.8), x = Math.max(0, l.x - px), y = Math.max(0, l.y - Math.round(l.h * 0.45)), W = Math.min(b.width - x, l.w + px + Math.round(l.h * 8)), H = Math.min(b.height - y, Math.round(l.h * 1.9));
    let t = (await w.recognize(cut(b, x, y, W, H))).data.text;
    const tx = l.x + l.w + 2, tw = Math.min(b.width - tx, l.h * 7);
    // อ่านไม่เจอไทยเลย: ลองเฉพาะส่วนท้ายที่ Windows ตัดทิ้ง (คำอย่าง "ไร้ที่ติ" ทำให้ราคาต่างกันมาก)
    if (/\bOrb\b/i.test(l.t) && !/[\u0e00-\u0e7f]/.test(t) && tw > l.h * 1.5) { const s = (await w.recognize(cut(b, tx, y, tw, H))).data.text; if (/[\u0e00-\u0e7f]{2}/.test(s)) t += " " + s; }
    add(t, l.x, l.y, l.w, l.h);
  }
  const x0 = at ? Math.max(0, at[0] - 420) : 0, y0 = at ? Math.max(0, at[1] - 330) : 0, W = Math.min(b.width - x0, at ? 840 : b.width), H = Math.min(b.height - y0, at ? 660 : b.height);
  if (W * H <= 300000) {      // ภาพเล็ก: อ่านทั้งภาพอีกรอบ เผื่อบรรทัดที่ Windows มองไม่เห็น
    await mode("11");
    for (const { text, bbox: r } of (await w.recognize(cut(b, x0, y0, W, H))).data.lines) add(text, x0 + r.x0 / ZOOM, y0 + r.y0 / ZOOM, (r.x1 - r.x0) / ZOOM, (r.y1 - r.y0) / ZOOM);
  }
  return out;
}

// หน้าแลกเงินตรา: ชื่ออยู่ขวาไอคอน อาจสองบรรทัด -> เติม h.th
export async function readBeside(url, hits) {
  const w = await worker(), b = await createImageBitmap(await (await fetch(url)).blob());
  await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
  for (const h of hits) {
    const x = h.x + h.w + 1, y = Math.max(0, h.y - Math.round(h.h * 0.12)), W = Math.min(b.width - x, Math.round(h.w * 4.5)), H = Math.min(b.height - y, Math.round(h.h * 1.26));
    if (W > h.w * 2) h.th = (await w.recognize(cut(b, x, y, W, H))).data.text.replace(/\s+/g, " ").trim();
  }
}
