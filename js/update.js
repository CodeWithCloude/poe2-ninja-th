// แถบบอกว่ามีแอปเวอร์ชันใหม่ ผู้ใช้กดเองเท่านั้น (จะได้ไม่ปิดตัวเองกลางเกม)
import { $, api, esc, link, store } from "./core.js";
import { t } from "./i18n.js";

let info = null, last = 0;
export const version = () => info?.v || "";
export async function check(force) {
  if (!force && Date.now() - last < 36e5) return;
  last = Date.now();
  try { info = await api("update"); } catch { return; }
  paint();
  if (info.state === "load" || info.state === "swap") setTimeout(() => check(true), 700);
}
export function paint() {
  const el = $("#update"), show = info?.new && (info.state || store.get("skip", "") !== info.new);
  el.hidden = !show; if (!show) return;
  el.innerHTML = info.state === "load" ? t("upLoad", info.done) : info.state === "swap" ? t("upSwap")
    : `<span class="grow">${info.state === "fail" ? `<span class="warn">${t("upFail")}</span>` : t("upNew", esc(info.new), esc(info.v))} ${link(info.page, t("upNotes"))}</span><button class="main" data-up="go">${t(info.state === "fail" ? "upRetry" : "upGo")}</button><button class="ghost" data-up="skip">${t("upSkip")}</button>`;
}
$("#update").onclick = async (e) => {
  const a = e.target.dataset.up; if (!a) return;
  if (a === "skip") { store.set("skip", info.new); info.state = ""; paint(); return; }
  e.target.disabled = true;
  try { info = await api("update", {}); } catch { info.state = "fail"; }
  paint(); setTimeout(() => check(true), 700);
};
