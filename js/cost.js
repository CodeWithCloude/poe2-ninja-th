// แท็บคิดราคา Build: PoB -> ราคาทุกชิ้น บันทึกไว้ให้ราคาอัปเดตเองได้
import { $, S, api, change, esc, link, nameCell, num, price, priceText, store, toast, tradeUrl } from "./core.js";
import { bindExtra, extraForm, squireNote } from "./extra.js";
import { gt } from "./gametext.js";
import { slotName, t } from "./i18n.js";
import { openPob } from "./plan.js";
import { priceBuild } from "./pricing.js";

let root, cur = null, saved = store.get("builds", []);
const persist = () => store.set("builds", saved);
const title = (b) => [b.asc || b.cls, gt(b.main)].filter(Boolean).join(" · ");

export function render(el) {
  root = el; el.className = "page";
  el.innerHTML = `<h2>${t("costTitle")}</h2><p class="dim">${t("costNote")}</p>
    <form><textarea id="pob" aria-label="${t("costNote")}" placeholder="https://poe.ninja/poe2/…/character/…" spellcheck="false"></textarea>
    <p><button class="main">${t("costGo")}</button></p><p class="err" id="err" role="alert" hidden></p></form><div id="out"></div><div id="mine"></div>`;
  $("form", el).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("button", e.target), err = $("#err", el);
    btn.disabled = true; btn.textContent = t("costBusy"); err.hidden = true;
    try {
      cur = { build: await api("pob", { text: $("#pob", el).value }), own: {}, manual: {}, league: S.league };
      cur.name = title(cur.build);
      if (el.isConnected) update();
    } catch (x) { err.textContent = x.known ? x.message : t("offline"); err.hidden = false; }
    btn.disabled = false; btn.textContent = t("costGo");
  };
  $("#out", el).onchange = onEdit;
  bindExtra($("#out", el), (list) => editItems(() => cur.build.items.push(...list.map((i) => ({ ...i, slot: "extraSlot" })))));
  $("#out", el).onclick = (e) => {
    if (e.target.closest("#toplan")) { openPob(cur.build); dispatchEvent(new CustomEvent("goto", { detail: "plan" })); return; }
    const rm = e.target.closest("[data-rmx]");
    if (rm) { editItems(() => cur.build.items.splice(cur.build.items.findIndex((i) => i.slot === "extraSlot" && i.n === rm.dataset.rmx), 1)); return; }
    if (!e.target.closest("#save")) return;
    cur.id = String(Date.now()); cur.t = Date.now(); cur.v0 = priceBuild(cur.build, S.items, cur).total;
    saved.unshift(cur); persist(); toast(t("costSaved")); update();
  };
  $("#mine", el).onclick = (e) => {
    const b = e.target.closest("[data-id]"); if (!b) return;
    if (b.dataset.act === "del") { saved = saved.filter((x) => x.id !== b.dataset.id); if (cur?.id === b.dataset.id) cur = { ...cur, id: null }; persist(); }
    else { cur = saved.find((x) => x.id === b.dataset.id); scrollTo(0, 0); }
    update();
  };
  update();
}

// เพิ่ม/ลบของเอง: ฐานเทียบ "ตั้งแต่บันทึก" ต้องขยับตาม ไม่ใช่นับเป็นราคาขึ้น
function editItems(f) {
  const total = () => priceBuild(cur.build, S.items, cur).total, a = total();
  f();
  if (cur.id) { cur.v0 += total() - a; persist(); }
  update();
}

function onEdit(e) {
  const { key, name } = e.target.dataset;
  if (name) cur.name = e.target.value.trim() || title(cur.build);
  else if (e.target.type === "checkbox") { if (e.target.checked) cur.own[key] = true; else delete cur.own[key]; }
  else if (e.target.value === "" || +e.target.value < 0) delete cur.manual[key];
  else cur.manual[key] = +e.target.value;
  if (cur.id) persist();
  update();
}

export function update() {
  // ราคาใหม่เข้ามาระหว่างพิมพ์ ต้องไม่ล้างช่องที่กำลังกรอก
  const a = document.activeElement;
  if (a?.id === "extra" && a.value) return;
  if (a?.matches("#out input[type=number], #out input[data-name]") && a.value !== a.defaultValue) return;
  const focus = a?.closest("#out") ? a.dataset.key : null;
  $("#out", root).innerHTML = cur ? result() : "";
  if (focus) [...root.querySelectorAll("[data-key]")].find((x) => x.dataset.key === focus)?.focus();
  const mine = saved.filter((b) => b.league === S.league);
  $("#mine", root).innerHTML = mine.length ? `<section><h3>${t("costMine")}</h3><div class="scroll"><table><tbody>${mine.map((b) => {
    const p = priceBuild(b.build, S.items, b);
    return `<tr><td><span class="nm">${esc(b.name)}</span><br><small class="dim">${esc(title(b.build))} · ${t("level")} ${esc(b.build.level)}</small></td>
      <td class="num"><span class="price">${price(p.total)}</span><br><small>${change(b.v0 ? (p.total / b.v0 - 1) * 100 : null)} <span class="dim">${t("costSince")}</span></small></td>
      <td class="num"><button data-id="${b.id}">${t("costOpen")}</button> <button class="ghost" data-act="del" data-id="${b.id}">${t("remove")}</button></td></tr>`;
  }).join("")}</tbody></table></div></section>` : "";
}

function result() {
  const b = cur.build, p = priceBuild(b, S.items, cur);
  const rows = p.rows.sort((x, y) => (y.v ?? -1) - (x.v ?? -1));
  const stat = [["DPS", b.dps], ["Life", b.life], ["ES", b.es], ["EHP", b.ehp]].filter((s) => s[1]).map(([k, v]) => `${k} <b>${num(Math.round(v))}</b>`).join(" · ");
  const slot = (s) => ["runeSlot", "gemSlot", "extraSlot"].includes(s) ? t(s) : slotName(s);
  return `<section><div class="row"><div class="grow"><input data-name="1" aria-label="${t("buildName")}" value="${esc(cur.name)}" class="title">
      <p class="dim small">${esc(title(b))} · ${t("level")} ${esc(b.level)}${stat ? " · " + stat : ""}</p></div>${b.skills ? `<button id="toplan">${t("costToPlan")}</button>` : ""}${cur.id ? "" : `<button id="save">${t("costSave")}</button>`}</div>
    <div class="dim">${t("costTotal")}</div><div class="total">${price(p.total)}</div>
    <p class="small">${p.owned ? t("costOwned", priceText(p.owned)) + " · " : ""}${p.missing ? `<span class="warn">${t("costMissing", p.missing)}</span>` : ""}</p>
    ${squireNote(b.gems.map((g) => g.n), b.items.filter((i) => i.slot === "extraSlot").length)}
    <div class="scroll"><table><thead><tr><th>${t("own")}</th><th>${t("item")}</th><th class="opt">${t("slot")}</th><th class="num">${t("price")}</th><th class="num opt">${t("change7")}</th><th></th></tr></thead>
    <tbody>${rows.map((r) => `<tr class="${r.own ? "own" : ""}"><td><input type="checkbox" data-key="${esc(r.key)}" aria-label="${t("own")}: ${esc(r.n)}" ${r.own ? "checked" : ""}></td>
      <td>${r.hit ? nameCell(r.hit, `${r.qty > 1 ? ` · ×${r.qty}` : ""}${r.otherBase ? ` · <span class="warn">${t("otherBase")}</span>` : ""}`)
        : `<span class="nm ${r.kind}">${esc(gt(r.n))}</span><br><small class="dim">${esc(gt(r.b))}${r.kind === "u" || r.kind === "c" ? ` ${t("noPrice")}` : ""}${r.qty > 1 ? ` ×${r.qty}` : ""}</small>`}</td>
      <td class="opt dim small">${esc(slot(r.slot))}${r.slot === "extraSlot" ? ` <button class="ghost" data-rmx="${esc(r.n)}" aria-label="${t("remove")}: ${esc(r.n)}">✕</button>` : ""}</td>
      <td class="num price">${r.hit ? price(r.v) : `<input type="number" min="0" step="any" data-key="${esc(r.key)}" value="${r.manual ?? ""}" placeholder="div" title="${t("manual")}" aria-label="${t("manual")}: ${esc(r.n)}">`}</td>
      <td class="num opt">${r.hit ? change(r.hit.ch) : ""}</td><td class="small">${r.kind === "u" ? link(tradeUrl(r), t("trade")) : ""}</td></tr>`).join("")}</tbody></table></div>
    <p class="dim small">${t("rareNote")}</p></section>${extraForm()}`;
}
