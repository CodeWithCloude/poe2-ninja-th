import assert from "node:assert/strict";
import test from "node:test";
import { distance, matchScan, scanTotal } from "../js/match.js";

const u = (n, b, v, img, cor = false) => ({ k: n + b + cor, cat: "UniqueArmours", n, b, v, cor, img });
const items = [u("Mageblood", "Utility Belt", 439, "mb"), u("Crown of Eyes", "Hallowed Crown", 5, "ce"), u("Crown of Eyes", "Vermeil Circlet", 2, "ce2"), u("Crown of Eyes", "Vermeil Circlet", 1, "ce2", true),
  { k: "c", n: "Chaos Orb", v: 0.04, img: "c" }, { k: "gc", n: "Greater Chaos Orb", v: 0.2, img: "gc" }, { k: "a", n: "Rune A", v: 1, img: "same" }, { k: "b", n: "Rune B", v: 3, img: "same" }];
const L = (t, y = 0, o = {}) => ({ t, x: 0, y, w: 100, h: 10, ...o });
const P = (img, o = {}) => ({ img, s: 0.9, x: 0, y: 0, w: 53, h: 53, alt: null, ...o });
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
