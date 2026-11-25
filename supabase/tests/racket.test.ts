import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateRacket, parseIdentification, parseRacketAnalysis, pickFromCatalog, rateRacket, validateRacketInput, weightClass } from "../functions/_shared/racket.ts";

test("nota: iniciante com equilíbrio alto e diamante é penalizado; redonda e baixo é favorecido", () => {
  const ruim = rateRacket("iniciante", { shape: "diamante", balance: "alto" });
  const boa = rateRacket("iniciante", { shape: "redonda", balance: "baixo" });
  assert.equal(ruim.score, 3.5);
  assert.equal(boa.score, 8.5);
  assert.ok(boa.score! > ruim.score!);
});

test("nota: sem nível não calcula e explica", () => {
  const r = rateRacket(null, { shape: "gota", balance: "medio" });
  assert.equal(r.score, null);
  assert.match(r.reasons[0], /nível/);
});

test("nota fica entre 0 e 10 e peso pesado pesa contra iniciante", () => {
  const r = rateRacket("iniciante", { shape: "diamante", balance: "alto", weight_grams: 400 });
  assert.ok(r.score! >= 0 && r.score! <= 10);
  assert.equal(weightClass(400), "pesado");
  assert.equal(weightClass(null), null);
});

test("alternativas: sem catálogo vêm perfis de características, nunca modelos inventados", () => {
  const e = evaluateRacket("intermediario", { brand: "A", model: "B", shape: "gota", balance: "medio" }, []);
  assert.ok(e.alternatives.length === 3 && e.alternatives.every((a) => a.kind === "profile"));
});

test("alternativas: com catálogo vêm só modelos do catálogo, sem repetir a própria e com nota >= 7", () => {
  const cat = [
    { brand: "A", model: "B", shape: "gota" as const, balance: "medio" as const, weight_grams: 350 },
    { brand: "C", model: "D", shape: "redonda" as const, balance: "baixo" as const, weight_grams: 320 },
    { brand: "E", model: "F", shape: "diamante" as const, balance: "alto" as const, weight_grams: 380 },
  ];
  const picks = pickFromCatalog(cat, "iniciante", { brand: "a", model: "b" });
  assert.deepEqual(picks.map((p) => p.model), ["D"]);
  const e = evaluateRacket("iniciante", { brand: "X", model: "Y", shape: "gota", balance: "medio" }, cat);
  assert.ok(e.alternatives.every((a) => a.kind === "catalog"));
});

test("validateRacketInput: exige marca, modelo, formato, equilíbrio e peso plausível", () => {
  assert.equal(validateRacketInput({ brand: "A", model: "B", shape: "gota", balance: "medio", weight_grams: "340" }).ok, true);
  assert.equal(validateRacketInput({ brand: "", model: "B", shape: "gota", balance: "medio" }).ok, false);
  assert.equal(validateRacketInput({ brand: "A", model: "B", shape: "quadrada", balance: "medio" }).ok, false);
  assert.equal(validateRacketInput({ brand: "A", model: "B", shape: "gota", balance: "medio", weight_grams: 90 }).ok, false);
  const sem = validateRacketInput({ brand: "A", model: "B", shape: "gota", balance: "medio" });
  assert.equal(sem.ok && sem.value.weight_grams, null);
});

test("parseIdentification: valores inválidos viram null e confiança padrão é baixa", () => {
  const p = parseIdentification({ brand: " Marca ", model: 5, shape: "quadrada", balance: "alto", weight_grams: 9999, confidence: "talvez" });
  assert.equal(p.brand, "Marca");
  assert.equal(p.model, null);
  assert.equal(p.shape, null);
  assert.equal(p.balance, "alto");
  assert.equal(p.weight_grams, null);
  assert.equal(p.confidence, "baixa");
});

import { parseLookup } from "../functions/_shared/racket.ts";
const URL_OK = "https://fabricante.exemplo/raquete-x";

test("parseLookup: aceita especificações de fonte https realmente recuperada", () => {
  const r = parseLookup({ found: true, shape: "gota", balance: "medio", weight_grams: 345.4, source_url: URL_OK, source_name: "Fabricante" }, [URL_OK]);
  assert.equal(r.found, true);
  if (r.found) { assert.equal(r.specs.weight_grams, 345); assert.equal(r.source.url, URL_OK); }
});

test("parseLookup: descarta fonte que a busca não recuperou (anti-invenção) ou que não é https", () => {
  assert.equal(parseLookup({ found: true, shape: "gota", source_url: URL_OK }, ["https://outra.exemplo"]).found, false);
  assert.equal(parseLookup({ found: true, shape: "gota", source_url: "http://fabricante.exemplo/x" }, ["http://fabricante.exemplo/x"]).found, false);
  assert.equal(parseLookup({ found: false }, [URL_OK]).found, false);
});

test("parseLookup: valores inválidos viram null e sem nenhum valor útil não há resultado", () => {
  const r = parseLookup({ found: true, shape: "quadrada", balance: "alto", weight_grams: 20, source_url: URL_OK }, [URL_OK]);
  assert.equal(r.found && r.specs.shape, null);
  assert.equal(r.found && r.specs.balance, "alto");
  assert.equal(r.found && r.specs.weight_grams, null);
  assert.equal(parseLookup({ found: true, shape: "x", balance: "y", weight_grams: 1, source_url: URL_OK }, [URL_OK]).found, false);
});

test("lesão no braço/punho penaliza equilíbrio alto e peso pesado; sem contexto nada muda", () => {
  const r = { shape: "gota" as const, balance: "alto" as const, weight_grams: 380 };
  const base = rateRacket("intermediario", r), com = rateRacket("intermediario", r, { injuries: ["punho"] });
  assert.ok(com.score! < base.score!);
  assert.ok(com.reasons.some((x) => /braço\/punho\/ombro/.test(x)));
  assert.equal(rateRacket("intermediario", r, { injuries: ["joelho"] }).score, base.score);
});
test("sem formato nem equilíbrio a nota não é inventada", () => {
  const r = rateRacket("iniciante", { shape: null, balance: null });
  assert.equal(r.score, null);
});
test("parseRacketAnalysis: preço e especificações só valem com fonte https realmente recuperada", () => {
  const url = "https://loja.exemplo.com.br/raquete";
  const raw = { identification: { brand: "Marca", model: "Modelo X", shape: "gota", confidence: "alta", evidence: "logo" },
    specs: { found: true, shape: "diamante", balance: "alto", weight_grams: 345, source_url: url, source_name: "Loja" },
    price: { found: true, min_brl: 899, max_brl: 1099, source_url: url, source_name: "Loja" } };
  const ok = parseRacketAnalysis(raw, [url]);
  assert.equal(ok.balance, "alto"); assert.equal(ok.shape, "diamante"); assert.equal(ok.shape_from, "fonte");
  assert.deepEqual([ok.price!.min_brl, ok.price!.max_brl], [899, 1099]);
  const sem = parseRacketAnalysis(raw, ["https://outra.com"]);
  assert.equal(sem.balance, null); assert.equal(sem.price, null); assert.equal(sem.shape, "gota"); assert.equal(sem.shape_from, "foto");
  assert.equal(parseRacketAnalysis({ ...raw, price: { ...raw.price, min_brl: 5, max_brl: 6 } }, [url]).price, null);
  assert.equal(parseRacketAnalysis({ ...raw, specs: { ...raw.specs, source_url: "http://x.com" } }, ["http://x.com"]).balance, null);
});
