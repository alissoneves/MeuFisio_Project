// @vitest-environment node
import { describe, expect, it } from "vitest";
import { analisarTap } from "../../scripts/lib/tap";

describe("analisarTap", () => {
  it("aceita saída toda ok", () => {
    const r = analisarTap(["1..2", "ok 1 - a", "ok 2 - b"]);
    expect(r).toMatchObject({ plano: 2, ok: 2, falhas: [], problemas: [] });
  });

  it("reporta not ok", () => {
    const r = analisarTap(["1..2", "ok 1 - a", "not ok 2 - b", "# Failed test 2"]);
    expect(r.falhas).toEqual(["not ok 2 - b"]);
    expect(r.problemas).toContain("1 teste(s) falharam");
  });

  it("reporta divergência de plano", () => {
    const r = analisarTap(["1..3", "ok 1 - a", "ok 2 - b"]);
    expect(r.problemas).toHaveLength(1);
    expect(r.problemas[0]).toMatch(/plano 3/);
  });

  it("reporta plano ausente", () => {
    expect(analisarTap(["ok 1 - a"]).problemas).toContain("plano ausente");
  });
});
