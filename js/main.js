// จุดเริ่ม: เมนู ลีก หน่วยเงิน ภาษา และการอัปเดตอัตโนมัติ
import { $, S, api, esc, num, orb, prefs, savePrefs, store } from "./core.js";
import { hasDict, hay, setDict, setThai } from "./gametext.js";
import { addNames, setLang, t } from "./i18n.js";
import * as classes from "./classes.js";
import * as convert from "./convert.js";
import { grant } from "./dbtext.js";
import * as cost from "./cost.js";
import * as find from "./find.js";
import * as help from "./help.js";
import * as items from "./items.js";
import * as league from "./league.js";
import * as movers from "./movers.js";
import { plain } from "./pricing.js";
import * as plan from "./plan.js";
import * as prices from "./prices.js";
import * as scan from "./scan.js";
import * as sim from "./sim.js";
import * as skills from "./skills.js";
import * as update from "./update.js";
import * as watch from "./watch.js";
import * as wealth from "./wealth.js";
import * as words from "./words.js";

const TABS = { prices: ["tabPrices", prices], movers: ["tabMovers", movers], scan: ["tabScan", scan], items: ["tabItems", items], skills: ["tabSkills", skills], cost: ["tabCost", cost], plan: ["tabPlan", plan], sim: ["tabSim", sim], classes: ["tabClasses", classes], watch: ["tabWatch", watch], wealth: ["tabWealth", wealth], convert: ["tabConvert", convert], help: ["tabHelp", help] };
const POLL = 20000;
let info = null, problem = "", job = 0, waiting = "";

function chrome() {
  if (scan.popup) { prefs.tab = "scan"; document.body.classList.add("popup"); }
  document.documentElement.lang = prefs.lang;
  document.title = $("#title").textContent = t("title");
  $("#pin").textContent = t("pin"); $("#words").textContent = t("wordTitle"); $("#help").textContent = t("tabHelp");
  $("#lang").textContent = prefs.lang === "th" ? "EN" : "ไทย";
  $("#league").setAttribute("aria-label", t("league")); $("#unit").setAttribute("aria-label", t("unit"));
  $("#league").innerHTML = S.leagues.map((l) => `<option ${l.name === S.league ? "selected" : ""}>${esc(l.name)}</option>`).join("");
  $("#unit").innerHTML = [["auto", t("auto")], ["div", "Divine"], ["ex", "Exalted"], ["chaos", "Chaos"]].map(([v, n]) => `<option value="${v}" ${v === prefs.unit ? "selected" : ""}>${n}</option>`).join("");
  $("#nav").innerHTML = Object.entries(TABS).filter(([k]) => k !== "help").map(([k, [n]]) => `<button data-tab="${k}" ${k === prefs.tab ? 'aria-current="page"' : ""}>${t(n)}</button>`).join("");
}

function show() {
  // สร้างกล่องใหม่ทุกครั้ง ตัวจัดการเหตุการณ์ของแท็บเก่าจะไม่ค้าง
  const el = document.createElement("div");
  $("#main").replaceChildren(el);
  if (S.ready) TABS[prefs.tab][1].render(el); else el.innerHTML = `<p class="dim">${esc(problem || t("loading"))}</p>`;
}

function status() {
  const r = S.rates;
  $("#rates").innerHTML = S.ready ? `<span>1 ${orb("div")} = ${num(r.exalted)} ${orb("ex")}</span><span>1 ${orb("div")} = ${num(r.chaos)} ${orb("chaos")}</span>` : "";
  if (!info) { $("#status").textContent = problem || t("loading"); return; }
  const now = Date.now() / 1000, age = Math.floor((now - info.updated) / 60), wait = Math.max(0, Math.floor((info.checked + (info.failed.length ? 60 : info.refresh) - now) / 60));
  $("#status").innerHTML = `${t("updated", t("ago", age), t("within", wait))}`
    + (info.failed.length ? ` · <span class="bad">${t("failed", info.failed.map((c) => t(c)).join(", "))}</span>` : "") + (problem ? ` · <span class="bad">${esc(problem)}</span>` : "");
}

const addHay = () => { for (const i of S.items) i.h = plain(hay(i.n, i.b, ...(i.mods || []), ...(i.gs || []).map((g) => grant(g[0]).name))); };
let asking = false, textAt = 0;
// ข้อความเกมภาษาไทย: โหลดครั้งเดียว ระหว่างรอแสดงอังกฤษไปก่อน
async function loadThai() {
  if ((hasDict() && Date.now() - textAt < 6 * 36e5) || asking) return;      // หน้าอังกฤษก็ใช้: อ่านชื่อไทยจากเกม
  asking = true;
  try {
    const d = await api("text"); textAt = Date.now(); setDict(d); S.uniques = d.uniques || []; addHay();
    if (S.ready && !document.activeElement?.matches("#main input, #main textarea, #main select")) show();
  } catch { /* ลองใหม่รอบหน้า */ } finally { asking = false; }
}

async function poll() {
  loadThai();
  if (!scan.popup) { update.check(); league.check(chrome); }
  const name = S.league;
  if (waiting === name) return;   // รอบก่อนยังไม่เสร็จ
  waiting = name;
  const mine = ++job;
  try {
    const d = await api(`prices?league=${encodeURIComponent(name)}&since=${info?.updated ?? ""}`);
    if (mine !== job) return;       // เปลี่ยนลีกไปแล้วระหว่างรอ
    problem = ""; info = d; addNames(d.names);
    if (!d.same) {
      const old = S.byKey;
      S.items = d.items; addHay(); S.rates = d.rates; S.byKey = new Map(d.items.map((i) => [i.k, i]));
      S.moved = new Set(d.items.filter((i) => old.has(i.k) && old.get(i.k).v !== i.v).map((i) => i.k));
      const first = !S.ready;
      S.ready = true;
      if (!scan.popup) watch.runAlerts();
      if (first) show(); else TABS[prefs.tab][1].update();
      S.moved = new Set();
    }
  } catch (e) {
    if (mine !== job) return;
    problem = e.known ? e.message : t("offline");
    if (!S.ready) show();
  } finally { if (mine === job) waiting = ""; }
  status();
}

function setLeague(name) {
  S.league = prefs.league = name; savePrefs();
  S.ready = false; S.items = []; S.byKey = new Map(); info = null; problem = "";
  show(); status();
  return poll();
}

async function start() {
  try { S.leagues = await api("leagues"); } catch (e) {
    problem = e.known ? e.message : t("offline"); show(); status(); setTimeout(start, 10000); return;
  }
  const name = S.leagues.some((l) => l.name === prefs.league) ? prefs.league : S.leagues[0].name;
  S.league = name; chrome();
  if (!scan.popup) { league.setup((n) => { setLeague(n); chrome(); }); league.look(S.leagues); }
  await setLeague(name);
  setInterval(poll, POLL);
}

setLang(prefs.lang); setThai(prefs.lang === "th"); chrome(); show(); status();
const go = (k) => { find.close(); prefs.tab = k; savePrefs(); chrome(); show(); scrollTo(0, 0); };
addEventListener("goto", (e) => go(e.detail));
addEventListener("craftitem", (e) => { sim.load(e.detail); go("sim"); });
// หน้าต่างเล็กส่งไอเทมมาให้คราฟต่อ
addEventListener("storage", (e) => { if (scan.popup || e.key !== "poe2nt.handoff") return; const d = store.get("handoff", null); if (d && Date.now() - d.at < 60000) { sim.load(d.item); go("sim"); } });
$("#nav").onclick = (e) => { const b = e.target.closest("button"); if (b) go(b.dataset.tab); };
$("#help").onclick = () => go("help");
$("#words").onclick = () => words.guide();
$("#league").onchange = (e) => { setLeague(e.target.value); league.look(S.leagues); };
$("#unit").onchange = (e) => { prefs.unit = e.target.value; savePrefs(); show(); };
// มีเฉพาะตอนเปิดเป็นแอป Windows (app.py)
const desktop = () => {
  if (scan.popup) return;
  scan.setKey(); window.pywebview.api.copy_watch(prefs.copyPop !== false); if (prefs.tab === "scan") show();
  const b = $("#pin");
  const set = (on) => { prefs.pin = on; savePrefs(); b.setAttribute("aria-pressed", on); window.pywebview.api.pin(on); };
  b.hidden = false; b.onclick = () => set(!prefs.pin);
  if (prefs.pin) set(true);
  window.pywebview.api.tray(prefs.tray !== false, t("trayOpen"), t("trayQuit"), t("trayNote"));
};
if (window.pywebview?.api?.pin) desktop(); else addEventListener("pywebviewready", desktop, { once: true });
$("#lang").onclick = () => { find.close(); words.close(); prefs.lang = prefs.lang === "th" ? "en" : "th"; setLang(prefs.lang); setThai(prefs.lang === "th"); addHay(); loadThai(); savePrefs(); chrome(); show(); status(); window.pywebview?.api.tray(prefs.tray !== false, t("trayOpen"), t("trayQuit"), t("trayNote")); scan.setKey(); update.paint(); league.paint(); };
// app.py เรียกในหน้าต่างผลเมื่อแคปเสร็จ; ค่าตั้งอาจเปลี่ยนจากหน้าต่างหลักแล้ว
const wake = () => {
  Object.assign(prefs, store.get("prefs", {})); setLang(prefs.lang); setThai(prefs.lang === "th"); chrome();
  if (prefs.league && prefs.league !== S.league && S.leagues.length) setLeague(prefs.league); else show();
};
window.onScan = (id) => { wake(); scan.open(id); };
window.onCopied = (text) => { wake(); scan.copied(text); };
if (scan.popup) addEventListener("keydown", (e) => { if (e.key === "Escape") window.pywebview?.api.close(); }); else { find.setup(); words.setup(); }
start();
