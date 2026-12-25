// ช่องวางของที่ PoB ไม่มีให้ เช่นของของ Squire (ใช้ทั้งแท็บคิดราคาและวางแผน)
import { S, esc, toast } from "./core.js";
import { gt } from "./gametext.js";
import { t } from "./i18n.js";
import { parseCopied } from "./pricing.js";

const SQUIRE = "Summon Squire";
// names = ชื่อสกิลใน Build, n = จำนวนของที่เพิ่มไว้แล้ว; วางไว้ใต้ราคารวม กดแล้วเลื่อนไปช่องวางของ
export const squireNote = (names, n) => names.includes(SQUIRE) && !n ? `<p class="small warn">${t("extraSquire")} <button type="button" class="link" id="extraGo">${t("extraGo")}</button></p>` : "";
export const extraForm = () => `<section class="extra"><h3>${t("extraTitle")}</h3>
  <p class="dim small">${t("extraHow")}</p><textarea id="extra" rows="2" aria-label="${t("extraTitle")}" placeholder="${esc(t("extraHint"))}" spellcheck="false"></textarea>
  <p><button type="button" id="extraAdd">${t("planAdd")}</button></p></section>`;

// วางปุ๊บเพิ่มเลย ถ้าเป็นข้อความไอเทม; กดปุ่มเมื่อพิมพ์ชื่อ Unique เอง
export function bindExtra(root, add) {
  const take = (text, quiet) => {
    const list = parseCopied(text, S.items);
    if (list.length) { add(list); toast(t("extraAdded", list.map((i) => gt(i.n)).join(", "))); root.querySelector("#extra")?.focus({ preventScroll: true }); }
    else if (!quiet) toast(t("extraBad"));
    return list.length > 0;
  };
  root.addEventListener("paste", (e) => { if (e.target.id === "extra" && take(e.clipboardData.getData("text"), true)) e.preventDefault(); });
  root.addEventListener("click", (e) => {
    if (e.target.id === "extraGo") { const x = root.querySelector("#extra"); x.focus({ preventScroll: true }); x.scrollIntoView({ block: "center" }); }
    if (e.target.id === "extraAdd") take(root.querySelector("#extra").value);
  });
}
