import { test } from "node:test";
import assert from "node:assert/strict";
import { courtHomography, type Tracking } from "../src/court.ts";
import { computeMovement } from "../src/movement.ts";
import { trackUser, type Det, type Sample } from "../src/tracker.ts";

const corners = [{ x: 0.1, y: 0.9 }, { x: 0.9, y: 0.9 }, { x: 0.7, y: 0.3 }, { x: 0.3, y: 0.3 }] as NonNullable<Tracking["corners"]>;
const H = courtHomography(corners)!;

// Gera a posição na imagem de um ponto da quadra (inversa da homografia, por interpolação bilinear dos cantos — suficiente p/ teste via busca).
function toImage(wx: number, wy: number) {
  // inversa numérica: refina por Newton simples a partir do centro
  let u = 0.5, v = 0.6;
  for (let i = 0; i < 60; i++) {
    const f = (a: number, b: number) => { const w = H[6] * a + H[7] * b + H[8]; return [(H[0] * a + H[1] * b + H[2]) / w, (H[3] * a + H[4] * b + H[5]) / w]; };
    const [x, y] = f(u, v), e = 1e-5, [x1, y1] = f(u + e, v), [x2, y2] = f(u, v + e);
    const j = [[(x1 - x) / e, (x2 - x) / e], [(y1 - y) / e, (y2 - y) / e]], det = j[0][0] * j[1][1] - j[0][1] * j[1][0];
    const dx = wx - x, dy = wy - y;
    u += (j[1][1] * dx - j[0][1] * dy) / det; v += (-j[1][0] * dx + j[0][0] * dy) / det;
  }
  return { u, v };
}
const person = (wx: number, wy: number, color: [number, number, number]): Det => {
  const { u, v } = toImage(wx, wy); const h = 0.12 * (0.4 + v), w = h * 0.4;
  return { x1: u - w / 2, x2: u + w / 2, y1: v - h, y2: v, score: 0.9, color };
};

const RED: [number, number, number] = [220, 30, 30], BLUE: [number, number, number] = [30, 30, 220], GREEN: [number, number, number] = [30, 200, 30], YEL: [number, number, number] = [230, 220, 30];
const FPS = 5;

// Usuário (vermelho) corre ao longo da quadra: x de 1 a 7 e depois volta; 3 outros parados/lentos.
function scene(n: number): { samples: Sample[]; truth: { x: number; y: number }[] } {
  const samples: Sample[] = [], truth: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = 1 + 6 * Math.abs(Math.sin(i / 20 * Math.PI)), y = 3;
    truth.push({ x, y });
    samples.push({ t: i / FPS, dets: [person(x, y, RED), person(6.5, 4, BLUE), person(2, 12, GREEN), person(6, 13, YEL)] });
  }
  return { samples, truth };
}

test("rastreia o usuário tocado no meio do vídeo (frente e trás) e as posições batem com a verdade", () => {
  const { samples, truth } = scene(100);
  const k = 50, d = samples[k].dets[0];
  const tr: Tracking = { v: 1, frameTime: samples[k].t, corners, player: { x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2 } };
  const r = trackUser(samples, H, tr);
  assert.ok(r.ok);
  assert.equal(r.points.length, 100);
  r.points.forEach((p, i) => assert.ok(Math.hypot(p.x - truth[i].x, p.y - truth[i].y) < 0.05, `i=${i}`));
});
test("não troca de identidade quando dois jogadores se cruzam (cor + continuidade)", () => {
  const samples: Sample[] = [];
  for (let i = 0; i < 40; i++) { // vermelho vai da esquerda p/ direita, azul da direita p/ esquerda, cruzam em i=20 na mesma linha
    const a = 1 + i * 0.15, b = 7 - i * 0.15;
    samples.push({ t: i / FPS, dets: [person(a, 4, RED), person(b, 4.2, BLUE)] });
  }
  const d = samples[0].dets[0];
  const r = trackUser(samples, H, { v: 1, frameTime: 0, corners, player: { x: (d.x1 + d.x2) / 2, y: d.y2 - 0.02 } });
  assert.ok(r.ok);
  const last = r.points[r.points.length - 1];
  assert.ok(Math.abs(last.x - (1 + 39 * 0.15)) < 0.1, `x final=${last.x}`);
});
test("toque longe de qualquer pessoa falha com mensagem clara", () => {
  const { samples } = scene(10);
  const r = trackUser(samples, H, { v: 1, frameTime: 0, corners, player: { x: 0.02, y: 0.02 } });
  assert.equal(r.ok, false);
});
test("movimento: distância, arrancadas, zonas e calor", () => {
  // anda 2 m/s por 10 s ao longo de x (0..8 ida e volta ~) em y=1 (fundo perto)
  const pts = Array.from({ length: 51 }, (_, i) => ({ t: i / FPS, x: 1 + (i / FPS) * 0.6, y: 1 }));
  const m = computeMovement(pts, 51, FPS)!;
  assert.ok(Math.abs(m.distanceM - 6) <= 1, `dist=${m.distanceM}`); // 0,6 m/s * 10 s
  assert.equal(m.sprints, 0);
  assert.equal(m.zones.fundo, 100);
  const total = m.heat.flat().reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 51 / FPS) < 1);
  // 4 m/s por 2 s = uma arrancada
  const sp = Array.from({ length: 21 }, (_, i) => ({ t: i / FPS, x: i < 10 ? 1 : 1 + (i - 10) * 0.8, y: 3 }));
  assert.equal(computeMovement(sp, 21, FPS)!.sprints, 1);
});
test("movimento ignora saltos impossíveis (troca de identidade) e lacunas", () => {
  const pts = [{ t: 0, x: 1, y: 1 }, { t: 0.2, x: 1.1, y: 1 }, { t: 0.4, x: 7, y: 15 }, { t: 0.6, x: 7.1, y: 15 }, { t: 5, x: 3, y: 3 }, { t: 5.2, x: 3.1, y: 3 }];
  const m = computeMovement(pts, 30, FPS)!;
  assert.ok(m.distanceM <= 1, `dist=${m.distanceM}`);
  assert.ok(m.trackedFraction < 0.5);
});
test("poucos pontos não geram métricas", () => assert.equal(computeMovement([{ t: 0, x: 1, y: 1 }], 10, FPS), null));

import { parseYoloxOutput, parseYoloOutput, letterbox, toDet, nms } from "../src/detector.ts";
import { buildMetrics } from "../src/metrics.ts";

test("parser YOLO: layouts [1,84,N] e [1,N,84] dão as mesmas pessoas; ignora classes baixas e aplica NMS", () => {
  const N = 50, A = 6; // N grande como nos modelos reais (8400); 4 coords + 2 classes (pessoa na posição 4)
  const rows = [[100, 100, 40, 80, 0.9, 0], [102, 101, 40, 80, 0.8, 0], [300, 300, 50, 100, 0.2, 0], [400, 200, 30, 60, 0.7, 0]];
  while (rows.length < N) rows.push([0, 0, 0, 0, 0, 0]);
  const nChw = new Float32Array(A * N), nHwc = new Float32Array(A * N);
  rows.forEach((r, i) => r.forEach((v, a) => { nChw[a * N + i] = v; nHwc[i * A + a] = v; }));
  const a = parseYoloOutput(nChw, [1, A, N], 0.35), b = parseYoloOutput(nHwc, [1, N, A], 0.35);
  assert.equal(a.length, 2); assert.deepEqual(a, b);
  assert.equal(nms([{ x1: 0, y1: 0, x2: 10, y2: 10, score: .9 }, { x1: 1, y1: 1, x2: 10, y2: 10, score: .5 }]).length, 1);
});
test("letterbox: vídeo vertical 1080x1920 em 640 e volta para 0..1", () => {
  const lb = letterbox(1080, 1920, 640);
  assert.ok(Math.abs(lb.scale - 640 / 1920) < 1e-9);
  const d = toDet({ x1: lb.padX, y1: 0, x2: lb.padX + 1080 * lb.scale, y2: 640, score: 1 }, lb, 640)!;
  assert.ok(Math.abs(d.x1) < 1e-9 && Math.abs(d.x2 - 1) < 1e-9 && Math.abs(d.y2 - 1) < 1e-9);
});
test("métricas com movimento: calculadas e mapa de calor com dados; sem movimento segue indisponível", () => {
  const pts = Array.from({ length: 30 }, (_, i) => ({ t: i / FPS, x: 2 + i * 0.1, y: 2 }));
  const mv = computeMovement(pts, 30, FPS)!;
  const m = buildMetrics({ durationSeconds: 60, framesAnalyzed: 12, movement: mv });
  assert.equal(m.court_heatmap.status, "calculated");
  assert.equal((m.court_heatmap as { data: { rows: number } }).data.rows, 32);
  assert.equal(buildMetrics({ durationSeconds: 60, framesAnalyzed: 12, movementReason: "x" }).court_heatmap.status, "unavailable");
});

test("parseYoloxOutput decodifica grade e passo (pessoa = classe 0, nota = objectness × classe)", () => {
  const size = 64, n = 8 * 8 + 4 * 4 + 2 * 2, na = 85, d = new Float32Array(n * na);
  // ponto da grade 8 px, célula (3,2): centro = (3+0.5)*8 = 28, (2+0.25)*8 = 18; largura exp(ln 2)*8 = 16
  const i = 2 * 8 + 3, o = i * na; d[o] = 0.5; d[o + 1] = 0.25; d[o + 2] = Math.log(2); d[o + 3] = Math.log(4); d[o + 4] = 0.9; d[o + 5] = 0.8;
  const j = 5 * na; d[j + 4] = 0.9; d[j + 6] = 0.99; // outra classe (não é pessoa): ignorada
  const r = parseYoloxOutput(d, [1, n, na], size, 0.35);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].x1, r[0].y1, r[0].x2, r[0].y2].map((v) => Math.round(v * 100) / 100), [20, 2, 36, 34]);
  assert.ok(Math.abs(r[0].score - 0.72) < 1e-6);
  assert.deepEqual(parseYoloxOutput(d, [1, 10, na], size, 0.35), []); // tamanho incompatível
});

test("intensidade: curva, queda de velocidade e volta à posição base", () => {
  // 120 s a 5 fps. 1ª metade: vai e volta rápido (1,5 m/s); 2ª metade: devagar (0,6 m/s). Base em (4, 3).
  const pts: { t: number; x: number; y: number }[] = [];
  let x = 4, dir = 1;
  for (let i = 0; i <= 600; i++) {
    const t = i / FPS, v = t < 60 ? 1.5 : 0.6;
    x += (dir * v) / FPS; if (x > 6) dir = -1; if (x < 2) dir = 1;
    pts.push({ t, x, y: 3 });
  }
  const m = computeMovement(pts, 601, FPS)!;
  const it = m.intensity;
  assert.equal(it.timeline.speeds.length, Math.ceil(120 / it.timeline.bucketS));
  assert.ok(it.timeline.speeds.every((s) => s !== null));
  assert.ok(it.drop && it.drop.pct >= 50 && it.drop.pct <= 70, `drop=${JSON.stringify(it.drop)}`);
  assert.equal(it.highSharePct, 0);
  assert.equal(it.recovery, null); // sem arrancadas
});

test("intensidade: mede a volta à base depois de arrancadas e não fala em queda em vídeo curto", () => {
  // Parado na base (4,3); arrancada até x=8 (4 m/s), depois volta caminhando a 2 m/s. Repete 3 vezes.
  const pts: { t: number; x: number; y: number }[] = [];
  let t = 0;
  const push = (x: number) => { pts.push({ t: Math.round(t * 10) / 10, x, y: 3 }); t += 1 / FPS; };
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 5; i++) push(4);
    for (let x = 4; x <= 8; x += 0.8) push(x);
    for (let x = 8; x >= 4; x -= 0.4) push(x);
  }
  const it = computeMovement(pts, pts.length, FPS)!.intensity;
  assert.equal(it.drop, null);
  assert.ok(it.recovery && it.recovery.events === 3, JSON.stringify(it.recovery));
  assert.ok(it.recovery!.medianS >= 1 && it.recovery!.medianS <= 2.2, JSON.stringify(it.recovery));
  assert.ok(it.highSharePct > 30);
});
