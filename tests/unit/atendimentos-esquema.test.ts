import { describe, expect, it } from "vitest";
import { errosPorCampo } from "@/lib/pacientes";
import { dadosDoFormularioAtendimento, esquemaAtendimento } from "@/lib/atendimentos";

const PACIENTE = "11111111-1111-4111-8111-111111111111";
const base = { paciente_id: PACIENTE, data: "2026-12-01", hora: "09:30", tipo: "sessao", local: "consultorio" };

function erros(entrada: Record<string, unknown>) {
  const r = esquemaAtendimento().safeParse(entrada);
  return r.success ? null : errosPorCampo(r.error);
}

describe("esquemaAtendimento", () => {
  it("aceita o mínimo e aplica os padrões", () => {
    const r = esquemaAtendimento().parse(base);
    expect(r.duracao_min).toBe(50);
    expect(r.valor).toBeNull();
    expect(r.repetir).toBe(false);
    expect(r.dias).toEqual([]);
    expect(r.ignorar_conflito).toBe(false);
  });

  it("exige paciente, data e hora com mensagens claras", () => {
    expect(erros({ ...base, paciente_id: "" })?.paciente_id).toBe("Escolha o paciente.");
    expect(erros({ ...base, data: "" })?.data).toBe("Informe a data.");
    expect(erros({ ...base, data: "31/12/2026" })?.data).toBe("Informe a data.");
    expect(erros({ ...base, data: "2026-02-31" })?.data).toBe("Informe a data.");
    expect(erros({ ...base, hora: "" })?.hora).toBe("Informe a hora.");
    expect(erros({ ...base, hora: "25:00" })?.hora).toBe("Informe a hora.");
  });

  it("duração entre 5 e 480 minutos", () => {
    expect(erros({ ...base, duracao_min: "4" })?.duracao_min).toBe("Duração entre 5 e 480 minutos.");
    expect(erros({ ...base, duracao_min: "481" })?.duracao_min).toBe("Duração entre 5 e 480 minutos.");
    expect(esquemaAtendimento().parse({ ...base, duracao_min: "30" }).duracao_min).toBe(30);
    expect(esquemaAtendimento().parse({ ...base, duracao_min: "" }).duracao_min).toBe(50);
  });

  it("valor aceita vírgula, vazio vira null e negativo é recusado", () => {
    expect(esquemaAtendimento().parse({ ...base, valor: "120,50" }).valor).toBe(120.5);
    expect(esquemaAtendimento().parse({ ...base, valor: "1.234,50" }).valor).toBe(1234.5);
    expect(esquemaAtendimento().parse({ ...base, valor: "120.5" }).valor).toBe(120.5);
    expect(esquemaAtendimento().parse({ ...base, valor: "" }).valor).toBeNull();
    expect(esquemaAtendimento().parse({ ...base, valor: "1.500" }).valor).toBe(1500);
    expect(esquemaAtendimento().parse({ ...base, valor: "1.234.567" }).valor).toBe(1234567);
    expect(esquemaAtendimento().parse({ ...base, valor: "1.500,00" }).valor).toBe(1500);
    expect(erros({ ...base, valor: "-1" })?.valor).toBe("Valor inválido.");
    expect(erros({ ...base, valor: "abc" })?.valor).toBe("Valor inválido.");
  });

  it("repetir exige os dias e a data final, nas duas mensagens", () => {
    const e = erros({ ...base, repetir: true });
    expect(e?.dias).toBe("Marque os dias da semana.");
    expect(e?.ate).toBe("Informe até quando repetir.");
  });

  it("a data final não pode ser anterior à primeira", () => {
    expect(erros({ ...base, repetir: true, dias: [2], ate: "2026-11-01" })?.ate).toBe(
      "A data final é anterior ao primeiro atendimento.",
    );
  });

  it("sem repetir, dias e data final são ignorados", () => {
    expect(esquemaAtendimento().safeParse({ ...base, dias: [], ate: "" }).success).toBe(true);
  });

  it("dias fora de 0 a 6 são recusados", () => {
    expect(esquemaAtendimento().safeParse({ ...base, repetir: true, dias: [7], ate: "2026-12-31" }).success).toBe(false);
  });
});

describe("dadosDoFormularioAtendimento", () => {
  it("lê os dias com getAll e converte checkboxes", () => {
    const f = new FormData();
    f.set("paciente_id", PACIENTE);
    f.append("dias", "2");
    f.append("dias", "4");
    f.set("repetir", "on");
    const dados = dadosDoFormularioAtendimento(f);
    expect(dados.dias).toEqual(["2", "4"]);
    expect(dados.repetir).toBe(true);
    expect(dados.ignorar_conflito).toBe(false);
    expect(esquemaAtendimento().parse({ ...base, ...dados, ate: "2026-12-15" }).dias).toEqual([2, 4]);
  });
});
