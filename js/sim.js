// แท็บจำลองคราฟ: กดใช้ Orb เอง หรือให้จำลองหาวิธีที่ถูกสุด (กฎอยู่ใน craft.js)
import { $, S, api, esc, num, price, store } from "./core.js";
import { gt, hay } from "./gametext.js";
import { t } from "./i18n.js";
import { BONES, OMENS, ORBS, apply, canUse, catalystTags, count, essencesFor, fullPool, goalError, makePool, methodsFor, modText, newItem, omenFor, reroll, reveal, simulate, take, unknownItems } from "./craft.js";
import { BASELINE } from "./craftbase.js";
import { ESSENCES } from "./essences.js";
import { modList } from "./modlist.js";

const st = { cls: "Ring", base: "Sapphire Ring", ilvl: 82, mode: "play", goal: [], baseCost: 0, ...store.get("sim", {}) };
const CATS = ["Currency", "Ritual", "Essences", "Abyss", "Breach"];    // หมวดที่ใช้หาราคา Orb / Omen / กระดูก / Catalyst
// Omen จัดกลุ่มตามของที่มันไปเปลี่ยนผล
const GROUPS = [["exalt", "omExalt"], ["chaos", "omChaos"], ["annul", "omAnnul"], ["bone", "omBone"], ["essenceP", "omEss"], ["divine", "omDivine"], ["regal", "omRegal"], ["alchemy", "omAlch"]];
const NEWCATS = ["Currency", "Ritual", "Essences"];        // หมวดที่เฝ้าดูของคราฟใหม่
const CLASS_EN = { Warstaff: "Quarterstaff", TowerShield: "Tower Shield", CrestShield: "Crest Shield" };
let root, D = null, pool = [], essences = [], essPick = "", catPick = "", pending = null, item = newItem(), used = {}, spent = 0, omens = new Set(), undo = [], res = null, job = 0, q = "", all = false, prices = new Map(), icons = new Map();

const save = () => store.set("sim", st);
const priceOf = (n) => prices.get(n) ?? null;
const line = (s) => gt(s).split("\n").join(", ");
const fresh = () => { item = newItem(); item.imp = D.bases.find((b) => b.n === st.base).i.some((x) => /\(-?[\d.]+-/.test(x)) ? D.bases.find((b) => b.n === st.base).i.map(() => Math.random()) : null; used = {}; spent = 0; undo = []; };
function loadPrices() {
  const l = S.items.filter((i) => CATS.includes(i.cat));
  prices = new Map(l.map((i) => [i.n, i.v])); icons = new Map(l.map((i) => [i.n, i.img]));
}
const famOf = (id) => pool.find((f) => f.id === id) || pool.des.find((f) => f.id === id);
function setBase(name) {
  const b = D.bases.find((x) => x.n === name); if (!b) return false;
  st.base = b.n; st.cls = b.c;
  pool = fullPool(D.mods, b, st.ilvl);
  essences = essencesFor(b.c, pool, ESSENCES, D.items);
  st.goal = st.goal.filter((g) => famOf(g.id));
  fresh(); res = null; job++; save();
  return true;
}

// เปิดจากแท็บวางแผน Build: ตั้งฐานกับเป้าให้พร้อมจำลอง
export const preset = (p) => { pending = p; };

export async function render(el) {
  root = el; el.className = "page";
  el.innerHTML = `<p class="dim">${t("simLoading")}</p>`;
  let d;
  try { d = await api("craft"); } catch (e) { if (el.isConnected) el.innerHTML = `<p class="err">${esc(e.known ? e.message : t("offline"))}</p>`; return; }
  if (!el.isConnected) return;
  const reset = !D || D.stamp.date !== d.stamp.date || !pool.length;
  D = d; loadPrices();
  if (reset && !setBase(st.base)) setBase(D.bases[0].n);
  if (pending) { st.ilvl = pending.ilvl; st.goal = []; setBase(pending.base); st.goal = pending.goal.filter((g) => famOf(g.id)); st.mode = "plan"; pending = null; save(); }
  const u = unknownItems(D.items, BASELINE, S.items.filter((i) => NEWCATS.includes(i.cat)).map((i) => i.n), Object.keys(ESSENCES));
  const traded = new Set(S.items.map((i) => i.n));
  const list = (l) => esc(l.map(gt).join(", "));
  el.innerHTML = `${u.fresh.length ? `<p class="warn">${t("simFresh", list(u.fresh))}</p>` : ""}${u.changed.length ? `<p class="warn">${t("simChanged", list(u.changed))}</p>` : ""}
    <div class="tools" id="setup"></div><div class="modes" role="group"><button data-mode="mods">${t("simMods")}</button><button data-mode="play">${t("simPlay")}</button><button data-mode="plan">${t("simPlan")}</button></div><div id="sim"></div>
    <p class="dim small">${t("simOdds")}</p><p class="dim small">${t("simData", esc(D.stamp.patch), new Date(D.stamp.date * 1000).toLocaleDateString(document.documentElement.lang === "th" ? "th-TH" : "en-GB"))}</p>
    <details class="small dim"><summary>${t("simNot")}</summary><p>${list(u.unsupported.filter((n) => traded.has(n)))}</p></details>`;
  setup();
  $(".modes", el).onclick = (e) => { const b = e.target.closest("button"); if (b) { st.mode = b.dataset.mode; save(); body(); } };
  $("#sim", el).onclick = onClick;
  $("#sim", el).onchange = onChange;
  $("#sim", el).oninput = (e) => { if (e.target.id === "modq") { q = e.target.value; $("#modlist", root).innerHTML = mods(); }
    else if (e.target.id === "mq") { q = e.target.value; $("#fams", root).innerHTML = fams(); } };
  body();
}

function setup() {
  const cls = [...new Set(D.bases.map((b) => b.c))];
  const el = $("#setup", root);
  el.innerHTML = `<select id="cls" aria-label="${t("simClass")}">${cls.map((c) => `<option value="${c}" ${c === st.cls ? "selected" : ""}>${esc(gt(c) === c ? CLASS_EN[c] || c : gt(c))}</option>`).join("")}</select>
    <select id="base" aria-label="${t("simBase")}">${D.bases.filter((b) => b.c === st.cls).map((b) => `<option value="${esc(b.n)}" ${b.n === st.base ? "selected" : ""}>${esc(gt(b.n))}</option>`).join("")}</select>
    <label>${t("simIlvl")} <input type="number" id="ilvl" min="1" max="100" value="${st.ilvl}" style="width:76px"></label>`;
  el.onchange = (e) => {
    if (e.target.id === "cls") setBase(D.bases.filter((b) => b.c === e.target.value).at(-1).n);
    else if (e.target.id === "base") setBase(e.target.value);
    else { st.ilvl = Math.min(100, Math.max(1, Math.round(+e.target.value) || 82)); setBase(st.base); }
    setup(); body();
  };
}

function body() {
  for (const b of root.querySelectorAll(".modes button")) b.setAttribute("aria-pressed", b.dataset.mode === st.mode);
  $("#sim", root).innerHTML = st.mode === "mods" ? modPage() : st.mode === "play" ? play() : plan();
}

// ---------- mod ทั้งหมด ----------
const mods = () => modList(fullPool(D.mods, D.bases.find((b) => b.n === st.base), 100), st.ilvl, essences, q, all);
const modPage = () => `<div class="tools"><input type="search" id="modq" value="${esc(q)}" placeholder="${t("simFind")}" aria-label="${t("simFind")}"><button data-act="allmods">${t(all ? "modClose" : "modOpen")}</button></div><div id="modlist">${mods()}</div>`;

// ---------- กดคราฟเอง ----------
function itemTip() {
  const b = D.bases.find((x) => x.n === st.base), R = { n: "c", m: "m", r: "r" }[item.rarity];
  const mods = item.mods.toSorted((a, c) => a.fam.g.localeCompare(c.fam.g)), side = (m) => m.fam.g === "p" ? "Prefix" : "Suffix";
  const one = (m) => m.hid ? `<li class="des"><span class="dim small">${side(m)}</span> ${t("simHid")} ${item.offer ? "" : `<button data-open="${item.mods.indexOf(m)}">${t("simOpen")}</button>`}</li>`
    : `<li class="${m.des ? "des" : ""}"><span class="dim small">${side(m)} T${m.tier}</span> ${esc(line(modText(m)))}${m.locked ? ` <b class="warn small">${t("simLocked")}</b>` : ""}</li>`;
  return `<div class="tip ${R}"><header>${esc(gt(b.n))}</header>${b.i.length ? `<ul class="impl">${b.i.map((x, i) => `<li>${esc(line(item.imp ? modText({ m: { t: x }, roll: item.imp[i] }) : x))}</li>`).join("")}</ul>` : ""}
    <ul class="made">${mods.map(one).join("") || `<li class="dim">${t("simEmpty")}</li>`}</ul>
    <small class="dim">Prefix ${count(item, "p")} · Suffix ${count(item, "s")}${item.q ? ` · ${esc(gt(item.q.n))} 20%` : ""}</small>${item.dead ? `<p class="warn small">${t(item.dead === "sanct" ? "simSanct" : "simCorrupt")}</p>` : ""}</div>${offer()}`;
}
// เลือก mod 1 ใน 3 หลังเปิด
const offer = () => item.offer ? `<div class="offer"><b>${t("simChoose")}</b>${item.offer.list.map((m, i) => `<button class="fam" data-take="${i}"><small class="dim">${m.fam.d ? t("simOnly") : `T${m.tier}`}</small> ${esc(line(modText(m)))}</button>`).join("")}${item.offer.again ? `<button data-act="reroll">${t("simReroll")}</button>` : ""}</div>` : "";
function omenBox() {
  const mine = OMENS.filter((o) => (o.op !== "essenceP" || essences.some((e) => e.op === "essenceP")) && !(o.lich && pool.kind === "Rib") && !(o.cat && !["Ring", "Amulet"].includes(st.cls)));
  const row = (o) => `<label title="${esc(gt(D.items[o.name] || ""))}"><input type="checkbox" data-omen="${esc(o.name)}" ${omens.has(o.name) ? "checked" : ""}>${icons.get(o.name) ? `<img src="${esc(icons.get(o.name))}" alt="">` : ""}<span>${esc(gt(o.name).replace(/^(Omen of (the )?|ลางบอกเหตุ(แห่ง)?)/, ""))}<small>${t("om_" + omKey(o))} · ${priceOf(o.name) == null ? t("simNoPrice") : price(priceOf(o.name))}</small></span></label>`;
  const box = (l) => GROUPS.map(([op, key]) => { const g = l.filter((o) => (o.op === "reveal" ? "bone" : o.op) === op); return g.length ? `<h4>${t(key)}</h4><div class="omens">${g.map(row).join("")}</div>` : ""; }).join("");
  const sold = mine.filter((o) => priceOf(o.name) != null), rest = mine.filter((o) => priceOf(o.name) == null);
  return `<h3 id="omens">Omen</h3><p class="dim small">${t("simOmenNote")}</p>${box(sold)}${rest.length ? `<details ${rest.some((o) => omens.has(o.name)) ? "open" : ""}><summary class="dim small">${t("simOmenOld", rest.length)}</summary>${box(rest)}</details>` : ""}`;
}
// สรุปผลสั้น ๆ ของ Omen
const omKey = (o) => o.lich ? "lich" : ["twice", "lowest", "same", "cat", "light", "rot", "again", "bless", "sanct"].find((k) => o[k]) || (["chaos", "annul", "essenceP"].includes(o.op) ? "del" : o.op === "alchemy" ? "max" : "add") + o.side;
function play() {
  const btn = (o) => {
    const ok = canUse(o.op, item, pool, omenFor(o.op, [...omens]), o), p = priceOf(o.name);
    return `<button class="orbtn" data-orb="${esc(o.name)}" ${ok ? "" : "disabled"} title="${esc(gt(D.items[o.name] || o.name))}">${icons.get(o.name) ? `<img src="${esc(icons.get(o.name))}" alt="">` : ""}<span>${esc(gt(o.name))}<small>${p == null ? t("simNoPrice") : price(p)}</small></span></button>`;
  };
  const ess = essences.find((e) => e.name === essPick) || essences[0], eo = ess && omenFor(ess.op, [...omens]);
  const cats = ["Ring", "Amulet"].includes(st.cls) ? Object.keys(D.items).filter((n) => catalystTags(D.items[n])) : [];
  return `<div class="two sim"><div>${itemTip()}
      <p><button data-act="undo" ${undo.length ? "" : "disabled"}>${t("simUndo")}</button> <button data-act="reset">${t("simReset")}</button></p>
      <div class="dim">${t("simSpent")}</div><div class="total">${price(spent)}</div>
      <p class="small dim">${Object.entries(used).map(([n, c]) => `${esc(gt(n))} ×${c}`).join(", ")}</p>
      ${Object.keys(used).some((n) => priceOf(n) == null) ? `<p class="small warn">${t("simUnpriced", esc(Object.keys(used).filter((n) => priceOf(n) == null).map(gt).join(", ")))}</p>` : ""}</div>
    <div><p class="tools"><button data-act="omens">${t("simToOmen")}</button> <span class="small">${[...omens].map((n) => esc(gt(n))).join(", ")}</span></p><div class="orbs">${ORBS.map(btn).join("")}</div>
      <h3>${t("simBone")}</h3><p class="dim small">${t("simBoneNote")}</p><div class="orbs">${BONES.filter((b) => b.kind === pool.kind).map(btn).join("")}</div>
      ${cats.length ? `<h3>Catalyst</h3><p class="dim small">${t("simCatNote")}</p><div class="tools"><select id="cat" aria-label="Catalyst">${cats.map((n) => `<option value="${esc(n)}" ${n === catPick ? "selected" : ""}>${esc(gt(n))}</option>`).join("")}</select><button data-act="cat" ${item.dead || item.offer ? "disabled" : ""}>${t("simCat")}</button></div>` : ""}
      ${ess ? `<h3>Essence</h3><div class="tools"><select id="ess" aria-label="Essence">${essences.map((e) => `<option value="${esc(e.name)}" ${e === ess ? "selected" : ""}>${esc(gt(e.name))}</option>`).join("")}</select>
        <button data-ess="${esc(ess.name)}" ${canUse(ess.op, item, pool, eo, ess.mods) ? "" : "disabled"}>${t("simUse")} ${priceOf(ess.name) == null ? `<small>${t("simNoPrice")}</small>` : price(priceOf(ess.name))}</button></div>
        <p class="small m">${ess.mods.map((m) => esc(line(m.m.t))).join(" / ")} <span class="dim">${t(ess.op === "essence" ? "simEssMagic" : "simEssRare")}</span></p>` : ""}
      ${omenBox()}</div></div>`;
}
function useOrb(name) {
  const o = [...ORBS, ...BONES, ...essences].find((x) => x.name === name), om = omenFor(o.op, [...omens]);
  act(() => apply(o.op, item, pool, { min: o.min || 0, omens: om, mods: o.op === "bone" ? o : o.mods }), [name], om);
}
// ทำ 1 ขั้น: จำสถานะก่อนหน้าไว้ย้อนกลับ แล้วคิดค่าของกับ Omen ที่ถูกใช้
function act(play, names, om) {
  const before = { item: { ...item, mods: item.mods.map((m) => ({ ...m })) }, used: { ...used }, spent, omens: new Set(omens) };
  if (!play()) return;
  undo.push(before); if (undo.length > 100) undo.shift();
  for (const n of [...names, ...om.map((x) => x.name)]) { used[n] = (used[n] || 0) + 1; spent += priceOf(n) || 0; }
  for (const x of om) omens.delete(x.name);
}

// ---------- หาวิธีที่ถูกสุด ----------
const goalMods = () => st.goal.map((g) => ({ g, f: famOf(g.id) }));
const fams = () => ["p", "s"].map((side) => `<div><h3>${side === "p" ? "Prefix" : "Suffix"}</h3>${[...pool, ...pool.des].filter((f) => f.g === side && hay(f.open[0].m.t).includes(q.toLowerCase()))
  .map((f) => `<button class="fam ${f.d ? "des" : ""}" data-fam="${esc(f.id)}" aria-pressed="${st.goal.some((g) => g.id === f.id)}">${esc(line(f.open[0].m.t))}${f.d ? ` <small class="dim">${t("simOnly")}</small>` : ""}</button>`).join("") || "–"}</div>`).join("");
function plan() {
  return `<section><h3>${t("simGoal")}</h3>${st.goal.length ? `<table class="goal"><tbody>${goalMods().map(({ g, f }) => `<tr><td class="dim small">${f.g === "p" ? "Prefix" : "Suffix"}</td>
      <td><select data-goal="${esc(f.id)}" aria-label="${t("simTier")}">${f.tiers.map((m, i) => `<option value="${i + 1}" ${g.tier === i + 1 ? "selected" : ""} ${m.l > st.ilvl ? "disabled" : ""}>${t("simTierUp", i + 1, i + 1 === f.tiers.length)} ${esc(line(m.t))}${m.l > st.ilvl ? ` (ilvl ${m.l})` : ""}</option>`).join("")}</select></td>
      <td><button class="ghost" data-fam="${esc(f.id)}">${t("remove")}</button></td></tr>`).join("")}</tbody></table>` : `<p class="dim">${t("simPick")}</p>`}
    <div class="tools"><label>${t("simBaseCost")} <input type="number" id="bcost" min="0" step="any" value="${st.baseCost}"></label><button class="main" data-act="run">${t("simRun")}</button></div><div id="res">${results()}</div></section>
    <section><input type="search" id="mq" value="${esc(q)}" placeholder="${t("simFind")}" aria-label="${t("simFind")}" style="width:100%"><div class="two" id="fams">${fams()}</div></section>`;
}
function results() {
  if (!res) return "";
  if (res.err) return `<p class="err">${t(res.err)}</p>`;
  const ok = res.rows.filter((r) => r.enough && !r.missing.length).sort((a, b) => a.avg - b.avg), hard = res.rows.filter((r) => !ok.includes(r));
  const name = (r) => { const m = r.m; return `${m.ess ? `${esc(gt(m.ess))}: ` : ""}${t("m_" + m.kind)}${m.lv == null || (m.ess && st.goal.length < 2) ? "" : ` · ${t("simLv" + m.lv)}`}`; };
  const row = (r, i) => `<tr><td><b>${name(r)}</b>${i || res.busy ? "" : ` <span class="up small">${t("simBest")}</span>`}<br><small class="dim">${r.used.map((u) => `${esc(gt(u.name))} ×${num(u.n)}`).join(", ")}</small></td>
      <td class="num price">${price(r.avg)}</td><td class="num opt">${price(r.median)}</td><td class="num opt">${price(r.p90)}</td><td class="num">${num(r.bases)}</td></tr>`;
  const table = (l) => `<div class="scroll"><table><thead><tr><th>${t("simMethod")}</th><th class="num">${t("simAvg")}</th><th class="num opt">${t("simMedian")}</th><th class="num opt">${t("simP90")}</th><th class="num">${t("simBases")}</th></tr></thead><tbody>${l.join("")}</tbody></table></div>`;
  const rows = ok.map(row);
  return `${res.busy ? `<p class="dim">${t("simBusy")}</p>` : ""}${rows.length ? table(rows.slice(0, 8)) : ""}${rows.length > 8 && !res.busy ? `<details><summary class="dim">${t("simMore", rows.length - 8)}</summary>${table(rows.slice(8))}</details>` : ""}
    ${hard.length && !res.busy ? `<p class="dim small">${hard.map((r) => `${name(r)}: ${r.missing.length ? t("simMissing", esc(r.missing.map(gt).join(", "))) : t("simHard", r.wins)}`).join("<br>")}</p>` : ""}`;
}
async function run() {
  const mine = ++job, err = goalError(st.goal, pool);
  res = err ? { err } : { rows: [], busy: true };
  const paint = () => { const el = $("#res", root); if (el) el.innerHTML = results(); };
  paint(); if (err) return;
  const list = methodsFor(st.goal, pool, essences, priceOf), ms = Math.min(350, 8000 / list.length);
  for (const m of list) {
    await new Promise((r) => setTimeout(r, 15));        // ให้หน้าจอไม่ค้างระหว่างจำลอง
    if (mine !== job) return;
    res.rows.push({ ...simulate(m, pool, st.goal, priceOf, { baseCost: st.baseCost, essences, ms }), m });
    paint();
  }
  res.busy = false; paint();
}

function onClick(e) {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.act === "omens") { $("#omens", root).scrollIntoView({ block: "start" }); return; }
  if (b.dataset.act === "allmods") { all = !all; body(); return; }
  if (b.dataset.orb || b.dataset.ess) useOrb(b.dataset.orb || b.dataset.ess);
  else if (b.dataset.open) { const om = omenFor("reveal", [...omens]); act(() => reveal(item, +b.dataset.open, pool, { again: om.length > 0 }), [], om); }
  else if (b.dataset.take) act(() => { take(item, +b.dataset.take); return true; }, [], []);
  else if (b.dataset.act === "reroll") act(() => reroll(item, pool), [], []);
  else if (b.dataset.act === "cat") { const n = $("#cat", root).value; act(() => { item.q = { n, k: catalystTags(D.items[n]) }; return true; }, [], []); }
  else if (b.dataset.act === "undo") ({ item, used, spent, omens } = undo.pop());
  else if (b.dataset.act === "reset") fresh();
  else if (b.dataset.act === "run") { run(); return; }
  else if (b.dataset.fam) {
    const id = b.dataset.fam, f = famOf(id);
    st.goal = st.goal.some((g) => g.id === id) ? st.goal.filter((g) => g.id !== id) : [...st.goal, { id, tier: Math.max(f.open[0].tier, Math.min(3, f.tiers.length)) }];
    res = null; job++; save();
  }
  const y = scrollY; body(); scrollTo(0, y);
}
function onChange(e) {
  const d = e.target.dataset;
  if (d.omen) { if (e.target.checked) omens.add(d.omen); else omens.delete(d.omen); body(); }
  else if (e.target.id === "cat") catPick = e.target.value;
  else if (e.target.id === "ess") { essPick = e.target.value; body(); }
  else if (d.goal) { st.goal.find((g) => g.id === d.goal).tier = +e.target.value; res = null; job++; save(); $("#res", root).innerHTML = ""; }
  else if (e.target.id === "bcost") { st.baseCost = Math.max(0, +e.target.value || 0); res = null; job++; save(); $("#res", root).innerHTML = ""; }
}

// ราคาใหม่จาก poe.ninja: คิดยอดที่ใช้ไปและผลจำลองใหม่ให้ตรงราคาล่าสุด
export function update() {
  if (!D || !$("#sim", root)) return;
  loadPrices();
  spent = Object.entries(used).reduce((a, [n, c]) => a + (priceOf(n) || 0) * c, 0);
  if (st.mode === "play") body(); else if (res && !res.err) run();
}
