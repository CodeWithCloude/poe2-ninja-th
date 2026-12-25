// วาด Passive Tree บน canvas: ลากเลื่อน ล้อซูม คลิกลง/ถอนแต้ม
import { $, esc } from "./core.js";
import { gt, hay } from "./gametext.js";
import { t } from "./i18n.js";
import { ascTree, pathTo, points, removeNode } from "./planner.js";

const COL = { line: "#4a5759", on: "#e3dccb", node: "#5d6b6c", notable: "#9aa79f", key: "#e08a4c", jewel: "#9fb0ee", hit: "#e8dc7a", path: "#7fc48c", bg: "#181e20" };
const SIZE = { "": 26, n: 44, k: 62, j: 40, r: 70 };
const view = { x: 0, y: 0, s: 0 };
let side = "main", q = "", undo = [];

export function treeView(el, { tree, cls, plan, onChange }) {
  const asc = ascTree(cls, plan.asc), inSide = (n) => side === "asc" ? n.a === asc && n.k !== "r" : !n.a;
  let taken = new Set(plan.nodes), hover = null, path = new Set();
  el.innerHTML = `<div class="tools"><button data-side="main">Passive Tree</button><button data-side="asc">Ascendancy</button><input type="search" id="tq" value="${esc(q)}" placeholder="${t("treeFind")}" aria-label="${t("treeFind")}">
    <button data-act="tundo">${t("simUndo")}</button><button data-act="tclear">${t("treeClear")}</button></div><p class="small dim" id="tinfo"></p>
    <div class="treebox"><canvas tabindex="0" aria-label="Passive Tree"></canvas><div class="tip c treetip" hidden></div></div><p class="small dim">${t("treeHelp")}</p>`;
  const cv = $("canvas", el), tip = $(".treetip", el), g = cv.getContext("2d");
  const sx = (x) => (x - view.x) * view.s + cv.width / 2, sy = (y) => (y - view.y) * view.s + cv.height / 2;
  const nodes = () => [...tree.byId.values()].filter(inSide);

  function fit() {
    const l = side === "asc" ? nodes() : [...plan.nodes.map((i) => tree.byId.get(i)).filter((n) => n && !n.a), tree.byId.get(cls.r)];
    const xs = l.map((n) => n.x), ys = l.map((n) => n.y), pad = side === "asc" ? 300 : 1500;
    const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
    view.x = (x0 + x1) / 2; view.y = (y0 + y1) / 2; view.s = Math.min(cv.width / (x1 - x0), cv.height / (y1 - y0));
  }
  function info() {
    const p = points(tree, plan.nodes), need = p.main - (plan.level - 1);
    $("#tinfo", el).innerHTML = `${t("treePoints", p.main, plan.level, plan.level - 1)}${need > 0 ? ` ${t("treeQuest", need)}` : ""} · <span class="${p.asc > 8 ? "warn" : ""}">Ascendancy ${p.asc}/8</span>${plan.lost ? ` · <span class="warn">${t("treeLost", plan.lost)}</span>` : ""}`;
    for (const b of el.querySelectorAll("[data-side]")) b.setAttribute("aria-pressed", b.dataset.side === side);
    $("[data-act=tundo]", el).disabled = !undo.length;
  }
  function draw() {
    if (!cv.isConnected) return;
    g.fillStyle = COL.bg; g.fillRect(0, 0, cv.width, cv.height);
    const lw = Math.max(1, view.s * 9), list = nodes(), hit = q.trim().toLowerCase();
    const edge = (a, b) => {
      const [cx, cy, r] = a.o;
      if (r && r === b.o[2] && cx === b.o[0] && cy === b.o[1]) {
        const a1 = Math.atan2(a.y - cy, a.x - cx); let d = Math.atan2(b.y - cy, b.x - cx) - a1;
        while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        g.moveTo(sx(a.x), sy(a.y)); g.arc(sx(cx), sy(cy), r * view.s, a1, a1 + d, d < 0);
      } else { g.moveTo(sx(a.x), sy(a.y)); g.lineTo(sx(b.x), sy(b.y)); }
    };
    const on = (n) => taken.has(n.i) || n.i === cls.r || (n.f && n.a), lines = [[], [], []];
    for (const n of list) for (const j of tree.adj.get(n.i)) {
      const m = tree.byId.get(j); if (j < n.i || !m || !inSide(m)) continue;
      lines[on(n) && on(m) ? 1 : (path.has(n.i) || on(n)) && (path.has(j) || on(m)) ? 2 : 0].push([n, m]);
    }
    [[COL.line, 1], [COL.on, 2], [COL.path, 2]].forEach(([c, k], i) => { g.strokeStyle = c; g.lineWidth = lw * k; g.beginPath(); for (const [a, b] of lines[i]) edge(a, b); g.stroke(); });
    for (const n of list) {
      const x = sx(n.x), y = sy(n.y), r = Math.max(1.6, SIZE[n.k] * view.s);
      if (x < -r || y < -r || x > cv.width + r || y > cv.height + r) continue;
      if (hit && hay(n.n, ...n.s).includes(hit)) { g.fillStyle = COL.hit; g.beginPath(); g.arc(x, y, r + Math.max(4, 14 * view.s), 0, 7); g.fill(); }
      const c = { "": COL.node, n: COL.notable, k: COL.key, j: COL.jewel, r: COL.line }[n.k];
      g.beginPath(); if (n.k === "k") g.rect(x - r, y - r, r * 2, r * 2); else g.arc(x, y, r, 0, 7);
      g.fillStyle = on(n) ? COL.on : path.has(n.i) ? COL.path : COL.bg; g.fill();
      g.strokeStyle = on(n) && n.k !== "k" && n.k !== "j" ? COL.on : c; g.lineWidth = Math.max(1, r * 0.35); g.stroke();
    }
  }
  const at = (e) => {
    const r = cv.getBoundingClientRect(), k = cv.width / r.width, mx = (e.clientX - r.left) * k, my = (e.clientY - r.top) * k;
    let best = null, bd = 12 * k;
    for (const n of nodes()) { const d = Math.hypot(sx(n.x) - mx, sy(n.y) - my) - SIZE[n.k] * view.s; if (d < bd) { bd = d; best = n; } }
    return { n: best, mx, my };
  };
  function showTip(e) {
    tip.hidden = !hover; if (!hover) return;
    const add = taken.has(hover.i) ? t("treeRemove") : path.size ? t("treeAdd", path.size) : "";
    tip.innerHTML = `<header>${esc(hover.k === "r" ? cls.n : gt(hover.n))}</header><ul>${hover.s.map((s) => `<li>${esc(gt(s))}</li>`).join("") || (hover.k === "r" || hover.k === "j" ? "" : `<li class="dim">${t("treeNoText")}</li>`)}</ul><small class="dim">${add}</small>`;
    const r = cv.parentElement.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    tip.style.left = `${Math.max(0, Math.min(x + 16, r.width - tip.offsetWidth - 4))}px`; tip.style.top = `${y + 18 + tip.offsetHeight > r.height ? Math.max(0, y - tip.offsetHeight - 12) : y + 18}px`;
  }
  const change = (list) => { undo.push(plan.nodes); if (undo.length > 50) undo.shift(); set(list); };
  const set = (list) => { plan.nodes = list; taken = new Set(list); path = new Set(); onChange(); info(); draw(); };
  let drag = null;
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; };
  cv.onpointermove = (e) => {
    if (drag) {
      const k = cv.width / cv.getBoundingClientRect().width, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) { view.x = drag.vx - dx * k / view.s; view.y = drag.vy - dy * k / view.s; tip.hidden = true; draw(); }
      return;
    }
    const { n } = at(e);
    if (n !== hover) { hover = n; path = new Set(n && !taken.has(n.i) ? pathTo(tree, cls, asc, plan.nodes, n.i) : []); draw(); }
    showTip(e);
  };
  cv.onpointerup = (e) => {
    const d = drag; drag = null; if (!d || d.moved) return;
    const { n } = at(e); if (!n) return;
    if (taken.has(n.i)) change(removeNode(tree, cls, asc, plan.nodes, n.i));
    else { const p = pathTo(tree, cls, asc, plan.nodes, n.i); if (p.length) change([...plan.nodes, ...p]); }
    showTip(e);
  };
  cv.onpointerleave = () => { hover = null; path = new Set(); tip.hidden = true; draw(); };
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    const { mx, my } = at(e), wx = (mx - cv.width / 2) / view.s + view.x, wy = (my - cv.height / 2) / view.s + view.y;
    view.s = Math.min(1.2, Math.max(0.012, view.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
    view.x = wx - (mx - cv.width / 2) / view.s; view.y = wy - (my - cv.height / 2) / view.s; draw();
  }, { passive: false });
  $("#tq", el).oninput = (e) => { q = e.target.value; draw(); };
  $(".tools", el).onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.side) { side = b.dataset.side; fit(); info(); draw(); }
    else if (b.dataset.act === "tundo") set(undo.pop());
    else if (plan.nodes.length) change([]);
  };
  const size = () => { const r = cv.getBoundingClientRect(), k = devicePixelRatio || 1; if (r.width) { cv.width = r.width * k; cv.height = r.height * k; } };
  new ResizeObserver(() => { if (cv.isConnected) { size(); draw(); } }).observe(cv);
  size(); fit(); info(); draw();
}
export const resetUndo = () => { undo = []; };
