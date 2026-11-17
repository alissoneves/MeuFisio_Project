import { describe, expect, it } from "vitest";
import { caminhoInterno, destinoDeAcesso, mensagemDeErroAuth, MSG_SO_CONVITE } from "@/lib/acesso";

const completo = { logado: true, emailConfirmado: true, termosAceitos: true };

describe("destinoDeAcesso", () => {
  it("não logado em rota privada vai para /entrar", () => {
    expect(destinoDeAcesso({ logado: false, emailConfirmado: false, termosAceitos: false }, "/")).toBe("/entrar");
  });
  it("não logado em rotas públicas segue", () => {
    for (const r of ["/entrar", "/cadastrar", "/recuperar", "/auth/confirmar", "/termos", "/privacidade"]) {
      expect(destinoDeAcesso({ logado: false, emailConfirmado: false, termosAceitos: false }, r)).toBeNull();
    }
  });
  it("e-mail não confirmado vai para /entrar?confirme=1", () => {
    expect(destinoDeAcesso({ logado: true, emailConfirmado: false, termosAceitos: false }, "/casos")).toBe(
      "/entrar?confirme=1",
    );
  });
  it("logado sem termos vai para /termos?aceitar=1 (sem laço em /termos)", () => {
    const s = { logado: true, emailConfirmado: true, termosAceitos: false };
    expect(destinoDeAcesso(s, "/")).toBe("/termos?aceitar=1");
    expect(destinoDeAcesso(s, "/termos")).toBeNull();
  });
  it("logado completo em /entrar ou /cadastrar vai para /", () => {
    expect(destinoDeAcesso(completo, "/entrar")).toBe("/");
    expect(destinoDeAcesso(completo, "/cadastrar")).toBe("/");
  });
  it("logado completo em rota privada segue", () => {
    expect(destinoDeAcesso(completo, "/casos")).toBeNull();
  });
});

describe("mensagemDeErroAuth", () => {
  it("mapeia o erro do trigger de convite", () => {
    expect(mensagemDeErroAuth("Cadastro apenas por convite.")).toBe(MSG_SO_CONVITE);
    expect(mensagemDeErroAuth("Database error saving new user")).toBe(MSG_SO_CONVITE);
  });
});

describe("caminhoInterno", () => {
  it("rejeita destinos externos", () => {
    expect(caminhoInterno("//evil.com")).toBe("/");
    expect(caminhoInterno("https://evil.com")).toBe("/");
    expect(caminhoInterno("/recuperar?nova=1")).toBe("/recuperar?nova=1");
  });
});
