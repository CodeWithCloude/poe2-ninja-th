// ผลอ่านไอเทม Rare / Magic: Tier ของแต่ละ mod ช่องว่าง ปุ่มค้นเว็บเทรด และส่งเข้าตัวจำลองคราฟ (ใช้ในแท็บแคปจอและหน้าต่างเล็ก)
import { S, api, esc, num, store, toast } from "./core.js";
import { essencesFor, fullPool } from "./craft.js";
import { ESSENCES } from "./essences.js";
import { gt, th } from "./gametext.js";
import { t } from "./i18n.js";
import { allFams, identify, pack, readItem, tradeFilters, tradeSearch } from "./itemtext.js";
import { LIQUIDS } from "./liquids.js";

let craft = null, craftAt = 0, trade = null;
const line = (s) => gt(s).split("\n").join(", ");
// ข้อความ Ctrl+C -> { item, found, cls } หรือ null ถ้าไม่ใช่ของ Rare / Magic ที่รู้จักฐาน
export async function analyse(text) {
  if (!craft || Date.now() - craftAt > 6 * 36e5) { craft = await api("craft"); craftAt = Date.now(); trade = null; }      // แอปเปิดค้างข้ามแพตช์
  const item = readItem(text, craft.bases, th); if (!item || item.rarity === "n") return null;
  const base = craft.bases.find((b) => b.n === item.base), pool = fullPool(craft.mods, base, 100, craft), fams = allFams(pool, essencesFor(base.c, pool, { ...craft.extra, ...ESSENCES, ...LIQUIDS }, craft.items, base.n));
  const found = identify(item, pool, fams, base.i, th);
  found.mods.sort((a, b) => a.fam.g.localeCompare(b.fam.g));
  trade ||= await api("tradestats").catch(() => null);
  if (trade) for (const m of found.mods) m.search = tradeFilters(m, base.c, trade);
  // เริ่มจาก mod ที่คนตั้งราคาตาม: Tier บน ๆ ; ไม่มีเลยค่อยเลือกทั้งหมด
  const good = found.mods.filter((m) => m.tier <= Math.max(2, Math.round(m.fam.tiers.length / 3)));
  for (const m of found.mods) m.on = !!m.search?.length && (!good.length || good.includes(m));
  return { item, found, cls: base.c };
}
const source = (f) => f.tree ? "Genesis Tree" : f.odd ? "Otherworldly" : f.blood ? "Bloodforged" : f.d ? "Desecrate" : "";
const link = (v) => tradeSearch(S.league, v.byBase ? v.item.base : "", v.found.mods.filter((m) => m.on && m.search?.length).map((m) => m.search));
export function view(v) {
  const { item, found } = v, on = found.mods.filter((m) => m.on && m.search?.length);
  const bar = (m) => /\(-?[\d.]+-/.test(m.m.t) && !m.off ? `<i class="roll" title="${num(m.roll * 100)}%"><i style="width:${Math.round(m.roll * 100)}%"></i></i>` : "";
  const row = (m, i) => `<tr><td><input type="checkbox" data-iton="${i}" ${m.on ? "checked" : ""} ${m.search?.length ? "" : "disabled"} aria-label="${t("itUse")}: ${esc(line(m.text))}"></td>
    <td><span class="m">${esc(line(m.text))}</span><small class="dim">${m.fam.g === "p" ? "Prefix" : "Suffix"} · ${esc(line(m.m.t))}${source(m.fam) ? ` · ${source(m.fam)}` : ""}${m.off ? ` · <span class="warn">${t("itOff")}</span>` : ""}</small>${bar(m)}</td>
    <td class="num"><b class="${m.tier <= 2 ? "up" : ""}">T${m.tier}</b><small class="dim">/${m.fam.tiers.length}</small>${m.alt ? `<br><small class="dim">${t("itAlt", m.alt)}</small>` : ""}</td></tr>`;
  return `<div class="itv"><div class="nm r">${esc(item.name || gt(item.base))}</div><small class="dim">${esc(gt(item.base))}${item.ilvl ? ` · Item Level ${item.ilvl}` : ""}${item.corrupted ? ` · <span class="down">${t("corrupted")}</span>` : ""}</small>
    ${found.mods.length ? `<table class="found"><tbody>${found.mods.map(row).join("")}</tbody></table>` : ""}
    ${found.left.length ? `<p class="small warn">${t("itLeft", found.left.length)} ${esc(found.left.join(" · "))}</p>` : ""}
    <p class="small dim">${found.open.p + found.open.s ? t("itOpen", found.open.p, found.open.s) : t("itFull")}</p>
    <p class="tools">${on.length ? `<a class="btn main" href="${esc(link(v))}" target="_blank" rel="noopener noreferrer">${t("itTrade", on.length)} ↗</a>` : `<span class="small warn">${t("itNoTrade")}</span>`}<button data-act="itcraft">${t("itCraft")}</button><label class="small"><input type="checkbox" data-itbase ${v.byBase ? "checked" : ""}> ${t("itBase")}</label></p>
    <p class="small dim">${t("itNote")}</p></div>`;
}
// คืน true ถ้าจัดการแล้ว (ให้วาดใหม่)
export function change(v, el) {
  if (el.dataset.iton) v.found.mods[+el.dataset.iton].on = el.checked; else if ("itbase" in el.dataset) v.byBase = el.checked; else return false;
  return true;
}
export const packed = (v) => pack(v.item.base, v.item.ilvl || 82, { rarity: v.item.rarity, dead: v.item.corrupted ? "corrupt" : null,
  mods: v.found.mods.map((m) => ({ ...m, locked: m.kind === "fractured", crafted: m.kind === "crafted", des: !!m.fam.d || m.kind === "desecrated" })) });
// ส่งเข้าตัวจำลอง: หน้าต่างเล็กฝากไว้ใน localStorage แล้วเรียกหน้าต่างหลักขึ้นมา (main.js รอฟังอยู่)
export async function send(v, popup) {
  const d = { at: Date.now(), item: packed(v) };
  if (popup) { store.set("handoff", d); try { await api("show", {}); } catch { toast(t("offline")); } }
  else dispatchEvent(new CustomEvent("craftitem", { detail: d.item }));
}
