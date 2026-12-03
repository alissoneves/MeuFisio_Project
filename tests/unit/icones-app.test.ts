// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const pngOk = (caminho: string, lado: number) => {
  const arquivo = `public${caminho}`;
  expect(existsSync(arquivo), arquivo).toBe(true);
  const b = readFileSync(arquivo);
  expect(b.subarray(1, 4).toString("latin1")).toBe("PNG");
  expect(b.readUInt32BE(16)).toBe(lado);
  expect(b.readUInt32BE(20)).toBe(lado);
};

describe("ícones do app (o iOS e o Android precisam de PNG, não de SVG)", () => {
  it("o manifesto traz PNG de 192 e 512 e um maskable, todos existentes e do tamanho declarado", () => {
    const icones = manifest().icons ?? [];
    const png = icones.filter((i) => i.type === "image/png");
    expect(png.map((i) => i.sizes).sort()).toEqual(["192x192", "512x512", "512x512"]);
    expect(png.some((i) => i.purpose === "maskable")).toBe(true);
    for (const i of png) pngOk(i.src, Number(String(i.sizes).split("x")[0]));
  });

  it("existe o apple-touch-icon de 180 px usado ao salvar na tela inicial do iPhone", () => {
    pngOk("/icons/apple-touch-icon.png", 180);
    // O layout importa next/font (o vitest não o carrega): confere a declaração pelo texto do arquivo.
    const layout = readFileSync("src/app/layout.tsx", "utf-8");
    expect(layout).toMatch(/apple:\s*\[\{\s*url:\s*"\/icons\/apple-touch-icon\.png"/);
  });
});
