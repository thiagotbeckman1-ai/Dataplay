import { test } from "node:test";
import assert from "node:assert/strict";
import { applyH, courtHomography, parseTracking } from "../src/court.ts";

// Câmera atrás da quadra: perto (embaixo) é mais largo que longe (em cima).
const corners = [{ x: 0.1, y: 0.9 }, { x: 0.9, y: 0.9 }, { x: 0.7, y: 0.3 }, { x: 0.3, y: 0.3 }];
const good = { v: 1, frameTime: 1, corners, player: { x: 0.5, y: 0.6 } };

test("homografia leva os 4 cantos aos cantos da quadra", () => {
  const H = courtHomography(corners)!;
  const near = (a: { x: number; y: number } | null, x: number, y: number) => { assert.ok(a); assert.ok(Math.hypot(a.x - x, a.y - y) < 1e-6); };
  near(applyH(H, 0.1, 0.9), 0, 0); near(applyH(H, 0.9, 0.9), 8, 0); near(applyH(H, 0.7, 0.3), 8, 16); near(applyH(H, 0.3, 0.3), 0, 16);
});
test("centro da quadra no vídeo fica perto do centro real (rede em y=8 está mais perto do fundo da imagem)", () => {
  const H = courtHomography(corners)!;
  const c = applyH(H, 0.5, 0.6)!;
  assert.ok(Math.abs(c.x - 4) < 0.01);
  assert.ok(c.y > 4 && c.y < 8, `y=${c.y}`); // perspectiva: o meio da imagem NÃO é o meio da quadra
});
test("calibração válida passa e campos extras são descartados", () => {
  const t = parseTracking({ ...good, extra: "x" });
  assert.ok(t); assert.equal((t as unknown as Record<string, unknown>).extra, undefined);
});
test("só o toque no jogador é uma marcação válida (cantos opcionais)", () => {
  const t = parseTracking({ v: 1, frameTime: 3, player: { x: 0.4, y: 0.5 } });
  assert.ok(t); assert.equal(t.corners, null);
  assert.equal(parseTracking({ v: 1, frameTime: 3 }), null);
});
test("calibração inválida é recusada", () => {
  assert.equal(parseTracking(null), null);
  assert.equal(parseTracking({ ...good, v: 2 }), null);
  assert.equal(parseTracking({ ...good, frameTime: -1 }), null);
  assert.equal(parseTracking({ ...good, player: { x: 2, y: 0.5 } }), null);
  assert.equal(parseTracking({ ...good, corners: corners.slice(0, 3) }), null);
  // cantos em ordem cruzada (gravata) não é convexo
  assert.equal(parseTracking({ ...good, corners: [corners[0], corners[2], corners[1], corners[3]] }), null);
  // área minúscula
  assert.equal(parseTracking({ ...good, corners: [{ x: .5, y: .5 }, { x: .52, y: .5 }, { x: .52, y: .52 }, { x: .5, y: .52 }] }), null);
});

import { readFileSync } from "node:fs";
test("cópias compartilhadas (app, função, worker) são idênticas — rode scripts/sync-shared.sh se falhar", () => {
  const r = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  assert.equal(r("supabase/functions/_shared/court.ts"), r("worker/src/court.ts"));
  assert.equal(r("web/src/lib/court.ts"), r("worker/src/court.ts"));
  assert.equal(r("supabase/functions/_shared/athlete.ts"), r("worker/src/athlete.ts"));
});
