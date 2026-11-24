import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSystem, formatContext, trimHistory, validateMessage } from "../functions/_shared/coach.ts";

test("validateMessage: rejeita vazio, não-texto e acima de 1000 caracteres", () => {
  assert.equal(validateMessage("  oi  "), "oi");
  assert.equal(validateMessage("   "), null);
  assert.equal(validateMessage(42), null);
  assert.equal(validateMessage("a".repeat(1001)), null);
  assert.equal(validateMessage("a".repeat(1000))?.length, 1000);
});

test("trimHistory: limita e começa por mensagem do usuário", () => {
  const h = Array.from({ length: 14 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", i }));
  const t = trimHistory(h, 5);
  assert.equal(t[0].role, "user");
  assert.ok(t.length <= 5);
  assert.deepEqual(trimHistory([{ role: "assistant" }]), []);
});

test("formatContext: sem análises declara que não há dados", () => {
  const c = formatContext({ skill_level: "iniciante", dominant_hand: null }, []);
  assert.match(c, /nível iniciante/);
  assert.match(c, /mão dominante não informada/);
  assert.match(c, /não há dados das partidas/);
});

test("formatContext: usa achados reais e corta textos longos", () => {
  const c = formatContext(null, [{ title: "Treino", summary: "x".repeat(900), strengths: [{ text: "Boa base" }, "Rede firme"], improvement_areas: [{ text: "Contato atrasado" }], confidence_notes: ["Quadros amostrados"] }]);
  assert.match(c, /Pontos fortes: Boa base; Rede firme/);
  assert.match(c, /Oportunidades: Contato atrasado/);
  assert.match(c, /Limitações: Quadros amostrados/);
  assert.ok(c.length < 900);
});

test("buildSystem: inclui as regras e o contexto", () => {
  const s = buildSystem("CTX-TESTE");
  assert.match(s, /nunca invente partidas/);
  assert.match(s, /CONTEXTO:\nCTX-TESTE/);
});

test("formatContext: inclui a raquete e a avaliação quando existem; senão declara que não há", () => {
  const sem = formatContext(null, []);
  assert.match(sem, /Raquete: não cadastrada/);
  const com = formatContext(null, [], { brand: "A", model: "B", shape: "gota", balance: "medio", weight_grams: 340, evaluation: { score: 8, reasons: ["Formato gota equilibra controle e potência."], alternatives: [{ label: "Redonda · equilíbrio baixo · peso leve" }] } });
  assert.match(com, /Raquete: A B, formato gota, equilíbrio medio, 340 g/);
  assert.match(com, /8\/10/);
  assert.match(com, /Opções sugeridas: Redonda/);
});
