// แท็บของพุ่ง / ร่วง
import { S, change, nameCell, price, spark } from "./core.js";
import { t } from "./i18n.js";
import { movers } from "./pricing.js";

let root;
export function render(el) { root = el; update(); }
export function update() {
  const m = movers(S.items);
  const box = (title, list) => `<section><h3>${title}</h3><div class="scroll"><table><tbody>${list.map((i) => `<tr>
    <td>${nameCell(i)}</td><td class="opt">${spark(i, 70)}</td><td class="num"><span class="price">${price(i.v)}</span><br>${change(i.ch)}</td></tr>`).join("")
    || `<tr><td>–</td></tr>`}</tbody></table></div></section>`;
  root.className = "page";
  root.innerHTML = `<h2>${t("moversTitle")}</h2><p class="dim">${t("moversNote")}</p>
    <div class="two">${box(`${t("rising")}`, m.up)}${box(`${t("falling")}`, m.down)}</div>`;
}
