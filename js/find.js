// Ctrl+F หาคำในหน้า: ไฮไลต์ด้วย CSS Highlight ไม่แก้ DOM แท็บที่วาดใหม่เองจึงไม่พัง
import { t } from "./i18n.js";
import { plain } from "./pricing.js";

// ตำแหน่งที่เจอในข้อความเดิม [เริ่ม, จบ] ไม่สน ' ตัวพิมพ์ และ ö/o เหมือนช่องค้นหา
export function findIn(text, q) {
  const want = plain(q).trim(), at = [], out = []; if (!want) return out;
  let s = "", n = 0;
  for (const c of text) { const p = plain(c); for (let i = 0; i < p.length; i++) at.push(n); s += p; n += c.length; }
  at.push(n);
  for (let i = s.indexOf(want); i >= 0; i = s.indexOf(want, i + want.length)) {
    const last = at[i + want.length - 1];
    out.push([at[i], last + String.fromCodePoint(text.codePointAt(last)).length]);
  }
  return out;
}

let bar = null, back = null, found = [], cur = 0, timer = 0;
const main = () => document.getElementById("main");

// กล่องที่พับอยู่และซ่อน el ไว้ จากในไปนอก (หัวข้อของกล่องเองมองเห็นอยู่แล้ว ไม่นับ)
function folds(el) {
  const out = [];
  for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) if (!d.open && !d.querySelector(":scope > summary")?.contains(el)) out.push(d);
  return out;
}
function scan() {
  const q = bar.querySelector("input").value, w = document.createTreeWalker(main(), NodeFilter.SHOW_TEXT);
  found = [];
  for (let n = w.nextNode(); n && q.trim(); n = w.nextNode()) {
    const p = n.parentElement; if (!n.data.trim() || p.closest("option, textarea, title")) continue;
    const shut = folds(p).at(-1);       // เนื้อหาที่พับอยู่นับด้วย เปิดให้ตอนไปถึง
    if (!(shut || p).checkVisibility()) continue;
    const l = findIn(n.data, q);
    // ชื่อไทยที่มีชื่ออังกฤษซ่อนใน title: พิมพ์อังกฤษก็เจอ
    if (!l.length && p.matches(".nm[title]") && findIn(p.title, q).length) l.push([0, n.length]);
    for (const [a, b] of l) { const r = new Range(); r.setStart(n, a); r.setEnd(n, b); found.push(r); }
  }
}
function paint() {
  const q = bar.querySelector("input").value.trim();
  cur = Math.min(cur, Math.max(0, found.length - 1));
  CSS.highlights.set("find", new Highlight(...found));
  CSS.highlights.set("find-on", Object.assign(new Highlight(...found.slice(cur, cur + 1)), { priority: 1 }));
  bar.querySelector("output").textContent = !q ? "" : found.length ? `${cur + 1} / ${found.length}` : t("findNone");
}
function jump(step) {
  if (!found.length) return;
  cur = (cur + step + found.length) % found.length;
  const el = found[cur].startContainer.parentElement;
  for (const d of folds(el)) d.open = true;
  el.scrollIntoView({ block: "center", inline: "nearest" });
  paint();
}
const redo = () => { clearTimeout(timer); timer = setTimeout(() => { if (bar) { scan(); paint(); } }, 120); };
const watch = typeof MutationObserver === "undefined" ? null : new MutationObserver(redo);

function close() {
  if (!bar) return;
  watch.disconnect(); clearTimeout(timer); bar.remove(); bar = null; found = [];
  CSS.highlights.delete("find"); CSS.highlights.delete("find-on");
  if (back?.isConnected) back.focus({ preventScroll: true });
}
function open() {
  const sel = String(getSelection()).trim();
  if (!bar) {
    back = document.activeElement; cur = 0;
    bar = Object.assign(document.createElement("div"), { id: "find" }); bar.setAttribute("role", "search");
    bar.innerHTML = `<input type="text" spellcheck="false" autocomplete="off"><output aria-live="polite"></output><button data-go="-1">↑</button><button data-go="1">↓</button><button data-go="0">✕</button>`;
    const box = bar.querySelector("input");
    box.placeholder = t("findText"); box.setAttribute("aria-label", t("findText"));
    ["findPrev", "findNext", "findClose"].forEach((k, i) => { const b = bar.querySelectorAll("button")[i]; b.title = t(k); b.setAttribute("aria-label", t(k)); });
    box.oninput = () => { clearTimeout(timer); cur = 0; scan(); jump(0); paint(); };
    bar.onclick = (e) => { const b = e.target.closest("button"); if (b) +b.dataset.go ? jump(+b.dataset.go) : close(); };
    bar.onkeydown = (e) => {
      if (e.key === "Escape") close();
      else if (e.key === "Enter" && e.target === box && !e.isComposing) { e.preventDefault(); jump(e.shiftKey ? -1 : 1); }
    };
    document.body.append(bar);
    watch.observe(main(), { childList: true, subtree: true, characterData: true });
  }
  const box = bar.querySelector("input");
  if (sel && sel.length < 60 && !sel.includes("\n")) { box.value = sel; box.oninput(); }
  box.focus(); box.select();
}

export function setup() {
  addEventListener("keydown", (e) => {
    // ดูปุ่มจริง ไม่ดูตัวอักษร: แป้นไทยกด F ได้ "ด"
    if (e.code === "KeyF" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      const all = document.querySelector("#main #q");       // แท็บราคาแสดงทีละส่วน ช่องเดิมค้นได้ทั้งหมด กดซ้ำ = หาในหน้า
      if (all && !bar && document.activeElement !== all) { all.scrollIntoView({ block: "center" }); all.focus(); all.select(); } else open();
    } else if (e.key === "F3" && bar) { e.preventDefault(); jump(e.shiftKey ? -1 : 1); }
  });
}
export { close };
