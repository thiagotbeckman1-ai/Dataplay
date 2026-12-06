import { test } from "node:test";
import assert from "node:assert/strict";
import { dayUseWindow, grantKey, mapStripeStatus, parseMetadata, periodEndIso, refundFraction, subscriptionRow } from "../functions/_shared/billing.ts";

const UID = "123e4567-e89b-12d3-a456-426614174000";

test("parseMetadata: exige user_id UUID e plan_code válido; senão o evento não é nosso", () => {
  assert.deepEqual(parseMetadata({ user_id: UID, plan_code: "pro" }), { userId: UID, planCode: "pro" });
  assert.equal(parseMetadata({ user_id: "abc", plan_code: "pro" }), null);
  assert.equal(parseMetadata({ user_id: UID, plan_code: "PRO; drop" }), null);
  assert.equal(parseMetadata(null), null);
});

test("mapStripeStatus: só active/trialing dão acesso", () => {
  assert.equal(mapStripeStatus("trialing"), "active");
  assert.equal(mapStripeStatus("past_due"), "past_due");
  assert.equal(mapStripeStatus("canceled"), "canceled");
});

test("periodEndIso: lê o campo novo (items) e o antigo, e devolve null se faltar", () => {
  assert.equal(periodEndIso({ items: { data: [{ current_period_end: 1800000000 }] } }), new Date(1800000000 * 1000).toISOString());
  assert.equal(periodEndIso({ current_period_end: 1700000000 }), new Date(1700000000 * 1000).toISOString());
  assert.equal(periodEndIso({}), null);
});

test("dayUseWindow: expira exatamente 24 h depois (calculado no servidor)", () => {
  const w = dayUseWindow(new Date("2026-10-27T10:00:00Z"), 24);
  assert.equal(w.starts, "2026-10-27T10:00:00.000Z");
  assert.equal(w.expires, "2026-10-28T10:00:00.000Z");
});

test("subscriptionRow: ativa vai até o fim do período; cancelada perde o acesso na hora", () => {
  const now = new Date("2026-10-27T10:00:00Z");
  const m = { userId: UID, planCode: "pro" };
  const ativa = subscriptionRow({ id: "sub_1", status: "active", customer: "cus_1", current_period_end: 1800000000 }, m, now);
  assert.equal(ativa.status, "active");
  assert.equal(ativa.expires_at, new Date(1800000000 * 1000).toISOString());
  assert.equal(ativa.provider_customer_id, "cus_1");
  const cancelada = subscriptionRow({ id: "sub_1", status: "canceled", customer: { id: "cus_1" }, current_period_end: 1800000000 }, m, now);
  assert.equal(cancelada.status, "canceled");
  assert.equal(cancelada.expires_at, now.toISOString());
});

test("grantKey: chaves distintas por tipo e por id (base da idempotência dos créditos)", () => {
  assert.equal(grantKey("invoice", "in_1"), "stripe:invoice:in_1");
  assert.notEqual(grantKey("invoice", "in_1"), grantKey("dayuse", "in_1"));
});

test("refundFraction: fração acumulada reembolsada, entre 0 e 1, tolerante a valores inválidos", () => {
  assert.equal(refundFraction(990, 990), 1);
  assert.equal(refundFraction(1000, 500), 0.5);
  assert.equal(refundFraction(1000, 1500), 1); // nunca passa de 1
  assert.equal(refundFraction(0, 100), 0);
  assert.equal(refundFraction(1000, 0), 0);
  assert.equal(refundFraction(undefined, "x"), 0);
});
