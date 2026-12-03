import { describe, expect, it } from "vitest";
import { errosPorCampo } from "@/lib/pacientes";
import {
  DIAS_SEMANA,
  candidatasReposicao,
  datasDoMes,
  esquemaTurma,
  mesValido,
  nomeDiaSemana,
  vagasLivres,
  type AulaComVagas,
} from "@/lib/turmas";

describe("datasDoMes", () => {
  it("lista as terças de fevereiro de 2026 (28 dias, 4 terças)", () => {
    expect(datasDoMes("2026-02", 2)).toEqual(["2026-02-03", "2026-02-10", "2026-02-17", "2026-02-24"]);
  });

  it("um mês pode ter 5 ocorrências do mesmo dia", () => {
    expect(datasDoMes("2026-12", 2)).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29"]);
  });

  it("dezembro e janeiro viram o ano sem erro", () => {
    expect(datasDoMes("2026-12", 5).at(-1)).toBe("2026-12-25");
    expect(datasDoMes("2027-01", 5)[0]).toBe("2027-01-01");
  });

  it("mês inválido não gera data", () => {
    expect(datasDoMes("2026-13", 2)).toEqual([]);
    expect(datasDoMes("abc", 2)).toEqual([]);
    expect(mesValido("2026-13")).toBe(false);
    expect(mesValido("2026-12")).toBe(true);
  });
});

describe("rótulos", () => {
  it("nomeia os dias, com 0 = domingo", () => {
    expect(DIAS_SEMANA).toHaveLength(7);
    expect(nomeDiaSemana(0)).toBe("Domingo");
    expect(nomeDiaSemana(2)).toBe("Terça");
    expect(nomeDiaSemana(6)).toBe("Sábado");
  });
});

describe("esquemaTurma", () => {
  const base = { nome: "Terça 18h", dia_semana: "2", hora: "18:00", duracao_min: "50", capacidade: "6" };
  const erros = (e: Record<string, unknown>) => {
    const r = esquemaTurma().safeParse(e);
    return r.success ? null : errosPorCampo(r.error);
  };

  it("aceita uma turma válida e converte os números", () => {
    expect(esquemaTurma().parse(base)).toEqual({ nome: "Terça 18h", dia_semana: 2, hora: "18:00", duracao_min: 50, capacidade: 6 });
  });

  it("aceita os limites de capacidade 1 e 30 e recusa 0, 31 e fracionado", () => {
    expect(erros({ ...base, capacidade: "1" })).toBeNull();
    expect(erros({ ...base, capacidade: "30" })).toBeNull();
    expect(erros({ ...base, capacidade: "0" })?.capacidade).toBe("Capacidade de 1 a 30 alunos.");
    expect(erros({ ...base, capacidade: "31" })?.capacidade).toBe("Capacidade de 1 a 30 alunos.");
    expect(erros({ ...base, capacidade: "2.5" })?.capacidade).toBe("Capacidade de 1 a 30 alunos.");
  });

  it("recusa nome vazio, hora e dia inválidos", () => {
    expect(erros({ ...base, nome: "  " })?.nome).toBe("Informe o nome da turma.");
    expect(erros({ ...base, hora: "25:00" })?.hora).toBe("Informe a hora.");
    expect(erros({ ...base, dia_semana: "7" })?.dia_semana).toBe("Escolha o dia da semana.");
  });

  it("duração padrão é 50 e fica entre 5 e 480", () => {
    expect(esquemaTurma().parse({ ...base, duracao_min: undefined }).duracao_min).toBe(50);
    expect(erros({ ...base, duracao_min: "4" })?.duracao_min).toBe("Duração entre 5 e 480 minutos.");
  });
});

describe("vagasLivres", () => {
  it("nunca é negativo", () => {
    expect(vagasLivres(6, 2)).toBe(4);
    expect(vagasLivres(6, 8)).toBe(0);
  });
});

describe("candidatasReposicao", () => {
  const agora = new Date("2026-12-01T12:00:00Z");
  const aula = (turma_id: string, inicio: string, vagas: number): AulaComVagas => ({
    turma_id,
    turma_nome: turma_id,
    inicio: new Date(inicio),
    vagas,
  });

  it("só aulas futuras, com vaga, de outra turma, em ordem", () => {
    const aulas = [
      aula("B", "2026-12-09T21:00:00Z", 1),
      aula("A", "2026-12-08T21:00:00Z", 3), // mesma turma da origem
      aula("B", "2026-11-30T21:00:00Z", 2), // passada
      aula("C", "2026-12-03T21:00:00Z", 0), // cheia
      aula("C", "2026-12-02T21:00:00Z", 2),
    ];
    const r = candidatasReposicao(aulas, { turma_id: "A", inicio: new Date("2026-12-01T21:00:00Z") }, agora);
    expect(r.map((a) => [a.turma_id, a.inicio.toISOString()])).toEqual([
      ["C", "2026-12-02T21:00:00.000Z"],
      ["B", "2026-12-09T21:00:00.000Z"],
    ]);
  });
});
