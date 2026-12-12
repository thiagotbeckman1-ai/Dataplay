import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { isStyle, isVoice, PHRASES, phraseKey, reactionKey, replayIndexes, replayKey, replayWindow, STYLES } from "../src/highlights/styles.ts";

test("todas as vozes têm os arquivos de todas as frases", () => {
  for (const v of ["atlas", "orion", "helios", "dinamico"] as const) for (const k of Object.keys(PHRASES[v])) assert.ok(existsSync(new URL(`../assets/voices/${v}/${k}.mp3`, import.meta.url)), `${v}/${k}`);
});
test("phraseKey: só ponto forte, por voz", () => {
  assert.equal(phraseKey("atlas", { kind: "forte", skill: "defesa" }), "forte_defesa");
  assert.equal(phraseKey("orion", { kind: "forte", skill: "smash" }), "forte_smash");
  assert.equal(phraseKey("atlas", { kind: "forte", skill: "voleio" }), null);
  assert.equal(phraseKey("atlas", { kind: "evoluir", skill: "defesa" }), null);
  assert.equal(phraseKey("dinamico", { kind: "forte", skill: "defesa" }), "precisao");
  assert.equal(phraseKey("dinamico", { kind: "forte", skill: "defesa" }, 7), "rally");
  assert.equal(phraseKey("dinamico", { kind: "forte", skill: "smash" }), null);
  assert.equal(phraseKey("dinamico", { kind: "tecnica", skill: "defesa" }), null);
  assert.equal(phraseKey("sem_voz", { kind: "forte", skill: "defesa" }), null);
});
test("replay e reação: só voz Dinâmica", () => {
  assert.equal(replayKey("dinamico", { skill: "smash" }), "replay");
  assert.equal(replayKey("dinamico", { skill: "defesa" }), "camera_lenta");
  assert.equal(replayKey("atlas", { skill: "smash" }), null);
  assert.equal(reactionKey("dinamico"), "reacao"); assert.equal(reactionKey("helios"), null);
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
test("validadores", () => { assert.ok(isStyle("coach")); assert.ok(!isStyle("x")); assert.ok(isVoice("helios")); assert.ok(isVoice("dinamico")); assert.ok(isVoice("sem_voz")); assert.ok(!isVoice("masculina")); });

test("replayWindow nunca fica com duração negativa quando o trecho foi empurrado para depois do lance", () => {
  for (const m of [{ t: 10, start: 12, end: 15 }, { t: 20, start: 12, end: 15 }, { t: 12.2, start: 12, end: 14.5 }, { t: 3, start: 0, end: 2.5 }]) {
    const w = replayWindow(m);
    assert.ok(w.start >= m.start && w.end <= m.end, JSON.stringify({ m, w }));
    assert.ok(w.end - w.start >= 1.5, JSON.stringify({ m, w }));
  }
});
