import assert from "node:assert/strict";
import test from "node:test";
import { DAY, JOIN, KEEP, MAX, gain, midnight, places, record, series, toRows, totalNow, trim } from "../js/wealthcalc.js";

const T0 = 1e12, now = { ex: 2, gem: 10 }, P = (k) => now[k], near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
test("แถวแคป -> ยอด: รวมชิ้นซ้ำ ไม่นับแถวที่ตัดออก และแคปหลายรอบรวมกัน", () => {
  const h = (k, v) => ({ k, v }); assert.deepEqual(toRows([{ hit: h("ex", 1), qty: 3 }, { hit: h("ex", 1), qty: 2 }, { hit: h("gem", 5), qty: 1, off: true }]), [["ex", 5, 1]]);
  let l = record([], "A", [["ex", 5, 1]], T0); l = record(l, "A", [["ex", 1, 1], ["gem", 1, 5]], T0 + 60e3, true);
  assert.deepEqual([l.length, l[0].v, l[0].rows], [1, 11, [["ex", 6, 1], ["gem", 1, 5]]]);
  assert.equal(record(l, "A", [["ex", 1, 1]], T0 + JOIN + 60e3 + 1, true).length, 2);
});
test("กำไรแยกจากของกับราคา และผลรวมตรงกับมูลค่าที่เปลี่ยนจริง", () => {
  let l = record([], "A", [["ex", 10, 1], ["gem", 1, 10]], T0); l = record(l, "A", [["ex", 13, 1.5]], T0 + DAY);
  const g = gain(l, T0 + 1, P); near(g.items, 3 * 2 - 10); near(g.price, 10); near(g.total, totalNow(l, P) - l[0].v);
  assert.deepEqual(g.moved.map((m) => [m.k, m.n]), [["gem", -1], ["ex", 3]]);
});
test("เพิ่มที่เก็บใหม่ไม่ใช่กำไร ย้ายของข้ามที่หักล้างกัน ของไม่มีราคาใช้ราคาเดิม", () => {
  let l = record([], "A", [["ex", 10, 2]], T0); l = record(l, "B", [["gem", 5, 10]], T0 + DAY); near(gain(l, T0 + 1, P).total, 0); assert.deepEqual(series(l).map((x) => x[1]), [70, 70]);
  l = record(l, "A", [["ex", 4, 2]], T0 + 2 * DAY); l = record(l, "B", [["gem", 5, 10], ["ex", 6, 2]], T0 + 2 * DAY + 1); const g = gain(l, T0 + DAY + 1, P); near(g.total, 0); assert.equal(g.moved.length, 0);
  near(totalNow(record([], "C", [["lost", 2, 7]], T0), P), 14);
});
test("จุดเก่าเก็บแค่ยอด แต่ครั้งล่าสุดของทุกที่ยังอยู่ และจำนวนไม่บวม", () => {
  let l = record([], "เก่า", [["ex", 1, 1]], T0); l = record(l, "A", [["ex", 1, 1]], T0 + 1); l = record(l, "A", [["ex", 2, 1]], T0 + KEEP + DAY);
  assert.deepEqual(l.map((x) => [x.p, !!x.rows]), [["เก่า", true], ["A", false], ["A", true]]); assert.ok(Number.isFinite(gain(l, T0 + 2, P).total));
  const many = trim([l[0], ...Array.from({ length: MAX + 50 }, (_, i) => ({ at: T0 + i + 5, p: "A", v: 1, rows: [] }))], T0 + DAY); assert.ok(many.length <= MAX + 1 && places(many).length === 2);
  const m = new Date(midnight(Date.now()) + 1); assert.deepEqual([m.getHours(), m.getMinutes()], [0, 0]);
});
