import test from "node:test";
import assert from "node:assert/strict";
import { skillRows } from "../src/lib/skills.ts";

test("skillRows agrupa por habilidade e ignora achados sem habilidade válida", () => {
  const rows = skillRows([{ skill: "saque" }, { skill: "saque" }, { skill: "voleio" }, { text: "sem skill" }, { skill: "xyz" }], [{ skill: "saque" }, { skill: "defesa" }]);
  assert.deepEqual(rows.map((r) => [r.skill, r.strengths, r.improvements]), [["saque", 2, 1], ["defesa", 0, 1], ["voleio", 1, 0]]);
  assert.deepEqual(skillRows(undefined, null), []);
});
