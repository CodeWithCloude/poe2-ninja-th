// แท็บจำลองคราฟ: กดใช้ Orb เอง หรือให้จำลองหาวิธีที่ถูกสุด (กฎอยู่ใน craft.js)
import { $, S, api, esc, num, price, store, toast } from "./core.js";
import { gt, hay, th } from "./gametext.js";
import { t } from "./i18n.js";
import { AUTO, BONES, OMENS, ORBS, apply, canUse, catalystTags, count, essencesFor, every, fullPool, goalError, learn, limit, makePool, methodsFor, modText, newItem, omenFor, reroll, reveal, simulate, take, unknownItems } from "./craft.js";
import { newRules, readRule } from "./craftauto.js";
import { BASELINE } from "./craftbase.js";
import { PLUS, fitsClass, foreseen, markable, marked, plusFor, putMark, reforge } from "./craftplus.js";
import { ESSENCES } from "./essences.js";
import { LIQUIDS } from "./liquids.js";
import { canAdd, addList, editor } from "./itemedit.js";
import { allFams, identify, pack, readItem, unpack } from "./itemtext.js";
import { LORD, modList } from "./modlist.js";
import { boosted, outcomes } from "./outcome.js";

const st = { cls: "Ring", base: "Sapphire Ring", ilvl: 82, mode: "play", goal: [], baseCost: 0, ...store.get("sim", {}) };
// Omen จัดกลุ่มตามของที่มันไปเปลี่ยนผล
const GROUPS = [["exalt", "omExalt"], ["chaos", "omChaos"], ["annul", "omAnnul"], ["bone", "omBone"], ["essenceP", "omEss"], ["divine", "omDivine"], ["regal", "omRegal"], ["alchemy", "omAlch"], ["vaal", "omVaal"]];
const table = () => ({ ...D.extra, ...ESSENCES, ...LIQUIDS });      // extra = ของใหม่ที่เซิร์ฟเวอร์ดึงมาเอง (guaranteed.py)
const NEWCATS = ["Currency", "Ritual", "Essences"];        // หมวดที่เฝ้าดูของคราฟใหม่
const CLASS_EN = { Warstaff: "Quarterstaff", TowerShield: "Tower Shield", CrestShield: "Crest Shield" };
let root, D = null, pool = [], essences = [], essPick = "", catPick = "", pending = null, item = newItem(), used = {}, spent = 0, omens = new Set(), undo = [], res = null, job = 0, bloods = 0, q = "", all = false, peek = "", sight = null, editing = false, edq = "", fams100 = [], incoming = null, prices = new Map(), icons = new Map();

const save = () => store.set("sim", st);
const priceOf = (n) => prices.get(n) ?? null;
const line = (s) => gt(s).split("\n").join(", ");
const fresh = () => { item = newItem(pool); sight = null; item.imp = D.bases.find((b) => b.n === st.base).i.some((x) => /\(-?[\d.]+-/.test(x)) ? D.bases.find((b) => b.n === st.base).i.map(() => Math.random()) : null; used = {}; spent = 0; undo = []; };
function loadPrices() {
  const l = S.items.filter((i) => i.cnt == null);      // ทุกหมวดที่แลกในหน้าค้าเงินตรา ไม่รวม Unique
  prices = new Map(l.map((i) => [i.n, i.v])); icons = new Map(l.map((i) => [i.n, i.img]));
}
const famOf = (id) => every(pool).find((f) => f.id === id);
function setBase(name) {
  const b = D.bases.find((x) => x.n === name); if (!b) return false;
  st.base = b.n; st.cls = b.c;
  pool = fullPool(D.mods, b, st.ilvl, D); bloods = fullPool([], b, 100, D).blood.length;
  essences = essencesFor(b.c, pool, table(), D.items, b.n);
  st.goal = st.goal.filter((g) => famOf(g.id));
  fresh(); res = null; job++; save();
  return true;
}

// ทุก mod ที่ใส่เองได้บนฐานนี้ ทุกแหล่งและทุก Tier
function allMods() {
  const b = D.bases.find((x) => x.n === st.base);
  if (fams100.base !== b.n) { const p = fullPool(D.mods, b, 100, D); fams100 = Object.assign(allFams(p, essencesFor(b.c, p, table(), D.items, b.n)), { base: b.n, pool: p }); }
  return fams100;
}
// ให้ mod ชี้ชนิดเดียวกับ pool ที่ใช้สุ่ม (รู้ว่า Tier ไหนออกได้ที่ Item Level นี้)
const link = (it) => { const by = new Map([...every(pool), ...(pool.tree || []), ...(pool.blood || [])].map((f) => [f.id, f])); for (const m of it.mods) m.fam = by.get(m.fam.id) || m.fam; return it; };
const keep = () => { if (!item.offer && !item.pick && !item.mods.some((m) => m.hid || m.mark)) store.set("simItem", item.mods.length || item.rarity !== "n" ? pack(st.base, st.ilvl, item) : null); };
function put(d) {
  st.ilvl = Math.min(100, Math.max(1, Math.round(+d.ilvl) || 82)); if (!setBase(d.base)) return false;
  item = link(unpack(d, allMods(), item)); return true;
}
// ไอเทมจาก Ctrl+C (แท็บแคปจอหรือหน้าต่างเล็ก)
export const load = (d) => { incoming = d; };

// เปิดจากแท็บวางแผน Build: ตั้งฐานกับเป้าให้พร้อมจำลอง
export const preset = (p) => { pending = p; };

export async function render(el) {
  root = el; el.className = "page";
  el.innerHTML = `<p class="dim">${t("simLoading")}</p>`;
  let d;
  try { d = await api("craft"); } catch (e) { if (el.isConnected) el.innerHTML = `<p class="err">${esc(e.known ? e.message : t("offline"))}</p>`; return; }
  if (!el.isConnected) return;
  const reset = !D || D.stamp.date !== d.stamp.date || !pool.length || Object.keys(D.extra || {}).length !== Object.keys(d.extra || {}).length;
  D = d; loadPrices(); if (reset) fams100 = [];
  if (reset) { const old = store.get("simItem", null); if (!(old && old.base === st.base && old.ilvl === st.ilvl && put(old)) && !setBase(st.base)) setBase(D.bases[0].n); }
  if (incoming) { const x = incoming; incoming = null; if (put(x)) { st.mode = "play"; editing = false; save(); } }
  if (pending) { st.ilvl = pending.ilvl; st.goal = []; setBase(pending.base); st.goal = pending.goal.filter((g) => famOf(g.id)); st.mode = "plan"; pending = null; save(); }
  const u = unknownItems(D.items, BASELINE, S.items.filter((i) => NEWCATS.includes(i.cat)).map((i) => i.n), Object.keys(table()));
  // ของใหม่หรือคำอธิบายที่เปลี่ยน: อ่านกฎจากคำอธิบายเอง อ่านไม่ออกค่อยเตือน
  const hand = [...ORBS, ...OMENS, ...BONES, ...PLUS], gist = (d) => JSON.stringify(readRule(d)), moved = u.changed.filter((n) => gist(D.items[n]) !== gist(BASELINE[n]) || !readRule(D.items[n])), got = newRules(D.items, [...u.fresh, ...moved]);
  learn(got, hand); u.fresh = u.fresh.filter((n) => !got.read.includes(n)); u.changed = moved.filter((n) => !got.read.includes(n));
  const traded = new Set(S.items.map((i) => i.n));
  const list = (l) => esc(l.map(gt).join(", "));
  u.fresh = u.fresh.filter((n) => !(D.extra || {})[n] && !catalystTags(D.items[n]));      // ของใหม่ที่ใช้กฎเดิมได้ ใช้งานได้เลย ไม่ต้องเตือน
  el.innerHTML = `${u.fresh.length ? `<p class="warn">${t("simFresh", list(u.fresh))}</p>${unknown(u.fresh)}` : ""}${got.read.length ? `<p class="up">${t("simLearn", list(got.read))}</p>` : ""}${u.changed.length ? `<p class="warn">${t("simChanged", list(u.changed))}</p>` : ""}
    <div class="tools" id="setup"></div><div class="modes" role="group"><button data-mode="mods">${t("simMods")}</button><button data-mode="play">${t("simPlay")}</button><button data-mode="plan">${t("simPlan")}</button></div><div id="sim"></div>
    <p class="dim small">${t("simOdds")}</p><p class="dim small">${t("simData", esc(D.stamp.patch), new Date(D.stamp.date * 1000).toLocaleDateString(document.documentElement.lang === "th" ? "th-TH" : "en-GB"))}</p>
    <details class="small dim"><summary>${t("simNot")}</summary>${unknown(u.unsupported.filter((n) => traded.has(n)))}</details>`;
  setup();
  $(".modes", el).onclick = (e) => { const b = e.target.closest("button"); if (b) { st.mode = b.dataset.mode; save(); body(); } };
  $("#sim", el).onclick = onClick;
  $("#sim", el).onchange = onChange;
  $("#sim", el).oninput = (e) => { if (e.target.id === "modq") { q = e.target.value; $("#modlist", root).innerHTML = mods(); }
    else if (e.target.dataset.edroll) { const m = item.mods[+e.target.dataset.edroll]; m.roll = +e.target.value / 100; m.rolls = null; $(`[data-edtext="${e.target.dataset.edroll}"]`, root).textContent = line(modText(m)); }
    else if (e.target.id === "edq") { edq = e.target.value; $("#edlist", root).innerHTML = addList(item, allMods(), edq); }
    else if (e.target.id === "mq") { q = e.target.value; $("#fams", root).innerHTML = fams(); } };
  body();
}

// ของที่ยังจำลองไม่ได้: รวมชิ้นที่ผลเหมือนกัน บอกว่ามันทำอะไรตามคำอธิบายในเกม
function unknown(names) {
  const by = new Map(); for (const n of names) by.set(D.items[n], [...(by.get(D.items[n]) || []), n]);
  return `<table class="unk"><tbody>${[...by].map(([d, l]) => `<tr><td>${l.map((n) => `${esc(gt(n))} <span class="price">${priceOf(n) == null ? "" : price(priceOf(n))}</span>`).join("<br>")}</td><td>${esc(line(d || ""))}</td></tr>`).join("")}</tbody></table>`;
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
  keep();
  for (const b of root.querySelectorAll(".modes button")) b.setAttribute("aria-pressed", b.dataset.mode === st.mode);
  $("#sim", root).innerHTML = st.mode === "mods" ? modPage() : st.mode === "play" ? play() : plan();
}

// ---------- mod ทั้งหมด ----------
const mods = () => modList(fullPool(D.mods, D.bases.find((b) => b.n === st.base), 100, D), st.ilvl, essences, q, all);
const modPage = () => `<div class="tools"><input type="search" id="modq" value="${esc(q)}" placeholder="${t("simFind")}" aria-label="${t("simFind")}"><button data-act="allmods">${t(all ? "modClose" : "modOpen")}</button></div><div id="modlist">${mods()}</div>`;

// ---------- ออก mod อะไรได้บ้าง ----------
const ask = (n) => `<button class="ask" data-peek="${esc(n)}" aria-expanded="${peek === n}" aria-label="${t("outWhat")}: ${esc(gt(n))}" title="${t("outWhat")}">?</button>`;
const tierSpan = (l) => l.length > 1 ? `T${l[0].tier}–T${l.at(-1).tier}` : `T${l[0].tier}`;
const pct = (p) => `≈${num(p * 100)}%`;
function peekBox() {
  const cat = D.items[peek] && catalystTags(D.items[peek], !!pool.cap), o = [...ORBS, ...OMENS, ...BONES, ...PLUS, ...AUTO, ...essences].find((x) => x.name === peek); if (!cat && !o) return "";
  const head = `<header><b>${esc(gt(peek))}</b><button class="ghost" data-peek="${esc(peek)}" aria-label="${t("findClose")}">✕</button></header>${D.items[peek] ? `<p class="small">${esc(line(D.items[peek]))}</p>` : ""}`;
  const mod = (r) => `<div class="mod ${r.only ? "des" : ""}"><span class="m">${esc(line(r.tiers[0].m.t))}</span> <small class="dim">${[r.f.h ? LORD[r.f.h] : r.f.odd ? "Otherworldly" : "", r.only ? "" : tierSpan(r.tiers), r.p == null ? "" : pct(r.p)].filter(Boolean).join(" · ")}</small></div>`;
  const cols = (rows, f) => `<div class="two">${["p", "s"].map((g) => { const l = rows.filter((r) => r.g === g); return l.length ? `<div><h4>${g === "p" ? "Prefix" : "Suffix"}</h4>${f(l)}</div>` : ""; }).join("")}</div>`;
  if (cat) { const l = boosted(D.items[peek], pool); return `<div class="peek">${head}<p class="small dim">${t("outCat", l.length)}</p>${cols(l.map((f) => ({ f, g: f.g, tiers: f.open })), (x) => x.map(mod).join(""))}</div>`; }
  const r = outcomes(o, item, pool, [...omens]), bone = r.op === "bone";
  const gone = r.lose.length ? `<h4>${r.op === "fracture" ? t("outLock") : o.del?.n > 1 ? t("outLoseN", Math.min(o.del.n, r.lose.length)) : t("outLose")}</h4>${r.lose.map((x) => `<div class="mod"><span class="m">${x.m.hid ? t("simHid") : esc(line(modText(x.m)))}</span> <small class="dim">${pct(x.p)}</small></div>`).join("")}` : "";
  const side = (l) => { const a = l.filter((x) => x.only), b = l.filter((x) => !x.only); return `${a.length ? `<p class="small dim">${t("outSure")}</p>${a.map(mod).join("")}` : ""}${b.length ? a.length ? `<details><summary class="small dim">${t("outRest", b.length)}</summary>${b.map(mod).join("")}</details>` : b.map(mod).join("") : ""}`; };
  const add = r.add.length ? `<p class="small dim">${t(r.own ? "outOwn" : "outNew")} · ${t(bone ? "outBone" : r.op === "mark" ? "outMark" : "outChance")}${o.odd ? ` · ${t("outOdd")}` : ""}</p>${o.same && !r.own ? `<p class="small warn">${t("outSame")}</p>` : ""}${cols(r.add, side)}` : "";
  const txt = (x) => esc(line(x.m ? modText(x.m) : x.t)), ups = r.ups.length ? `<h4>${t("outUps")}</h4>${r.ups.map((x) => `<div class="mod"><span class="dim">${txt(x.from)}</span> → <span class="m">${txt(x.to)}</span>${x.p == null ? "" : ` <small class="dim">${pct(x.p)}</small>`}</div>`).join("")}` : "";
  const odds = r.odds.length ? `<h4>${t("outOdds")}</h4>${r.odds.filter(([, p]) => p > 0).map(([k, p]) => `<div class="mod">${t("vaal_" + k)} <small class="dim">${pct(p)}</small></div>`).join("")}${r.ench.length ? `<h4>${t("outEnch")}</h4>${r.ench.map((x) => `<div class="mod"><span class="m">${esc(line(x.e.t))}</span> <small class="dim">${pct(x.p)}</small></div>`).join("")}` : ""}` : "";
  const none = r.op.startsWith("essence") && !r.own && item.mods.some((m) => m.crafted) ? t("outCrafted") : r.op === "lock" ? t("outLockNote") : r.op === "flux" && !ups ? t("outFlux") : r.op === "mark" && o.up && !ups ? t("outUpNone") : r.op === "divine" ? t("outRoll") : ["annul", "fracture", "essenceP"].includes(r.op) && !gone ? t("outNoLose") : !gone && !add && !ups && !odds ? t("outNone") : "";
  return `<div class="peek">${head}${none ? `<p class="small dim">${none}</p>` : ""}${odds}${ups}${gone}${add}</div>`;
}
const withPeek = (names, html) => html + (names.includes(peek) ? peekBox() : "");

// ---------- กดคราฟเอง ----------
function itemTip() {
  const b = D.bases.find((x) => x.n === st.base), R = { n: "c", m: "m", r: "r" }[item.rarity];
  const mods = item.mods.toSorted((a, c) => a.fam.g.localeCompare(c.fam.g)), side = (m) => m.fam.g === "p" ? "Prefix" : "Suffix";
  const one = (m) => m.mark && !m.mark.up ? `<li class="mark"><span class="dim small">${side(m)}</span> ${t(m.mark.blood ? "markBlood" : m.mark.min >= 50 ? "markPerfect" : m.mark.min ? "markGreater" : "markPlain")}</li>` : m.hid ? `<li class="des"><span class="dim small">${side(m)}</span> ${t("simHid")} ${item.offer ? "" : `<button data-open="${item.mods.indexOf(m)}">${t("simOpen")}</button>`}</li>`
    : `<li class="${m.des ? "des" : ""}"><span class="dim small">${side(m)} T${m.tier}</span> ${esc(line(modText(m)))}${m.crafted ? ` <span class="dim small">Crafted</span>` : ""}${m.locked ? ` <b class="warn small">${t("simLocked")}</b>` : ""}${m.mark ? ` <b class="warn small">${t("markUp")}</b>` : ""}</li>`;
  return `<div class="tip ${R}"><header>${esc(gt(b.n))}</header>${item.ench ? `<ul class="impl ench">${item.ench.map((e) => `<li>${esc(line(modText({ m: { t: e.t }, roll: e.roll })))}</li>`).join("")}</ul>` : ""}${b.i.length ? `<ul class="impl">${b.i.map((x, i) => `<li>${esc(line(item.imp ? modText({ m: { t: x }, roll: item.imp[i] }) : x))}</li>`).join("")}</ul>` : ""}
    <ul class="made">${mods.map(one).join("") || `<li class="dim">${t("simEmpty")}</li>`}</ul>
    <small class="dim">Prefix ${count(item, "p")} · Suffix ${count(item, "s")}${item.q ? ` · ${esc(gt(item.q.n))} 20%` : ""}</small>${item.sock ? ` · ${t("vaal_socket")}` : ""}${item.dead ? `<p class="warn small">${item.vaal && item.dead !== "gone" && !item.twice ? `${t("vaal_" + item.vaal)} · ` : ""}${t({ sanct: "simSanct", gone: "simGone" }[item.dead] || "simCorrupt")}</p>` : ""}${item.fore != null ? `<p class="small up">${t("foreOn")}</p>` : ""}</div>${offer()}${choose()}`;
}
// เลือก mod 1 ใน 3 หลังเปิด
const offer = () => item.offer ? `<div class="offer"><b>${t("simChoose")}</b>${item.offer.list.map((m, i) => `<button class="fam" data-take="${i}"><small class="dim">${m.fam.d ? t("simOnly") : `T${m.tier}`}</small> ${esc(line(modText(m)))}</button>`).join("")}${item.offer.again ? `<button data-act="reroll">${t("simReroll")}</button>` : ""}</div>` : "";
// เลือก mod ที่จะทำเครื่องหมาย / กด Reforge / ดูผลล่วงหน้าของ Hinekora's Lock
const choose = () => item.pick ? `<div class="offer"><b>${t("markChoose")}</b>${markable(item, item.pick).map((m) => `<button class="fam" data-mark="${item.mods.indexOf(m)}"><small class="dim">${m.fam.g === "p" ? "Prefix" : "Suffix"} T${m.tier}</small> ${esc(line(modText(m)))}</button>`).join("")}</div>`
  : marked(item).length ? `<p><button class="main" data-act="reforge">${t("markGo", marked(item).length)}</button> <span class="small dim">${t("markMore")}</span></p>`
  : sight ? `<div class="offer"><b>${t("foreSee", esc(gt(sight.name)))}</b><ul class="made">${sight.item.mods.map((m) => `<li>${m.hid ? t("simHid") : esc(line(modText(m)))}</li>`).join("")}</ul>${sight.item.dead ? `<p class="warn small">${sight.item.ench ? sight.item.ench.map((e) => esc(line(modText({ m: { t: e.t }, roll: e.roll })))).join(", ") : ""} ${t({ gone: "simGone" }[sight.item.dead] || "simCorrupt")}</p>` : ""}<button data-act="foreYes">${t("foreYes")}</button> <button data-act="foreNo">${t("foreNo")}</button></div>` : "";
function omenBox() {
  const mine = OMENS.filter((o) => (o.op !== "essenceP" || essences.some((e) => e.op === "essenceP")) && !(o.lich && ["Rib", "Cranium"].includes(pool.kind)) && !(o.cat && !pool.cap && !["Ring", "Amulet"].includes(st.cls)));
  const row = (o) => `<div class="cell"><label title="${esc(gt(D.items[o.name] || ""))}"><input type="checkbox" data-omen="${esc(o.name)}" ${omens.has(o.name) ? "checked" : ""}>${icons.get(o.name) ? `<img src="${esc(icons.get(o.name))}" alt="">` : ""}<span>${esc(gt(o.name).replace(/^(Omen of (the )?|ลางบอกเหตุ(แห่ง)?)/, ""))}<small>${t("om_" + omKey(o), LORD[o.lich])} · ${priceOf(o.name) == null ? t("simNoPrice") : price(priceOf(o.name))}</small></span></label>${ask(o.name)}</div>`;
  const box = (l) => GROUPS.map(([op, key]) => { const g = l.filter((o) => (o.op === "reveal" ? "bone" : o.op) === op); return g.length ? withPeek(g.map((o) => o.name), `<h4>${t(key)}</h4><div class="omens">${g.map(row).join("")}</div>`) : ""; }).join("");
  const sold = mine.filter((o) => priceOf(o.name) != null), rest = mine.filter((o) => priceOf(o.name) == null);
  return `<h3 id="omens">Omen</h3><p class="dim small">${t("simOmenNote")}</p>${box(sold)}${rest.length ? `<details ${rest.some((o) => omens.has(o.name) || o.name === peek) ? "open" : ""}><summary class="dim small">${t("simOmenOld", rest.length)}</summary>${box(rest)}</details>` : ""}`;
}
// สรุปผลสั้น ๆ ของ Omen
const omKey = (o) => o.lich ? "lich" : ["twice", "lowest", "same", "cat", "light", "rot", "again", "bless", "sanct", "change"].find((k) => o[k]) || (["chaos", "annul", "essenceP"].includes(o.op) ? "del" : o.op === "alchemy" ? "max" : "add") + o.side;
const autos = () => AUTO.filter((o) => (!o.kind || o.kind === pool.kind) && (!o.on || fitsClass(o, st.cls)));
const autoBox = (btn) => { const l = autos(); return l.length ? `<h3>${t("autoTitle")}</h3><p class="dim small">${t("autoNote")}${l.some((o) => o.unsure) ? ` ${t("autoMin")}` : ""}</p>${withPeek(l.map((o) => o.name), `<div class="orbs">${l.map(btn).join("")}</div>`)}` : ""; };
function play() {
  const btn = (o) => {
    const ok = canUse(o.op, item, pool, omenFor(o.op, [...omens]), o), p = priceOf(o.name);
    return `<div class="cell"><button class="orbtn" data-orb="${esc(o.name)}" ${ok ? "" : "disabled"} title="${esc(gt(D.items[o.name] || o.name))}">${icons.get(o.name) ? `<img src="${esc(icons.get(o.name))}" alt="">` : ""}<span>${esc(gt(o.name))}<small>${p == null ? t("simNoPrice") : price(p)}</small></span></button>${ask(o.name)}</div>`;
  };
  const ess = essences.find((e) => e.name === essPick) || essences[0], eo = ess && (ess.alloy ? [] : omenFor(ess.op, [...omens])), bones = BONES.filter((b) => b.kind === pool.kind);
  const cats = ["Ring", "Amulet", "Jewel"].includes(st.cls) ? Object.keys(D.items).filter((n) => catalystTags(D.items[n], st.cls === "Jewel")) : [], plus = plusFor(st.cls).filter((o) => !(o.blood && !bloods));
  const plusBox = (key, ops) => { const l = plus.filter((o) => ops.includes(o.op)); return l.length ? `<h3>${t(key)}</h3><p class="dim small">${t(key + "Note")}</p>${withPeek(l.map((o) => o.name), `<div class="orbs">${l.map(btn).join("")}</div>`)}` : ""; };
  return `<div class="two sim"><div>${itemTip()}
      <p><button data-act="edit" aria-pressed="${editing}">${t("edOpen")}</button> <button data-act="undo" ${undo.length ? "" : "disabled"}>${t("simUndo")}</button> <button data-act="reset">${t("simReset")}</button></p>
      <div class="dim">${t("simSpent")}</div><div class="total">${price(spent)}</div>
      <p class="small dim">${Object.entries(used).map(([n, c]) => `${esc(gt(n))} ×${c}`).join(", ")}</p>
      ${Object.keys(used).some((n) => priceOf(n) == null) ? `<p class="small warn">${t("simUnpriced", esc(Object.keys(used).filter((n) => priceOf(n) == null).map(gt).join(", ")))}</p>` : ""}</div>
    <div>${editing ? editor(item, allMods(), edq) : ""}<p class="tools"><button data-act="omens">${t("simToOmen")}</button> <span class="small">${[...omens].map((n) => esc(gt(n))).join(", ")}</span></p><p class="dim small">${t("outTip")}</p>${withPeek(ORBS.map((o) => o.name), `<div class="orbs">${ORBS.map(btn).join("")}</div>`)}
      <h3>${t("simBone")}</h3><p class="dim small">${t("simBoneNote")}</p>${withPeek(bones.map((b) => b.name), `<div class="orbs">${bones.map(btn).join("")}</div>`)}
      ${cats.length ? `<h3>Catalyst</h3><p class="dim small">${t("simCatNote")}</p><div class="tools"><select id="cat" aria-label="Catalyst">${cats.map((n) => `<option value="${esc(n)}" ${n === catPick ? "selected" : ""}>${esc(gt(n))}</option>`).join("")}</select><button data-act="cat" ${item.dead || item.offer ? "disabled" : ""}>${t("simCat")}</button>${ask(cats.includes(catPick) ? catPick : cats[0])}</div>${withPeek(cats, "")}` : ""}
      ${ess ? `<h3>${pool.cap ? "Liquid Emotion" : "Essence / Alloy"}</h3><div class="tools"><select id="ess" aria-label="Essence">${[["Essence", essences.filter((e) => !e.alloy)], ["Alloy", essences.filter((e) => e.alloy && !e.liquid)], ["Liquid Emotion", essences.filter((e) => e.liquid)]].filter(([, l]) => l.length).map(([k, l]) => `<optgroup label="${k}">${l.map((e) => `<option value="${esc(e.name)}" ${e === ess ? "selected" : ""}>${esc(gt(e.name))}</option>`).join("")}</optgroup>`).join("")}</select>
        <button data-ess="${esc(ess.name)}" ${canUse(ess.op, item, pool, eo, ess.mods) ? "" : "disabled"}>${t("simUse")} ${priceOf(ess.name) == null ? `<small>${t("simNoPrice")}</small>` : price(priceOf(ess.name))}</button>${ask(ess.name)}</div>${withPeek(essences.map((e) => e.name), "")}
        <p class="small m">${ess.mods.map((m) => esc(line(m.m.t))).join(" / ")} <span class="dim">${t(ess.op === "essence" ? "simEssMagic" : "simEssRare")}</span></p>` : ""}
      ${autoBox(btn)}${plusBox("plusForge", ["mark"])}${plusBox("plusFlux", ["flux"])}${plusBox("plusVaal", ["vaal", "arch", "sacrifice"])}${plusBox("plusLock", ["lock"])}
      ${omenBox()}</div></div>`;
}
function useOrb(name) {
  const o = [...ORBS, ...BONES, ...PLUS, ...AUTO, ...essences].find((x) => x.name === name), om = o.alloy ? [] : omenFor(o.op, [...omens]), opt = { min: o.min || 0, omens: om, mods: o.mods || o };
  if (item.fore != null && o.op !== "mark") {            // เห็นผลก่อน แล้วค่อยตัดสินใจ; ผลเดิมเสมอจนกว่าไอเทมจะเปลี่ยน
    const next = { ...item, mods: item.mods.map((m) => ({ ...m })), fore: null };
    if (apply(o.op, next, pool, { ...opt, rng: foreseen(item.fore, name + om.map((x) => x.name)) })) sight = { name, item: next, om };
    return;
  }
  act(() => apply(o.op, item, pool, opt), [name], om);
}
// ทำ 1 ขั้น: จำสถานะก่อนหน้าไว้ย้อนกลับ แล้วคิดค่าของกับ Omen ที่ถูกใช้
function act(play, names, om) {
  const before = { item: { ...item, mods: item.mods.map((m) => ({ ...m })) }, used: { ...used }, spent, omens: new Set(omens) };
  if (!play()) return;
  sight = null; undo.push(before); if (undo.length > 100) undo.shift();
  for (const n of [...names, ...om.map((x) => x.name)]) { used[n] = (used[n] || 0) + 1; spent += priceOf(n) || 0; }
  for (const x of om) omens.delete(x.name);
}

// ---------- หาวิธีที่ถูกสุด ----------
const goalMods = () => st.goal.map((g) => ({ g, f: famOf(g.id) }));
const fams = () => ["p", "s"].map((side) => `<div><h3>${side === "p" ? "Prefix" : "Suffix"}</h3>${every(pool).filter((f) => f.g === side && hay(f.open[0].m.t).includes(q.toLowerCase()))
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
  if (b.dataset.act === "edit") editing = !editing;
  else if (b.dataset.act === "edread") { readPaste(); return; }
  else if (b.dataset.edadd || b.dataset.eddel || b.dataset.edrar) act(() => edit(b.dataset), [], []);
  else if (b.dataset.peek) peek = peek === b.dataset.peek ? "" : b.dataset.peek;
  else if (b.dataset.orb || b.dataset.ess) useOrb(b.dataset.orb || b.dataset.ess);
  else if (b.dataset.open) { const om = omenFor("reveal", [...omens]); act(() => reveal(item, +b.dataset.open, pool, { again: om.length > 0 }), [], om); }
  else if (b.dataset.take) act(() => { take(item, +b.dataset.take); return true; }, [], []);
  else if (b.dataset.mark) act(() => putMark(item, +b.dataset.mark), [], []);
  else if (b.dataset.act === "reforge") act(() => { item.fore = null; return reforge(item, pool); }, [], []);
  else if (b.dataset.act === "foreYes") { const s = sight; act(() => { item = s.item; return true; }, [s.name], s.om); }
  else if (b.dataset.act === "foreNo") sight = null;
  else if (b.dataset.act === "reroll") act(() => reroll(item, pool), [], []);
  else if (b.dataset.act === "cat") { const n = $("#cat", root).value; act(() => { item.q = { n, k: catalystTags(D.items[n]) }; return true; }, [], []); }
  else if (b.dataset.act === "undo") { ({ item, used, spent, omens } = undo.pop()); sight = null; }
  else if (b.dataset.act === "reset") fresh();
  else if (b.dataset.act === "run") { run(); return; }
  else if (b.dataset.fam) {
    const id = b.dataset.fam, f = famOf(id);
    st.goal = st.goal.some((g) => g.id === id) ? st.goal.filter((g) => g.id !== id) : [...st.goal, { id, tier: Math.max(f.open[0].tier, Math.min(3, f.tiers.length)) }];
    res = null; job++; save();
  }
  const y = scrollY; body(); scrollTo(0, y);
}
// ---------- คัสตอมไอเทม ----------
const clean = () => { delete item.dead; delete item.offer; delete item.pick; delete item.ench; delete item.vaal; delete item.sock; delete item.twice; item.fore = null; item.mods = item.mods.filter((m) => !m.hid && !m.mark); };      // แก้เอง = เริ่มนับสถานะใหม่
function edit(d) {
  clean();
  if (d.edrar) { item.rarity = d.edrar; for (const g of ["p", "s"]) while (count(item, g) > limit(item, g)) item.mods.splice(item.mods.findLastIndex((m) => m.fam.g === g), 1); }
  else if (d.eddel) item.mods.splice(+d.eddel, 1);
  else {
    const f = allMods().find((x) => x.id === d.edadd); if (!f) return false;
    if (count(item, f.g) >= limit(item, f.g)) item.rarity = item.rarity === "n" ? "m" : "r";
    if (!canAdd(item, f)) return false;
    const k = Math.max(0, f.tiers.findIndex((m) => m.l <= st.ilvl)); item.mods.push({ fam: f, m: f.tiers[k], tier: k + 1, roll: 0.5, locked: false, ...(f.d ? { des: true } : {}) });
  }
  link(item); return true;
}
function readPaste() {
  const r = readItem($("#edtext", root).value, D.bases, th), b = r && D.bases.find((x) => x.n === r.base); if (!r) { toast(t("edBad")); return; }
  const before = undo; if (!setBase(b.n)) return; st.ilvl = r.ilvl || st.ilvl; setBase(b.n); undo = before;
  const f = identify(r, allMods().pool, allMods(), b.i, th);
  item = link({ ...item, rarity: r.rarity, ...(r.corrupted ? { dead: "corrupt" } : {}), mods: f.mods.map((m) => ({ fam: m.fam, m: m.m, tier: m.tier, roll: m.roll, rolls: m.rolls, locked: m.kind === "fractured", ...(m.kind === "crafted" ? { crafted: true } : {}), ...(m.fam.d ? { des: true } : {}) })) });
  if (f.left.length) toast(`${t("itLeft", f.left.length)} ${f.left.join(" · ")}`);
  const off = f.mods.filter((m) => m.off); if (off.length) toast(t("edOff", off.map((m) => m.text).join(" · ")));
  undo = []; save(); setup(); body();
}
function onChange(e) {
  const d = e.target.dataset;
  if (d.edtier) { act(() => { clean(); const m = item.mods[+d.edtier]; if (!m) return false; m.tier = +e.target.value; m.rolls = null; m.m = m.fam.tiers[m.tier - 1]; return true; }, [], []); body(); return; }
  if (d.edlock) { act(() => { const m = item.mods[+d.edlock]; m.locked = e.target.checked; return true; }, [], []); body(); return; }
  if (d.edroll) { keep(); $(".tip", root).outerHTML = itemTip(); return; }
  if (d.omen) { if (e.target.checked) omens.add(d.omen); else omens.delete(d.omen); body(); }
  else if (e.target.id === "cat") { if (peek && catalystTags(D.items[peek])) peek = e.target.value; catPick = e.target.value; body(); }
  else if (e.target.id === "ess") { if (essences.some((x) => x.name === peek)) peek = e.target.value; essPick = e.target.value; body(); }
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
