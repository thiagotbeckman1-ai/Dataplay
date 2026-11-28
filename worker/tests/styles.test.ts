import { test } from "node:test";
import assert from "node:assert/strict";
import { isStyle, isVoice, PHRASES, phraseKey, replayIndexes, replayWindow, STYLES } from "../src/highlights/styles.ts";

test("todo estilo tem as frases usadas pelo render", () => {
  for (const id of Object.keys(STYLES) as (keyof typeof STYLES)[]) {
    for (const k of ["abertura", "forte", "tecnica", "tatica", "evoluir", "replay", "fim"]) assert.ok(PHRASES[id][k], `${id}.${k}`);
  }
});
test("phraseKey: específica só em ponto forte; outros usam frase neutra", () => {
  assert.equal(phraseKey("narrador", { kind: "forte", skill: "defesa" }), "forte_defesa");
  assert.equal(phraseKey("narrador", { kind: "forte", skill: "outros" }), "forte");
  assert.equal(phraseKey("narrador", { kind: "evoluir", skill: "smash" }), "evoluir");
  assert.equal(phraseKey("coach", { kind: "tecnica", skill: "voleio" }), "tecnica");
  for (const id of Object.keys(STYLES) as (keyof typeof STYLES)[]) for (const s of ["saque", "devolucao", "voleio", "smash", "defesa", "deslocamento"]) assert.ok(PHRASES[id][phraseKey(id, { kind: "forte", skill: s })]);
});
test("replayIndexes: só pontos fortes, no máximo n", () => {
  const ms = [{ kind: "evoluir" }, { kind: "forte" }, { kind: "tecnica" }, { kind: "forte" }, { kind: "forte" }] as { kind: "forte" | "evoluir" | "tecnica" }[];
  assert.deepEqual(replayIndexes(ms, 2), [1, 3]);
  assert.deepEqual(replayIndexes(ms, 0), []);
});
test("replayWindow fica dentro do trecho", () => {
  const w = replayWindow({ t: 5, start: 4.5, end: 7 });
  assert.equal(w.start, 4.5); assert.equal(w.end, 6.3);
});
test("validadores", () => { assert.ok(isStyle("coach")); assert.ok(!isStyle("x")); assert.ok(isVoice("sem_voz")); assert.ok(!isVoice("robo")); });
