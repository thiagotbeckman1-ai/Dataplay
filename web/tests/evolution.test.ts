import test from "node:test";
import assert from "node:assert/strict";
import { zoneShares, toPercents, sumGrids } from "../src/lib/zones.ts";
import { skillEvolution, goalProgress, share } from "../src/lib/evolution.ts";
import { idealRacket } from "../src/lib/racketIdeal.ts";

const grid = (cells: [number, number, number][], rows = 16, cols = 8) => {
  const s = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (const [r, c, v] of cells) s[r][c] = v;
  return { cols, rows, cell_m: 1, seconds: s };
};

test("toPercents soma sempre 100", () => {
  for (const v of [[1, 1, 1], [33, 33, 34], [5, 0, 0], [1, 2, 3, 4]]) assert.equal(toPercents(v).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(toPercents([0, 0]), [0, 0]);
});
test("zoneShares: metade perto da câmera, rede/meio/fundo e lados", () => {
  // linhas 0..7 = perto; a rede fica entre as linhas 7 e 8. r=7 -> rede; r=4 -> meio; r=0 -> fundo
  const z = zoneShares(grid([[7, 0, 50], [4, 4, 30], [0, 7, 20]]))!;
  assert.equal(z.half, "perto");
  assert.deepEqual(z.depth, { rede: 50, meio: 30, fundo: 20 });
  assert.deepEqual(z.lateral, { esquerda: 50, centro: 30, direita: 20 });
  assert.equal(z.seconds, 100);
});
test("zoneShares: câmera do outro lado e ruído na metade oposta", () => {
  const z = zoneShares(grid([[8, 3, 60], [15, 3, 30], [2, 3, 5]]))!; // quase tudo na metade de cima
  assert.equal(z.half, "longe");
  assert.deepEqual(z.depth, { rede: 67, meio: 0, fundo: 33 });
  assert.equal(zoneShares(grid([])), null);
  assert.equal(zoneShares(null), null);
});
test("sumGrids ignora dimensão diferente", () => {
  const s = sumGrids([grid([[0, 0, 1]]), grid([[0, 0, 2]]), grid([[0, 0, 5]], 4, 4)])!;
  assert.equal(s.seconds[0][0], 3);
});

const A = (n: number, strengths: unknown[], improvements: unknown[]) => ({ job: `j${n}`, date: `2026-11-0${n}`, title: `A${n}`, strengths, improvements });
test("skillEvolution: poucos dados, melhorou e piorou", () => {
  const ev = skillEvolution([
    A(1, [{ skill: "defesa", text: "x" }], [{ skill: "defesa", text: "y" }, { skill: "defesa", text: "z" }, { skill: "smash", text: "s" }]),
    A(2, [{ skill: "defesa", text: "x" }, { skill: "defesa", text: "y" }, { skill: "smash", text: "s" }], [{ skill: "defesa", text: "z" }]),
  ]);
  const d = ev.find((e) => e.skill === "defesa")!;
  assert.equal(d.trend, "melhorou"); assert.equal(d.delta, 34); // 33% -> 67%
  assert.equal(ev.find((e) => e.skill === "voleio")!.trend, "poucos_dados");
  assert.equal(ev.find((e) => e.skill === "saque")!.points.length, 0);
});
test("share e goalProgress", () => {
  assert.equal(share(1, 3), 25); assert.equal(share(0, 0), null);
  const g = { id: "1", kind: "skill_share" as const, skill: "defesa", target: 60, baseline: 20, created_at: "", achieved_at: null };
  assert.deepEqual(goalProgress(g, 40), { current: 40, pct: 50, achieved: false });
  assert.equal(goalProgress(g, 70).achieved, true);
  assert.equal(goalProgress(g, null).pct, 0);
  const f = { ...g, kind: "zone_fundo" as const, skill: null, target: 30, baseline: 50 };
  assert.equal(goalProgress(f, 30).achieved, true); assert.equal(goalProgress(f, 40).pct, 50);
});
test("idealRacket: perfil, lesão no braço, análises e sem nível", () => {
  assert.equal(idealRacket({ level: null }), null);
  const ini = idealRacket({ level: "iniciante" })!;
  assert.deepEqual([ini.shape, ini.balance, ini.weight, ini.confidence], ["redonda", "baixo", "leve", "baixa"]);
  const av = idealRacket({ level: "avancado", injuries: ["punho", "tornozelo"] })!;
  assert.equal(av.balance, "medio"); assert.ok(av.caution?.includes("fisioterapeuta") && av.caution.includes("tornozelo"));
  assert.ok(av.features.some((f) => f.includes("pode ajudar")));
  const m = idealRacket({ level: "intermediario", analyses: 3, skills: [{ skill: "defesa", strengths: 0, improvements: 3 }], netShare: 60 })!;
  assert.equal(m.confidence, "media"); assert.ok(m.reasons.some((r) => r.basis === "analises"));
  assert.match(m.basis, /3 análises/);
});

import { sessionsInWeek, streakWeeks, weekStart } from "../src/lib/training.ts";
test("treino: semana começa na segunda, 1 sessão por dia, sequência de semanas", () => {
  assert.equal(weekStart(new Date(2026, 10, 29)).getDate(), 23); // domingo 29/11 -> segunda 23/11
  const d = (day: number, h = 10) => new Date(2026, 10, day, h).toISOString();
  assert.equal(sessionsInWeek([d(23), d(23, 18), d(25)], new Date(2026, 10, 26)), 2); // dois check-ins no mesmo dia contam 1
  assert.equal(sessionsInWeek([d(22)], new Date(2026, 10, 26)), 0);                  // domingo anterior é outra semana
  const done = [d(10), d(12), d(17), d(19), d(24), d(26)]; // 2 por semana nas três últimas semanas
  assert.equal(streakWeeks(done, 2, new Date(2026, 10, 27)), 3);
  assert.equal(streakWeeks(done, 3, new Date(2026, 10, 27)), 0);
  assert.equal(streakWeeks([d(17), d(19)], 2, new Date(2026, 10, 25)), 1); // semana atual em andamento não quebra
});

import { suggestGoal } from "../src/lib/evolution.ts";
import { nextAnalysisTitle } from "../src/lib/titles.ts";
test("suggestGoal: habilidade com mais oportunidades, meta realista, sem repetir meta aberta", () => {
  const an = [A(1, [{ skill: "smash", text: "s" }], [{ skill: "defesa", text: "a" }, { skill: "defesa", text: "b" }, { skill: "voleio", text: "v" }])];
  const s = suggestGoal(an, [])!;
  assert.deepEqual([s.skill, s.baseline, s.target], ["defesa", 0, 60]);
  assert.equal(suggestGoal(an, [{ kind: "skill_share", skill: "defesa", achieved_at: null }])!.skill, "voleio");
  assert.equal(suggestGoal([], []), null);
  assert.equal(suggestGoal([A(1, [{ skill: "smash", text: "s" }], [])], []), null);
});
test("nextAnalysisTitle continua a numeração sem repetir", () => {
  assert.equal(nextAnalysisTitle([]), "Análise 1");
  assert.equal(nextAnalysisTitle(["Análise 1", "Análise 3", "Jogo 1"]), "Análise 4");
  assert.equal(nextAnalysisTitle(["Jogo 1", "Jogo 2"]), "Análise 3");
});
