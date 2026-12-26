// การคำนวณล้วน ๆ ไม่แตะหน้าจอ (ทดสอบใน tests/pricing.test.js) ราคาทุกตัวเป็น divine
const ALIAS = { "ดีไวน์": "divine", "ดิไวน์": "divine", "ดีวาย": "divine", "เอ็กซ์": "exalted", "เอ็กซอลต์": "exalted", "เคออส": "chaos",
  "แอนนูล": "annulment", "รีกัล": "regal", "เวล": "vaal", "โอเมน": "omen", "เอสเซนส์": "essence", "รูน": "rune", "มิเรอร์": "mirror" };

// ขายเป็นเงินไหนได้มูลค่ามากสุด (ต้องมีคนซื้อขายจริง ได้เงินอย่างน้อย 1 หน่วย และต่างจากเงินอื่นเกิน 5%)
export function bestPair(p, rates, qty = 1) {
  const per = { exalted: rates.exalted, chaos: rates.chaos, divine: 1 };
  const l = Object.keys(per).filter((m) => p[m]?.[1] >= 1 && p[m][0] * qty >= 1).map((m) => [m, p[m][0] / per[m]]).sort((a, b) => b[1] - a[1]);
  return l.length > 1 && l[0][1] > l[1][1] * 1.05 ? l[0][0] : "";
}

// ราคาแกว่งแรงใน 4 วัน -> [เงิน, ต่ำสุด, สูงสุด] ค่าเฉลี่ยของวันจึงตามราคาในเกมไม่ทัน
export function swing(p) {
  const m = ["exalted", "chaos", "divine"].find((x) => p[x]?.[1] >= 1 && p[x][2] > 0);
  return m && p[m][3] >= p[m][2] * 1.4 ? [m, p[m][2], p[m][3]] : null;
}
// อัตราตลาดที่อ่านจากเกม (ต้องการ : มี) -> ราคาต่อชิ้นของของที่ไม่ใช่เงิน; want/have = ไอเทมในสองช่อง
const MONEY = { "Exalted Orb": "exalted", "Chaos Orb": "chaos", "Divine Orb": "divine" };
export function liveRate([w, h], want, have, rates) {
  const sell = MONEY[want.n] && !(MONEY[have.n] && have.v < want.v), item = sell ? have : want, m = MONEY[(sell ? want : have).n];
  if (!m) return null;
  const n = sell ? w / h : h / w, v = n / { exalted: rates.exalted, chaos: rates.chaos, divine: 1 }[m];
  return v > item.v / 8 && v < item.v * 8 ? { k: item.k, m, n, v } : null;      // ห่างเกินไป = อ่านเลขพลาด
}

// รูปที่ใช้ค้นหา: ไม่สน ' ’ ตัวพิมพ์ และ ö/o
export const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’‘`]/g, "");
export const toUnit = (div, unit, rates) => unit === "div" ? div : div * (unit === "ex" ? rates.exalted : rates.chaos);
export const fromUnit = (n, unit, rates) => unit === "div" ? n : n / (unit === "ex" ? rates.exalted : rates.chaos);
export const autoUnit = (div) => Math.abs(div) >= 1 ? "div" : "ex";

// มีคนขาย/ซื้อขายน้อย ราคาเชื่อได้ยาก
export const isThin = (i) => i.cnt != null ? i.cnt < 5 : i.vol < 1;

export function search(items, { q = "", cat = "", min = null, max = null }) {
  const alias = (w) => Object.entries(ALIAS).reduce((s, [th, en]) => s.replaceAll(th, en), w);
  const words = plain(q).trim().split(/\s+/).filter(Boolean).map((w) => [w, alias(w)]);
  return items.filter((i) => {
    if (cat && i.cat !== cat) return false;
    if (min != null && i.v < min) return false;
    if (max != null && i.v > max) return false;
    if (!words.length) return true;
    const hay = i.h || plain(`${i.n} ${i.b || ""} ${(i.mods || []).join(" ")}`);      // h = รวมข้อความไทยแล้ว (main.js)
    return words.every((w) => w.some((x) => hay.includes(x)));
  });
}

// Unique ที่มีในเกมแต่ poe.ninja ไม่มีราคา; names = ชื่อทั้งหมดจากไฟล์เกม
export function unpriced(items, names, q) {
  const words = plain(q).trim().split(/\s+/); if (words.join("").length < 3) return [];
  const have = new Set(items.flatMap((i) => [i.n, i.n.split(" of the ")[0]]));      // Guiding Palm ขายแยกเป็น "of the Mind" ฯลฯ
  return names.filter((n) => { const p = plain(n); return !have.has(n) && words.every((w) => p.includes(w)); });
}

export function movers(items, n = 15) {
  const ok = items.filter((i) => i.ch != null && i.v >= 0.02 && (i.cnt != null ? i.cnt >= 15 : i.vol >= 20));
  return { up: ok.filter((i) => i.ch > 0).sort((a, b) => b.ch - a.ch).slice(0, n),
    down: ok.filter((i) => i.ch < 0).sort((a, b) => a.ch - b.ch).slice(0, n) };
}

// sparkline ของ poe.ninja เป็น % สะสมเทียบกับวันแรก แปลงกลับเป็นราคาแต่ละวัน
export function history(i) {
  if (i.ch == null || i.ch <= -100) return [];
  const base = i.v / (1 + i.ch / 100);
  return (i.sp || []).map((p) => p == null ? null : base * (1 + p / 100));
}

export function findUnique(items, it) {
  const same = items.filter((i) => i.cat.startsWith("Unique") && i.n === it.n);
  const base = same.filter((i) => i.b === it.b);
  const pool = base.length ? base : same;
  const cor = pool.filter((i) => i.cor === it.cor);
  const hit = (cor.length ? cor : pool).toSorted((a, b) => a.v - b.v)[0];
  return hit ? { hit, otherBase: !base.length } : null;
}

// ข้อความจากปุ่ม Copy ของ poe.ninja หรือ Ctrl+C ในเกม (หลายชิ้นต่อกันได้) หรือชื่อ Unique เฉย ๆ -> รายการของ
export function parseCopied(text, items) {
  const s = String(text || "").trim(), RAR = { rare: "RARE", unique: "UNIQUE", magic: "MAGIC" };
  if (!/^Rarity:/m.test(s)) {
    const i = s && items.find((x) => x.cat.startsWith("Unique") && plain(x.n) === plain(s));
    return i ? [{ rarity: "UNIQUE", n: i.n, b: i.b, cor: false, runes: [], mods: [] }] : [];
  }
  return s.split(/^(?=Rarity:)/m).flatMap((part) => {
    const parts = part.split(/^-{4,}\s*$/m).map((x) => x.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("Item Class:")));
    const rarity = RAR[(parts[0][0] || "").replace("Rarity:", "").trim().toLowerCase()], n = parts[0][1];
    if (!rarity || !n) return [];
    const at = parts.findIndex((p) => p.some((l) => l.startsWith("Item Level:"))), all = parts.slice(at + 1).flat();
    return [{ rarity, n, b: parts[0][2] || "", cor: all.includes("Corrupted"), runes: [],
      mods: at < 0 ? [] : all.filter((l) => l !== "Corrupted").map((l) => l.replace(/ \((rune|fractured|desecrated|crafted|implicit|enchant)\)$/, "")) }];
  });
}

const RUNES = new Set(["Runes", "SoulCores", "Idols", "Abyss", "Verisium"]);

// Build จาก PoB -> แถวราคา; saved = { own: {คีย์: true}, manual: {คีย์: ราคา div} }
export function priceBuild(build, items, saved = {}) {
  const own = saved.own || {}, manual = saved.manual || {}, rows = [], seen = {};
  const add = (r) => {
    seen[r.key] = (seen[r.key] || 0) + 1;
    if (seen[r.key] > 1) r.key += "#" + seen[r.key];
    r.own = !!own[r.key];
    r.manual = manual[r.key] ?? null;
    r.v = r.hit ? r.hit.v * r.qty : r.manual;
    rows.push(r);
  };
  for (const it of build.items) {
    if (it.rarity === "NORMAL") continue;
    const u = it.rarity === "UNIQUE" || it.rarity === "RELIC";
    const f = u ? findUnique(items, it) : null;
    add({ key: `${it.slot}|${it.n}|${it.b}`, slot: it.slot, n: it.n, b: it.b, qty: 1, kind: u ? "u" : it.rarity === "RARE" ? "r" : "m",
      hit: f?.hit, otherBase: f?.otherBase });
  }
  const count = (names) => names.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map());
  for (const [n, qty] of count(build.items.flatMap((i) => i.runes))) {
    add({ key: `rune|${n}`, slot: "runeSlot", n, b: "", qty, kind: "c", hit: items.find((i) => RUNES.has(i.cat) && i.n === n) });
  }
  for (const [n, qty] of count(build.gems.map((g) => g.n))) {
    const hit = items.find((i) => i.cat === "LineageSupportGems" && i.n === n);
    if (hit) add({ key: `gem|${n}`, slot: "gemSlot", n, b: "", qty, kind: "c", hit });
  }
  const sum = (l) => l.reduce((a, r) => a + (r.v || 0), 0);
  return { rows, total: sum(rows.filter((r) => !r.own)), owned: sum(rows.filter((r) => r.own)),
    missing: rows.filter((r) => !r.own && r.v == null).length };
}

// ถึงเป้าหรือยัง; แจ้งครั้งเดียวจนกว่าราคาจะหลุดเป้าแล้วกลับมาใหม่
export function checkAlert(w, v) {
  const hit = w.target != null && (w.dir === "above" ? v >= w.target : v <= w.target);
  return { hit, fire: hit && !w.fired };
}

export function classTable(leagues, url) {
  const cur = leagues.find((l) => l.url === url);
  if (!cur) return null;
  const root = url.replace(/(hcssf|ssf|hc)$/, "");
  const share = (suffix, c) => leagues.find((l) => l.url === root + suffix)?.stats.find((s) => s.c === c)?.p ?? null;
  return { total: cur.total, rows: cur.stats.map((s) => {
    const sc = share("", s.c), hc = share("hc", s.c), ssf = share("ssf", s.c);
    return { ...s, hc, ssf, tagHc: sc != null && hc > sc * 1.2, tagSsf: sc != null && ssf > sc * 1.2 };
  }) };
}
