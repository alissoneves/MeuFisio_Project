import { describe, expect, it } from "vitest";
import {
  conflitosCom,
  estadoDasParadas,
  dataDoInstante,
  gerarOcorrencias,
  hojeSP,
  horaCurta,
  limitesDoDia,
  mesDe,
  nomeDoMes,
  paraInstante,
  podeMudarStatus,
  rotuloLocal,
  rotuloStatus,
  rotuloTipo,
  semanaDe,
  somarDias,
} from "@/lib/agenda";

describe("fuso de São Paulo", () => {
  it("hojeSP vira o dia às 03:00 UTC", () => {
    expect(hojeSP(new Date("2026-12-01T01:30:00Z"))).toBe("2026-11-30");
    expect(hojeSP(new Date("2026-12-01T03:00:00Z"))).toBe("2026-12-01");
  });

  it("23:30 de São Paulo é 02:30 UTC do dia seguinte e continua no dia certo", () => {
    const d = paraInstante("2026-11-30", "23:30");
    expect(d.toISOString()).toBe("2026-12-01T02:30:00.000Z");
    expect(dataDoInstante(d)).toBe("2026-11-30");
    expect(horaCurta(d)).toBe("23:30");
  });

  it("meia-noite em São Paulo é 00:00, não 24:00", () => {
    expect(horaCurta(paraInstante("2026-12-01", "00:00"))).toBe("00:00");
  });

  it("limitesDoDia cobre de 00:00 a 00:00 do dia seguinte em São Paulo", () => {
    const { inicio, fim } = limitesDoDia("2026-11-30");
    expect(inicio.toISOString()).toBe("2026-11-30T03:00:00.000Z");
    expect(fim.toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
});

describe("calendário", () => {
  it("semanaDe começa na segunda e termina no domingo", () => {
    const semana = semanaDe("2026-11-30");
    expect(semana[0]).toBe("2026-11-30");
    expect(semana[6]).toBe("2026-12-06");
    expect(semanaDe("2026-12-06")).toEqual(semana);
    expect(semanaDe("2026-12-02")).toEqual(semana);
  });

  it("somarDias passa de mês e de ano", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("mesDe devolve o primeiro e o último dia", () => {
    expect(mesDe("2026-02-10")).toEqual({ primeiro: "2026-02-01", ultimo: "2026-02-28" });
    expect(mesDe("2028-02-10").ultimo).toBe("2028-02-29");
  });
});

describe("conflitosCom", () => {
  const existente = { id: "a", inicio: paraInstante("2026-12-01", "09:00"), duracaoMin: 50, status: "agendado" as const };

  it("sobreposição parcial conflita", () => {
    expect(conflitosCom({ inicio: paraInstante("2026-12-01", "09:30"), duracaoMin: 50 }, [existente])).toEqual(["a"]);
  });

  it("atendimentos colados não conflitam", () => {
    expect(conflitosCom({ inicio: paraInstante("2026-12-01", "09:50"), duracaoMin: 50 }, [existente])).toEqual([]);
    expect(conflitosCom({ inicio: paraInstante("2026-12-01", "08:10"), duracaoMin: 50 }, [existente])).toEqual([]);
  });

  it("cancelado é ignorado", () => {
    expect(
      conflitosCom({ inicio: paraInstante("2026-12-01", "09:00"), duracaoMin: 50 }, [{ ...existente, status: "cancelado" }]),
    ).toEqual([]);
  });
});

describe("gerarOcorrencias", () => {
  const terca = paraInstante("2026-12-01", "10:00");

  it("terças e quintas por duas semanas dão 5 datas, todas às 10:00", () => {
    const { datas, truncado } = gerarOcorrencias(terca, [2, 4], "2026-12-15");
    expect(datas.map(dataDoInstante)).toEqual(["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10", "2026-12-15"]);
    expect(datas.every((d) => horaCurta(d) === "10:00")).toBe(true);
    expect(truncado).toBe(false);
  });

  it("não inclui o primeiro dia se o dia da semana dele não está marcado", () => {
    const { datas } = gerarOcorrencias(terca, [4], "2026-12-10");
    expect(datas.map(dataDoInstante)).toEqual(["2026-12-03", "2026-12-10"]);
  });

  it("data final antes da primeira, ou nenhum dia marcado, não gera nada", () => {
    expect(gerarOcorrencias(terca, [2], "2026-11-01").datas).toEqual([]);
    expect(gerarOcorrencias(terca, [], "2026-12-31").datas).toEqual([]);
  });

  it("todos os dias por 5 anos para em 60 e avisa que truncou", () => {
    const { datas, truncado } = gerarOcorrencias(terca, [0, 1, 2, 3, 4, 5, 6], "2031-12-01");
    expect(datas).toHaveLength(60);
    expect(truncado).toBe(true);
  });
});

describe("podeMudarStatus", () => {
  it.each([
    ["agendado", "confirmado", true],
    ["confirmado", "agendado", true],
    ["confirmado", "realizado", true],
    ["agendado", "faltou", true],
    ["realizado", "agendado", false],
    ["cancelado", "agendado", true],
    ["cancelado", "realizado", false],
    ["faltou", "agendado", true],
    ["faltou", "faltou", false],
  ] as const)("%s para %s: %s", (de, para, esperado) => {
    expect(podeMudarStatus(de, para)).toBe(esperado);
  });
});

describe("rótulos", () => {
  it("status, tipo e local por segmento", () => {
    expect(rotuloStatus("faltou")).toBe("Faltou");
    expect(rotuloTipo("sessao", "domiciliar")).toBe("Visita");
    expect(rotuloTipo("sessao", "clinica")).toBe("Sessão");
    expect(rotuloTipo("avaliacao", "clinica")).toBe("Avaliação");
    expect(rotuloLocal("consultorio", "pilates")).toBe("No estúdio");
    expect(rotuloLocal("consultorio", "clinica")).toBe("No consultório");
    expect(rotuloLocal("domicilio", "domiciliar")).toBe("No domicílio");
  });
});

describe("nomeDoMes", () => {
  it("devolve o mês e o ano por extenso, com inicial maiúscula", () => {
    expect(nomeDoMes("2026-11-30")).toBe("Novembro de 2026");
    expect(nomeDoMes("2027-01-05")).toBe("Janeiro de 2027");
  });
});

describe("estadoDasParadas", () => {
  const parada = (hora: string, status: "agendado" | "confirmado" | "realizado" | "faltou" | "cancelado") => ({
    status,
    inicio: paraInstante("2026-12-01", hora),
    duracaoMin: 50,
  });
  const agora = paraInstante("2026-12-01", "09:40");

  it("marca feita, faltou e cancelada pelo status", () => {
    const r = estadoDasParadas([parada("08:00", "realizado"), parada("08:50", "faltou"), parada("09:00", "cancelado")], agora);
    expect(r).toEqual(["feita", "faltou", "cancelada"]);
  });

  it("a primeira ainda não terminada é a próxima, as outras são futuras", () => {
    const r = estadoDasParadas([parada("09:30", "confirmado"), parada("11:00", "agendado"), parada("14:00", "agendado")], agora);
    expect(r).toEqual(["proxima", "futura", "futura"]);
  });

  it("agendada que já terminou sem ser marcada fica pendente e não vira próxima", () => {
    const r = estadoDasParadas([parada("08:00", "agendado"), parada("11:00", "agendado")], agora);
    expect(r).toEqual(["pendente", "proxima"]);
  });

  it("cancelada nunca vira próxima", () => {
    const r = estadoDasParadas([parada("11:00", "cancelado"), parada("14:00", "agendado")], agora);
    expect(r).toEqual(["cancelada", "proxima"]);
  });
});
