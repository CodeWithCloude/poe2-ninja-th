// แท็บราคา: ค้นหา กรอง เรียง กดแถวดูราคาย้อนหลังและ mod
import { $, S, api, change, esc, link, nameCell, num, price, spark, tradeUrl } from "./core.js";
import { chart } from "./chart.js";
import { grant } from "./dbtext.js";
import { gt } from "./gametext.js";
import { t } from "./i18n.js";
import { fillPairs, pairCell } from "./pairs.js";
import { history, search, unpriced } from "./pricing.js";
import { isWatched, toggleWatch } from "./watch.js";

const f = { q: "", cat: "", min: null, max: null, sort: "v", dir: -1, show: 60, open: null };
let root;

export function render(el) {
  root = el;
  const cats = [...new Set(S.items.map((i) => i.cat))];
  const icon = (c) => S.items.filter((i) => i.cat === c && i.img).reduce((a, b) => (b.cnt ?? b.vol) > (a.cnt ?? a.vol) ? b : a, { vol: -1 }).img;
  el.innerHTML = `<div class="market"><div class="cats">${["", ...cats].map((c) => `${c === "" || c === "UniqueWeapons" ? (c && "<hr>") : ""}<button data-cat="${c}" aria-pressed="${f.cat === c}">${c ? `<img src="${esc(icon(c))}" alt="">${t(c)}` : `<i></i>${t("all")}`}</button>`).join("")}</div>
    <div><div class="tools"><input type="search" id="q" placeholder="${t("search")}" aria-label="${t("search")}" value="${esc(f.q)}">
    <input type="number" id="min" min="0" step="any" placeholder="${t("minDiv")}" aria-label="${t("minDiv")}" value="${f.min ?? ""}" class="wide">
    <input type="number" id="max" min="0" step="any" placeholder="${t("maxDiv")}" aria-label="${t("maxDiv")}" value="${f.max ?? ""}" class="wide"></div>
    <select id="catsel" aria-label="${t("category")}">${["", ...cats].map((c) => `<option value="${c}" ${f.cat === c ? "selected" : ""}>${c ? t(c) : t("all")}</option>`).join("")}</select>
    <div id="list"></div></div></div>`;
  $("#q", el).oninput = (e) => { f.q = e.target.value; f.show = 60; update(); };
  for (const k of ["min", "max"]) $("#" + k, el).oninput = (e) => { f[k] = e.target.value === "" ? null : +e.target.value; f.show = 60; update(); };
  const pick = (c) => {
    f.cat = c; f.show = 60; $("#catsel", el).value = c;
    for (const x of el.querySelectorAll(".cats button")) x.setAttribute("aria-pressed", x.dataset.cat === c);
    update();
  };
  $(".cats", el).onclick = (e) => { const b = e.target.closest("button"); if (b) pick(b.dataset.cat); };
  $("#catsel", el).onchange = (e) => pick(e.target.value);
  $("#list", el).onclick = onList;
  $("#list", el).onkeydown = (e) => { if (e.key === "Enter" && e.target.matches("tr.item")) onList(e); };
  update();
}

function onList(e) {
  if (e.target.closest("a")) return;
  const star = e.target.closest("[data-star]"), sort = e.target.closest("[data-sort]"), row = e.target.closest("tr.item");
  if (star) toggleWatch(star.dataset.star);
  else if (sort) { const k = sort.dataset.sort; f.dir = f.sort === k ? -f.dir : k === "n" ? 1 : -1; f.sort = k; }
  else if (e.target.closest("#wide")) { f.cat = ""; f.min = f.max = null; f.show = 60; return render(root); }
  else if (e.target.closest("#more")) f.show += 100;
  else if (row) f.open = f.open === row.dataset.k ? null : row.dataset.k;
  else return;
  update();
}

const detail = (i) => {
  const h = history(i), u = i.cat.startsWith("Unique");
  return `<tr class="more"><td colspan="6"><div class="tip ${u ? "" : "c"}"><header>${esc(gt(i.n))}${i.b ? `<br>${esc(gt(i.b))}` : ""}</header>
    ${i.mods?.length ? `<ul>${i.mods.map((m) => `<li>${esc(gt(m))}</li>`).join("")}</ul>` : ""}${i.gs?.length ? `<p>${t("grantSkill")}: ${i.gs.map((g) => esc(gt(grant(g[0]).name)) + (grant(g[0]).lv ? ` (${t("reqLevel", grant(g[0]).lv)})` : "")).join(", ")}</p>` : ""}${pairCell(i)}
    <div class="hist"></div>${h.length ? `<table><caption>${t("perDay")}</caption>${h.map((v, k) => `<tr><td class="dim">${t("day", h.length - 1 - k)}</td><td class="num">${price(v)}</td></tr>`).reverse().join("")}</table>` : ""}
    ${i.cnt != null ? link(tradeUrl(i), t("trade")) : ""}</div></td></tr>`;
};

async function loadHistory() {
  const box = $(".hist", root), k = f.open; if (!box) return;
  try { const d = await api("history", { league: S.league, keys: [k] }); if (box.isConnected && d[k]) box.innerHTML = chart(d[k]); } catch { /* ยังมีตาราง 7 วัน */ }
}

// ค้นไม่เจอเพราะอะไร: อยู่หมวด/ช่วงราคาอื่น หรือ poe.ninja ไม่มีราคา
function why(all) {
  const other = !all.length && f.q.trim() ? search(S.items, { q: f.q }).length : 0;
  const none = !f.cat || f.cat.startsWith("Unique") ? unpriced(S.items, S.uniques, f.q).slice(0, 8) : [];
  return (other ? `<p><button id="wide">${t("elsewhere", num(other))}</button></p>` : "")
    + (none.length ? `<div class="small"><p class="dim">${t("unpriced")}</p>${none.map((n) => `<p>${esc(n)} · ${link(tradeUrl({ n, u: true }), t("trade"))}</p>`).join("")}</div>` : "");
}

export function update() {
  const val = (i) => f.sort === "n" ? gt(i.n) : f.sort === "s" ? i.cnt ?? i.vol : i[f.sort] ?? -Infinity;
  const all = search(S.items, f).sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * f.dir);
  const th = (k, label, c = "") => `<th class="${c}" ${f.sort === k ? `aria-sort="${f.dir > 0 ? "ascending" : "descending"}"` : ""}><button data-sort="${k}">${label}${f.sort === k ? (f.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`;
  $("#list", root).innerHTML = `<p class="dim small">${t("found", num(all.length))}</p>` + (!all.length ? `<p>${t("none")}</p>${why(all)}` : `<div class="scroll"><table>
    <thead><tr><th></th>${th("n", t("item"))}${th("v", t("price"), "num")}${th("ch", t("change7"), "num")}<th class="opt">${t("trend")}</th>${th("s", t("supply"), "num opt")}</tr></thead>
    <tbody>${all.slice(0, f.show).map((i) => `<tr class="item ${S.moved.has(i.k) ? "moved" : ""}" data-k="${esc(i.k)}" tabindex="0" aria-expanded="${f.open === i.k}">
      <td><button class="icon ${isWatched(i.k) ? "on" : ""}" data-star="${esc(i.k)}" aria-label="${t("star")}" title="${t("star")}">${isWatched(i.k) ? "★" : "☆"}</button></td>
      <td>${nameCell(i)}</td><td class="num price">${price(i.v)}</td><td class="num">${change(i.ch)}</td><td class="opt">${spark(i)}</td>
      <td class="num opt dim small">${i.cnt != null ? t("listed", num(i.cnt)) : t("volume", num(i.vol))}</td></tr>${f.open === i.k ? detail(i) : ""}`).join("")}</tbody></table></div>
    ${all.length > f.show ? `<p><button id="more">${t("more")}</button></p>` : ""}${why(all)}`);
  if (f.open) { loadHistory(); fillPairs(root); }
}
