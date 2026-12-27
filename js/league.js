// ลีกใหม่: เช็กเองระหว่างแอปเปิดอยู่ แล้วถามก่อนย้าย (ไม่ย้ายเองถ้าลีกที่ดูอยู่ยังมี)
import { $, S, api, esc, store, toast } from "./core.js";
import { t } from "./i18n.js";

const EVERY = 30 * 60e3;
let last = 0, offer = null, move = () => {};
// known = ชื่อลีกที่เคยเห็น (null = เปิดครั้งแรก) -> { gone: ลีกที่ต้องย้ายไปเพราะลีกเดิมหาย, fresh: ลีกใหม่ที่น่าถาม }
export function decide(list, known, current) {
  const cur = list.find((l) => l.name === current), hc = cur ? cur.hc : /^HC\b/i.test(current || "");
  const same = list.filter((l) => l.hc === hc), fresh = known ? same.find((l) => !known.includes(l.name) && l.name !== current) : null;
  return { gone: list.length && !cur ? (fresh || same[0] || list[0]).name : "", fresh: cur && fresh ? fresh.name : "" };
}
const seen = (names) => store.set("leagues", [...new Set([...(store.get("leagues", null) || []), ...names])]);
export function look(list) {
  const d = decide(list, store.get("leagues", null), S.league);
  if (d.fresh) { if (offer !== d.fresh) window.pywebview?.api?.notify?.(t("title"), t("lgNew", d.fresh)); offer = d.fresh; seen(list.map((l) => l.name).filter((n) => n !== d.fresh)); }
  else { offer = null; seen(list.map((l) => l.name)); }
  paint();
  return d;
}
// เรียกทุกรอบที่เช็กราคา แต่ถามเซิร์ฟเวอร์ทุกครึ่งชั่วโมง; onList = วาดรายชื่อลีกใหม่
export async function check(onList) {
  if (Date.now() - last < EVERY) return;
  last = Date.now();
  let list; try { list = await api("leagues"); } catch { return; }
  if (!Array.isArray(list) || !list.length) return;
  S.leagues = list; onList();
  const { gone } = look(list);
  if (gone) { toast(t("lgGone", S.league, gone), 15000); move(gone); }
}
export function paint() {
  const el = $("#newleague"); el.hidden = !offer; if (!offer) return;
  el.innerHTML = `<span class="grow">${t("lgNew", esc(offer))} <small class="dim">${t("lgNote")}</small></span><button class="main" data-lg="go">${t("lgGo")}</button><button class="ghost" data-lg="no">${t("lgNo")}</button>`;
}
export function setup(go) {
  move = go; last = Date.now();
  $("#newleague").onclick = (e) => {
    const a = e.target.dataset.lg, name = offer; if (!a) return;
    seen([name]); offer = null; paint(); if (a === "go") move(name);
  };
}
