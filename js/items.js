// แท็บไอเทม: ไอเทมทั้งเกมแยกหมวด กดแถวดูรายละเอียด (ข้อมูลจาก dbdata.py ราคาจาก poe.ninja)
import { $, S, api, esc, link, num, prefs, price, tradeUrl } from "./core.js";
import { gt, hasDict, th } from "./gametext.js";
import { t } from "./i18n.js";
import { aps, grant, hayOf, icon, labelled, matches, metres, nameFirst, pct, pick, missingUniques, priceIndex, range, secs, withThai } from "./dbtext.js";
import { find as openSkill } from "./skills.js";

const f = { q: "", cat: "", sort: "", dir: 1, show: 60, open: null };
let root, D = null, rows = [], core = [], extraKey = "", hayKey = "", P = { base: new Map(), uniq: new Map() };
const isTh = () => prefs.lang === "th";
const GROUP = { gWeapon1: () => t("gWeapon1"), gWeapon2: () => t("gWeapon2"), gOffhand: () => t("gOffhand"), gArmour: () => t("gArmour"), gJewellery: () => t("gJewellery"), gFlask: () => t("gFlask"),
  gJewel: () => t("gJewel"), gSocket: () => t("gSocket"), gCurrency: () => t("gCurrency"), gEndgame: () => t("gEndgame"), gQuest: () => t("gQuest"), gOther: () => t("gOther") };
const DMG = { physical: () => t("dPhysical"), fire: () => t("dFire"), cold: () => t("dCold"), lightning: () => t("dLightning"), chaos: () => t("dChaos") };
// ค่าของฐานไอเทม -> [ป้าย, ค่าที่แสดง]; คีย์ที่แอปยังไม่รู้จัก (หลังแพตช์) แสดงชื่อดิบ ไม่ซ่อน
const PROP = {
  armour: (v) => [t("pArmour"), range(v)], evasion: (v) => [t("pEvasion"), range(v)], energy_shield: (v) => [t("pEs"), range(v)], ward: (v) => [t("pWard"), range(v)],
  block: (v) => [t("pBlock"), `${v}%`], movement_speed: (v) => [t("pMove"), `${pct(v)}%`],
  critical_strike_chance: (v) => [t("pCrit"), `${pct(v)}%`], attack_time: (v) => [t("pAps"), aps(v)], range: (v) => [t("pRange"), t("metres", metres(v))],
  life_per_use: (v) => [t("pLife"), v], mana_per_use: (v) => [t("pMana"), v], duration: (v) => [t("pDuration"), t("seconds", secs(v * 100))],
  charges_max: (v) => [t("pCharges"), v], charges_per_use: (v) => [t("pPerUse"), v],
};
const SKIP_PROP = new Set(["physical_damage_min", "physical_damage_max"]);      // แสดงเป็นบรรทัดความเสียหายแล้ว
// ป้ายค่าของไอเทมที่ poe.ninja ส่งมาเป็นอังกฤษ -> ไทย; ป้ายที่ยังไม่รู้จักแสดงตามที่ได้มา
const LABEL = { "Physical Damage": () => t("pDamage", t("dPhysical")), "Fire Damage": () => t("pDamage", t("dFire")), "Cold Damage": () => t("pDamage", t("dCold")), "Lightning Damage": () => t("pDamage", t("dLightning")),
  "Chaos Damage": () => t("pDamage", t("dChaos")), "Critical Hit Chance": () => t("pCrit"), "Attacks per Second": () => t("pAps"), "Reload Time": () => t("pReload"), Armour: () => t("pArmour"),
  "Evasion Rating": () => t("pEvasion"), "Energy Shield": () => t("pEs"), "Runic Ward": () => t("pWard"), "Block chance": () => t("pBlock"), Spirit: () => t("pSpirit"), Level: () => t("pLevel") };
const label = (s) => LABEL[s]?.() || s;
const star = (opt) => opt ? " *" : "";
// สกิลที่ไอเทมให้ -> ปุ่มเปิดในแท็บสกิล
const skillBtn = (name, lv = "", max = 0) => `<button class="link" data-skill="${esc(name)}" data-lv="${max}">${esc(gt(name))}</button>${lv ? ` (${t("reqLevel", lv)})` : ""}`;
// ค่าของ Unique 1 แบบจาก poe.ninja: ค่าของไอเทม ความต้องการ สกิลที่ให้ mod
function variant(i) {
  const rowsOf = (list) => list.length ? `<table>${list.map(([a, b]) => `<tr><td class="dim">${esc(a)}</td><td>${b}</td></tr>`).join("")}</table>` : "";
  const opt = new Set(i.mo || []), any = [...(i.pr || []), ...(i.rq || []), ...(i.gs || [])].some((x) => x[1]) || opt.size;
  const pr = (i.pr || []).map(([s, o]) => { const [a, b] = labelled(s); return [label(a), esc(b) + star(o)]; });
  const rq = (i.rq || []).map(([s, o]) => { const [a, b] = labelled(s); return `${esc(label(a))} ${esc(b)}${star(o)}`; });
  const gs = (i.gs || []).map(([s, o]) => { const g = grant(s); return skillBtn(g.name, g.lv, g.max) + star(o); });
  return `<p>${esc(i.b ? gt(i.b) : "")} · ${price(i.v)} · ${link(tradeUrl(i), t("trade"))}</p>
    ${rowsOf([...pr, rq.length ? [t("requires"), rq.join(", ")] : i.lv ? [t("requires"), t("reqLevel", i.lv)] : null, gs.length ? [t("grantSkill"), gs.join(", ")] : null].filter(Boolean))}
    ${i.mods?.length ? `<ul>${i.mods.map((m, k) => `<li>${esc(gt(m))}${star(opt.has(k))}</li>`).join("")}</ul>` : ""}${any ? `<p class="dim small">${t("uOptional")}</p>` : ""}`;
}
const cls = (c) => pick(D.classes[c], isTh()) || c || t("gOther");      // Unique ใหม่ที่ยังไม่รู้จักฐาน -> "อื่น ๆ"
const nm = (r) => (isTh() && r.t) || r.n;
const dmgLine = (r) => (r.dmg || []).map(([k, a, b]) => `${(DMG[k] || (() => k))()} ${a}–${b}`);
const props = (r) => Object.entries(r.p || {}).filter(([k]) => !SKIP_PROP.has(k)).map(([k, v]) => PROP[k] ? PROP[k](v) : [k, typeof v === "object" ? JSON.stringify(v) : v]);

function build() {
  core = [...D.items.map((r) => ({ ...r })), ...D.uniques.map((r) => ({ ...r, u: 1 }))];
  core.forEach((r, i) => { r.id = i; });
  rows = core; extraKey = ""; hayKey = "";
}
// Unique ที่ poe.ninja มีแต่ไฟล์เกม (RePoE) ยังไม่มี เช่นของลีคใหม่: เติมเป็นแถวเอง หมวดดูจากฐานของชิ้นนั้น
// คืน true เมื่อรายชื่อเปลี่ยน (ต้องวาดจำนวนในแถบหมวดใหม่)
function extras() {
  const add = missingUniques(D, P.uniq), key = add.map((r) => r.n + r.c).join("|");
  if (key === extraKey) return false;
  extraKey = key; hayKey = "";
  rows = [...core, ...add.map((r, i) => ({ ...r, u: 1, id: core.length + i }))];
  if (f.open >= core.length) f.open = null;
  return true;
}
// ข้อความจาก poe.ninja เป็นอังกฤษล้วน ต้องใส่คำแปลไทยลงไปด้วย ไม่งั้นค้น mod / สกิลของ Unique เป็นไทยไม่เจอ (th แปลเสมอ ไม่ขึ้นกับภาษาที่แสดง)
const both = (l) => withThai(l, th);
const ninjaHay = (i) => [both([i.b, ...(i.mods || []), ...(i.gs || []).map((g) => grant(g[0]).name)]), (i.gs || []).map((g) => g[0])];
// ข้อความค้นหามีทั้งอังกฤษและไทย สร้างใหม่เมื่อพจนานุกรมไทยมาถึง
function hays() {
  const key = `${hasDict()}${S.items.length}${S.league}`;      // Unique ค้นจาก mod และสกิลของ poe.ninja ได้ด้วย
  if (key === hayKey) return;
  hayKey = key;
  for (const r of rows) r.h = hayOf(r.u && sold(r).map(ninjaHay), r.n, r.t, D.classes[r.c], r.d, r.use, both(r.m), r.g, (r.a || []).map((a) => [a[1], a[2]]), r.ai?.[1], r.f);
}

export function render(el) {
  root = el;
  if (D) return draw();
  el.innerHTML = `<p class="dim">${t("dbLoading")}</p>`;
  load(el);
}
async function load(el) {
  try { D = await api("items"); build(); } catch (e) { if (el.isConnected) el.innerHTML = `<p class="err">${esc(e.message)}</p><p><button id="again">${t("dbRetry")}</button></p>`; const b = $("#again", el); if (b) b.onclick = () => render(el); return; }
  if (el.isConnected) draw();
}

const inCat = (r, c) => !c || (c === "u" ? r.u : c[0] === "u" ? r.u && r.c === c.slice(2) : !r.u && (c[0] === "g" ? D.groups.find((g) => g[0] === c.slice(2))[1].includes(r.c) : r.c === c.slice(2)));

function draw() {
  const el = root, n = {};
  for (const r of rows) { const k = (r.u ? "u:" : "c:") + r.c; n[k] = (n[k] || 0) + 1; }
  const ucls = [...new Set(rows.filter((r) => r.u).map((u) => u.c))];
  const opts = [["", t("all"), 0], ...D.groups.flatMap(([g, cs]) => [["g:" + g, GROUP[g]?.() || g, 1], ...cs.map((c) => ["c:" + c, cls(c), 2])]), ["u", t("gUnique"), 1], ...ucls.map((c) => ["u:" + c, cls(c), 2])];
  el.innerHTML = `<div class="market db"><div class="cats">${opts.map(([v, label, lv]) => `<button data-cat="${esc(v)}" class="l${lv}" aria-pressed="${f.cat === v}">${esc(label)}${lv === 2 ? `<small>${num(n[v] || 0)}</small>` : ""}</button>`).join("")}</div>
    <div><div class="tools"><input type="search" id="q" placeholder="${t("dbSearch")}" aria-label="${t("dbSearch")}" value="${esc(f.q)}"></div>
    <select id="catsel" aria-label="${t("category")}">${opts.map(([v, label, lv]) => `<option value="${esc(v)}" ${f.cat === v ? "selected" : ""}>${lv === 2 ? "– " : ""}${esc(label)}</option>`).join("")}</select>
    <div id="list"></div><p class="dim small">${t("dbNote")}</p></div></div>`;
  $("#q", el).oninput = (e) => { f.q = e.target.value; f.show = 60; update(); };
  const go = (c) => { f.cat = c; f.show = 60; f.open = null; $("#catsel", el).value = c; for (const x of el.querySelectorAll(".cats button")) x.setAttribute("aria-pressed", x.dataset.cat === c); update(); };
  $(".cats", el).onclick = (e) => { const b = e.target.closest("button"); if (b) go(b.dataset.cat); };
  $("#catsel", el).onchange = (e) => go(e.target.value);
  $("#list", el).onclick = onList;
  el.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.style.visibility = "hidden"; }, true);      // รูปที่โหลดไม่ได้ไม่ต้องโชว์กรอบแตก
  $("#list", el).onkeydown = (e) => { if (e.key === "Enter" && e.target.matches("tr.item")) onList(e); };
  update();
}

function onList(e) {
  if (e.target.closest("a")) return;
  const sort = e.target.closest("[data-sort]"), row = e.target.closest("tr.item"), sk = e.target.closest("[data-skill]");
  if (sk) return openSkill(sk.dataset.skill, +sk.dataset.lv || 0);
  if (sort) { const k = sort.dataset.sort; f.dir = f.sort === k ? -f.dir : k === "v" ? -1 : 1; f.sort = k; }
  else if (e.target.closest("#more")) f.show += 100;
  else if (row) f.open = f.open === +row.dataset.k ? null : +row.dataset.k;
  else return;
  update();
}

// ราคาถูกสุดของชื่อนี้บน poe.ninja (Unique มีได้หลายแบบ)
const sold = (r) => (r.u ? P.uniq : P.base).get(r.n) || [];
const cheapest = (r) => sold(r).reduce((a, i) => a == null || i.v < a ? i.v : a, null);

function brief(r) {
  if (r.u) { const b = [...new Set(sold(r).map((i) => i.b).filter(Boolean))]; return b.map(gt).join(", "); }
  const p = r.p || {}, out = [...dmgLine(r)];
  if (p.attack_time) out.push(`${aps(p.attack_time)} ${t("pApsShort")}`);
  for (const k of ["armour", "evasion", "energy_shield", "ward", "block", "life_per_use", "mana_per_use"]) if (p[k] != null) out.push(PROP[k](p[k]).join(" "));
  if (!out.length && r.m) out.push(gt(r.m[0]));
  if (!out.length && r.a) out.push(pick([r.a[0][1][0], r.a[0][2][0]], isTh()));
  if (!out.length && r.d) out.push(pick(r.d, isTh()).split("\n")[0]);
  return out.join(" · ");
}

function detail(r) {
  const th = isTh(), rowsOf = (list) => list.length ? `<table>${list.map(([a, b, html]) => `<tr><td class="dim">${esc(a)}</td><td>${html ? b : esc(b)}</td></tr>`).join("")}</table>` : "";
  const head = `<header>${esc(nm(r))}${nm(r) !== r.n ? `<br><small>${esc(r.n)}</small>` : ""}<br><small>${esc(cls(r.c))}</small></header>`;
  if (r.u) {
    const s = sold(r);
    const fl = r.f ? pick(r.f, th) : s.find((i) => i.fl)?.fl;      // ข้อความบรรยาย: ไฟล์เกมก่อน ไม่มีค่อยใช้ของ poe.ninja
    return `<div class="tip">${head}${s.length ? s.map(variant).join("<hr>") : `<p class="dim">${t("uNoData")} ${link(tradeUrl({ n: r.n, u: true }), t("trade"))}</p>`}${fl ? `<p class="flav">${esc(fl)}</p>` : ""}</div>`;
  }
  const q = r.q || [0, 0, 0, 0], req = [q[0] && t("reqLevel", q[0]), q[1] && `${q[1]} Str`, q[2] && `${q[2]} Dex`, q[3] && `${q[3]} Int`].filter(Boolean);
  const main = [...(r.dmg || []).map(([k, a, b]) => [t("pDamage", (DMG[k] || (() => k))()), `${a}–${b}`]), ...props(r)];
  const info = [req.length && [t("requires"), req.join(", ")], [t("dropLevel"), r.l], r.s && [t("stack"), r.s], [t("invSize"), `${r.z[0]}×${r.z[1]}`], r.g && [t("grantSkill"), r.g.map((g) => skillBtn(g)).join(", "), 1]].filter(Boolean);
  const aug = r.a ? `${r.a.map(([tg, en, tx]) => `<p class="dim">${esc(pick(tg, th))}</p><ul>${(th && tx.length ? tx : en).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`).join("")}
    ${rowsOf([[t("augType"), pick(r.ai[1], th)], r.ai[0] ? [t("requires"), t("reqLevel", r.ai[0])] : null, r.ai[2][0] ? [t("augLimit"), pick(r.ai[2], th)] : null].filter(Boolean))}` : "";
  const s = sold(r);
  return `<div class="tip c">${head}${rowsOf(main)}${r.m ? `<ul>${r.m.map((m) => `<li>${esc(gt(m))}</li>`).join("")}</ul>` : ""}${aug}
    ${r.d ? `<p class="desc">${esc(pick(r.d, th))}</p>` : ""}${r.use ? `<p class="dim small">${esc(pick(r.use, th))}</p>` : ""}${rowsOf(info)}
    ${s.length ? `<p>${t("price")}: ${price(cheapest(r))} · ${link(tradeUrl({ n: r.n }), t("trade"))}</p>` : `<p class="dim small">${t("noPrice")}</p>`}</div>`;
}

export function update() {
  if (!D || !root?.isConnected || !$("#list", root)) return;
  P = priceIndex(S.items);
  if (extras()) return draw();      // draw เรียก update อีกรอบ รอบนั้นรายชื่อไม่เปลี่ยนแล้ว
  hays();
  const val = (r) => f.sort === "n" ? nm(r).toLowerCase() : f.sort === "l" ? r.l ?? r.q?.[0] ?? -1 : f.sort === "v" ? cheapest(r) ?? -Infinity : 0;
  let all = rows.filter((r) => inCat(r, f.cat) && matches(r.h, f.q));
  if (f.sort) all.sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * f.dir);
  all = nameFirst(all, f.q, (r) => [r.n, r.t]);
  const th = (k, label, c = "") => `<th class="${c}" ${f.sort === k ? `aria-sort="${f.dir > 0 ? "ascending" : "descending"}"` : ""}><button data-sort="${k}">${label}${f.sort === k ? (f.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`;
  $("#list", root).innerHTML = `<p class="dim small">${t("found", num(all.length))}</p>` + (!all.length ? `<p>${t("dbNone")}</p>` : `<div class="scroll"><table>
    <thead><tr>${th("n", t("item"))}${th("l", t("dropLevel"), "num")}<th class="opt">${t("dbBrief")}</th>${th("v", t("price"), "num")}</tr></thead>
    <tbody>${all.slice(0, f.show).map((r) => `<tr class="item" data-k="${r.id}" tabindex="0" aria-expanded="${f.open === r.id}">
      <td><div class="it">${r.img || r.i ? `<img src="${esc(r.img || icon(r.i))}" alt="" loading="lazy">` : ""}<div><span class="nm ${r.u ? "u" : ""}">${esc(nm(r))}</span><small>${esc(cls(r.c))}</small></div></div></td>
      <td class="num">${r.l ?? "–"}</td><td class="opt small">${esc(brief(r))}</td><td class="num">${price(cheapest(r))}</td></tr>${f.open === r.id ? `<tr class="more"><td colspan="4">${detail(r)}</td></tr>` : ""}`).join("")}</tbody></table></div>
    ${all.length > f.show ? `<p><button id="more">${t("more")}</button></p>` : ""}`);
}
