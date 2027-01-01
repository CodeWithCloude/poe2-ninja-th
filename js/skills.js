// แท็บสกิล: เจมสกิล / เจมเสริม / Meta ทั้งเกม เลือกเลเวลแล้วดูค่าของเลเวลนั้น (ข้อมูลจาก dbdata.py)
import { $, api, esc, num, prefs } from "./core.js";
import { t } from "./i18n.js";
import { at, costValue, hayOf, icon, levelIndex, matches, maxLevel, nameFirst, pct, pick, secs, unpack } from "./dbtext.js";

const f = { q: "", kind: "", tag: "", attr: "", craft: "", sort: "n", dir: 1, show: 60, open: null, level: 20 };
let root, D = null, rows = [];
const isTh = () => prefs.lang === "th";
const KIND = { a: () => t("skActive"), s: () => t("skSupport"), p: () => t("skMeta") };
const ATTR = { r: "Str", g: "Dex", b: "Int", w: "–" };
const nm = (r) => (isTh() && r.t) || r.n;
const tag = (g) => pick(D.tags[g], isTh()) || g;

// แท็บอื่นเรียกเพื่อเปิดสกิลนี้ (เช่นสกิลที่ไอเทมให้) แล้วสลับมาแท็บสกิล
export function find(name, level) {
  Object.assign(f, { q: name, kind: "", tag: "", attr: "", craft: "", open: null, show: 60, want: name });
  if (level) f.level = level;
  dispatchEvent(new CustomEvent("goto", { detail: "skills" }));
}

export function render(el) {
  root = el;
  if (D) return draw();
  el.innerHTML = `<p class="dim">${t("skLoading")}</p>`;
  load(el);
}
async function load(el) {
  try {
    D = await api("skills");
    rows = D.skills.map((r, i) => ({ ...r, id: i, h: hayOf(r.n, r.t, r.d, r.g, r.g.map((g) => D.tags[g]), r.ct, r.parts.map((p) => p.n)) }));
  } catch (e) { if (el.isConnected) el.innerHTML = `<p class="err">${esc(e.message)}</p><p><button id="again">${t("dbRetry")}</button></p>`; const b = $("#again", el); if (b) b.onclick = () => render(el); return; }
  if (el.isConnected) draw();
}

function draw() {
  const el = root, th = isTh(), n = {};
  for (const r of rows) { n[r.k] = (n[r.k] || 0) + 1; for (const g of r.g) n["#" + g] = (n["#" + g] || 0) + 1; }
  const tags = Object.keys(D.tags).filter((g) => n["#" + g]).sort((a, b) => tag(a).localeCompare(tag(b), prefs.lang));
  const crafts = [...new Map(rows.flatMap((r) => r.ct || []).map((c) => [c[0], c])).values()].sort((a, b) => a[0].localeCompare(b[0]));
  el.innerHTML = `<div class="market db"><div class="cats">
    ${[["", t("all"), rows.length], ...Object.keys(KIND).map((k) => [k, KIND[k](), n[k] || 0])].map(([k, label, c]) => `<button data-kind="${k}" class="l1" aria-pressed="${f.kind === k}">${esc(label)}<small>${num(c)}</small></button>`).join("")}
    <hr><button data-tag="" class="l2" aria-pressed="${f.tag === ""}">${t("skAnyTag")}</button>
    ${tags.map((g) => `<button data-tag="${esc(g)}" class="l2" aria-pressed="${f.tag === g}">${esc(tag(g))}<small>${num(n["#" + g])}</small></button>`).join("")}</div>
    <div><div class="tools"><input type="search" id="q" placeholder="${t("skSearch")}" aria-label="${t("skSearch")}" value="${esc(f.q)}">
    <select id="attr" aria-label="${t("skAttr")}"><option value="">${t("skAttr")}</option>${Object.entries(ATTR).map(([k, v]) => `<option value="${k}" ${f.attr === k ? "selected" : ""}>${k === "w" ? t("skNoAttr") : v}</option>`).join("")}</select>
    <select id="craft" aria-label="${t("skCraft")}"><option value="">${t("skCraft")}</option>${crafts.map((c) => `<option value="${esc(c[0])}" ${f.craft === c[0] ? "selected" : ""}>${esc(pick(c, th))}</option>`).join("")}</select></div>
    <div id="list"></div><p class="dim small">${t("skNote")}</p></div></div>`;
  $("#q", el).oninput = (e) => { f.q = e.target.value; f.show = 60; update(); };
  $("#attr", el).onchange = (e) => { f.attr = e.target.value; f.show = 60; update(); };
  $("#craft", el).onchange = (e) => { f.craft = e.target.value; f.show = 60; update(); };
  $(".cats", el).onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("kind" in b.dataset) f.kind = b.dataset.kind; else f.tag = b.dataset.tag;
    f.show = 60; f.open = null;
    for (const x of el.querySelectorAll(".cats button")) x.setAttribute("aria-pressed", "kind" in x.dataset ? x.dataset.kind === f.kind : x.dataset.tag === f.tag);
    update();
  };
  $("#list", el).onclick = onList;
  el.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.style.visibility = "hidden"; }, true);      // รูปที่โหลดไม่ได้ไม่ต้องโชว์กรอบแตก
  $("#list", el).onkeydown = (e) => { if (e.key === "Enter" && e.target.matches("tr.item")) onList(e); };
  $("#list", el).oninput = (e) => { if (e.target.id === "lvl") { f.level = +e.target.value; const r = rows[f.open]; if (r) { $("#lvlout", root).textContent = f.level; $("#skbody", root).innerHTML = body(r); } } };
  update();
}

function onList(e) {
  if (e.target.closest("a, input")) return;
  const sort = e.target.closest("[data-sort]"), row = e.target.closest("tr.item"), rec = e.target.closest("[data-rec]");
  if (sort) { const k = sort.dataset.sort; f.dir = f.sort === k ? -f.dir : 1; f.sort = k; }
  else if (rec) {      // เปิดเจมเสริมที่แนะนำ: ล้างตัวกรองให้เห็นแน่นอน
    const r = rows.find((x) => x.n === rec.dataset.rec); if (!r) return;
    Object.assign(f, { q: r.n, kind: "", tag: "", attr: "", craft: "", open: r.id, show: 60 }); return draw();
  }
  else if (e.target.closest("#more")) f.show += 100;
  else if (row) f.open = f.open === +row.dataset.k ? null : +row.dataset.k;
  else return;
  update();
}

// ค่าของสกิลย่อย 1 ตัวที่เลเวลนี้ -> [[ป้าย, ค่า], ...]
function facts(p, i, th) {
  const x = p.x || {}, out = [];
  const cost = Object.entries(x.costs || {}).map(([k, s]) => { const v = at(s, i); return v == null ? "" : (pick(D.costs[k], th) || `{0} ${k}`).replace("{0}", costValue(k, v)); }).filter(Boolean);
  if (cost.length) out.push([t("skCost"), cost.join(", ")]);
  const res = Object.entries(x.reservations || {}).map(([k, s]) => { const v = at(s, i); return v == null ? "" : `${v} ${k === "spirit" ? "Spirit" : k}`; }).filter(Boolean);
  if (res.length) out.push([t("skReserve"), res.join(", ")]);
  if (at(x.cost_multiplier, i) != null) out.push([t("skCostMult"), `${at(x.cost_multiplier, i)}%`]);
  if (at(x.cooldown, i)) out.push([t("skCooldown"), t("seconds", secs(at(x.cooldown, i))) + (at(x.stored_uses, i) > 1 ? ` · ${t("skUses", at(x.stored_uses, i))}` : "")]);
  if (at(x.attack_time, i)) out.push([t("skAtkTime"), t("seconds", secs(at(x.attack_time, i)))]);
  else if (p.atk && at(x.attack_speed_multiplier, i) != null) out.push([t("skAtkSpeed"), t("skOfBase", 100 + at(x.attack_speed_multiplier, i))]);
  else if (!p.atk && p.ct) out.push([t("skCast"), t("seconds", secs(p.ct))]);
  if (p.wr) out.push([t("skWeapon"), p.wr.map((w) => pick(w, th)).join(", ")]);
  return out;
}

// ส่วนที่เปลี่ยนตามเลเวล
function body(r) {
  const th = isTh(), table = (list) => list.length ? `<table>${list.map(([a, b]) => `<tr><td class="dim">${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table>` : "";
  return r.parts.map((p, k) => {
    const i = levelIndex(p.lv, f.level), title = p.n && (r.parts.length > 1 || p.n[0] !== r.n) ? pick(p.n, th) : "";
    const sets = (p.sets || []).map((s) => {
      const nums = [at(s.dm, i) != null && [t("skAtkDmg"), `${at(s.dm, i)}%`], at(s.crit, i) != null && [t("pCrit"), `${pct(at(s.crit, i))}%`]].filter(Boolean);
      const lines = ((th && s.t) || s.e || []).map((e) => unpack(e, i)).filter(Boolean);
      return `${s.l ? `<h4>${esc(pick(s.l, th))}</h4>` : ""}${table(nums)}${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}`;
    }).join("");
    return `${k || title ? `<h3>${esc(title || t("skPart", k + 1))}</h3>` : ""}${p.d ? `<p class="desc">${esc(pick(p.d, th))}</p>` : ""}${table(facts(p, i, th))}${sets}`;
  }).join("");
}

function detail(r) {
  const th = isTh(), max = maxLevel(r), w = r.r || [0, 0, 0];
  if (f.level > max) f.level = max;
  const info = [[t("skKind"), KIND[r.k]() + (r.lin ? ` · ${t("skLineage")}` : "")], r.tier && [t("skTier"), r.tier], r.ct && [t("skCraft"), r.ct.map((c) => pick(c, th)).join(", ")],
    r.r && [t("skAttr"), [w[0] && `Str ${w[0]}%`, w[1] && `Dex ${w[1]}%`, w[2] && `Int ${w[2]}%`].filter(Boolean).join(" · ")], r.g.length && [t("skTags"), r.g.map(tag).join(", ")]].filter(Boolean);
  const q = r.q && ((th && r.q[1]) || r.q[0]);
  return `<div class="tip c sk"><header>${esc(nm(r))}${nm(r) !== r.n ? `<br><small>${esc(r.n)}</small>` : ""}</header>
    ${r.d ? `<p class="desc">${esc(pick(r.d, th))}</p>` : ""}<table>${info.map(([a, b]) => `<tr><td class="dim">${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table>
    ${max > 1 ? `<p><label>${t("skLevel")} <output id="lvlout">${f.level}</output> <input type="range" id="lvl" min="1" max="${max}" value="${f.level}"></label></p>` : ""}
    <div id="skbody">${body(r)}</div>
    ${q ? `<h4>${t("skQuality")}</h4><ul>${q.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}${r.qx ? `<p class="dim small">${t("skQualityLost", r.qx)}</p>` : ""}
    ${r.rec ? `<h4>${t("skRec")}</h4><p>${r.rec.map((s) => `<button class="link" data-rec="${esc(s)}">${esc(s)}</button>`).join(" · ")}</p>` : ""}</div>`;
}

export function update() {
  if (!D || !root?.isConnected || !$("#list", root)) return;
  if (f.want) { const r = rows.find((x) => x.n === f.want); f.open = r ? r.id : null; f.want = null; }
  const val = (r) => f.sort === "n" ? nm(r).toLowerCase() : f.sort === "k" ? r.k : r.tier ?? 0;
  const hits = rows.filter((r) => (!f.kind || r.k === f.kind) && (!f.tag || r.g.includes(f.tag)) && (!f.attr || r.c === f.attr) && (!f.craft || (r.ct || []).some((c) => c[0] === f.craft)) && matches(r.h, f.q))
    .sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * f.dir);
  const all = nameFirst(hits, f.q, (r) => [r.n, r.t]);
  const th = (k, label, c = "") => `<th class="${c}" ${f.sort === k ? `aria-sort="${f.dir > 0 ? "ascending" : "descending"}"` : ""}><button data-sort="${k}">${label}${f.sort === k ? (f.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`;
  $("#list", root).innerHTML = `<p class="dim small">${t("found", num(all.length))}</p>` + (!all.length ? `<p>${t("dbNone")}</p>` : `<div class="scroll"><table>
    <thead><tr>${th("n", t("skName"))}${th("k", t("skKind"))}${th("t", t("skTier"), "num")}<th class="opt">${t("skTags")}</th><th class="opt">${t("skAttr")}</th></tr></thead>
    <tbody>${all.slice(0, f.show).map((r) => `<tr class="item" data-k="${r.id}" tabindex="0" aria-expanded="${f.open === r.id}">
      <td><div class="it">${r.i ? `<img src="${esc(icon(r.i))}" alt="" loading="lazy">` : ""}<div><span class="nm">${esc(nm(r))}</span>${nm(r) !== r.n ? `<small>${esc(r.n)}</small>` : ""}</div></div></td>
      <td>${KIND[r.k]()}</td><td class="num">${r.tier ?? "–"}</td><td class="opt small">${esc(r.g.map(tag).join(", "))}</td><td class="opt">${ATTR[r.c] || "–"}</td></tr>${f.open === r.id ? `<tr class="more"><td colspan="5">${detail(r)}</td></tr>` : ""}`).join("")}</tbody></table></div>
    ${all.length > f.show ? `<p><button id="more">${t("more")}</button></p>` : ""}`);
}
