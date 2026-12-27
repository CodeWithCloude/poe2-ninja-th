// แท็บแคปจอ + หน้าต่างผลเล็กข้างเมาส์ (เปิดหน้าเดียวกันด้วย #popup)
import { $, S, api, change, esc, link, nameCell, num, orb, prefs, price, savePrefs, toast, tradeUrl } from "./core.js";
import { gt, th } from "./gametext.js";
import { t } from "./i18n.js";
import { UNIT, fillPairs, pairCell } from "./pairs.js";
import { readBeside, readThai } from "./thaiocr.js";
import { covered, fromCopied, matchScan, rowValue, scanTotal } from "./match.js";
import { liveRate } from "./pricing.js";
import * as itemview from "./itemview.js";
import * as wealth from "./wealth.js";

export const popup = location.hash === "#popup";
const KEYS = ["", ...Array.from({ length: 9 }, (_, i) => `F${i + 2}`)];
const desk = () => window.pywebview?.api;
let root = null, cur = null, job = 0, timer = 0;

export function setKey(key = prefs.scanKey ?? "F4") {
  return desk()?.scan_key(key, t("scanHint")).then((ok) => { if (!ok) toast(t("scanKeyBad", key)); return ok; });
}

export function render(el) {
  root = el; el.className = "page scan";
  el.innerHTML = popup ? `<div id="sres"></div>` : `<h2>${t("scanTitle")}</h2><p class="dim">${t("scanHow", prefs.scanKey ?? "F4")}</p>
    ${desk() ? `<div class="tools"><button class="main" id="snap">${t("scanGo")}</button><label>${t("scanKey")} <select id="skey">${KEYS.map((k) => `<option value="${k}" ${k === (prefs.scanKey ?? "F4") ? "selected" : ""}>${k || t("scanOff")}</option>`).join("")}</select></label></div>
      <p><label><input type="checkbox" id="scopy" ${prefs.copyPop !== false ? "checked" : ""}> ${t("copySet")}</label></p>` : ""}
    <label class="drop" id="drop" tabindex="0"><input type="file" accept="image/*" id="sfile" hidden>${t("scanPaste")}</label><div id="sres"></div>`;
  el.onclick = (e) => {
    if (e.target.id === "snap") desk().scan_now();
    if (e.target.dataset.act === "wsave") { wealth.saveScan(cur); return paint(); }
    if (e.target.dataset.act === "itcraft") return itemview.send(cur.view, popup);
    const o = e.target.closest("[data-off]"); if (o) { const r = cur.rows[+o.dataset.off]; r.off = !r.off; r.edited = true; cur.saved = null; paint(); }
  };
  el.oninput = (e) => { if (e.target.id === "wplace") cur.place = e.target.value; };
  el.onchange = async (e) => {
    const d = e.target.dataset;
    if (e.target.id === "wplace") { cur.add = false; return paint(); }
    if (e.target.id === "wadd") { cur.add = e.target.checked; return; }
    if (cur && (d.qty || d.pick)) cur.saved = null;      // แก้ผลหลังบันทึก: ให้บันทึกใหม่ได้
    if (cur?.view && itemview.change(cur.view, e.target)) return paint();
    if (e.target.id === "skey") { prefs.scanKey = e.target.value; savePrefs(); await setKey(); render(root); }
    else if (e.target.id === "scopy") { prefs.copyPop = e.target.checked; savePrefs(); desk().copy_watch(prefs.copyPop); }
    else if (e.target.id === "sfile" && e.target.files[0]) send(e.target.files[0]);
    else if (d.qty) { const r = cur.rows[+d.qty]; r.qty = Math.max(1, Math.round(+e.target.value) || 1); r.edited = true; paint(); }
    else if (d.pick) { const r = cur.rows[+d.pick]; r.hit = S.byKey.get(e.target.value); r.sure = r.edited = true; paint(); }
  };
  const drop = $("#drop", el);
  if (drop) {
    drop.ondragover = (e) => e.preventDefault();
    drop.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) send(e.dataTransfer.files[0]); };
  }
  paint();
}
document.addEventListener("paste", (e) => {
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
  if (!root?.isConnected || popup) return;
  if (f) send(f);
  else if (/^-{4,}/m.test(e.clipboardData?.getData("text") || "")) copied(e.clipboardData.getData("text"));
});
async function send(file) {
  const png = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
  try { open((await api("shot", { png })).id); } catch (e) { toast(e.known ? e.message : t("offline")); }
}

// ข้อความไอเทมจาก Ctrl+C ในเกม
export function copied(text) {
  job++; stay();
  cur = { text, rows: [], data: {}, busy: false }; redo();
  if (popup) hideSoon(9000);
  // ของ Rare / Magic ไม่มีราคากลาง: อ่าน mod แล้วบอก Tier กับทางค้นราคาแทน
  if (!cur.rows.length) { const mine = job, c = cur; c.busy = true; paint(); itemview.analyse(text).catch(() => null).then((v) => { if (mine !== job) return; c.busy = false; c.view = v; paint(); if (popup && v) hideSoon(15000); }); }
}
// หน้าต่างจาก Ctrl+C ไม่ได้โฟกัส จึงปิดเอง; เอาเมาส์ไปชี้ = อยู่ต่อ
const stay = () => clearTimeout(timer);
const hideSoon = (ms) => { stay(); timer = setTimeout(() => desk()?.close(), ms); };
if (popup) {
  document.documentElement.addEventListener("pointerenter", stay);
  document.documentElement.addEventListener("pointerleave", () => { if (cur?.text) hideSoon(2500); });
}

// มีภาพใหม่: ชื่อขึ้นก่อน (เร็ว) รูปตามมา
export async function open(id) {
  const mine = ++job; stay();
  cur = { id, rows: [], data: {}, busy: true }; paint();
  const step = async (path) => { try { return await api(path, { id }); } catch (e) { return { err: e.known ? e.message : t("offline") }; } };
  const url = `/api/shot/${id}`;
  const names = step("scan-names").then((d) => { if (mine === job) { Object.assign(cur.data, d, { err: undefined }); cur.nameErr = d.err; redo(); } return d; });
  let d = await step("scan-pictures");
  while (d.wait && mine === job) { cur.wait = d.wait; paint(); await new Promise((r) => setTimeout(r, 1500)); d = await step("scan-pictures"); }
  if (mine !== job) return;
  const hits = cur.data.hits = d.hits || []; cur.picErr = d.err; cur.wait = 0; redo();
  const live = readRate(id, step, mine).catch(() => {});
  // อ่านไทยช้ากว่ารูปมาก: อ่านเฉพาะที่รูปบอกไม่ได้
  const nm = await names, left = (nm.lines || []).filter((l) => !covered(l, hits));
  const unsure = hits.filter((h) => h.shop && (h.weak || h.gap < 0.2)).sort((p, q) => q.s - p.s).slice(0, 18);
  try {
    if (mine === job && unsure.length) { await readBeside(url, unsure); if (mine === job) redo(); }
    if (mine === job && (left.length || !hits.length)) { const l = await readThai(url, left, nm.at); if (mine === job) cur.data.thai = l; }
  } catch { if (mine === job) cur.thErr = t("scanThErr"); }
  await live;
  if (mine !== job) return;
  cur.busy = false; redo();
}
// หน้าค้าเงินตราเปิดอยู่: ใช้อัตราตลาดสดบนจอกับของชิ้นนั้น
async function readRate(id, step, mine) {
  const d = await step("scan-rate"); if (!d.rate || mine !== job || !S.ready) return;
  const unsure = d.hits.filter((h) => h.weak || h.gap < 0.2);
  if (unsure.length) await readBeside(`/api/shot/${id}r`, unsure);
  const [want, have] = d.hits.map((h) => matchScan(S.items, { hits: [h] }, th)[0]);
  if (mine !== job || !want?.sure || !have?.sure) return;
  cur.live = liveRate(d.rate, want.hit, have.hit, S.rates); redo();
}
// ผลทยอยมา: จำนวน/ตัวเลือก/แถวที่ผู้ใช้แก้ไปแล้วต้องอยู่
function keepEdits(rows) {
  for (const r of rows) { const o = cur.rows.find((x) => x.edited && x.items.some((i) => r.items.includes(i))); if (o) Object.assign(r, { qty: o.qty, off: o.off, edited: true }, r.items.includes(o.hit) ? { hit: o.hit, sure: o.sure } : {}); }
  cur.rows = rows;
}
function redo() {
  if (S.ready && cur.text) { const r = fromCopied(S.items, cur.text, th); cur.rows = r?.row ? [r.row] : []; cur.none = r?.name || ""; }
  else if (S.ready) keepEdits(matchScan(S.items, cur.data, th));
  paint();
}

function row(r, i) {
  const opts = [...new Map(r.items.map((x) => [x.n + x.b + x.cor, x])).values()].sort((a, b) => b.v - a.v).slice(0, 60);
  const label = (x) => `${gt(x.n)}${x.b ? ` · ${gt(x.b)}` : ""}${x.cor ? ` · ${t("corrupted")}` : ""}`;
  return `<tr class="${r.off ? "own" : ""}"><td>${nameCell(r.hit)}${r.sure ? "" : `<small class="warn">${t("scanMaybe", opts.length)}</small>`}
      ${opts.length > 1 ? `<select data-pick="${i}" aria-label="${t("scanPick")}">${opts.map((x) => `<option value="${esc(x.k)}" ${x === r.hit ? "selected" : ""}>${esc(label(x))}</option>`).join("")}</select>` : ""}${pairCell(r.hit, r.qty)}</td>
    <td class="num"><input type="number" min="1" data-qty="${i}" value="${r.qty}" aria-label="${t("amount")}"></td>
    <td class="num">${cur.live?.k === r.hit.k ? `<span class="price">${num(cur.live.n * r.qty)} ${orb(UNIT[cur.live.m])}</span><br><small class="live">${t("liveNow")}</small>` : `<span class="price">${price(rowValue(r))}</span><br>${change(r.hit.ch)}`}</td>
    <td class="small">${r.hit.cnt != null ? link(tradeUrl(r.hit), t("trade")) : ""}<button class="ghost" data-off="${i}" aria-label="${t("remove")}: ${esc(r.hit.n)}">✕</button></td></tr>`;
}
function marks() {
  const { w, h } = cur.data, l = cur.rows.flatMap((r, i) => r.off ? [] : (r.boxes || [r.box]).map((b) => [b, i]));
  return w ? `<div class="shot"><img src="/api/shot/${cur.id}" alt="">${l.map(([b, i]) => `<i style="left:${b.x / w * 100}%;top:${b.y / h * 100}%;width:${b.w / w * 100}%;height:${b.h / h * 100}%"><b>${price(cur.rows[i].hit.v)}</b></i>`).join("")}</div>` : "";
}
function paint() {
  const el = root && $("#sres", root); if (!el) return;
  if (!cur) { el.innerHTML = popup ? `<p class="dim">${t("scanBusy")}</p>` : ""; return; }
  const on = cur.rows.filter((r) => !r.off);
  el.innerHTML = `${cur.rows.length ? `${on.length > 1 ? `<div class="dim">${t("scanTotal", on.length)}</div><div class="total">${price(scanTotal(cur.rows, cur.live))}</div>` : ""}<table class="found"><tbody>${cur.rows.map(row).join("")}</tbody></table>${cur.text ? "" : wealth.saveBox(cur)}`
    : cur.view ? itemview.view(cur.view) : cur.busy ? "" : cur.text ? `<p>${S.ready ? t("copyNone", esc(cur.none)) : t("loading")}</p>` : `<p>${t("scanNone")}</p>`}
    ${cur.busy ? `<p class="dim">${cur.wait ? t("scanIcons", num(cur.wait)) : t("scanBusy")}</p>` : ""}
    ${cur.nameErr || cur.picErr || cur.thErr ? `<p class="small warn">${esc(cur.nameErr || cur.picErr || cur.thErr)}</p>` : ""}
    ${popup || !cur.rows.length || cur.text ? "" : marks()}${cur.rows.length && !cur.text ? `<p class="dim small">${t("scanNote")}</p>` : ""}`;
  fillPairs(el);
}
export function update() {
  if (!cur) return;
  for (const r of cur.rows) r.hit = S.byKey.get(r.hit.k) || r.hit;
  if (!cur.rows.length && !cur.busy) return redo();
  if (!document.activeElement?.closest?.("#sres")) paint();
}
