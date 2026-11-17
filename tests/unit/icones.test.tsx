import { render } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Icone, NOMES_ICONES } from "@/components/icones/Icone";
import { IconeGradiente } from "@/components/icones/IconeGradiente";

describe("icones", () => {
  it("lista os 18 nomes", () => {
    expect(NOMES_ICONES).toHaveLength(18);
  });

  it.each(NOMES_ICONES)("Icone %s renderiza svg aria-hidden", (nome) => {
    const { container } = render(<Icone nome={nome} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it.each(NOMES_ICONES)("IconeGradiente %s renderiza svg aria-hidden", (nome) => {
    const { container } = render(<IconeGradiente nome={nome} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });
});

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? arquivos(p) : [p];
  });
}

describe("sem emoji em src/", () => {
  it("nenhum arquivo ts/tsx contem emoji ou simbolo pictografico", () => {
    const ruins: string[] = [];
    for (const f of arquivos("src").filter((x) => /\.(ts|tsx)$/.test(x))) {
      for (const ch of readFileSync(f, "utf8")) {
        const c = ch.codePointAt(0)!;
        if (c >= 0x1f000 || (c >= 0x2600 && c <= 0x27bf)) ruins.push(`${f}: U+${c.toString(16)}`);
      }
    }
    expect(ruins).toEqual([]);
  });
});
