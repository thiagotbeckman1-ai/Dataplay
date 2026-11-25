import { describe, expect, it } from "vitest";
import { athleteSummary } from "../src/athlete";

describe("athleteSummary", () => {
  it("não inclui saúde sem consentimento", () => {
    const s = athleteSummary({ play_style: "ofensivo", injuries: ["punho"], injury_status: "em_tratamento" });
    expect(s).toMatch(/ofensivo/);
    expect(s).not.toMatch(/punho|tratamento/);
  });
  it("inclui lesões com consentimento", () => {
    const s = athleteSummary({ injuries: ["punho", "tornozelo"], injury_status: "dor_recorrente", health_consent_at: "2026-11-25" });
    expect(s).toMatch(/punho, tornozelo/);
    expect(s).toMatch(/dor recorrente/);
  });
  it("retorna null sem dados", () => expect(athleteSummary({})).toBeNull());
});
