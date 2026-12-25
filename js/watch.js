// แท็บรายการโปรด + แจ้งเตือนเมื่อถึงราคาที่ตั้ง (แยกรายการตามลีก)
import { S, change, esc, nameCell, orb, prefs, savePrefs, price, priceText, spark, store, toast } from "./core.js";
import { gt } from "./gametext.js";
import { t } from "./i18n.js";
import { checkAlert, fromUnit, toUnit } from "./pricing.js";

let root = null, all = store.get("watch", {});
const list = () => all[S.league] ||= [];
const save = () => store.set("watch", all);
const unit = () => prefs.unit === "auto" ? "div" : prefs.unit;

export const isWatched = (k) => list().some((w) => w.k === k);
export function toggleWatch(k) {
  const i = S.byKey.get(k);
  if (isWatched(k)) all[S.league] = list().filter((w) => w.k !== k);
  else if (i) list().push({ k, n: i.n, v0: i.v, dir: "below", target: null, fired: false });
  save();
}

export function runAlerts() {
  for (const w of list()) {
    const i = S.byKey.get(w.k);
    if (!i) continue;
    const a = checkAlert(w, i.v);
    if (a.fire) {
      const msg = t("alertMsg", gt(w.n), priceText(i.v));
      toast(msg, 30000);
      if (window.pywebview?.api) window.pywebview.api.notify(t("title"), msg);
      else if (globalThis.Notification?.permission === "granted") new Notification(t("title"), { body: msg });
    }
    w.fired = a.hit;
  }
  save();
}

export function render(el) {
  root = el; el.className = "page";
  el.onchange = (e) => {
    if (e.target.id === "tray") { prefs.tray = e.target.checked; savePrefs(); window.pywebview.api.tray(prefs.tray, t("trayOpen"), t("trayQuit"), t("trayNote")); return; }
    const w = list().find((x) => x.k === e.target.dataset.k); if (!w) return;
    if (e.target.tagName === "SELECT") w.dir = e.target.value;
    else w.target = e.target.value === "" || +e.target.value <= 0 ? null : fromUnit(+e.target.value, unit(), S.rates);
    w.fired = false;
    save(); runAlerts(); update(true);
  };
  el.onclick = async (e) => {
    const d = e.target.closest("[data-del]");
    if (d) { toggleWatch(d.dataset.del); update(true); }
    if (e.target.closest("#notify")) { if (await Notification.requestPermission() === "denied") toast(t("notifyNo")); update(true); }
  };
  update(true);
}

export function update(force) {
  const a = document.activeElement;
  if (!force && a?.matches("#main input[type=number]") && a.value !== a.defaultValue) return;
  const ws = list(), u = unit();
  root.innerHTML = `<h2>${t("watchTitle")}</h2><p class="dim">${t("watchNote")}</p>
    ${window.pywebview?.api ? `<p><label><input type="checkbox" id="tray" ${prefs.tray !== false ? "checked" : ""}> ${t("traySet")}</label></p>` : ""}
    ${!window.pywebview && globalThis.Notification?.permission === "default" ? `<p><button id="notify">${t("notifyOn")}</button></p>` : ""}
    ${!ws.length ? `<p>${t("watchEmpty")}</p>` : `<div class="scroll"><table><thead><tr><th>${t("item")}</th><th class="num">${t("price")}</th><th class="num opt">${t("sinceAdd")}</th><th class="opt">${t("trend")}</th><th>${t("alertWhen")}</th><th></th></tr></thead>
    <tbody>${ws.map((w) => {
      const i = S.byKey.get(w.k), hit = i && checkAlert(w, i.v).hit, k = esc(w.k);
      return `<tr><td>${i ? nameCell(i) : `${esc(gt(w.n))}<br><small class="warn">${t("gone")}</small>`}</td><td class="num price">${price(i?.v)}</td>
        <td class="num opt">${change(i && w.v0 ? (i.v / w.v0 - 1) * 100 : null)}</td><td class="opt">${i ? spark(i) : ""}</td>
        <td><div class="row"><select data-k="${k}" aria-label="${t("alertWhen")}"><option value="below" ${w.dir === "below" ? "selected" : ""}>${t("below")}</option><option value="above" ${w.dir === "above" ? "selected" : ""}>${t("above")}</option></select>
        <input type="number" min="0" step="any" data-k="${k}" aria-label="${t("alertWhen")} (${u})" value="${w.target == null ? "" : +toUnit(w.target, u, S.rates).toPrecision(5)}"> ${orb(u)}</div>${hit ? `<b class="up small">${t("hit")}</b>` : ""}</td>
        <td><button class="ghost" data-del="${k}">${t("remove")}</button></td></tr>`;
    }).join("")}</tbody></table></div>`}`;
}
