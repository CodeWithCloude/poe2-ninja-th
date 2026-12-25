// แท็บแปลงเงิน: ทุกอย่างในหมวด Currency
import { $, S, esc, nameCell, num } from "./core.js";
import { gt } from "./gametext.js";
import { t } from "./i18n.js";

const f = { n: 1, from: "Currency:divine-orb" };
let root;
export function render(el) {
  root = el; el.className = "page";
  const cur = S.items.filter((i) => i.cat === "Currency").sort((a, b) => a.n.localeCompare(b.n));
  el.innerHTML = `<h2>${t("convTitle")}</h2><p class="dim">${t("convNote")}</p><div class="tools">
    <label>${t("amount")} <input type="number" id="n" min="0" step="any" value="${f.n}"></label>
    <label>${t("from")} <select id="from">${cur.map((i) => `<option value="${esc(i.k)}" ${i.k === f.from ? "selected" : ""}>${esc(gt(i.n))}</option>`).join("")}</select></label></div><div id="res"></div>`;
  $("#n", el).oninput = (e) => { f.n = +e.target.value || 0; update(); };
  $("#from", el).onchange = (e) => { f.from = e.target.value; update(); };
  update();
}
export function update() {
  const src = S.byKey.get(f.from), div = (src?.v || 0) * f.n;
  const top = ["Currency:divine-orb", "Currency:exalted-orb", "Currency:chaos-orb"];
  const list = S.items.filter((i) => i.cat === "Currency" && i.k !== f.from && i.v > 0)
    .sort((a, b) => (top.includes(b.k) - top.includes(a.k)) || (top.includes(a.k) ? top.indexOf(a.k) - top.indexOf(b.k) : b.vol - a.vol)).slice(0, 14);
  $("#res", root).innerHTML = `<section><h3>${num(f.n)} ${esc(gt(src?.n))} ${t("equals")}</h3><table><tbody>${list.map((i) =>
    `<tr><td>${nameCell(i)}</td><td class="num price">${num(div / i.v)}</td></tr>`).join("")}</tbody></table></section>`;
}
