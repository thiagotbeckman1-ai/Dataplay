import { COURT_L, COURT_W, type Tracking } from "./court.ts";
import type { UserPoint } from "./tracker.ts";
import { computeIntensity, type Intensity } from "./intensity.ts";

export const HEAT_COLS = 16, HEAT_ROWS = 32, HEAT_CELL_M = 0.5;
const SPRINT_SPEED = 3.0;   // m/s por pelo menos 2 intervalos seguidos
const GLITCH_SPEED = 9;     // m/s: acima disso é troca de identidade/erro, o trecho é descartado

export type Movement = {
  distanceM: number; sprints: number; p95SpeedMs: number;
  zones: { rede: number; meio: number; fundo: number; esquerda: number; centro: number; direita: number }; // % do tempo rastreado
  heat: number[][];            // [linha][coluna] em segundos; linha 0 = fundo perto da câmera
  trackedFraction: number; trackedSeconds: number; points: number;
  intensity: Intensity;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function computeMovement(raw: UserPoint[], totalSamples: number, fps: number): Movement | null {
  if (raw.length < 3 || totalSamples <= 0 || !(fps > 0)) return null;
  const dt0 = 1 / fps, maxGap = dt0 * 1.5;
  const pts = [...raw].sort((a, b) => a.t - b.t).map((p) => ({ ...p }));

  // Suaviza pontas de ruído (média de 3 pontos) só dentro de trechos contínuos.
  const sm = pts.map((p) => ({ ...p }));
  for (let i = 1; i < pts.length - 1; i++) {
    if (pts[i].t - pts[i - 1].t <= maxGap && pts[i + 1].t - pts[i].t <= maxGap) {
      sm[i].x = (pts[i - 1].x + pts[i].x + pts[i + 1].x) / 3;
      sm[i].y = (pts[i - 1].y + pts[i].y + pts[i + 1].y) / 3;
    }
  }

  let distance = 0, sprints = 0, run = 0;
  const speeds: number[] = [];
  const segs: { t: number; dt: number; d: number; v: number }[] = [];
  const sprintEnds: number[] = []; // último ponto de cada arrancada
  const endRun = (last: number) => { if (run >= 2) { sprints++; sprintEnds.push(last); } run = 0; };
  for (let i = 1; i < sm.length; i++) {
    const gap = sm[i].t - sm[i - 1].t;
    if (gap > maxGap || gap <= 0) { endRun(i - 1); continue; }
    const d = Math.hypot(sm[i].x - sm[i - 1].x, sm[i].y - sm[i - 1].y), v = d / gap;
    if (v > GLITCH_SPEED) { endRun(i - 1); continue; }
    distance += d; speeds.push(v); segs.push({ t: sm[i - 1].t, dt: gap, d, v });
    if (v >= SPRINT_SPEED) run++; else endRun(i - 1);
  }
  endRun(sm.length - 1);
  speeds.sort((a, b) => a - b);
  const p95 = speeds.length ? speeds[Math.min(speeds.length - 1, Math.floor(speeds.length * 0.95))] : 0;

  const heat = Array.from({ length: HEAT_ROWS }, () => new Array<number>(HEAT_COLS).fill(0));
  const z = { rede: 0, meio: 0, fundo: 0, esquerda: 0, centro: 0, direita: 0 };
  for (const p of sm) {
    const x = clamp(p.x, 0, COURT_W - 1e-6), y = clamp(p.y, 0, COURT_L - 1e-6);
    heat[Math.floor(y / HEAT_CELL_M)][Math.floor(x / HEAT_CELL_M)] += dt0;
    const dn = Math.abs(y - COURT_L / 2);
    z[dn < 2.5 ? "rede" : dn < 5.5 ? "meio" : "fundo"]++;
    z[x < COURT_W / 3 ? "esquerda" : x < (2 * COURT_W) / 3 ? "centro" : "direita"]++;
  }
  const n = sm.length, pct = (v: number) => Math.round((v / n) * 100);
  return {
    distanceM: Math.round(distance), sprints, p95SpeedMs: Math.round(p95 * 10) / 10,
    zones: { rede: pct(z.rede), meio: pct(z.meio), fundo: pct(z.fundo), esquerda: pct(z.esquerda), centro: pct(z.centro), direita: pct(z.direita) },
    heat: heat.map((r) => r.map((v) => Math.round(v * 10) / 10)),
    trackedFraction: Math.min(1, n / totalSamples), trackedSeconds: Math.round(n * dt0), points: n,
    intensity: computeIntensity(sm, segs, sprintEnds, maxGap),
  };
}

/** Texto para o prompt da IA: só números medidos por código, que ela deve citar sem alterar. */
export function movementSummary(m: Movement, reference: { x: number; y: number }): string {
  const lado = reference.x < COURT_W / 2 ? "esquerdo" : "direito";
  const prof = reference.y < COURT_L / 2 ? "mais perto da câmera" : "mais longe da câmera";
  return `Jogador marcado pelo usuário (no quadro de referência estava no lado ${lado} da imagem, ${prof}). Movimentação medida por rastreamento (valores calculados por código, cite-os exatamente): rastreado em ${Math.round(m.trackedFraction * 100)}% do vídeo; distância percorrida nos trechos rastreados: ${m.distanceM} m; arrancadas (≥ ${SPRINT_SPEED} m/s): ${m.sprints};${intensityText(m.intensity)} tempo perto da rede ${m.zones.rede}%, meio ${m.zones.meio}%, fundo ${m.zones.fundo}%; lados (visão da câmera) esquerda ${m.zones.esquerda}%, centro ${m.zones.centro}%, direita ${m.zones.direita}%.`;
}

/** Quando só há o toque no jogador (sem medidas): diz à IA qual dos jogadores analisar. */
export function playerMarkerText(t: Tracking): string {
  const h = t.player.x < 0.33 ? "no terço esquerdo" : t.player.x < 0.66 ? "no centro" : "no terço direito";
  const v = t.player.y < 0.4 ? "ao fundo (longe da câmera)" : t.player.y < 0.7 ? "na parte média da imagem" : "à frente (perto da câmera)";
  return `Jogador a analisar, marcado pelo usuário: no quadro de ${Math.round(t.frameTime)}s ele estava ${h} da imagem, ${v}. Se não conseguir distinguir qual é, declare isso em "confidence_notes".`;
}

function intensityText(i: Intensity): string {
  const parts = [` tempo em deslocamento forte (≥ 2 m/s): ${i.highSharePct}%`];
  if (i.drop) parts.push(`velocidade média no 1º quarto do vídeo ${i.drop.firstMs} m/s e no último quarto ${i.drop.lastMs} m/s (${i.drop.pct >= 0 ? "queda" : "aumento"} de ${Math.abs(i.drop.pct)}%)`);
  if (i.recovery) parts.push(`tempo mediano para voltar à posição base após arrancadas: ${i.recovery.medianS} s (${i.recovery.events} ocorrências)`);
  return parts.join("; ") + ";";
}
