import { describe, expect, it } from "vitest";
import { caminhoInterno, destinoDeAcesso, mensagemDeErroAuth, MSG_SO_CONVITE, resolverTemOrganizacao, rotaDesativada } from "@/lib/acesso";

const completo = { logado: true, emailConfirmado: true, termosAceitos: true, temOrganizacao: true };
const anonimo = { logado: false, emailConfirmado: false, termosAceitos: false, temOrganizacao: false };

describe("destinoDeAcesso", () => {
  it("não logado em rota privada vai para /entrar", () => {
    expect(destinoDeAcesso(anonimo, "/")).toBe("/entrar");
  });
  it("não logado em rotas públicas segue", () => {
    for (const r of ["/entrar", "/cadastrar", "/recuperar", "/auth/confirmar", "/termos", "/privacidade"]) {
      expect(destinoDeAcesso(anonimo, r)).toBeNull();
    }
  });
  it("e-mail não confirmado vai para /entrar?confirme=1", () => {
    expect(destinoDeAcesso({ ...anonimo, logado: true }, "/casos")).toBe(
      "/entrar?confirme=1",
    );
  });
  it("logado sem termos vai para /termos?aceitar=1 (sem laço em /termos)", () => {
    const s = { ...completo, termosAceitos: false };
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

describe("destinoDeAcesso: organização", () => {
  const semOrg = { ...completo, temOrganizacao: false };
  it("sem organização, qualquer rota privada leva a /boas-vindas", () => {
    expect(destinoDeAcesso(semOrg, "/")).toBe("/boas-vindas");
    expect(destinoDeAcesso(semOrg, "/pacientes")).toBe("/boas-vindas");
  });
  it("sem organização, /boas-vindas segue", () => {
    expect(destinoDeAcesso(semOrg, "/boas-vindas")).toBeNull();
  });
  it("com organização, /boas-vindas leva a /", () => {
    expect(destinoDeAcesso(completo, "/boas-vindas")).toBe("/");
  });
  it("/boas-vindas exige termos aceitos e login", () => {
    expect(destinoDeAcesso({ ...semOrg, termosAceitos: false }, "/boas-vindas")).toBe("/termos?aceitar=1");
    expect(destinoDeAcesso(anonimo, "/boas-vindas")).toBe("/entrar");
  });
});

describe("link público de confirmação", () => {
  it("/q/... (questionário do paciente) é público e /qx não", () => {
    expect(destinoDeAcesso(anonimo, "/q/abc")).toBeNull();
    expect(destinoDeAcesso({ ...completo, temOrganizacao: false }, "/q/abc")).toBeNull();
    expect(destinoDeAcesso(anonimo, "/qx")).toBe("/entrar");
  });

  it("/p/... (programa de exercícios do paciente) é público e /px não", () => {
    expect(destinoDeAcesso(anonimo, "/p/abc")).toBeNull();
    expect(destinoDeAcesso({ ...completo, temOrganizacao: false }, "/p/abc")).toBeNull();
    expect(destinoDeAcesso(anonimo, "/px")).toBe("/entrar");
  });

  it("/c/... é público: anônimo e logado sem organização seguem sem redirecionar", () => {
    expect(destinoDeAcesso(anonimo, "/c/abc")).toBeNull();
    expect(destinoDeAcesso({ ...completo, temOrganizacao: false }, "/c/abc")).toBeNull();
    expect(destinoDeAcesso(completo, "/c/abc")).toBeNull();
  });
  it("não torna públicas rotas que só começam com c", () => {
    expect(destinoDeAcesso(anonimo, "/casos")).toBe("/entrar");
    expect(destinoDeAcesso(anonimo, "/configuracoes")).toBe("/entrar");
  });
});

describe("resolverTemOrganizacao", () => {
  it("há vínculo: tem organização", () => {
    expect(resolverTemOrganizacao([{ org_id: "o1" }], null)).toBe(true);
  });
  it("consulta sem erro e sem vínculo: não tem, vai ao onboarding", () => {
    expect(resolverTemOrganizacao([], null)).toBe(false);
    expect(resolverTemOrganizacao(null, null)).toBe(false);
  });
  it("erro na consulta (falha passageira, código novo antes da migração): não manda ninguém ao onboarding", () => {
    expect(resolverTemOrganizacao(null, { message: "boom" })).toBe(true);
  });
});

describe("rotaDesativada", () => {
  it("desativa as rotas de diagnóstico da v1 e suas filhas", () => {
    for (const r of ["/casos", "/casos/abc", "/avaliar", "/investigar/novo", "/buscar", "/glossario", "/api/casos/parecidos"]) {
      expect(rotaDesativada(r)).toBe(true);
    }
  });
  it("não confunde prefixos parecidos nem rotas novas", () => {
    for (const r of ["/casosx", "/pacientes", "/", "/perfil", "/api/outra"]) {
      expect(rotaDesativada(r)).toBe(false);
    }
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
