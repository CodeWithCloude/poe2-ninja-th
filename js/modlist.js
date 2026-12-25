// รายการ Prefix / Suffix ทั้งหมดที่ออกได้บนฐานนี้ ทุก Tier (โหมดหนึ่งของแท็บจำลองคราฟ)
import { esc, num } from "./core.js";
import { gt, hay } from "./gametext.js";
import { t } from "./i18n.js";

const line = (s) => gt(s).split("\n").join(", ");
// pool = makePool ที่ ilvl 100 (เห็นทุก Tier), essences = essencesFor ของฐานนี้
export function modRows(pool, ilvl, essences = []) {
  const live = pool.filter((f) => f.tiers.some((m) => m.l <= ilvl)).length;
  const fams = pool.map((f) => {
    const open = f.tiers.filter((m) => m.l <= ilvl).length;
    return { id: f.id, g: f.g, open, tiers: f.tiers.map((m, i) => ({ t: m.t, l: m.l, n: i + 1, ok: m.l <= ilvl, p: m.l <= ilvl ? 100 / live / open : 0 })),
      ess: essences.filter((e) => e.mods.some((m) => m.fam.id === f.id)).map((e) => e.name) };
  });
  const known = new Set(pool.map((f) => f.id));
  const only = essences.flatMap((e) => e.mods.filter((m) => !known.has(m.fam.id)).map((m) => ({ g: m.fam.g, t: m.m.t, l: m.m.l, ess: e.name })));
  const des = (pool.des || []).map((f) => ({ g: f.g, t: f.tiers[0].t, l: f.tiers[0].l, ok: f.tiers[0].l <= ilvl }));
  return { live, fams, only, des };
}

export function modList(pool, ilvl, essences, q, open) {
  const { live, fams, only, des } = modRows(pool, ilvl, essences), w = q.trim().toLowerCase();
  const show = (g) => fams.filter((f) => f.g === g && (!w || hay(...f.tiers.map((x) => x.t)).includes(w)));
  const box = (g, title) => {
    const l = show(g), abyss = des.filter((o) => o.g === g && (!w || hay(o.t).includes(w))), extra = only.filter((o) => o.g === g && (!w || hay(o.t).includes(w)));
    return `<div><h3>${title} <span class="dim small">${t("modCount", fams.filter((f) => f.g === g && f.open).length)}</span></h3>${l.map((f) => {
      const top = f.tiers.find((x) => x.ok) || f.tiers.at(-1);
      return `<details class="mod ${f.open ? "" : "off"}" ${open || (w && l.length <= 6) ? "open" : ""}><summary><span class="m">${esc(line(top.t))}</span> <small class="dim">${f.open ? t("modTiers", f.open, f.tiers.length) : t("modNeed", f.tiers.at(-1).l)}</small></summary>
        <table><tbody>${f.tiers.map((x) => `<tr class="${x.ok ? "" : "off"}"><td class="dim">T${x.n}</td><td class="m">${esc(line(x.t))}</td><td class="num dim">ilvl ${x.l}</td><td class="num">${x.ok ? `≈${num(x.p)}%` : "–"}</td></tr>`).join("")}</tbody></table>
        ${f.ess.length ? `<p class="small dim">${t("modEss", esc(f.ess.map(gt).join(", ")))}</p>` : ""}</details>`;
    }).join("") || "–"}${extra.length ? `<h4>${t("modOnly")}</h4>${extra.map((o) => `<div class="mod"><span class="m">${esc(line(o.t))}</span> <small class="dim">${esc(gt(o.ess))}</small></div>`).join("")}` : ""}${abyss.length ? `<h4>${t("modDes")}</h4>${abyss.map((o) => `<div class="mod des ${o.ok ? "" : "off"}"><span class="m">${esc(line(o.t))}</span> <small class="dim">ilvl ${o.l}</small></div>`).join("")}` : ""}</div>`;
  };
  return `<p class="dim small">${t("modNote", live, num(100 / (live || 1)))}</p><div class="two">${box("p", "Prefix")}${box("s", "Suffix")}</div>`;
}
