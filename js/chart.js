// กราฟราคารายวัน: จุด = [[วันนับจาก 1970, ราคา div]]
import { esc, priceText } from "./core.js";

const day = (d) => new Date(d * 864e5).toLocaleDateString(document.documentElement.lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
// label = ข้อความของแกนเวลา (ปกติรายวัน), text = ข้อความของราคา
export function chart(pts, w = 460, h = 110, label = day, text = priceText) {
  if (pts.length < 2 || pts[0][0] === pts.at(-1)[0]) return "";
  const vs = pts.map((p) => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), d0 = pts[0][0], d1 = pts.at(-1)[0];
  const x = (d) => 4 + (d - d0) / (d1 - d0) * (w - 8), y = (v) => h - 20 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * (h - 40);
  const xy = pts.map(([d, v]) => [x(d).toFixed(1), y(v).toFixed(1), `${label(d)} · ${text(v)}`]);
  return `<figure class="chart"><figcaption>${esc(xy.at(-1)[2])}</figcaption><svg viewBox="0 0 ${w} ${h}" data-xy="${esc(JSON.stringify(xy))}" role="img" aria-label="${esc(`${xy[0][2]} → ${xy.at(-1)[2]}`)}">
    <line class="grid" x1="0" x2="${w}" y1="${y(hi)}" y2="${y(hi)}"/><line class="grid" x1="0" x2="${w}" y1="${y(lo)}" y2="${y(lo)}"/>
    <text x="4" y="${y(hi) - 5}">${esc(text(hi))}</text>${hi === lo ? "" : `<text x="4" y="${y(lo) + 14}">${esc(text(lo))}</text>`}
    <path d="M${xy.map((p) => p[0] + " " + p[1]).join("L")}"/><line class="cross" y1="0" y2="${h}" hidden/><circle r="4" cx="${xy.at(-1)[0]}" cy="${xy.at(-1)[1]}"/></svg></figure>`;
}
document.addEventListener("pointermove", (e) => {
  const svg = e.target.closest?.(".chart svg"); if (!svg) return;
  const xy = JSON.parse(svg.dataset.xy), r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * svg.viewBox.baseVal.width;
  const p = xy.reduce((a, b) => Math.abs(b[0] - px) < Math.abs(a[0] - px) ? b : a);
  const c = svg.querySelector("circle"), l = svg.querySelector(".cross");
  c.setAttribute("cx", p[0]); c.setAttribute("cy", p[1]); l.setAttribute("x1", p[0]); l.setAttribute("x2", p[0]); l.removeAttribute("hidden");
  svg.closest("figure").firstElementChild.textContent = p[2];
});
