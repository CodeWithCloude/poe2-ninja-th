// รายการ Prefix / Suffix ทั้งหมดที่ออกได้บนฐานนี้ ทุก Tier (โหมดหนึ่งของแท็บจำลองคราฟ)
import { esc, num } from "./core.js";
import { gt, hay } from "./gametext.js";
import { t } from "./i18n.js";

// หมวดของ mod พิเศษ; ระบบใหม่ที่แอปยังไม่รู้จักใช้ชื่อแท็กจากไฟล์เกม
export const sourceName = (k) => k.startsWith("new:") ? k.slice(4).replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()) : "Genesis Tree";
export const LORD = { ulaman: "Ulaman", amanamu: "Amanamu", kurgal: "Kurgal" };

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
  const des = [...(pool.des || []), ...(pool.odd || [])].map((f) => ({ g: f.g, h: f.h, odd: f.odd, t: f.tiers[0].t, l: f.tiers[0].l, ok: f.tiers[0].l <= ilvl }));
  const tree = (pool.tree || []).map((f) => ({ g: f.g, tree: f.tree, open: f.tiers.filter((m) => m.l <= ilvl).length, tiers: f.tiers.map((m, i) => ({ t: m.t, l: m.l, n: i + 1, ok: m.l <= ilvl })) }));
  const blood = (pool.blood || []).map((f) => ({ t: f.tiers[0].t, l: f.tiers[0].l, ok: f.tiers[0].l <= ilvl }));
  return { live, fams, only, des, tree, blood, ench: pool.corrupt || [] };
}

export function modList(pool, ilvl, essences, q, open) {
  const { live, fams, only, des, tree, blood, ench } = modRows(pool, ilvl, essences), w = q.trim().toLowerCase();
  const plain = (title, l, tail) => l.length ? `<h4>${t(title)}</h4>${l.map((o) => `<div class="mod ${o.ok === false ? "off" : ""}"><span class="m">${esc(line(o.t))}</span> <small class="dim">${esc(tail(o))}</small></div>`).join("")}` : "";
  const show = (g, of = fams) => of.filter((f) => f.g === g && (!w || hay(...f.tiers.map((x) => x.t)).includes(w)));
  const box = (g, title) => {
    const l = show(g), abyss = des.filter((o) => o.g === g && (!w || hay(o.t).includes(w))), extra = only.filter((o) => o.g === g && (!w || hay(o.t).includes(w)));
    const row = (f) => {
      const top = f.tiers.find((x) => x.ok) || f.tiers.at(-1);
      return `<details class="mod ${f.open ? "" : "off"}" ${open || (w && l.length <= 6) ? "open" : ""}><summary><span class="m">${esc(line(top.t))}</span> <small class="dim">${f.open ? t("modTiers", f.open, f.tiers.length) : t("modNeed", f.tiers.at(-1).l)}</small></summary>
        <table><tbody>${f.tiers.map((x) => `<tr class="${x.ok ? "" : "off"}"><td class="dim">T${x.n}</td><td class="m">${esc(line(x.t))}</td><td class="num dim">ilvl ${x.l}</td><td class="num">${x.p ? `≈${num(x.p)}%` : "–"}</td></tr>`).join("")}</tbody></table>
        ${f.ess?.length ? `<p class="small dim">${t("modEss", esc(f.ess.map(gt).join(", ")))}</p>` : ""}</details>`;
    };
    const gen = [...new Set(["minion", "caster", ...tree.map((f) => f.tree)])].map((k) => [k, show(g, tree.filter((f) => f.tree === k))]).filter(([, x]) => x.length);
    return `<div><h3>${title} <span class="dim small">${t("modCount", fams.filter((f) => f.g === g && f.open).length)}</span></h3>${l.map(row).join("") || "–"}${extra.length ? `<h4>${t("modOnly")}</h4>${extra.map((o) => `<div class="mod"><span class="m">${esc(line(o.t))}</span> <small class="dim">${esc(gt(o.ess))}</small></div>`).join("")}` : ""}${[["modDes", abyss.filter((o) => !o.odd)], ["modOdd", abyss.filter((o) => o.odd)]].filter(([, x]) => x.length).map(([k, x]) => `<h4>${t(k)}</h4>${x.map((o) => `<div class="mod des ${o.ok ? "" : "off"}"><span class="m">${esc(line(o.t))}</span> <small class="dim">${o.h ? `${LORD[o.h]} · ` : ""}ilvl ${o.l}</small></div>`).join("")}`).join("")}${g === "s" ? plain("modBlood", blood.filter((o) => !w || hay(o.t).includes(w)), (o) => `ilvl ${o.l}`) : ""}${gen.map(([k, x]) => `<h4>${k.startsWith("new:") ? t("modNew", esc(sourceName(k))) : t("modTree", t("tree_" + k))}</h4>${x.map(row).join("")}`).join("")}</div>`;
  };
  return `<p class="dim small">${t("modNote", live, num(100 / (live || 1)))}${tree.some((f) => !f.tree.startsWith("new:")) ? ` ${t("modTreeNote")}` : ""}</p><div class="two">${box("p", "Prefix")}${box("s", "Suffix")}</div>${plain("modEnch", ench.filter((o) => !w || hay(o.t).includes(w)), (o) => o.u ? t("modUp", line(o.u)) : "")}`;
}
