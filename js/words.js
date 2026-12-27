// คำเฉพาะของเกม: ขีดเส้นใต้ ชี้แล้วขึ้นคำอธิบาย Alt+คลิกเปิดไกด์ (ไม่แก้ DOM ใช้ CSS Highlight เหมือน find.js)
import { esc, prefs } from "./core.js";
import { gameWords, wordsIn } from "./gametext.js";
import { OWN, QUIET, TERMS } from "./glossary.js";
import { t } from "./i18n.js";

const quote = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const idOf = new Map(Object.entries(TERMS).flatMap(([id, l]) => l.map((w) => [w, id])));
const TERM = new RegExp(`(?<![A-Za-z])(?:${[...idOf.keys()].sort((a, b) => b.length - a.length).map(quote).join("|")})(?:s(?![A-Za-z]))?(?![A-Za-z])|(?<![A-Za-z])T\\d{1,2}(?![A-Za-z\\d])`, "g");
export const entry = (id) => {
  const g = gameWords()[id], own = !g && OWN[id], th = prefs.lang === "th"; if (!own && !g) return null;      // เกมเพิ่มคำอธิบายทางการเมื่อไร ใช้ของเกมทันที
  return own ? { name: own[th ? 0 : 1], alt: "", text: own[th ? 2 : 3] } : { name: (th && g[2]) || g[0], alt: th && g[2] ? g[0] : "", text: (th && g[3]) || g[1] };
};
// คำในข้อความหนึ่งชิ้น -> [[เริ่ม, จบ, รหัส]]
export function termsIn(text) {
  return [...text.matchAll(TERM)].map((m) => [m.index, m.index + m[0].length, idOf.get(m[0]) || idOf.get(m[0].replace(/s$/, "")) || "Tier"]);
}

let spots = new Map(), timer = 0, wait = 0, tip = null, panel = null, trail = [];
function scan() {
  spots = new Map(); const lines = [];
  for (const root of document.querySelectorAll("#main")) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.data.trim() || n.parentElement.closest("option, textarea, title, .nm, .it, header")) continue;
      const l = (wordsIn(n.data) || termsIn(n.data)).filter(([, , id]) => entry(id)); if (!l.length) continue;
      spots.set(n, l);
      for (const [a, b, id] of l) if (!QUIET.has(id)) { const r = new Range(); r.setStart(n, a); r.setEnd(n, b); lines.push(r); }
    }
  }
  CSS.highlights.set("word", new Highlight(...lines));
}
function under(x, y) {
  const c = document.caretPositionFromPoint?.(x, y), r0 = c ? null : document.caretRangeFromPoint?.(x, y), node = c?.offsetNode || r0?.startContainer;
  for (const [a, b, id] of spots.get(node) || []) {
    const r = new Range(); r.setStart(node, a); r.setEnd(node, Math.min(b, node.length));
    if ([...r.getClientRects()].some((q) => x >= q.left - 1 && x <= q.right + 1 && y >= q.top - 1 && y <= q.bottom + 1)) return id;
  }
  return null;
}
// [รหัส|คำ] ในคำอธิบาย -> ลิงก์ (ในไกด์) หรือข้อความเฉย ๆ (ใน tooltip)
const rich = (s, link) => esc(s).replace(/\[([^\[\]|]+)(?:\|([^\[\]]+))?\]/g, (_, id, w) => link && entry(id) ? `<button class="link" data-word="${id}">${w || id}</button>` : w || id);
const plainText = (s) => s.replace(/\[([^\[\]|]+)(?:\|([^\[\]]+))?\]/g, (_, id, w) => w || id);
function hide() { clearTimeout(wait); tip?.remove(); tip = null; }
function show(id, x, y) {
  hide(); const e = entry(id), s = plainText(e.text), cut = s.length > 420;
  tip = document.createElement("div"); tip.id = "word"; tip.dataset.id = id; tip.setAttribute("role", "tooltip");
  tip.innerHTML = `<b>${esc(e.name)}</b>${e.alt ? ` <small>${esc(e.alt)}</small>` : ""}<p>${esc(cut ? s.slice(0, 400).replace(/\s+\S*$/, "") + " …" : s)}</p><small>${t(cut ? "wordMore" : "wordOpen")}</small>`;
  document.body.append(tip);
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - w - 12))}px`; tip.style.top = `${y + 20 + h > innerHeight - 8 ? Math.max(8, y - h - 14) : y + 20}px`;
}

// ---------- ไกด์ ----------
export function guide(id = "") {
  hide();
  if (!panel) {
    trail = []; panel = document.createElement("aside"); panel.id = "guide"; panel.setAttribute("aria-label", t("wordTitle"));
    panel.innerHTML = `<header><button class="ghost" data-back aria-label="${t("wordBack")}" title="${t("wordBack")}">←</button><b>${t("wordTitle")}</b><button class="ghost" data-shut aria-label="${t("findClose")}">✕</button></header><input type="search" placeholder="${t("wordFind")}" aria-label="${t("wordFind")}"><div class="body"></div>`;
    document.body.append(panel);
    panel.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if ("shut" in b.dataset) shut(); else if ("back" in b.dataset) { trail.pop(); paint(); } else if (b.dataset.word) guide(b.dataset.word);
    };
    panel.querySelector("input").oninput = paint;
    panel.onkeydown = (e) => { if (e.key === "Escape") shut(); };
  }
  const box = panel.querySelector("input"); box.value = "";
  if (trail.at(-1) !== id) trail.push(id);
  paint(); if (!id) box.focus();
}
function shut() { panel?.remove(); panel = null; }
const all = () => [...new Set([...Object.keys(OWN), ...Object.keys(gameWords())])].map((id) => [id, entry(id)]).filter(([, e]) => e.name);
function paint() {
  const q = panel.querySelector("input").value.trim().toLowerCase(), id = trail.at(-1), e = !q && id && entry(id), body = panel.querySelector(".body");
  panel.querySelector("[data-back]").disabled = trail.length < 2;
  if (e) { body.innerHTML = `<h2>${esc(e.name)}</h2>${e.alt ? `<p class="dim small">${esc(e.alt)}</p>` : ""}<div class="def">${rich(e.text, true)}</div>`; body.scrollTop = 0; return; }
  const own = Object.keys(OWN), hit = ([, x]) => `${x.name} ${x.alt}`.toLowerCase().includes(q), l = (q ? all().filter(hit) : own.map((k) => [k, entry(k)])).slice(0, 80);
  body.innerHTML = `<p class="dim small">${t(q ? "wordHits" : "wordStart", l.length)}</p>${l.map(([k, x]) => `<button class="fam" data-word="${k}">${esc(x.name)}${x.alt ? ` <small class="dim">${esc(x.alt)}</small>` : ""}</button>`).join("")}`;
}

export function setup() {
  const redo = () => { clearTimeout(timer); timer = setTimeout(scan, 150); };
  new MutationObserver(redo).observe(document.getElementById("main"), { childList: true, subtree: true, characterData: true }); redo();
  let id = null;
  addEventListener("pointermove", (e) => {
    const now = e.target.closest?.("#main") && !e.buttons ? under(e.clientX, e.clientY) : null;
    if (now === id && (now || !tip)) return;
    id = now; hide();
    if (id) wait = setTimeout(() => { if (id) show(id, e.clientX, e.clientY); }, 300);
  }, { passive: true });
  addEventListener("scroll", () => { id = null; hide(); }, { passive: true, capture: true });
  document.documentElement.addEventListener("pointerleave", () => { id = null; hide(); });
  // Alt+คลิกต้องไม่ไปกดปุ่มหรือพับ/กางรายการที่คำนั้นอยู่
  for (const k of ["pointerdown", "mousedown", "click"]) addEventListener(k, (e) => {
    if (!e.altKey || e.button || !e.target.closest?.("#main")) return;
    const w = under(e.clientX, e.clientY); if (!w) return;
    e.preventDefault(); e.stopPropagation(); if (k === "click") guide(w);
  }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
}
export const close = () => { hide(); shut(); };
