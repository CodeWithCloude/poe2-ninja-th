// แท็บวางแผน Build: ของ สกิล Tree รวม Stat เทียบแผน ราคารวมสดจาก poe.ninja
import { $, S, api, change, esc, link, nameCell, num, price, store, toast, tradeUrl } from "./core.js";
import { chart } from "./chart.js";
import { makePool, treePool } from "./craft.js";
import { bindExtra, extraForm, squireNote } from "./extra.js";
import { gt, hay, isName } from "./gametext.js";
import { slotName, t } from "./i18n.js";
import { SLOTS, comparePlans, fromPob, gearList, keyStats, makeTree, newPlan, planLines, pricePlan, slotClasses, sumLines, totalHistory, uniquesFor } from "./planner.js";
import { findUnique, plain } from "./pricing.js";
import { preset } from "./sim.js";
import { sourceName } from "./modlist.js";
import { resetUndo, treeView } from "./tree.js";

const ILVL = 82;
let root, P = null, C = null, tree = null, plans = store.get("plans", []), curId = store.get("plan", ""), tab = "gear", edit = null, q = "", vs = "", incoming = null, hist = {};
const cur = () => plans.find((p) => p.id === curId);
const save = () => { store.set("plans", plans); store.set("plan", curId); };
const cls = (p) => P.classes.find((c) => c.n === p.cls);
const ascName = (p) => cls(p).asc.find((a) => a.i === p.asc)?.n || "";
const line = (s) => gt(s).split("\n").join(", ");
const pool = (base) => { const b = C.bases.find((x) => x.n === base); return b ? [...makePool(C.mods, b, ILVL), ...treePool(C.mods, b, ILVL, C.special)] : []; };
function addPlan(p) { p.id = String(Date.now()) + plans.length; p.name ||= ascName(p); plans.unshift(p); curId = p.id; edit = null; resetUndo(); save(); }

// เปิดจากแท็บคิดราคา Build
export const openPob = (b) => { incoming = b; };

export async function render(el) {
  root = el; el.className = "page";
  el.innerHTML = `<p class="dim">${t("planLoading")}</p>`;
  try { [P, C] = await Promise.all([api("plan"), api("craft")]); } catch (e) { if (el.isConnected) el.innerHTML = `<p class="err">${esc(e.known ? e.message : t("offline"))}</p>`; return; }
  if (!el.isConnected) return;
  tree = makeTree(P);
  plans = plans.filter((p) => cls(p));
  if (incoming) { addPlan(fromPob(incoming, P)); incoming = null; }
  if (!cur()) curId = plans[0]?.id || "";
  el.innerHTML = `<div id="ptop"></div><div id="pbody"></div>`;
  el.onclick = onClick; el.onchange = onChange;
  el.oninput = (e) => { if (e.target.id === "eq") { q = e.target.value; $("#elist", root).innerHTML = editList(); } };
  $("#ptop", el).onsubmit = importPob;
  bindExtra($("#pbody", el), (list) => { (cur().extra ||= []).push(...list.map((i) => ({ u: i.rarity === "UNIQUE", n: i.n, b: i.b, cor: i.cor, mods: i.mods.map((x) => ({ t: x })), price: null }))); redraw(); });
  top(); body();
}

async function importPob(e) {
  e.preventDefault();
  const box = $("#ppob", root), err = $("#perr", root), btn = $("button", e.target);
  btn.disabled = true; err.textContent = "";
  try { addPlan(fromPob(await api("pob", { text: box.value }), P)); if (root.isConnected) { top(); body(); } } catch (x) { err.textContent = x.known ? x.message : t("offline"); btn.disabled = false; }
}

function top() {
  const p = cur(), opt = (v, n, on) => `<option value="${esc(v)}" ${on ? "selected" : ""}>${esc(n)}</option>`;
  $("#ptop", root).innerHTML = `<div class="tools">${plans.length ? `<select id="pick" aria-label="${t("planPick")}">${plans.map((x) => opt(x.id, x.name, x.id === curId)).join("")}</select>` : ""}
      <button data-act="new">${t("planNew")}</button>${p ? `<button data-act="copy">${t("planCopy")}</button><button class="ghost" data-act="del">${t("remove")}</button>` : ""}</div>
    <details ${p ? "" : "open"}><summary>${t("planImport")}</summary><form class="tools"><input id="ppob" class="grow" placeholder="https://poe.ninja/poe2/…/character/…" aria-label="${t("planImport")}" spellcheck="false"><button class="main">${t("planImportGo")}</button></form><p class="err" id="perr" role="alert"></p></details>
    ${!p ? `<p>${t("planEmpty")}</p>` : `<div class="tools ptools"><input class="title" data-f="name" value="${esc(p.name)}" aria-label="${t("buildName")}">
      <select data-f="cls" aria-label="${t("cls")}">${P.classes.map((c) => opt(c.n, c.n, c.n === p.cls)).join("")}</select>
      <select data-f="asc" aria-label="Ascendancy">${cls(p).asc.map((a) => opt(a.i, a.n, a.i === p.asc)).join("")}</select>
      <label>${t("level")} <input type="number" data-f="level" min="1" max="100" value="${p.level}" style="width:72px"></label></div>
      <div id="psum"></div><div class="modes" role="group">${["gear", "skill", "tree", "stat", "vs"].map((k) => `<button data-tab2="${k}" aria-pressed="${tab === k}">${t("plan_" + k)}</button>`).join("")}</div>`}`;
  if (p) sum();
}
function sum() {
  const p = cur(), r = pricePlan(p, S.items), k = keyStats(planLines(p, tree, S.items, findUnique), cls(p).s);
  $("#psum", root).innerHTML = `<div class="psum"><div><small class="dim">${t("planTotal")}</small><div class="total">${price(r.total)}</div>${r.missing ? `<small class="warn">${t("costMissing", r.missing)}</small>` : ""}</div>
    <dl>${[["st_life", `+${num(k.life)} · ${num(k.lifePct)}%`], ["st_fire", k.res[0] + "%"], ["st_cold", k.res[1] + "%"], ["st_light", k.res[2] + "%"], ["st_chaos", k.res[3] + "%"], ["Str / Dex / Int", k.att.map((x) => Math.round(x)).join(" / ")], ["st_spirit", num(k.spirit)], ["st_move", num(k.move) + "%"]].map(([a, b]) => `<div><dt>${t(a)}</dt><dd>${b}</dd></div>`).join("")}</dl></div>`;
}
function body() {
  const el = $("#pbody", root), p = cur();
  if (!p) { el.innerHTML = ""; return; }
  for (const b of root.querySelectorAll("[data-tab2]")) b.setAttribute("aria-pressed", b.dataset.tab2 === tab);
  if (tab === "tree") treeView(el, { tree, cls: cls(p), plan: p, onChange: () => { save(); sum(); } });
  else el.innerHTML = { gear, skill, stat, vs: versus }[tab]();
  if (tab === "gear") history();
}
const redraw = () => { const y = scrollY; save(); sum(); body(); scrollTo(0, y); };

// ---------- ของ ----------
const slotOf = (id) => id.startsWith("Jewel") ? cur().jewels[+id.slice(6) - 1] : cur().gear[id];
const kindOf = (id) => id.startsWith("Jewel") ? "jewel" : SLOTS.find(([s]) => s === id)[1];
function setSlot(id, g) {
  const p = cur();
  if (id.startsWith("Jewel")) { const i = +id.slice(6) - 1; if (g) p.jewels[i] = g; else p.jewels.splice(i, 1); } else if (g) p.gear[id] = g; else delete p.gear[id];
}
function gear() {
  const p = cur(), rows = [...SLOTS.map(([s]) => [s, p.gear[s]]), ...p.jewels.map((g, i) => [`Jewel ${i + 1}`, g])];
  const pr = pricePlan(p, S.items).rows;
  const row = ([s, g]) => {
    const r = g && pr.find((x) => x.slot === s);
    return `<tr class="item" data-slot="${s}" tabindex="0" aria-expanded="${edit?.slot === s}"><td class="dim small">${slotName(s)}</td><td>${!g ? `<span class="dim">${t("planPickItem")}</span>`
      : r.hit ? nameCell(r.hit) : `<span class="nm ${g.u ? "u" : "r"}">${esc(gt(g.n))}</span><br><small class="dim">${[g.b === g.n ? "" : esc(gt(g.b)), g.mods?.length ? `${g.mods.length} mod` : ""].filter(Boolean).join(" · ")}</small>`}</td>
      <td class="num price">${g ? r.v == null ? `<small class="warn">${t("planNoPrice")}</small>` : price(r.v) : ""}</td><td class="num opt">${r?.hit ? change(r.hit.ch) : ""}</td></tr>${edit?.slot === s ? `<tr class="more"><td colspan="4">${editor(s, g)}</td></tr>` : ""}`;
  };
  const extra = pr.filter((r) => r.slot === "runeSlot");
  return `${squireNote(p.skills.map((s) => s.n), p.extra?.length || 0)}<div class="scroll"><table class="gear"><tbody>${rows.map(row).join("")}</tbody></table></div><p><button data-act="jewel">${t("planAddJewel")}</button></p>
    ${extraForm()}
    ${p.extra?.length ? `<table><tbody>${p.extra.map((g, i) => { const r = pr.find((x) => x.slot === `Extra ${i + 1}`); return `<tr><td>${r.hit ? nameCell(r.hit) : `<span class="nm ${g.u ? "u" : "r"}">${esc(gt(g.n))}</span><br><small class="dim">${esc(gt(g.b))}</small>`}</td>
      <td class="num price">${r.hit ? price(r.v) : `<input type="number" min="0" step="any" data-xprice="${i}" value="${g.price ?? ""}" placeholder="div" style="width:90px" aria-label="${t("manual")}: ${esc(g.n)}">`}</td><td class="num"><button class="ghost" data-delx="${i}" aria-label="${t("remove")}: ${esc(g.n)}">✕</button></td></tr>`; }).join("")}</tbody></table>` : ""}
    <section><h3>${t("runeSlot")}</h3><div class="tools"><input list="runes" id="rune" placeholder="${t("planRune")}" aria-label="${t("planRune")}"><datalist id="runes">${S.items.filter((i) => ["Runes", "SoulCores", "Idols"].includes(i.cat)).map((i) => `<option value="${esc(i.n)}" label="${esc(gt(i.n))}">`).join("")}</datalist><button data-act="rune">${t("planAdd")}</button></div>
    ${extra.length ? `<table><tbody>${extra.map((r) => `<tr><td>${r.hit ? nameCell(r.hit) : esc(gt(r.n))}</td><td class="num"><input type="number" min="0" max="20" data-rune="${esc(r.n)}" value="${r.qty}" style="width:68px" aria-label="${t("amount")}: ${esc(r.n)}"></td><td class="num price">${price(r.v)}</td></tr>`).join("")}</tbody></table>` : ""}</section>
    <section><h3>${t("histTitle")}</h3><div id="phist" class="dim small">${t("histWait")}</div></section>`;
}
function editor(s, g) {
  const k = kindOf(s), canRare = !["flask", "charm", "jewel"].includes(k), u = edit.u;
  return `<div class="modes"><button data-kind="u" aria-pressed="${u}">Unique</button>${canRare ? `<button data-kind="r" aria-pressed="${!u}">Rare</button>` : ""}<span class="grow"></span>${g ? `<button class="ghost" data-act="clear">${t("planClear")}</button>` : ""}</div>
    ${u ? "" : rareTop(k, g)}<input type="search" id="eq" value="${esc(q)}" placeholder="${t(u ? "planFindU" : "simFind")}" aria-label="${t(u ? "planFindU" : "simFind")}" style="width:100%"><div id="elist">${editList()}</div>`;
}
function rareTop(k, g) {
  const cl = slotClasses(k), r = g && !g.u ? g : null, bases = C.bases.filter((b) => cl.includes(b.c)), imported = r?.mods.some((m) => !m.id);
  return `<div class="tools"><select id="ebase" aria-label="${t("simBase")}"><option value="">${t("planBase")}</option>${bases.map((b) => `<option value="${esc(b.n)}" ${r?.b === b.n ? "selected" : ""}>${esc(gt(b.n))}</option>`).join("")}</select>
      <label>${t("manual")} <input type="number" id="eprice" min="0" step="any" value="${r?.price ?? ""}" ${r ? "" : "disabled"}></label>${r && !imported && r.mods.length && !r.mods.some((m) => pool(r.b).find((f) => f.id === m.id)?.tree) ? `<button data-act="sim">${t("planSim")}</button>` : ""}</div>
    ${r?.mods.length ? `<ul class="emods">${r.mods.map((m, i) => `<li>${m.id ? tierPick(r, m, i) : `<span class="m">${esc(line(m.t))}</span>`} <button class="ghost" data-delmod="${i}" aria-label="${t("remove")}">✕</button></li>`).join("")}</ul>` : ""}`;
}
function tierPick(g, m, i) {
  const f = pool(g.b).find((x) => x.id === m.id); if (!f) return `<span class="m">${esc(line(m.t))}</span>`;
  return `<select data-tier="${i}" aria-label="Tier">${f.open.map((o) => `<option value="${o.tier}" ${o.tier === m.tier ? "selected" : ""}>T${o.tier} ${esc(line(o.m.t))}</option>`).join("")}</select>`;
}
function editList() {
  const s = edit.slot, g = slotOf(s), w = q.toLowerCase();
  if (edit.u) {
    const l = uniquesFor(kindOf(s), S.items, C.bases).filter((i) => (i.h || plain(hay(i.n, i.b, ...i.mods))).includes(plain(q))).sort((a, b) => b.v - a.v);
    return `<table><tbody>${l.slice(0, 40).map((i) => `<tr class="item" data-u="${esc(i.k)}" tabindex="0" title="${esc(i.mods.map(gt).join("\n"))}"><td>${nameCell(i)}</td><td class="num price">${price(i.v)}</td></tr>`).join("")}</tbody></table>${l.length > 40 ? `<p class="dim small">${t("planMore", l.length - 40)}</p>` : l.length ? "" : `<p class="dim">${t("none")}</p>`}`;
  }
  if (!g || g.u) return `<p class="dim">${t("planBaseFirst")}</p>`;
  const used = g.mods.filter((m) => m.id), fams = pool(g.b), x = new Set(used.flatMap((m) => fams.find((f) => f.id === m.id)?.x || []));
  return `<div class="two">${["p", "s"].map((sd) => { const full = used.filter((m) => m.id[0] === sd).length >= 3; return `<div><h3>${sd === "p" ? "Prefix" : "Suffix"}</h3>${fams.filter((f) => f.g === sd && hay(f.open[0].m.t).includes(w)).map((f) => `<button class="fam" data-fam="${esc(f.id)}" ${full || f.x.some((k) => x.has(k)) ? "disabled" : ""}>${esc(line(f.open[0].m.t))}${f.tree ? ` <small class="dim">${esc(sourceName(f.tree))}</small>` : ""}</button>`).join("") || "–"}</div>`; }).join("")}</div>`;
}
async function history() {
  const rows = pricePlan(cur(), S.items).rows, keys = [...new Set(rows.filter((r) => r.hit).map((r) => r.hit.k))], el = $("#phist", root);
  if (!keys.length) { el.textContent = t("histNone"); return; }
  try { hist = await api("history", { league: S.league, keys }); } catch { return; }
  if (el.isConnected) el.innerHTML = chart(totalHistory(rows, hist)) || t("histNone");
}

// ---------- สกิล ----------
function skill() {
  const p = cur(), lin = new Map(S.items.filter((i) => i.cat === "LineageSupportGems").map((i) => [i.n, i]));
  const chip = (n, si, i) => `<span class="gem ${lin.has(n) ? "u" : ""}">${esc(gt(n))}${lin.has(n) ? ` ${price(lin.get(n).v)}` : ""} <button class="ghost" data-delsup="${si},${i}" aria-label="${t("remove")}: ${esc(n)}">✕</button></span>`;
  return `<div class="tools"><input list="skills" id="skill" placeholder="${t("planSkill")}" aria-label="${t("planSkill")}"><datalist id="skills">${P.skills.map((s) => `<option value="${esc(s.n)}" label="${esc(gt(s.n))}">`).join("")}</datalist><button data-act="skill">${t("planAdd")}</button></div>
    <datalist id="sups">${P.supports.map((s) => `<option value="${esc(s)}" label="${esc(gt(s))}">`).join("")}</datalist>
    ${p.skills.map((s, i) => { const rec = (P.skills.find((x) => x.n === s.n)?.r || []).filter((r) => !s.sup.includes(r)).slice(0, 8); return `<section class="skill"><div class="row"><span class="nm">${esc(gt(s.n))}</span><span class="grow"></span><button class="ghost" data-delskill="${i}">${t("remove")}</button></div>
      <div>${s.sup.map((n, k) => chip(n, i, k)).join("")}</div>${s.sup.length < 5 ? `<div class="tools"><input list="sups" data-sup="${i}" placeholder="${t("planSup")}" aria-label="${t("planSup")}: ${esc(s.n)}"></div>${rec.length ? `<p class="small dim">${t("planRec")} ${rec.map((r) => `<button class="link" data-rec="${i}|${esc(r)}">${esc(gt(r))}</button>`).join(", ")}</p>` : ""}` : ""}</section>`; }).join("") || `<p class="dim">${t("planNoSkill")}</p>`}
    <p class="dim small">${t("planGemNote")}</p>`;
}

// ---------- รวม Stat ----------
function stat() {
  const l = sumLines(planLines(cur(), tree, S.items, findUnique)).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t));
  return `<p class="dim small">${t("planStatNote")}</p><div class="stats">${l.map((x) => `<div>${esc(gt(x.t))}${x.n > 1 ? ` <small class="dim">×${x.n}</small>` : ""}</div>`).join("") || `<p>${t("planNoStat")}</p>`}</div>`;
}

// ---------- เทียบ ----------
function versus() {
  const a = cur(), others = plans.filter((p) => p.id !== curId);
  if (!others.length) return `<p>${t("vsNeed")}</p>`;
  const b = others.find((p) => p.id === vs) || others[0], d = comparePlans(a, b, S.items);
  const cell = (g) => g ? `<span class="nm ${g.u ? "u" : "r"}">${esc(gt(g.n))}</span><br><small class="dim">${esc(gt(g.b))}</small>` : '<span class="dim">–</span>';
  const names = (l) => l.map((i) => tree.byId.get(i)).filter((n) => n && ["n", "k"].includes(n.k)).map((n) => esc(gt(n.n))).join(", ") || "–";
  return `<div class="tools"><label>${t("vsWith")} <select id="vs">${others.map((p) => `<option value="${p.id}" ${p === b ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label></div>
    <div class="dim">${t("vsCost", esc(b.name))}</div><div class="total">${price(d.cost)}</div>${d.missing ? `<p class="small warn">${t("costMissing", d.missing)}</p>` : ""}
    <div class="scroll"><table><thead><tr><th></th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead><tbody>
    <tr><td class="dim">${t("planTotal")}</td><td class="price">${price(d.totalA)}</td><td class="price">${price(d.totalB)}</td></tr>
    ${d.gear.map((r) => `<tr><td class="dim small">${slotName(r.slot)}</td><td>${cell(r.a)}</td><td>${cell(r.b)}</td></tr>`).join("")}
    <tr><td class="dim small">${t("vsGems")}</td><td class="small">${d.gemsA.map((n) => esc(gt(n))).join(", ") || "–"}</td><td class="small">${d.gemsB.map((n) => esc(gt(n))).join(", ") || "–"}</td></tr>
    <tr><td class="dim small">${t("vsNodes")}</td><td class="small">${names(d.nodesA)}</td><td class="small">${names(d.nodesB)}</td></tr></tbody></table></div><p class="dim small">${t("vsNote")}</p>`;
}

// ---------- เหตุการณ์ ----------
function addSkill() { const v = $("#skill", root).value.trim(), s = P.skills.find((x) => isName(x.n, v)); if (!s) { toast(t("planUnknown", v || "–")); return; } cur().skills.push({ n: s.n, sup: [] }); redraw(); }
function addSup(i, v) { const s = P.supports.find((x) => isName(x, v)), k = cur().skills[i]; if (!s) { toast(t("planUnknown", v)); return; } if (!k.sup.includes(s) && k.sup.length < 5) k.sup.push(s); redraw(); }
function onClick(e) {
  const el = e.target.closest("button, tr[data-u], tr[data-slot]"); if (!el || e.target.closest("a") || el.type === "submit" && el.form) return;
  const d = el.dataset, p = cur();
  if (d.act === "new") { addPlan(newPlan(p ? cls(p) : P.classes[0])); tab = "gear"; top(); body(); return; }
  if (!p) return;
  if (d.act === "copy") { addPlan({ ...structuredClone(p), name: t("planCopyName", p.name) }); top(); body(); }
  else if (d.act === "del") { if (!confirm(t("planDel", p.name))) return; plans = plans.filter((x) => x !== p); curId = plans[0]?.id || ""; resetUndo(); save(); top(); body(); }
  else if (d.tab2) { tab = d.tab2; edit = null; body(); }
  else if (d.u) { const i = S.byKey.get(d.u); setSlot(edit.slot, { u: true, n: i.n, b: i.b, cor: i.cor, mods: [], price: null }); edit = null; redraw(); }
  else if (d.slot) { edit = edit?.slot === d.slot ? null : { slot: d.slot, u: slotOf(d.slot) ? slotOf(d.slot).u : true }; q = ""; redraw(); }
  else if (d.kind) { edit.u = d.kind === "u"; q = ""; redraw(); }
  else if (d.delx) { p.extra.splice(+d.delx, 1); redraw(); }
  else if (d.act === "clear") { setSlot(edit.slot, null); edit = null; redraw(); }
  else if (d.act === "jewel") { p.jewels.push({ u: false, n: "Rare Jewel", b: "Jewel", mods: [], price: null }); edit = { slot: `Jewel ${p.jewels.length}`, u: true }; q = ""; redraw(); }
  else if (d.fam) { const g = slotOf(edit.slot), f = pool(g.b).find((x) => x.id === d.fam), o = f.open[0]; g.mods.push({ id: f.id, tier: o.tier, t: o.m.t }); redraw(); }
  else if (d.delmod) { slotOf(edit.slot).mods.splice(+d.delmod, 1); redraw(); }
  else if (d.act === "sim") { const g = slotOf(edit.slot); preset({ base: g.b, ilvl: ILVL, goal: g.mods.map((m) => ({ id: m.id, tier: m.tier })) }); dispatchEvent(new CustomEvent("goto", { detail: "sim" })); }
  else if (d.act === "rune") { const v = $("#rune", root).value.trim(), i = S.items.find((x) => ["Runes", "SoulCores", "Idols"].includes(x.cat) && isName(x.n, v)); if (!i) { toast(t("planUnknown", v || "–")); return; } const r = p.runes.find((x) => x.n === i.n); if (r) r.qty++; else p.runes.push({ n: i.n, qty: 1 }); redraw(); }
  else if (d.act === "skill") addSkill();
  else if (d.delskill) { p.skills.splice(+d.delskill, 1); redraw(); }
  else if (d.delsup) { const [a, b] = d.delsup.split(","); p.skills[a].sup.splice(+b, 1); redraw(); }
  else if (d.rec) { const k = d.rec.indexOf("|"); addSup(+d.rec.slice(0, k), d.rec.slice(k + 1)); }
}
function onChange(e) {
  const x = e.target, d = x.dataset, p = cur();
  if (x.id === "pick") { curId = x.value; edit = null; resetUndo(); save(); top(); body(); }
  else if (x.id === "vs") { vs = x.value; body(); }
  else if (d.f === "name") { p.name = x.value.trim() || ascName(p); save(); top(); body(); }
  else if (d.f === "level") { p.level = Math.min(100, Math.max(1, Math.round(+x.value) || 1)); save(); top(); body(); }
  else if (d.f) {      // เปลี่ยนคลาส/สาย: โหนดเดิมใช้ต่อไม่ได้
    const c = d.f === "cls" ? P.classes.find((k) => k.n === x.value) : cls(p), oldT = cls(p).asc.find((a) => a.i === p.asc)?.t;
    if (d.f === "cls") { if (c.r !== cls(p).r) p.nodes = []; p.cls = c.n; p.asc = c.asc[0].i; } else p.asc = x.value;
    const newT = c.asc.find((a) => a.i === p.asc).t;
    if (oldT !== newT) p.nodes = p.nodes.filter((i) => !tree.byId.get(i).a);
    resetUndo(); save(); top(); body();
  }
  else if (x.id === "ebase" && x.value) { const g = slotOf(edit.slot); setSlot(edit.slot, { u: false, n: x.value, b: x.value, cor: false, mods: [], price: g && !g.u ? g.price : null }); redraw(); }
  else if (x.id === "eprice") { slotOf(edit.slot).price = x.value === "" || +x.value < 0 ? null : +x.value; redraw(); }
  else if (d.xprice) { p.extra[+d.xprice].price = x.value === "" || +x.value < 0 ? null : +x.value; redraw(); }
  else if (d.tier) { const m = slotOf(edit.slot).mods[+d.tier], f = pool(slotOf(edit.slot).b).find((y) => y.id === m.id), o = f.open.find((y) => y.tier === +x.value); m.tier = o.tier; m.t = o.m.t; redraw(); }
  else if (d.rune) { const r = p.runes.find((y) => y.n === d.rune), n = Math.round(+x.value) || 0; if (n > 0) r.qty = n; else p.runes = p.runes.filter((y) => y !== r); redraw(); }
  else if (d.sup) addSup(+d.sup, x.value);
}
// ราคาใหม่: ไม่วาดทับตอนกำลังพิมพ์หรือเลือกของอยู่
export function update() {
  if (!P || !cur() || !$("#psum", root)) return;
  sum();
  if (tab !== "tree" && !edit && !document.activeElement?.closest?.("#pbody input, #pbody select, #pbody textarea")) body();
}
