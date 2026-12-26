// "ขายเป็น" Exalted / Chaos / Divine ได้เท่าไร: เติมทีหลังในช่อง data-pair ไม่วาดตารางใหม่ (ช่องที่กำลังพิมพ์จะไม่หลุด)
import { S, api, esc, num, orb } from "./core.js";
import { t } from "./i18n.js";
import { bestPair, swing } from "./pricing.js";

export const UNIT = { exalted: "ex", chaos: "chaos", divine: "div" }, KEEP = 600000, RETRY = 60000;
const got = new Map(), busy = new Set();
const id = (k) => `${S.league}|${k}`;
const fresh = (k) => { const g = got.get(id(k)); return g && Date.now() - g.at < (g.p ? KEEP : RETRY); };

function html(k, qty) {
  const p = got.get(id(k))?.p; if (!p) return "";
  const best = bestPair(p, S.rates, qty), l = Object.keys(UNIT).filter((m) => p[m]);
  const s = swing(p);
  return l.length ? `${t("sellFor")} ${l.map((m) => `<span class="${m === best ? "up" : ""}" ${m === best ? `title="${t("sellBest")}"` : ""}>${num(p[m][0] * qty)} ${orb(UNIT[m])}</span>`).join(" · ")}${s ? `<em>${t("swing", num(s[1] * qty), num(s[2] * qty))} ${orb(UNIT[s[0]])}</em>` : ""}` : "";
}
export const pairCell = (i, qty = 1) => i.cnt != null ? "" : `<small class="pair" data-pair="${esc(i.k)}" data-n="${qty}">${html(i.k, qty)}</small>`;

export async function fillPairs(root) {
  const els = [...root.querySelectorAll("[data-pair]")], league = S.league;
  const keys = [...new Set(els.map((e) => e.dataset.pair))].filter((k) => !fresh(k) && !busy.has(id(k))).slice(0, 40); if (!keys.length) return;
  const ids = keys.map(id); ids.forEach((x) => busy.add(x));
  let d = {};
  try { d = await api("pairs", { league, keys }); } catch { /* ยังมีราคาหลัก */ }
  ids.forEach((x, n) => { busy.delete(x); got.set(x, { at: Date.now(), p: d[keys[n]] || got.get(x)?.p }); });
  if (league === S.league) for (const e of root.querySelectorAll("[data-pair]")) if (keys.includes(e.dataset.pair)) e.innerHTML = html(e.dataset.pair, +e.dataset.n);
}
