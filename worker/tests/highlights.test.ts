import test from "node:test";
import assert from "node:assert/strict";
import { pickMoments, shorten, wrapLines } from "../src/highlights/moments.ts";

const F = (text: string, t: number[], skill = "saque", confidence = "alta") => ({ text, skill, confidence, evidence_timestamps: t });

test("pickMoments: sequência sem sobreposição, força primeiro, no máximo 1 oportunidade", () => {
  const m = pickMoments({
    strengths: [F("Bom saque", [30]), F("Voleio firme", [31.5], "voleio"), F("Smash forte", [10], "smash", "media")],
    technical_findings: [F("Empunhadura correta", [50], "saque")],
    improvement_areas: [F("Posição na rede", [70], "posicionamento"), F("Outra", [90], "deslocamento")],
  }, 100);
  assert.deepEqual(m.map((x) => x.t), [10, 30, 31.5, 50, 70].filter((t) => m.some((x) => x.t === t)));
  assert.ok(m.length >= 4);
  assert.equal(m.filter((x) => x.kind === "evoluir").length, 1);
  assert.ok(m.every((x, i) => i === 0 || x.start >= m[i - 1].end - 1e-9));
  assert.ok(m.every((x) => x.end - x.start >= 2));
  assert.equal(m[0].label, "Ponto forte · Smash · 0:10");
});
test("pickMoments: vídeo curto com achados próximos vira sequência contínua", () => {
  const m = pickMoments({ strengths: [F("A", [3]), F("B", [5.1]), F("C", [7.1]), F("D", [9.1])] }, 20);
  assert.ok(m.length >= 3);
  assert.ok(m.every((x, i) => i === 0 || Math.abs(x.start - m[i - 1].end) < 1e-9 || x.start > m[i - 1].end));
});
test("pickMoments: ignora achados sem segundos ou fora do vídeo e respeita o total", () => {
  assert.deepEqual(pickMoments({ strengths: [F("x y z", []), F("fora", [500])] }, 60), []);
  const many = Array.from({ length: 12 }, (_, i) => F(`Lance ${i}`, [i * 20 + 5]));
  const m = pickMoments({ strengths: many }, 300, { max: 12, maxTotal: 20 });
  assert.ok(m.reduce((s, x) => s + x.end - x.start, 0) <= 20);
});
test("shorten tira referência a quadro", () => {
  assert.equal(shorten("Postura estável (quadros 3 e 4) na espera"), "Postura estável na espera");
});
test("shorten e wrapLines", () => {
  const s = shorten("Excelente posicionamento de rede, fechando o ângulo e antecipando a devolução do adversário durante todo o ponto disputado", 60);
  assert.ok(s.length <= 61 && s.endsWith("…"));
  assert.ok(wrapLines("uma frase bem longa para quebrar em várias linhas de texto", 20).split("\n").every((l) => l.length <= 20));
});

import { boxesAt, expandPolygon, headBox, maskFrame, othersBoxes, outsideBitmap } from "../src/highlights/mask.ts";
import { applyH, courtHomography } from "../src/court.ts";

test("máscara: fora da quadra = 255, dentro = 0, caixas pintam o rosto", () => {
  const poly = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.9 }, { x: 0.2, y: 0.9 }];
  const b = outsideBitmap(poly, 10, 10);
  assert.equal(b[5 * 10 + 5], 0); assert.equal(b[0], 255); assert.equal(b[99], 255);
  assert.equal(outsideBitmap(null, 4, 4).every((v) => v === 0), true);
  const big = expandPolygon(poly, 1.5); assert.ok(big[0].x < 0.2 && big[2].x > 0.8);
  const f = maskFrame(new Uint8Array(100), [{ x1: 0.4, y1: 0.4, x2: 0.6, y2: 0.6 }], 10, 10);
  assert.equal(f[5 * 10 + 5], 255); assert.equal(f[0], 0);
});
test("othersBoxes: poupa o jogador marcado e desfoca os outros", () => {
  const H = courtHomography([{ x: 0.1, y: 0.9 }, { x: 0.9, y: 0.9 }, { x: 0.8, y: 0.3 }, { x: 0.2, y: 0.3 }])!;
  const mk = (cx: number, y2: number) => ({ x1: cx - 0.03, x2: cx + 0.03, y1: y2 - 0.2, y2, score: 0.9 });
  const me = mk(0.4, 0.8), other = mk(0.7, 0.5);
  const pos = applyH(H, 0.4, 0.8)!;
  const out = othersBoxes([{ t: 0, dets: [me, other] }, { t: 1, dets: [me, other] }], [{ t: 0, x: pos.x, y: pos.y }], H);
  assert.equal(out[0].boxes.length, 1);                       // só o outro
  assert.ok(out[0].boxes[0].x1 < 0.7 && out[0].boxes[0].x2 > 0.7);
  assert.equal(out[1].boxes.length, 2);                       // sem posição do jogador em t=1: desfoca todos
  assert.equal(boxesAt(out, 0.1).length, 3);                  // união com o vizinho
  assert.ok(headBox(me).y2 < me.y2);
});
