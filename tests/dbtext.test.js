// ตัวช่วยของแท็บไอเทม / สกิล (js/dbtext.js)
import test from "node:test";
import assert from "node:assert/strict";
import { aps, at, costValue, grant, hayOf, labelled, icon, levelIndex, matches, maxLevel, metres, nameFirst, pct, pick, priceIndex, range, secs, unpack, missingUniques, withThai } from "../js/dbtext.js";

test("ข้อความตามภาษา: ไม่มีไทยใช้อังกฤษ", () => {
  assert.equal(pick(["Rings", "แหวน"], true), "แหวน");
  assert.equal(pick(["Rings", "แหวน"], false), "Rings");
  assert.equal(pick(["Rings"], true), "Rings");
  assert.equal(pick(undefined, true), "");
});
test("หน่วยของค่าในไฟล์เกม", () => {
  assert.equal(secs(125), "0.125");
  assert.deepEqual([secs(1200), secs(250), pct(700), pct(-300), aps(833), aps(952), metres(17), metres(120)], ["1.2", "0.25", "7", "-3", "1.2", "1.05", "1.7", "12"]);
  assert.deepEqual([range(260), range([10, 14])], ["260", "10–14"]);
  assert.deepEqual([costValue("Mana", 104), costValue("ManaPerMinute", 355), costValue("LifePerMinute", 60)], ["104", "5.9", "1"]);
});
test("ค่าตามเลเวล: เลเวลที่ไม่มีข้อมูลใช้เลเวลต่ำกว่าที่ใกล้สุด", () => {
  assert.deepEqual([levelIndex([1, 2, 3], 2), levelIndex([1, 2, 3], 40), levelIndex([1], 20), levelIndex([1, 5, 10], 7), levelIndex([3, 4], 1)], [1, 2, 0, 1, 0]);
  assert.deepEqual([at(5, 3), at([1, 2, 3], 1), at([1, 2, 3], 9), at(undefined, 0)], [5, 2, 3, undefined]);
  assert.equal(maxLevel({ parts: [{ lv: [1] }, { lv: [1, 2, 40] }] }), 40);
});
test("แกะข้อความต่อเลเวล (คู่กับ pack ใน dbdata.py)", () => {
  const e = { p: ["Deals ", " to ", " Fire Damage"], v: [["9", "13"], ["12", "18"]] };
  assert.deepEqual([unpack(e, 0), unpack(e, 1), unpack(e, 5)], ["Deals 9 to 13 Fire Damage", "Deals 12 to 18 Fire Damage", "Deals 12 to 18 Fire Damage"]);
  assert.equal(unpack("same", 7), "same");
  assert.deepEqual([unpack(["", "3% more"], 0), unpack(["", "3% more"], 1)], ["", "3% more"]);
  assert.equal(unpack({ p: ["เพิ่ม ", "%"], v: [["3"]] }, 0), "เพิ่ม 3%");
});
test("ค้นหา: ทุกคำต้องเจอ ไม่สนตัวพิมพ์และเครื่องหมาย", () => {
  const h = hayOf("Kaom's Heart", ["Body Armours", "เสื้อเกราะ"], undefined, [["+1 to Level"]]);
  assert.ok(matches(h, "kaoms heart") && matches(h, "เสื้อ level") && matches(h, ""));
  assert.ok(!matches(h, "kaom ring"));
});
test("ราคา: Unique แยกจากของทั่วไป", () => {
  const p = priceIndex([{ n: "Ruby", cat: "UniqueJewels", v: 5 }, { n: "Ruby", cat: "Currency", v: 1 }, { n: "Ruby", cat: "UniqueJewels", v: 2 }]);
  assert.deepEqual([p.uniq.get("Ruby").map((i) => i.v), p.base.get("Ruby").map((i) => i.v), p.base.get("x")], [[5, 2], [1], undefined]);
});
test("ลิงก์รูป: เข้ารหัสชื่อไฟล์ที่มีช่องว่าง", () => {
  assert.equal(icon("2DItems/Currency/Influence Exalts/ConquerorOrb"), "https://repoe-fork.github.io/poe2/Art/2DItems/Currency/Influence%20Exalts/ConquerorOrb.webp");
  assert.equal(icon(""), "");
});
test("ผลค้นหา: ชื่อตรงทั้งคำ > ขึ้นต้น > มีคำค้น > เจอในคำอธิบาย ลำดับเดิมไม่เปลี่ยน", () => {
  const list = [{ n: "Note", d: "uses Exalted Orb" }, { n: "Crusader's Exalted Orb" }, { n: "Exalted Orb Shard" }, { n: "Hunter's Exalted Orb" }, { n: "Exalted Orb", t: "ออร์บ" }];
  assert.deepEqual(nameFirst(list, " Exalted  orb ", (r) => [r.n, r.t]).map((r) => r.n), ["Exalted Orb", "Exalted Orb Shard", "Crusader's Exalted Orb", "Hunter's Exalted Orb", "Note"]);
  assert.deepEqual(nameFirst(list, "ออร์บ", (r) => [r.n, r.t])[0].n, "Exalted Orb");
  assert.equal(nameFirst(list, "  ", (r) => [r.n]), list);
});
test("สกิลที่ไอเทมให้ และบรรทัดค่าของไอเทมจาก poe.ninja", () => {
  assert.deepEqual(grant("Level (14-18) Perfect Draw"), { name: "Perfect Draw", lv: "14-18", max: 18 });
  assert.deepEqual(grant("Level 19 Starborn Onslaught"), { name: "Starborn Onslaught", lv: "19", max: 19 });
  assert.deepEqual(grant("Something new"), { name: "Something new", lv: "", max: 0 });      // รูปแบบใหม่ยังแสดงชื่อได้
  assert.deepEqual([labelled("Physical Damage: (248-298)-(416-499)"), labelled("Level: 65"), labelled("No colon")], [["Physical Damage", "(248-298)-(416-499)"], ["Level", "65"], ["No colon", ""]]);
});
test("ค้น mod ของ Unique เป็นไทยได้: ข้อความ poe.ninja เป็นอังกฤษ ต้องมีคำแปลอยู่ในข้อความค้นหาด้วย", () => {
  const tr = (s) => ({ "Consume a Soul when you Hit an exposed enemy": "กลืนกินวิญญาณ 1 ดวง เมื่อคุณปะทะศัตรู" })[s] || s;
  const h = hayOf(withThai(["Consume a Soul when you Hit an exposed enemy", "No Thai yet", "", null], tr));
  assert.ok(matches(h, "กลืนกินวิญญาณ") && matches(h, "consume soul") && matches(h, "no thai"));
  assert.deepEqual(withThai(["A"], (s) => s), ["A"]);      // ไม่มีคำแปล ไม่ใส่ซ้ำ
  assert.deepEqual(withThai(undefined, tr), []);
});
test("Unique ที่มีบน poe.ninja แต่ไฟล์เกมยังไม่มี ถูกเติมเป็นแถว พร้อมหมวดจากฐาน", () => {
  const D = { uniques: [{ n: "Old", c: "Mace" }, { n: "Hand", c: "Gloves" }], items: [{ n: "Construct Hammer", c: "One Hand Mace" }, { n: "Tethering Bands", c: "Gloves" }, { n: "Vase Relic", c: "Relic" }] };
  const uniq = new Map([["Old", [{ b: "Construct Hammer" }]], ["Goldshaper", [{ b: "Construct Hammer", img: "x.png" }]], ["The Master's Reach", [{ b: "Tethering Bands" }]], ["The Desperate Alliance", [{ b: "Vase Relic" }]], ["Brand New", [{ b: "Unknown Base" }]]]);
  assert.deepEqual(missingUniques(D, uniq), [{ n: "Goldshaper", c: "Mace", img: "x.png" }, { n: "The Master's Reach", c: "Gloves", img: "" }, { n: "The Desperate Alliance", c: "Relic", img: "" }, { n: "Brand New", c: "", img: "" }]);
});
