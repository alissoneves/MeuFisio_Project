import { describe, expect, it } from "vitest";
import {
  descreverData,
  MODELOS_PADRAO,
  primeiroNome,
  renderizarModelo,
  rotuloMensagem,
  TIPOS_MENSAGEM,
  urlWhatsAppComTexto,
  valorEmReais,
  VARIAVEIS,
} from "@/lib/whatsapp";

describe("renderizarModelo", () => {
  it("preenche as variáveis conhecidas", () => {
    expect(
      renderizarModelo("Olá, {primeiro_nome}! Sua visita é {data} às {hora}.", {
        primeiro_nome: "Lourdes",
        data: "terça, 1 de dezembro",
        hora: "09:30",
      }),
    ).toBe("Olá, Lourdes! Sua visita é terça, 1 de dezembro às 09:30.");
  });

  it("variável conhecida sem valor vira vazio", () => {
    expect(renderizarModelo("Oi {nome}, endereço: {endereco}.", { nome: "Ana" })).toBe("Oi Ana, endereço: .");
  });

  it("colapsa o espaço duplo deixado por uma variável vazia", () => {
    expect(renderizarModelo("Confirme aqui: {link} Obrigado", {})).toBe("Confirme aqui: Obrigado");
  });

  it("variável desconhecida permanece como está", () => {
    expect(renderizarModelo("Oi {xyz}", { nome: "Ana" })).toBe("Oi {xyz}");
  });
});

describe("modelos padrão", () => {
  it("existe um modelo para cada tipo de mensagem", () => {
    for (const t of TIPOS_MENSAGEM) expect(MODELOS_PADRAO[t].length).toBeGreaterThan(5);
    expect(TIPOS_MENSAGEM).toHaveLength(8);
  });

  it("só usam variáveis conhecidas", () => {
    for (const t of TIPOS_MENSAGEM) {
      for (const [, nome] of MODELOS_PADRAO[t].matchAll(/\{(\w+)\}/g)) {
        expect(VARIAVEIS).toContain(nome);
      }
    }
  });

  it("confirmação e lembrete levam o link de confirmação", () => {
    expect(MODELOS_PADRAO.confirmacao).toContain("{link}");
    expect(MODELOS_PADRAO.lembrete).toContain("{link}");
  });

  it("a mensagem de chegada é curta e usa o primeiro nome", () => {
    expect(MODELOS_PADRAO.a_caminho).toBe("Olá, {primeiro_nome}! Estou a caminho, chego em breve.");
  });

  it("cada tipo tem rótulo", () => {
    expect(rotuloMensagem("a_caminho")).toBe("Estou a caminho");
    expect(rotuloMensagem("confirmacao")).toBe("Confirmação");
  });
});

describe("urlWhatsAppComTexto", () => {
  it("codifica o texto na URL do wa.me", () => {
    expect(urlWhatsAppComTexto("5511987654321", "Olá & tudo bem?")).toBe(
      "https://wa.me/5511987654321?text=Ol%C3%A1%20%26%20tudo%20bem%3F",
    );
  });
});

describe("formatação", () => {
  it("primeiroNome", () => {
    expect(primeiroNome("  Lourdes Maria Pereira ")).toBe("Lourdes");
    expect(primeiroNome("")).toBe("");
  });

  it("descreverData", () => {
    expect(descreverData("2026-12-01")).toBe("terça, 1 de dezembro");
    expect(descreverData("2026-11-30")).toBe("segunda, 30 de novembro");
  });

  it("valorEmReais", () => {
    expect(valorEmReais(120).replace(/\s/g, " ")).toBe("R$ 120,00");
    expect(valorEmReais(1234.5).replace(/\s/g, " ")).toBe("R$ 1.234,50");
  });
});
