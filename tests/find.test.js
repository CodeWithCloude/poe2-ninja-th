import assert from "node:assert/strict";
import test from "node:test";
import { findIn } from "../js/find.js";

test("หาคำ: ไม่สนตัวพิมพ์ ' และเครื่องหมายบนตัวอักษร ตำแหน่งตรงข้อความเดิม", () => {
  const cut = (s, q) => findIn(s, q).map(([a, b]) => s.slice(a, b));
  assert.deepEqual(cut("Sione's Temper", "siones t"), ["Sione's T"]);
  assert.deepEqual(cut("Mjölner และ mjolner", "mjol"), ["Mjöl", "mjol"]);
  assert.deepEqual(cut("เอสเซนส์ว่องไวไร้ที่ติ", "ว่องไว"), ["ว่องไว"]);
  assert.deepEqual(findIn("😀 orb orb", "orb"), [[3, 6], [7, 10]]);
  assert.deepEqual([findIn("abc", " "), findIn("abc", "'"), findIn("", "a")], [[], [], []]);
});
