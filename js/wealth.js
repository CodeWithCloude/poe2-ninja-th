// แท็บมูลค่าคลัง + ปุ่มบันทึกยอดในผลแคปจอ (เก็บใน localStorage แยกตามลีก หน้าต่างเล็กกับหน้าต่างหลักใช้ชุดเดียวกัน)
import { S, esc, nameCell, num, prefs, price, store, toast } from "./core.js";
import { chart } from "./chart.js";
import { t } from "./i18n.js";
import { autoUnit, fromUnit, toUnit } from "./pricing.js";
import { DAY, JOIN, gain, lastOf, midnight, nowValue, places, record, series, toRows, totalNow } from "./wealthcalc.js";

const load = () => { const d = store.get("wealth", {}); return d && typeof d === "object" ? d : {}; };      // อ่านใหม่ทุกครั้ง อีกหน้าต่างอาจเพิ่งบันทึก
const points = () => Array.isArray(load()[S.league]) ? load()[S.league] : [];
const write = (l) => { try { store.set("wealth", { ...load(), [S.league]: l }); return true; } catch { toast(t("weFull")); return false; } };
const priceOf = (k) => S.byKey.get(k)?.v;
const signed = (v) => `<span class="${v > 0 ? "up" : v < 0 ? "down" : "dim"}">${v > 0 ? "+" : ""}${price(v)}</span>`;
const when = (at) => new Date(at).toLocaleString(prefs.lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// ---------- ในผลแคป ----------
export const lastPlace = () => points().at(-1)?.p || t("weBag");
export function saveBox(c) {
  const l = points(), name = c.place ??= lastPlace(), old = lastOf(l, name), n = c.rows.filter((r) => !r.off).length, vague = c.rows.filter((r) => !r.off && !r.sure).length;
  if (!n) return "";
  if (c.saved) return `<p class="small"><b class="up">${t("weSaved", esc(c.saved.p))}</b> ${t("weAll")} ${price(totalNow(l, priceOf))} · ${t("weToday")} ${signed(gain(l, midnight(Date.now()), priceOf).total)}</p>`;
  return `<div class="wsave"><div class="tools"><input id="wplace" list="wplaces" value="${esc(name)}" maxlength="40" aria-label="${t("wePlace")}"><datalist id="wplaces">${places(l).map((x) => `<option value="${esc(x.p)}">`).join("")}</datalist><button data-act="wsave" ${c.busy ? "disabled" : ""}>${t("weSave")}</button></div>
    ${old && Date.now() - old.at < JOIN ? `<label class="small"><input type="checkbox" id="wadd" ${c.add ? "checked" : ""}> ${t("weAdd")}</label>` : ""}${vague ? `<p class="small warn">${t("weVague", vague)}</p>` : ""}</div>`;
}
export function saveScan(c) {
  const name = (c.place || "").trim(); if (!name) { toast(t("weName")); return; }
  const l = record(points(), name, toRows(c.rows), Date.now(), !!c.add);
  if (write(l)) c.saved = l.at(-1);
}

// ---------- แท็บ ----------
let root = null, span = 30, open = "", logOpen = false;
export function render(el) {
  root = el; el.className = "page";
  el.onclick = (e) => {
    if (e.target.closest("#wlog summary")) { logOpen = !logOpen; return; }
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.span) span = +d.span;
    else if (d.open != null) open = open === d.open ? "" : d.open;
    else if (d.place != null) { if (!confirm(t("weDelPlace", d.place))) return; write(points().filter((x) => x.p !== d.place)); }
    else if (d.at) { if (!confirm(t("weDelOne"))) return; write(points().filter((x) => !(x.at === +d.at && x.p === d.of))); }
    else return;
    update(true);
  };
  el.onsubmit = (e) => {
    e.preventDefault(); const f = e.target.elements, name = f.mname.value.trim(), v = +f.mval.value;
    if (!name || !(v >= 0) || f.mval.value === "") { toast(t("weName")); return; }
    write(record(points(), name, [[`manual:${name}`, 1, fromUnit(v, f.munit.value, S.rates)]], Date.now())); update(true);
  };
  update(true);
}
const cell = (k) => { const i = S.byKey.get(k); return i ? nameCell(i) : `<span class="nm">${esc(k.startsWith("manual:") ? k.slice(7) : k.split(":").pop())}</span>`; };
export function update(force) {
  if (!root || (!force && document.activeElement?.closest?.("#main form"))) return;
  const l = points(), now = Date.now(), form = `<section><h3>${t("weManual")}</h3><p class="dim small">${t("weManualNote")}</p><form class="tools"><input name="mname" maxlength="40" placeholder="${t("weManualName")}" aria-label="${t("weManualName")}"><input name="mval" type="number" min="0" step="any" aria-label="${t("weManualVal")}" placeholder="0"><select name="munit" aria-label="${t("unit")}"><option value="div">Divine</option><option value="ex">Exalted</option><option value="chaos">Chaos</option></select><button>${t("weSave")}</button></form></section>`;
  const head = `<h2>${t("weTitle")}</h2><p class="dim">${t("weHow", prefs.scanKey ?? "F4")}</p>`;
  if (!l.length) { root.innerHTML = `${head}<p>${t("weEmpty")}</p>${form}`; return; }
  const d = gain(l, midnight(now), priceOf), w = gain(l, now - 7 * DAY, priceOf), total = totalNow(l, priceOf);
  const part = (x) => `<small class="dim">${t("weItems")} ${signed(x.items)} · ${t("wePrice")} ${signed(x.price)}</small>`;
  const pts = [...series(l), [now, total]].filter(([at]) => !span || at > now - span * DAY).map(([at, v]) => [at / DAY, v]);
  const u = prefs.unit === "auto" ? autoUnit(Math.max(...pts.map((p) => p[1]))) : prefs.unit, inUnit = (v) => `${num(toUnit(v, u, S.rates))} ${{ div: "Divine", ex: "Exalted", chaos: "Chaos" }[u]}`;      // แกนเดียวหน่วยเดียว
  root.innerHTML = `${head}<div class="kpis"><div><small class="dim">${t("weAll")}</small><div class="total">${price(total)}</div></div>
      <div><small class="dim">${t("weToday")}</small><div class="kpi">${signed(d.total)}</div>${part(d)}</div><div><small class="dim">${t("weWeek")}</small><div class="kpi">${signed(w.total)}</div>${part(w)}</div></div>
    <section><div class="modes" role="group" aria-label="${t("weSpan")}">${[[7, "we7"], [30, "we30"], [0, "weEver"]].map(([n, k]) => `<button data-span="${n}" aria-pressed="${span === n}">${t(k)}</button>`).join("")}</div>
      ${chart(pts, 760, 200, (x) => when(x * DAY), inUnit) || `<p class="dim">${t("weOnePoint")}</p>`}<p class="dim small">${t("weChartNote")}</p></section>
    ${d.moved.length ? `<section><h3>${t("weMoved")}</h3><table><tbody>${d.moved.slice(0, 12).map((m) => `<tr><td>${cell(m.k)}</td><td class="num">${m.n > 0 ? "+" : ""}${num(m.n)}</td><td class="num price">${signed(m.v)}</td></tr>`).join("")}</tbody></table>${d.moved.length > 12 ? `<p class="dim small">${t("weMore", d.moved.length - 12)}</p>` : ""}</section>` : ""}
    <section><h3>${t("wePlaces")}</h3><table><tbody>${places(l).map((x) => `<tr><td><button class="link" data-open="${esc(x.p)}" aria-expanded="${open === x.p}">${esc(x.p)}</button><br><small class="${now - x.at > 3 * DAY ? "warn" : "dim"}">${when(x.at)}</small></td><td class="num price">${price(nowValue(x, priceOf))}</td><td class="num"><button class="ghost" data-place="${esc(x.p)}" aria-label="${t("remove")}: ${esc(x.p)}">✕</button></td></tr>${open === x.p && x.rows ? `<tr class="more"><td colspan="3"><table><tbody>${x.rows.toSorted((a, b) => b[1] * (priceOf(b[0]) ?? b[2]) - a[1] * (priceOf(a[0]) ?? a[2])).map(([k, q, v]) => `<tr><td>${cell(k)}</td><td class="num">×${num(q)}</td><td class="num price">${price(q * (priceOf(k) ?? v))}</td></tr>`).join("")}</tbody></table></td></tr>` : ""}`).join("")}</tbody></table></section>
    ${form}<section><details id="wlog" ${logOpen ? "open" : ""}><summary>${t("weLog", l.length)}</summary><table><tbody>${l.toReversed().slice(0, 100).map((x) => `<tr><td>${when(x.at)}</td><td>${esc(x.p)}</td><td class="num price">${price(x.v)}</td><td class="num"><button class="ghost" data-at="${x.at}" data-of="${esc(x.p)}" aria-label="${t("remove")}: ${when(x.at)}">✕</button></td></tr>`).join("")}</tbody></table></details></section>`;
}
// หน้าต่างเล็กบันทึกยอดใหม่ -> วาดใหม่ถ้าเปิดแท็บนี้อยู่
addEventListener("storage", (e) => { if (e.key === "poe2nt.wealth" && root?.isConnected && S.ready) update(true); });
