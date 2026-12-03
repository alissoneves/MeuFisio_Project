// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf-8");

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("o estilo não volta a ter sinais de interface gerada por IA (skill unslop)", () => {
  it("sem rótulos em caixa alta com espaçamento", () => {
    expect(css).not.toMatch(/text-transform:\s*uppercase/);
  });

  it("sem títulos pesados: pesos só até 600", () => {
    expect(css).not.toMatch(/font-weight:\s*(700|800|900)/);
  });

  it("sem gradiente de matiz em fundos e botões (o gradiente fica só no símbolo da marca)", () => {
    expect(css).not.toMatch(/background:\s*var\(--gradiente\)/);
  });

  it("sem transition: all e sem brilho colorido em box-shadow", () => {
    expect(css).not.toMatch(/transition:\s*all/);
    expect(css).not.toMatch(/box-shadow:\s*0 0 \d+px rgba\((?!0,\s*0,\s*0)/);
  });

  it("botões e chips não são pílulas: raio de controle de 8 a 12", () => {
    for (const classe of [".botao-secundario", ".botao-primario", ".botao-forte", ".botao-whats", ".chip"]) {
      const bloco = new RegExp(`^${classe.replace(".", "\.")} \{[^}]*\}`, "m").exec(css)?.[0] ?? "";
      const raio = /border-radius:\s*(\d+)px/.exec(bloco)?.[1];
      expect(Number(raio), classe).toBeGreaterThanOrEqual(8);
      expect(Number(raio), classe).toBeLessThanOrEqual(12);
    }
  });

  it("formulário não usa a classe de página (ela encolhe o cartão dentro de outra página no celular)", () => {
    const ruins = arquivos("src").filter((f) => /<form[^>]*className="pagina"/.test(readFileSync(f, "utf-8")));
    expect(ruins).toEqual([]);
  });

  it("as páginas do paciente não abrem com exclamação", () => {
    for (const f of ["src/app/p/[token]/page.tsx", "src/app/p/[token]/ProgramaDoDia.tsx", "src/app/q/[token]/Questionario.tsx", "src/app/c/[token]/page.tsx"]) {
      expect(readFileSync(f, "utf-8"), f).not.toMatch(/(Olá|Obrigado)[^"`\n]*!/);
    }
  });
});
