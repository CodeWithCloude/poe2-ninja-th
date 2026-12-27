// คัสตอมไอเทมในตัวจำลองคราฟ: ตั้งความหายาก เลือก mod, Tier, ค่าตัวเลข, ล็อก หรือวางข้อความ Ctrl+C (วาดอย่างเดียว sim.js เป็นคนแก้ item)
import { esc } from "./core.js";
import { limit, modText } from "./craft.js";
import { gt, hay } from "./gametext.js";
import { t } from "./i18n.js";
import { sourceName } from "./modlist.js";

const line = (s) => gt(s).split("\n").join(", ");
const label = (f) => f.tree ? sourceName(f.tree) : f.odd ? "Otherworldly" : f.blood ? "Bloodforged" : f.d ? "Desecrate" : "";
const clash = (item, f) => item.mods.some((m) => m.fam.x.some((x) => f.x.includes(x)));
const full = (item, g) => item.mods.filter((m) => m.fam.g === g).length >= limit(item, g);
export const canAdd = (item, f) => !clash(item, f) && !full(item, f.g) && !(f.d && item.mods.some((m) => m.des));
export function addList(item, fams, q) {
  const w = q.trim().toLowerCase();
  return `<div class="two">${["p", "s"].map((g) => {
    const l = fams.filter((f) => f.g === g && (!w || hay(...f.tiers.map((m) => m.t)).includes(w)));
    return `<div><h4>${g === "p" ? "Prefix" : "Suffix"}${full(item, g) ? ` <span class="warn">${t("edFull")}</span>` : ""}</h4>${l.slice(0, 60).map((f) => `<button class="fam ${f.d ? "des" : ""}" data-edadd="${esc(f.id)}" ${canAdd(item, f) ? "" : "disabled"}>${esc(line(f.tiers[0].t))}${label(f) ? ` <small class="dim">${esc(label(f))}</small>` : ""}</button>`).join("") || "–"}${l.length > 60 ? `<p class="small dim">${t("edMore", l.length - 60)}</p>` : ""}</div>`;
  }).join("")}</div>`;
}
export function editor(item, fams, q) {
  const row = (m, i) => m.hid || m.mark ? "" : `<div class="edmod"><div class="tools"><small class="dim">${m.fam.g === "p" ? "Prefix" : "Suffix"}</small><select data-edtier="${i}" aria-label="Tier">${m.fam.tiers.map((x, k) => `<option value="${k + 1}" ${k + 1 === m.tier ? "selected" : ""}>T${k + 1} · ${esc(line(x.t))} · ilvl ${x.l}</option>`).join("")}</select>
      <label class="small"><input type="checkbox" data-edlock="${i}" ${m.locked ? "checked" : ""}> ${t("edLock")}</label><button class="ghost" data-eddel="${i}" aria-label="${t("remove")}">✕</button></div>
      ${/\(-?[\d.]+-/.test(m.m.t) ? `<div class="tools"><input type="range" min="0" max="100" value="${Math.round(m.roll * 100)}" data-edroll="${i}" aria-label="${t("edRoll")}"><span class="m small" data-edtext="${i}">${esc(line(modText(m)))}</span></div>` : ""}</div>`;
  return `<div class="peek" id="editor"><header><b>${t("edTitle")}</b><button class="ghost" data-act="edit" aria-label="${t("findClose")}">✕</button></header>
    <div class="modes" role="group" aria-label="${t("edRarity")}">${[["n", "Normal"], ["m", "Magic"], ["r", "Rare"]].map(([k, n]) => `<button data-edrar="${k}" aria-pressed="${item.rarity === k}">${n}</button>`).join("")}</div>
    ${item.mods.map(row).join("") || `<p class="small dim">${t("edEmpty")}</p>`}
    <input type="search" id="edq" value="${esc(q)}" placeholder="${t("simFind")}" aria-label="${t("simFind")}" style="width:100%"><div id="edlist">${addList(item, fams, q)}</div>
    <details><summary class="small">${t("edPaste")}</summary><textarea id="edtext" aria-label="${t("edPaste")}" placeholder="${t("edPasteHint")}"></textarea><button data-act="edread">${t("edRead")}</button></details></div>`;
}
