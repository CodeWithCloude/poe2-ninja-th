import assert from "node:assert/strict";
import test from "node:test";
import { decide } from "../js/league.js";

const L = (...n) => n.map((name) => ({ name, hc: /^H(C|ard)/.test(name) })), old = ["A", "HC A", "Standard", "Hardcore"];
test("ลีกใหม่: ถามเฉพาะชนิดเดียวกัน เปิดครั้งแรกไม่ถาม ลีกหายจึงย้ายเอง", () => {
  const now = L("B", "HC B", ...old);
  assert.deepEqual(decide(now, old, "A"), { gone: "", fresh: "B" });
  assert.deepEqual(decide(now, old, "HC A"), { gone: "", fresh: "HC B" });
  assert.deepEqual([decide(now, null, "A"), decide(now, [...old, "B", "HC B"], "A"), decide(now, old, "B")], [{ gone: "", fresh: "" }, { gone: "", fresh: "" }, { gone: "", fresh: "" }]);
  assert.deepEqual([decide(L("B", "HC B", "Standard", "Hardcore"), old, "A").gone, decide(L("B", "HC B", "Standard"), old, "HC A").gone, decide([], old, "A").gone], ["B", "HC B", ""]);
});
