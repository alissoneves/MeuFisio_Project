// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { compilarBase } from "@/conteudo/compilar";

const db = vi.hoisted(() => ({
  papel: "estudante" as string | null,
  escritas: [] as { tabela: string; op: string; valor: unknown }[],
}));

vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser: async () => ({ data: { user: db.papel ? { id: "u1" } : null } }) },
    from: (tabela: string) => {
      const registrar = (op: string) => (valor: unknown) => {
        db.escritas.push({ tabela, op, valor });
        const r = { error: null, eq: () => r, then: (ok: (x: unknown) => unknown) => Promise.resolve({ error: null }).then(ok) };
        return r;
      };
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.papel ? { papel: db.papel } : null }) }) }),
        upsert: registrar("upsert"),
        insert: registrar("insert"),
        delete: () => registrar("delete")(null),
      };
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    from: (tabela: string) => ({
      update: (valor: unknown) => ({
        eq: async () => {
          db.escritas.push({ tabela, op: "update", valor });
          return { error: null };
        },
      }),
    }),
  }),
}));

import {
  definirLiberacao,
  definirVideo,
  desmarcarRevisado,
  enviarSugestao,
  marcarRevisado,
  marcarSugestaoAplicada,
} from "@/app/(app)/admin/revisao/acoes";
import { extrairIdYoutube, progressoRevisao } from "@/lib/revisao";

const pacote = compilarBase("tests/fixtures/conteudo");

beforeEach(() => {
  db.papel = "estudante";
  db.escritas.length = 0;
});

describe("extrairIdYoutube", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ])("%s → dQw4w9WgXcQ", (url) => {
    expect(extrairIdYoutube(url)).toBe("dQw4w9WgXcQ");
  });

  it("aceita parâmetros extras e m.youtube.com", () => {
    expect(extrairIdYoutube("https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(extrairIdYoutube("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe("dQw4w9WgXcQ");
  });

  it.each(["https://vimeo.com/1", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.com/embed/dQw4w9WgXcQ", "não é url", "https://youtu.be/curto"])(
    "%s → null",
    (url) => {
      expect(extrairIdYoutube(url)).toBeNull();
    },
  );
});

describe("progressoRevisao", () => {
  it("conta revisados por região/área; hash antigo conta como não revisado", () => {
    const todosRevisados = { ...pacote.hashes };
    const cheio = progressoRevisao(pacote, todosRevisados);
    const ombro = cheio.grupos.find((g) => g.chave === "regiao:ombro")!;
    expect(ombro.revisados).toBe(ombro.total);
    expect(ombro.total).toBeGreaterThan(0);

    const comHashAntigo = { ...todosRevisados, "pergunta:ombro.local_dor": "hash-antigo" };
    const r = progressoRevisao(pacote, comHashAntigo);
    const g = r.grupos.find((x) => x.chave === "regiao:ombro")!;
    expect(g.revisados).toBe(ombro.total - 1);
    expect(g.pendentes.map((p) => p.item)).toEqual(["pergunta:ombro.local_dor"]);
    expect(g.pendentes[0].rotulo).toBe("Onde a dor é mais forte?");
  });

  it("agrupa diagnósticos pela área, testes pela região, termos e escalas em grupos gerais", () => {
    const r = progressoRevisao(pacote, {});
    const chaves = Object.fromEntries(r.grupos.map((g) => [g.chave, g.pendentes.map((p) => p.item)]));
    expect(chaves["area:neurologica"]).toEqual(
      expect.arrayContaining(["diagnostico:avc_subagudo", "conduta:avc_subagudo.treino_marcha"]),
    );
    expect(chaves["regiao:ombro"]).toEqual(expect.arrayContaining(["teste:speed", "condicao:ombro.slap"]));
    expect(chaves["geral:glossario"]).toEqual(expect.arrayContaining(["termo:adm"]));
    expect(chaves["geral:escalas"]).toEqual(expect.arrayContaining(["escala:berg"]));
    const total = r.grupos.reduce((s, g) => s + g.total, 0);
    expect(total).toBe(Object.keys(pacote.hashes).length);
  });

  it("percentual da área ortopedia soma regiões e diagnósticos de ortopedia", () => {
    const r = progressoRevisao(pacote, {});
    expect(r.percentual("regiao:ombro")).toBe(0);
    expect(r.percentual("area:ortopedia")).toBe(0);
    const todos = progressoRevisao(pacote, { ...pacote.hashes });
    expect(todos.percentual("area:ortopedia")).toBe(100);
    expect(todos.percentual("area:pelvica")).toBeNull();
  });
});

describe("ações de revisão", () => {
  it("estudante não pode marcar revisado, sugerir nem definir vídeo", async () => {
    await expect(marcarRevisado("teste:speed", "abc")).rejects.toThrow("Sem permissão");
    await expect(desmarcarRevisado("teste:speed")).rejects.toThrow("Sem permissão");
    await expect(enviarSugestao("teste:speed", "corrigir texto")).rejects.toThrow("Sem permissão");
    await expect(definirVideo("speed", "https://youtu.be/dQw4w9WgXcQ")).rejects.toThrow("Sem permissão");
    expect(db.escritas).toHaveLength(0);
  });

  it("revisor marca revisado com o hash e seu id", async () => {
    db.papel = "revisor";
    await marcarRevisado("pergunta:ombro.local_dor", "abc123");
    expect(db.escritas[0]).toMatchObject({
      tabela: "revisoes",
      op: "upsert",
      valor: { item: "pergunta:ombro.local_dor", hash: "abc123", revisado_por: "u1" },
    });
  });

  it("revisor: vídeo com URL inválida é recusado; válida grava o id", async () => {
    db.papel = "revisor";
    await expect(definirVideo("speed", "https://vimeo.com/1")).rejects.toThrow("Link do YouTube inválido");
    await definirVideo("speed", "https://youtu.be/dQw4w9WgXcQ");
    expect(db.escritas.at(-1)).toMatchObject({
      tabela: "videos",
      op: "upsert",
      valor: { teste_id: "speed", youtube_id: "dQw4w9WgXcQ", atualizado_por: "u1" },
    });
  });

  it("sugestão precisa de 3 a 2000 caracteres", async () => {
    db.papel = "revisor";
    await expect(enviarSugestao("teste:speed", "x")).rejects.toThrow();
    await enviarSugestao("teste:speed", "Trocar a descrição");
    expect(db.escritas.at(-1)).toMatchObject({ tabela: "sugestoes", op: "insert", valor: { autor: "u1" } });
  });

  it("revisor não pode liberar nem marcar sugestão aplicada; admin pode", async () => {
    db.papel = "revisor";
    await expect(definirLiberacao("area:neurologica", true)).rejects.toThrow("Sem permissão");
    await expect(marcarSugestaoAplicada("00000000-0000-4000-8000-000000000001")).rejects.toThrow("Sem permissão");
    db.papel = "admin";
    await definirLiberacao("area:neurologica", true);
    expect(db.escritas.at(-1)).toMatchObject({ tabela: "liberacoes", valor: { item: "area:neurologica", liberado: true } });
    await expect(definirLiberacao("qualquer", true)).rejects.toThrow();
    await marcarSugestaoAplicada("00000000-0000-4000-8000-000000000001");
    expect(db.escritas.at(-1)).toMatchObject({ tabela: "sugestoes", op: "update", valor: { aplicada: true } });
  });

  it("anônimo é recusado", async () => {
    db.papel = null;
    await expect(marcarRevisado("teste:speed", "abc")).rejects.toThrow("Sem permissão");
  });
});
