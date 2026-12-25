// แท็บสายยอดนิยม: สัดส่วนผู้เล่น + เทียบ HC / SSF
import { S, api, esc, link, num } from "./core.js";
import { t } from "./i18n.js";
import { classTable } from "./pricing.js";

let root;
export function render(el) { root = el; el.className = "page"; el.innerHTML = `<p class="dim">${t("loading")}</p>`; return update(); }
export async function update() {
  const el = root;
  let data;
  try { data = await api("classes"); } catch (e) { if (el.isConnected) el.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  if (!el.isConnected) return;
  const url = S.leagues.find((l) => l.name === S.league)?.url, tb = classTable(data, url);
  if (!tb?.rows.length) { el.innerHTML = `<p>${t("noClass")}</p>`; return; }
  const max = Math.max(...tb.rows.map((r) => r.p)), pct = (p) => p == null ? "–" : p.toFixed(1) + "%";
  el.innerHTML = `<h2>${t("classTitle")}</h2><p class="dim">${esc(S.league)} · ${t("players", num(tb.total))}</p>
    <div class="scroll"><table><thead><tr><th>${t("cls")}</th><th colspan="2">${t("share")}</th><th class="num opt">HC</th><th class="num opt">SSF</th><th></th></tr></thead>
    <tbody>${tb.rows.map((r) => `<tr><td><span class="nm">${esc(r.c)}</span><br><small class="dim">${[r.t > 0 && t("tagUp"), r.tagHc && t("tagHc"), r.tagSsf && t("tagSsf")].filter(Boolean).join(", ")}</small></td>
      <td class="num">${pct(r.p)}</td><td style="width:26%"><div class="meter"><i style="width:${r.p / max * 100}%"></i></div></td>
      <td class="num opt">${pct(r.hc)}</td><td class="num opt">${pct(r.ssf)}</td>
      <td class="small">${link(`https://poe.ninja/poe2/builds/${encodeURIComponent(url)}?class=${encodeURIComponent(r.c)}`, t("seeBuilds"))}</td></tr>`).join("")}</tbody></table></div>
    <p class="dim small">${t("classNote")}</p>`;
}
