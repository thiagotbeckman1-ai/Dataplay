import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { isStyle, isVoice, PHRASES, phraseKey, replayIndexes, replayWindow, STYLES } from "../src/highlights/styles.ts";

test("todas as vozes têm os arquivos de todas as frases", () => {
  for (const v of ["atlas", "orion", "helios"]) for (const k of Object.keys(PHRASES)) assert.ok(existsSync(new URL(`../assets/voices/${v}/${k}.mp3`, import.meta.url)), `${v}/${k}`);
});
test("phraseKey: só ponto forte de defesa ou smash", () => {
  assert.equal(phraseKey({ kind: "forte", skill: "defesa" }), "forte_defesa");
  assert.equal(phraseKey({ kind: "forte", skill: "smash" }), "forte_smash");
  assert.equal(phraseKey({ kind: "forte", skill: "voleio" }), null);
  assert.equal(phraseKey({ kind: "evoluir", skill: "defesa" }), null);
  assert.equal(phraseKey({ kind: "tecnica", skill: "smash" }), null);
});
test("replayIndexes: só pontos fortes, no máximo n", () => {
  const ms = [{ kind: "evoluir" }, { kind: "forte" }, { kind: "tecnica" }, { kind: "forte" }, { kind: "forte" }] as { kind: "forte" | "evoluir" | "tecnica" }[];
  assert.deepEqual(replayIndexes(ms, 2), [1, 3]);
  assert.deepEqual(replayIndexes(ms, 0), []);
  assert.equal(STYLES.coach.replays, 0);
});
test("replayWindow fica dentro do trecho", () => {
  const w = replayWindow({ t: 5, start: 4.5, end: 7 });
  assert.equal(w.start, 4.5); assert.equal(w.end, 6.3);
});
test("validadores", () => { assert.ok(isStyle("coach")); assert.ok(!isStyle("x")); assert.ok(isVoice("helios")); assert.ok(isVoice("sem_voz")); assert.ok(!isVoice("masculina")); });
