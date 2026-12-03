import { describe, expect, it } from "vitest";
import {
  adesaoSemanal,
  alertasDoPrograma,
  diasPrescritos,
  esquemaExercicio,
  lerPrograma,
  lerYoutube,
} from "@/lib/exercicios";

describe("lerYoutube", () => {
  const id = "dQw4w9WgXcQ";
  it("aceita o ID puro e as formas comuns de URL", () => {
    expect(lerYoutube(id)).toBe(id);
    expect(lerYoutube(`https://www.youtube.com/watch?v=${id}&t=10s`)).toBe(id);
    expect(lerYoutube(`https://youtu.be/${id}?si=abc`)).toBe(id);
    expect(lerYoutube(`https://www.youtube.com/shorts/${id}`)).toBe(id);
    expect(lerYoutube(`https://www.youtube.com/embed/${id}`)).toBe(id);
  });
  it("recusa o que não é do YouTube ou não tem ID válido", () => {
    expect(lerYoutube("")).toBeNull();
    expect(lerYoutube("curto")).toBeNull();
    expect(lerYoutube(`https://evil.com/watch?v=${id}`)).toBeNull();
    expect(lerYoutube(`javascript:alert(1)//${id}`)).toBeNull();
  });
});

describe("esquemaExercicio", () => {
  const base = { nome: "Ponte", regiao: "Quadril", objetivo: "forca", nivel: "iniciante" };
  it("aceita o mínimo e normaliza o vídeo para o ID", () => {
    const r = esquemaExercicio().safeParse({ ...base, video: "https://youtu.be/dQw4w9WgXcQ" });
    expect(r.success && r.data).toMatchObject({ nome: "Ponte", youtube_id: "dQw4w9WgXcQ" });
    expect(esquemaExercicio().safeParse(base).success).toBe(true);
  });
  it("recusa nome vazio, objetivo, nível e vídeo inválidos", () => {
    expect(esquemaExercicio().safeParse({ ...base, nome: " " }).success).toBe(false);
    expect(esquemaExercicio().safeParse({ ...base, objetivo: "x" }).success).toBe(false);
    expect(esquemaExercicio().safeParse({ ...base, nivel: "x" }).success).toBe(false);
    expect(esquemaExercicio().safeParse({ ...base, video: "https://evil.com/x" }).success).toBe(false);
  });
});

describe("lerPrograma", () => {
  const ex = "10000000-0000-4000-8000-000000000001";
  const base = {
    nome: "Fase 1",
    inicio: "2026-12-01",
    dias_semana: [1, 3, 5],
    itens: [{ exercicio_id: ex, series: 3, repeticoes: 10 }],
  };
  it("aceita um programa completo", () => {
    const r = lerPrograma(base);
    expect(r.ok && r.dados.itens).toHaveLength(1);
  });
  it.each([
    ["sem itens", { ...base, itens: [] }],
    ["sem dias", { ...base, dias_semana: [] }],
    ["dia fora de 0 a 6", { ...base, dias_semana: [7] }],
    ["dia repetido", { ...base, dias_semana: [1, 1] }],
    ["início inválido", { ...base, inicio: "2026-02-31" }],
    ["fim antes do início", { ...base, fim: "2026-11-01" }],
    ["item sem série, repetição nem tempo", { ...base, itens: [{ exercicio_id: ex }] }],
    ["exercício que não é uuid", { ...base, itens: [{ exercicio_id: "x", series: 1, repeticoes: 1 }] }],
    ["nome vazio", { ...base, nome: "" }],
  ])("recusa %s", (_n, entrada) => {
    expect(lerPrograma(entrada).ok).toBe(false);
  });
});

describe("diasPrescritos", () => {
  // 2026-12-07 é segunda-feira.
  const programa = { inicio: "2026-12-01", fim: null as string | null, dias_semana: [1, 3] };
  it("lista só os dias da semana prescritos dentro do período do programa", () => {
    expect(diasPrescritos(programa, "2026-12-07", "2026-12-13")).toEqual(["2026-12-07", "2026-12-09"]);
  });
  it("respeita o início e o fim do programa", () => {
    expect(diasPrescritos({ ...programa, inicio: "2026-12-08" }, "2026-12-07", "2026-12-13")).toEqual(["2026-12-09"]);
    expect(diasPrescritos({ ...programa, fim: "2026-12-07" }, "2026-12-07", "2026-12-13")).toEqual(["2026-12-07"]);
  });
});

describe("adesaoSemanal", () => {
  it("é dias com registro dividido pelos dias prescritos", () => {
    expect(adesaoSemanal(["2026-12-07", "2026-12-09", "2026-12-11"], ["2026-12-07", "2026-12-11", "2026-12-12"])).toEqual({
      feitos: 2,
      prescritos: 3,
      percentual: 67,
    });
  });
  it("sem dias prescritos não há percentual", () => {
    expect(adesaoSemanal([], ["2026-12-07"])).toEqual({ feitos: 0, prescritos: 0, percentual: null });
  });
});

describe("alertasDoPrograma", () => {
  const programa = { inicio: "2026-11-01", fim: null as string | null, dias_semana: [1, 3, 5] };
  const hoje = "2026-12-10";
  it("alerta quando faz 7 dias ou mais sem registro", () => {
    const r = alertasDoPrograma({ hoje, programa, registros: [{ data: "2026-12-02", dor: 3 }] });
    expect(r.semRegistro).toBe(true);
    expect(alertasDoPrograma({ hoje, programa, registros: [{ data: "2026-12-05", dor: 3 }] }).semRegistro).toBe(false);
  });
  it("programa que começou há menos de 7 dias e sem registro ainda não alerta; passado disso, alerta", () => {
    expect(alertasDoPrograma({ hoje, programa: { ...programa, inicio: "2026-12-08" }, registros: [] }).semRegistro).toBe(false);
    expect(alertasDoPrograma({ hoje, programa: { ...programa, inicio: "2026-12-01" }, registros: [] }).semRegistro).toBe(true);
  });
  it("alerta quando a dor média da semana sobe 2 pontos ou mais sobre a anterior", () => {
    const registros = [
      { data: "2026-12-01", dor: 2 },
      { data: "2026-12-03", dor: 2 },
      { data: "2026-12-08", dor: 5 },
      { data: "2026-12-10", dor: 5 },
    ];
    const r = alertasDoPrograma({ hoje, programa, registros });
    expect(r.dorSubiu).toBe(true);
    expect(r.mediaAtual).toBe(5);
    expect(r.mediaAnterior).toBe(2);
  });
  it("sem dados nas duas semanas, ou subida pequena, não alerta", () => {
    expect(alertasDoPrograma({ hoje, programa, registros: [{ data: "2026-12-09", dor: 9 }] }).dorSubiu).toBe(false);
    const pequena = [{ data: "2026-12-02", dor: 4 }, { data: "2026-12-09", dor: 5 }];
    expect(alertasDoPrograma({ hoje, programa, registros: pequena }).dorSubiu).toBe(false);
  });
  it("registros sem dor não entram na média", () => {
    const r = alertasDoPrograma({ hoje, programa, registros: [{ data: "2026-12-09", dor: null }] });
    expect(r.mediaAtual).toBeNull();
  });
});

describe("lerPrograma: mensagens dos itens", () => {
  const ex = "10000000-0000-4000-8000-000000000001";
  const base = { nome: "Fase 1", inicio: "2026-12-01", dias_semana: [1] };
  it("exercício não escolhido e números inválidos saem em português, dizendo qual exercício", () => {
    const r1 = lerPrograma({ ...base, itens: [{ exercicio_id: ex, series: 1 }, { exercicio_id: "", series: 1 }] });
    expect(!r1.ok && r1.erros.itens).toBe("Exercício 2: escolha o exercício.");
    const r2 = lerPrograma({ ...base, itens: [{ exercicio_id: ex, series: Number.NaN }] });
    expect(!r2.ok && r2.erros.itens).toBe("Exercício 1: use números inteiros em séries, repetições e tempo.");
    const r3 = lerPrograma({ ...base, itens: [{ exercicio_id: ex }] });
    expect(!r3.ok && r3.erros.itens).toBe("Exercício 1: informe séries, repetições ou tempo.");
  });
});

describe("alertasDoPrograma: um treino por semana", () => {
  it("quem treinou na segunda e só volta a treinar na segunda seguinte não gera alerta antes da hora", () => {
    const programa = { inicio: "2026-11-01", fim: null as string | null, dias_semana: [1] };
    const r = alertasDoPrograma({ hoje: "2026-12-14", programa, registros: [{ data: "2026-12-07", dor: 2 }] });
    expect(r.semRegistro).toBe(false);
  });
  it("mas alerta quando um dia prescrito já passou sem registro e faz 7 dias ou mais", () => {
    const programa = { inicio: "2026-11-01", fim: null as string | null, dias_semana: [1] };
    const r = alertasDoPrograma({ hoje: "2026-12-15", programa, registros: [{ data: "2026-12-07", dor: 2 }] });
    expect(r.semRegistro).toBe(true);
  });
});
