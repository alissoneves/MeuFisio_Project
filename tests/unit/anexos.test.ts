import { describe, expect, it } from "vitest";
import { MAX_BYTES, caminhoDoAnexo, formatarTamanho, nomeSeguro, tipoPeloConteudo, validarArquivo } from "@/lib/anexos";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(64).fill(0)]);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d);
const WEBP = (() => {
  const b = new Uint8Array(64);
  b.set([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  return b;
})();
const EXE = bytes(0x4d, 0x5a, 0x90, 0x00);

describe("tipoPeloConteudo", () => {
  it("reconhece JPEG, PNG, WEBP e PDF pelos primeiros bytes", () => {
    expect(tipoPeloConteudo(JPEG)).toBe("image/jpeg");
    expect(tipoPeloConteudo(PNG)).toBe("image/png");
    expect(tipoPeloConteudo(WEBP)).toBe("image/webp");
    expect(tipoPeloConteudo(PDF)).toBe("application/pdf");
  });
  it("recusa o que não é um desses (executável, texto, vazio)", () => {
    expect(tipoPeloConteudo(EXE)).toBeNull();
    expect(tipoPeloConteudo(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
    expect(tipoPeloConteudo(new Uint8Array())).toBeNull();
  });
});

describe("validarArquivo", () => {
  it("aceita arquivo cujo conteúdo bate com o tipo declarado e devolve o tipo pelo conteúdo", () => {
    expect(validarArquivo({ nome: "foto.png", tipo: "image/png", bytes: PNG })).toEqual({ ok: true, tipo: "image/png" });
    expect(validarArquivo({ nome: "exame.pdf", tipo: "application/pdf", bytes: PDF })).toEqual({ ok: true, tipo: "application/pdf" });
  });
  it("recusa tipo falso: executável com nome e tipo de imagem", () => {
    const r = validarArquivo({ nome: "foto.png", tipo: "image/png", bytes: EXE });
    expect(r).toEqual({ ok: false, erro: "Envie uma foto (JPEG, PNG ou WEBP) ou um PDF." });
  });
  it("recusa quando o tipo declarado difere do conteúdo", () => {
    expect(validarArquivo({ nome: "x.pdf", tipo: "application/pdf", bytes: PNG }).ok).toBe(false);
  });
  it("o limite é de 4 MB: acima disso a hospedagem corta o pedido antes de chegar ao servidor", () => {
    expect(MAX_BYTES).toBe(4 * 1024 * 1024);
  });
  it("aceita tipo declarado vazio, genérico ou image/jpg quando o conteúdo é válido (alguns celulares e gerenciadores mandam assim)", () => {
    for (const tipo of ["", "application/octet-stream", "image/jpg"]) {
      expect(validarArquivo({ nome: "a.jpg", tipo, bytes: JPEG })).toEqual({ ok: true, tipo: "image/jpeg" });
    }
    expect(validarArquivo({ nome: "a.pdf", tipo: "", bytes: PDF })).toEqual({ ok: true, tipo: "application/pdf" });
  });
  it("mesmo com tipo genérico, conteúdo que não é foto nem PDF é recusado", () => {
    expect(validarArquivo({ nome: "a.jpg", tipo: "application/octet-stream", bytes: EXE }).ok).toBe(false);
  });
  it("recusa arquivo vazio e arquivo acima do limite", () => {
    expect(validarArquivo({ nome: "a.png", tipo: "image/png", bytes: new Uint8Array() })).toEqual({ ok: false, erro: "O arquivo está vazio." });
    const grande = new Uint8Array(MAX_BYTES + 1);
    grande.set([0xff, 0xd8, 0xff]);
    expect(validarArquivo({ nome: "a.jpg", tipo: "image/jpeg", bytes: grande })).toEqual({ ok: false, erro: "O arquivo passa de 4 MB." });
  });
});

describe("nomeSeguro e caminhoDoAnexo", () => {
  it("tira caminho, acento e símbolos, mantém a extensão e limita o tamanho", () => {
    expect(nomeSeguro("../../etc/Exame de Joelho (ressonância).PDF")).toBe("Exame-de-Joelho-ressonancia.pdf");
    expect(nomeSeguro("C:\\fotos\\foto 1.jpg")).toBe("foto-1.jpg");
    expect(nomeSeguro("...")).toBe("arquivo");
    expect(nomeSeguro("a".repeat(300) + ".png").length).toBeLessThanOrEqual(80);
    expect(nomeSeguro("a".repeat(300) + ".png").endsWith(".png")).toBe(true);
  });
  it("monta org/paciente/uuid-nome sem sair da pasta", () => {
    const c = caminhoDoAnexo("org1", "pac1", "uuid-1", "../x.png");
    expect(c).toBe("org1/pac1/uuid-1-x.png");
    expect(c.includes("..")).toBe(false);
  });
});

describe("formatarTamanho", () => {
  it("mostra KB e MB em pt-BR", () => {
    expect(formatarTamanho(500)).toBe("1 KB");
    expect(formatarTamanho(250_000)).toBe("244 KB");
    expect(formatarTamanho(2_621_440)).toBe("2,5 MB");
  });
});
