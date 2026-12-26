// สถานะกลาง การตั้งค่าที่จำไว้ และตัวช่วยแสดงผล
import { gt } from "./gametext.js";
import { t } from "./i18n.js";
import { autoUnit, history, isThin, toUnit } from "./pricing.js";

export const S = { items: [], byKey: new Map(), rates: { exalted: 1, chaos: 1 }, league: "", leagues: [], uniques: [], moved: new Set(), ready: false };

export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("poe2nt." + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem("poe2nt." + k, JSON.stringify(v)); },
};
export const prefs = { lang: "th", unit: "auto", tab: "prices", league: "", ...store.get("prefs", {}) };
export const savePrefs = () => store.set("prefs", prefs);

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const $ = (sel, root = document) => root.querySelector(sel);

export function num(n) {
  const a = Math.abs(n);
  return n.toLocaleString("en-US", { maximumFractionDigits: a >= 100 ? 0 : a >= 10 ? 1 : a >= 0.1 ? 2 : 4 });
}
const unitFor = (div) => prefs.unit === "auto" ? autoUnit(div) : prefs.unit;
const ORB = { div: ["Currency:divine-orb", "Divine"], ex: ["Currency:exalted-orb", "Exalted"], chaos: ["Currency:chaos-orb", "Chaos"] };
export function orb(u) {
  const img = S.byKey.get(ORB[u][0])?.img;
  return img ? `<img class="orb" src="${esc(img)}" alt="${ORB[u][1]}" title="${ORB[u][1]}">` : ORB[u][1];
}
export const price = (div) => div == null ? "–" : `${num(toUnit(div, unitFor(div), S.rates))} ${orb(unitFor(div))}`;
export const priceText = (div) => `${num(toUnit(div, unitFor(div), S.rates))} ${ORB[unitFor(div)][1]}`;
export const change = (p) => p == null ? '<span class="dim">–</span>'
  : `<span class="${p > 0 ? "up" : p < 0 ? "down" : "dim"}">${p > 0 ? "+" : ""}${num(p)}%</span>`;

export function spark(i, w = 84, h = 28) {
  const pts = (i.sp || []).map((v, x) => [x, v]).filter((p) => p[1] != null);
  if (pts.length < 2) return '<span class="dim">–</span>';
  const ys = pts.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), n = i.sp.length - 1;
  const d = pts.map(([x, v], k) => `${k ? "L" : "M"}${(3 + x / n * (w - 6)).toFixed(1)} ${(h - 4 - (v - lo) / (hi - lo || 1) * (h - 8)).toFixed(1)}`).join("");
  const tip = history(i).map((v, k, a) => `${t("day", a.length - 1 - k)}: ${v == null ? "–" : priceText(v)}`).join("\n");
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(tip)}"><title>${esc(tip)}</title><rect width="${w}" height="${h}" fill="transparent"/><path d="${d}"/></svg>`;
}

export const nameCell = (i, extra = "") => `<div class="it">${i.img ? `<img src="${esc(i.img)}" alt="" loading="lazy">` : ""}<div>
  <span class="nm ${i.cat?.startsWith("Unique") ? "u" : ""}" ${gt(i.n) === i.n ? "" : `title="${esc(i.n)}"`}>${esc(gt(i.n))}</span>
  <small>${esc(i.b ? gt(i.b) : t(i.cat))}${i.cor ? ` · <span class="down">${t("corrupted")}</span>` : ""}${isThin(i) ? ` · <span class="warn">${t("low")}</span>` : ""}${extra}</small></div></div>`;

export function tradeUrl(it) {
  const query = { status: { option: "any" }, stats: [{ type: "and", filters: [] }] };
  if (it.u) query.name = it.n; else if (it.b) { query.name = it.n; query.type = it.b; } else query.type = it.n;
  return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(S.league)}?q=${encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }))}`;
}
export const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`;

export function toast(msg, ms = 6000) {
  const el = document.createElement("div");
  el.className = "toast"; el.textContent = msg;
  $("#toasts").append(el);
  setTimeout(() => el.remove(), ms);
}

export async function api(path, body) {
  const r = await fetch("/api/" + path, body ? { method: "POST", body: JSON.stringify(body) } : {});
  const d = await r.json();
  if (!r.ok) throw Object.assign(new Error(t(d.error || "errServer")), { known: true });
  return d;
}
