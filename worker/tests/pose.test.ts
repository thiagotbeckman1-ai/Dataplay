import test from "node:test";
import assert from "node:assert/strict";
import { angle, boxAt, cropRect, decodeSimcc, drawSkeleton, IN_H, IN_W, KP, momentMetrics, pickPoseMoments, resample, toFrame, type Kp } from "../src/pose.ts";

const P = (x: number, y: number, s = 0.9): Kp => ({ x, y, s });

test("ângulo: reto, 90° e degenerado", () => {
  assert.equal(Math.round(angle(P(0, 0), P(0, 1), P(0, 2))), 180);
  assert.equal(Math.round(angle(P(1, 0), P(0, 0), P(0, 1))), 90);
  assert.ok(Number.isNaN(angle(P(0, 0), P(0, 0), P(1, 1))));
});

test("boxAt interpola entre amostras e não inventa longe delas", () => {
  const bs = [{ t: 0, x1: 0.1, y1: 0.1, x2: 0.2, y2: 0.4 }, { t: 0.2, x1: 0.3, y1: 0.1, x2: 0.4, y2: 0.4 }];
  assert.ok(Math.abs(boxAt(bs, 0.1)!.x1 - 0.2) < 1e-9);
  assert.equal(boxAt(bs, 5), null);
});

test("cropRect mantém a proporção 3:4 da entrada e contém a caixa", () => {
  const r = cropRect({ t: 0, x1: 0.4, y1: 0.2, x2: 0.45, y2: 0.5 }, 1920, 1080);
  assert.ok(Math.abs(r.w / r.h - IN_W / IN_H) < 1e-9);
  assert.ok(r.x <= 0.4 * 1920 && r.x + r.w >= 0.45 * 1920 && r.y <= 0.2 * 1080 && r.y + r.h >= 0.5 * 1080);
});

test("decodeSimcc + toFrame: pico em (40, 100) na entrada volta para o lugar certo no quadro", () => {
  const k = 2, wx = IN_W * 2, wy = IN_H * 2, sx = new Float32Array(k * wx), sy = new Float32Array(k * wy);
  sx[80] = 0.9; sy[200] = 0.7; sx[wx + 10] = 0.2; sy[wy + 10] = 0.95;
  const kps = decodeSimcc(sx, sy, k, wx, wy);
  assert.deepEqual([kps[0].x, kps[0].y], [40, 100]);
  assert.ok(Math.abs(kps[0].s - 0.7) < 1e-6 && Math.abs(kps[1].s - 0.2) < 1e-6);
  const f = toFrame(kps, { x: 100, y: 50, w: IN_W * 2, h: IN_H * 2 });
  assert.ok(Math.abs(f[0].x - (100 + 40.5 * 2 - 0.5)) < 1e-9);
});

test("resample copia a região e pinta de preto fora do quadro", () => {
  const f = { w: 4, h: 4, rgb: new Uint8Array(4 * 4 * 3).fill(200) };
  const out = resample(f, { x: -4, y: 0, w: 8, h: 4 }, 8, 4);
  assert.equal(out[0], 0);
  assert.equal(out[(0 * 8 + 6) * 3], 200);
});

/** Pose em pé de frente; arm: o punho direito sobe até `wristY`; kneeBend: desloca o joelho para frente. */
function pose(wristY: number, kneeBend = 0): Kp[] {
  const k = Array.from({ length: 17 }, () => P(0, 0, 0.9));
  k[KP.nose] = P(50, 10); k[1] = P(48, 8); k[2] = P(52, 8); k[3] = P(46, 10); k[4] = P(54, 10);
  k[KP.lsho] = P(40, 30); k[KP.rsho] = P(60, 30);
  k[KP.lelb] = P(38, 45); k[KP.lwri] = P(37, 60);
  k[KP.relb] = P(62, 30 - (30 - wristY) / 2); k[KP.rwri] = P(62, wristY);
  k[KP.lhip] = P(43, 70); k[KP.rhip] = P(57, 70);
  k[KP.lknee] = P(43 + kneeBend, 90); k[KP.rknee] = P(57 + kneeBend, 90);
  k[KP.lank] = P(43, 110); k[KP.rank] = P(57, 110);
  return k;
}

test("momentMetrics: saque com braço estendido acima da cabeça e joelho flexionado", () => {
  const poses = [40, 20, 0, -10, 5, 25].map((w, i) => ({ t: i / 10, kps: pose(w, i === 2 ? 12 : 2) }));
  const m = momentMetrics(poses, "saque", 0.3)!;
  assert.equal(m.keyIndex, 3); // punho mais alto
  assert.equal(m.contactAboveHead, true);
  assert.ok(m.armExtDeg! >= 170, `ext=${m.armExtDeg}`);
  assert.ok(m.kneeFlexDeg! >= 60, `knee=${m.kneeFlexDeg}`);
  assert.equal(m.frames, 6);
});

test("momentMetrics: sem pontos confiáveis não mede; golpe baixo não mede braço", () => {
  const weak = Array.from({ length: 6 }, (_, i) => ({ t: i, kps: pose(20).map((p) => ({ ...p, s: 0.1 })) }));
  assert.equal(momentMetrics(weak, "saque", 0.3), null);
  const m = momentMetrics(Array.from({ length: 5 }, (_, i) => ({ t: i, kps: pose(50, i) })), "defesa", 0.3)!;
  assert.equal(m.armExtDeg, null);
  assert.equal(m.contactAboveHead, null);
});

test("pickPoseMoments prioriza saque/smash, ignora tática e espaça os lances", () => {
  const items = [
    { skill: "posicionamento", evidence_timestamps: [3] },
    { skill: "voleio", evidence_timestamps: [10, 11] },
    { skill: "saque", evidence_timestamps: [30] },
    { skill: "smash", evidence_timestamps: [31, 50] },
  ];
  const r = pickPoseMoments([{ items, label: "Técnica" }], 60, 3);
  assert.deepEqual(r.map((x) => [x.t, x.skill]), [[10, "voleio"], [30, "saque"], [50, "smash"]]);
});

test("drawSkeleton pinta as linhas dentro da imagem sem estourar", () => {
  const img = { w: 120, h: 130, rgb: new Uint8Array(120 * 130 * 3) };
  drawSkeleton(img, pose(0), 0.3);
  assert.ok(img.rgb.some((v) => v > 0));
  drawSkeleton(img, pose(0).map((p) => ({ ...p, x: p.x + 500 })), 0.3); // fora da imagem: ignora
});
