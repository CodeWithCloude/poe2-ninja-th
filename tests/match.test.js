import assert from "node:assert/strict";
import test from "node:test";
import { distance, fromCopied, matchScan, scanTotal } from "../js/match.js";

const u = (n, b, v, img, cor = false) => ({ k: n + b + cor, cat: "UniqueArmours", n, b, v, cor, img });
const items = [u("Mageblood", "Utility Belt", 439, "mb"), u("Crown of Eyes", "Hallowed Crown", 5, "ce"), u("Crown of Eyes", "Vermeil Circlet", 2, "ce2"), u("Crown of Eyes", "Vermeil Circlet", 1, "ce2", true),
  { k: "c", n: "Chaos Orb", v: 0.04, img: "c" }, { k: "gc", n: "Greater Chaos Orb", v: 0.2, img: "gc" }, { k: "a", n: "Rune A", v: 1, img: "same" }, { k: "b", n: "Rune B", v: 3, img: "same" }];
const L = (t, y = 0, o = {}) => ({ t, x: 0, y, w: 100, h: 10, ...o });
const P = (img, o = {}) => ({ img, s: 0.9, x: 900, y: 0, w: 53, h: 53, alt: null, ...o });
const names = (r) => r.map((x) => [x.hit.n, x.qty, x.by]);

test("อ่านชื่อ: OCR เพี้ยนเล็กน้อย จำนวน ชื่อที่ยาวกว่าชนะ และข้อความมั่วไม่ติด", () => {
  assert.equal(distance("kitten", "sitting", 5), 3);
  assert.deepEqual(names(matchScan(items, { lines: [L("Magebl0od"), L("12x Chaos Orb", 90), L("Greater Chaos Orb", 200), L("FDILJ1aEJt-nenwmw: 8-15", 300), L("Dex", 400)] })),
    [["Mageblood", 1, "name"], ["Chaos Orb", 12, "name"], ["Greater Chaos Orb", 1, "name"]]);
});
test("ชื่อฐานในบรรทัดถัดไปเลือกตัวที่ถูก ไม่มีก็เอาตัวถูกสุดที่ไม่ Corrupted", () => {
  assert.equal(matchScan(items, { lines: [L("Crown of Eyes"), L("Hallowed Crown", 14)] })[0].hit.v, 5);
  assert.equal(matchScan(items, { lines: [L("Crown of Eyes")] })[0].hit.v, 2);
});
test("รูป: นับซ้ำ รูปที่เหมือนกันให้เลือก และชื่อกับรูปของชิ้นเดียวไม่ถูกนับสองครั้ง", () => {
  const r = matchScan(items, { lines: [L("Mageblood")], hits: [P("mb"), P("c"), P("c", { x: 60 }), P("same"), P("zzz")] });
  assert.deepEqual(names(r), [["Mageblood", 1, "name"], ["Rune A", 1, "pic"], ["Chaos Orb", 2, "pic"]]);
  assert.deepEqual([r[1].sure, r[1].items.length, r[2].sure], [false, 2, true]);
  r[0].off = true; assert.equal(+scanTotal(r).toFixed(2), 1.08);
});
test("คลิกชิ้นเดียว: รูปมาก่อน ชื่อที่ไกลเกินไม่เอา", () => {
  assert.deepEqual(names(matchScan(items, { at: [5, 5], lines: [L("Mageblood", 0, { d: 900 }), L("Chaos Orb", 0, { d: 20 })], hits: [P("ce")] })), [["Crown of Eyes", 1, "pic"], ["Chaos Orb", 1, "name"]]);
});

test("ข้อความ Ctrl+C: ชื่อไทย จำนวนในกอง ฐาน Corrupted เลเวลหินหยาบ และของไม่มีราคา", () => {
  const th = { "Rune A": "อักขระเอ", "Uncut Skill Gem": "หินสกิลหยาบ" }, tr = (s) => th[s] || s;
  const all = [...items.map((i) => i.b ? { ...i, cnt: 9 } : i), { k: "u19", n: "Uncut Skill Gem (Level 19)", v: 2 }, { k: "u9", n: "Uncut Skill Gem (Level 9)", v: 1 }];
  const f = (s) => fromCopied(all, s.replaceAll("|", "\r\n"), tr), D = "|--------|";
  let r = f(`ชนิด: เงินตรา|ความหายาก: เงินตรา|อักขระเอ${D}ขนาดกอง: 1,204/5000${D}คำอธิบาย|`);
  assert.deepEqual([r.row.hit.n, r.row.qty], ["Rune A", 1204]);
  assert.equal(f(`X: Y|Crown of Eyes|Hallowed Crown${D}เกราะ: 3/4`).row.hit.v, 5);
  assert.deepEqual([f(`X: Y|Crown of Eyes|Vermeil Circlet${D}a${D}Corrupted`).row.hit.v, f(`X: Y|Crown of Eyes|Vermeil Circlet${D}a`).row.qty], [1, 1]);
  assert.equal(f(`X: Y|<size:37>{หินสกิลหยาบ}${D}เลเวล: 19`).row.hit.k, "u19");
  assert.equal(f(`ชนิด: หอก|ความหายาก: แรร์|Loath Edge|Grand Spear${D}ไอเทมเลเวล: 81`).name, "Loath Edge · Grand Spear");
  assert.equal(f("ข้อความธรรมดา"), null);
});

test("รายการรางวัลภาษาไทย: รวมผล OCR สองตัว ไม่เอาราคาตัวธรรมดามาแทนตัวไร้ที่ติ", () => {
  const T = { "Perfect Orb of Transmutation": "Orb of Transmutation ไร้ที่ติ", "Greater Orb of Transmutation": "Orb of Transmutation ชั้นสูง", "Masterwork Rune": "อักขระชิ้นเอก", "Iron Rune": "อักขระเหล็ก" }, tr = (s) => T[s] || s;
  const all = ["Orb of Transmutation", ...Object.keys(T)].map((n, i) => ({ k: n, n, v: i + 1, img: n }));
  const run = (en, th) => matchScan(all, { lines: en.map((t, i) => L(t, i * 50)), thai: th.map((t, i) => L(t, i * 50 + 1)) }, tr).map((r) => [r.hit.n, r.qty, r.sure]);
  // ข้อความจริงจากภาพของผู้เล่น
  assert.deepEqual(run(["lx Orb of Transmutation ISfiä", "lx 5nUS:ÜU1öfÄ"], ["1x Orb of ๆ + ไร้ที่ติ", "3x อักขระชิ้นเอก"]), [["Masterwork Rune", 3, true], ["Perfect Orb of Transmutation", 1, true]]);
  assert.deepEqual(run(["lx Orb of Transmutation ISfiä"], ["1x Orb of ณุท เตยรัน ไร้ที่ดิ"]), [["Perfect Orb of Transmutation", 1, true]]);
  assert.deepEqual(run(["lx Orb of Transmutation ISfiä"], []), [["Orb of Transmutation", 1, false]]);
  assert.deepEqual(run(["5x Orb of Transmutation"], ["5x Orb of Transmutation"]), [["Orb of Transmutation", 5, true]]);
  assert.deepEqual(run([], ["ความเสียหายกายภาพของอักขระเหล็กนี้เพิ่มขึ้นตามเลเวลของผู้เล่น"]), []);
});

test("จำนวนในกองและเลขโรมันบอกชั้นของ Orb", () => {
  const all = ["Chaos Orb", "Greater Chaos Orb", "Perfect Chaos Orb"].map((n, i) => ({ k: n, n, v: i + 1, img: "c" }));
  const r = matchScan(all, { hits: [P("c", { n: 19, tier: 0 }), P("c", { n: 2, tier: 2 }), P("c", { n: 1, tier: 3 }), P("c", { n: 5, tier: 2 })] });
  assert.deepEqual(r.map((x) => [x.hit.n, x.qty, x.sure]), [["Chaos Orb", 19, true], ["Greater Chaos Orb", 7, true], ["Perfect Chaos Orb", 1, true]]);
});

test("หน้าแลกเงินตรา: ชื่อข้างไอคอนชนะรูป และรูปที่ไม่ชัดต้องมีชื่อยืนยัน", () => {
  const T = { "Rune A": "อักขระโบราณแห่งสะเก็ด", "Rune B": "อักขระโบราณแห่งการสกัด" }, tr = (s) => T[s] || s;
  const all = [{ k: "a", n: "Rune A", v: 5, img: "a" }, { k: "b", n: "Rune B", v: 1, img: "b" }];
  const r = matchScan(all, { hits: [P("b", { n: 2, th: "อักขระโบราณแห่ง สะเก็ด", shop: true }), P("b", { x: 200, n: 3, weak: true, shop: true })] }, tr);
  assert.deepEqual(r.map((x) => [x.hit.n, x.qty]), [["Rune A", 2]]);
});

test("ชื่อไทยที่คล้ายกัน เลือกตัวที่ผิดน้อยกว่า ไม่ใช่ตัวที่ยาวกว่า", () => {
  const T = { A: "ลางบอกเหตุสงเคราะห์", B: "ลางบอกเหตุเสี่ยงเคราะห์" }, all = Object.keys(T).map((n) => ({ k: n, n, v: 1, img: n }));
  for (const n of "AB") assert.equal(matchScan(all, { lines: [L("abc")], thai: [L(T[n])] }, (s) => T[s] || s)[0].hit.n, n);
});
test("หน้าค้าเงินตรา: ลายพื้นหลังข้างไอคอนจริงไม่ถูกนับซ้ำ แต่ของในคอลัมน์ถัดไปยังอยู่", () => {
  const h = (img, x, o = {}) => P(img, { x, w: 39, h: 39, shop: true, th: "Chaos Orb", ...o });
  assert.deepEqual(names(matchScan(items, { hits: [h("c", 533), h("gc", 494, { weak: true, y: 10 }), h("gc", 437, { weak: true, y: 14 })] })), [["Chaos Orb", 1, "pic"]]);
  assert.deepEqual(names(matchScan(items, { hits: [h("c", 300, { weak: true }), h("gc", 340, { weak: true })] })), [["Chaos Orb", 1, "pic"]]);
  assert.deepEqual(names(matchScan(items, { hits: [h("c", 100), h("c", 320, { weak: true }), h("c", 100, { weak: true, y: 60 })] })), [["Chaos Orb", 3, "pic"]]);
});
