import { describe, expect, it } from "vitest";
import { lerValor } from "@/lib/atendimentos";
import {
  FORMAS,
  caixaDoDia,
  esquemaLancamento,
  esquemaPacote,
  fluxoSemanal,
  paraCsv,
  parcelar,
  resumoDoMes,
  rotuloForma,
  somar,
  type Lancamento,
} from "@/lib/financeiro";
import { errosPorCampo } from "@/lib/pacientes";

let n = 0;
function lanc(extra: Partial<Lancamento> = {}): Lancamento {
  n += 1;
  return {
    id: `l${n}`,
    tipo: "receita",
    descricao: "Atendimento",
    valor: 100,
    vencimento: "2026-12-10",
    pago_em: null,
    forma: null,
    cancelado_em: null,
    ...extra,
  };
}

describe("lerValor e somar", () => {
  it("entende o formato pt-BR", () => {
    expect(lerValor("1.500")).toBe(1500);
    expect(lerValor("1.500,00")).toBe(1500);
    expect(lerValor("120,5")).toBe(120.5);
    expect(lerValor("abc")).toBeNull();
  });

  it("recusa notação científica, hexadecimal e valor maior que o banco comporta", () => {
    expect(lerValor("1e3")).toBeNull();
    expect(lerValor("0x10")).toBeNull();
    expect(lerValor("1_000")).toBeNull();
    expect(lerValor("-5")).toBeNull();
    expect(lerValor("10000000000")).toBeNull(); // numeric(12,2) vai até 9.999.999.999,99
    expect(lerValor("9999999999,99")).toBe(9999999999.99);
  });

  it("soma em centavos, sem erro de ponto flutuante", () => {
    expect(somar([0.1, 0.2])).toBe(0.3);
    expect(somar(Array.from({ length: 10 }, () => 0.1))).toBe(1);
    expect(somar([])).toBe(0);
  });

  it("formas de pagamento com rótulo", () => {
    expect(FORMAS).toEqual(["pix", "dinheiro", "cartao_debito", "cartao_credito", "transferencia", "convenio"]);
    expect(rotuloForma("cartao_credito")).toBe("Cartão de crédito");
    expect(rotuloForma("pix")).toBe("Pix");
  });
});

describe("esquemaLancamento", () => {
  const base = { tipo: "receita", descricao: "Avaliação", valor: "150", vencimento: "2026-12-05" };
  const erros = (e: Record<string, unknown>) => {
    const r = esquemaLancamento().safeParse(e);
    return r.success ? null : errosPorCampo(r.error);
  };

  it("aceita o mínimo e converte o valor", () => {
    const r = esquemaLancamento().parse({ ...base, valor: "1.500,50" });
    expect(r).toEqual({
      tipo: "receita",
      descricao: "Avaliação",
      valor: 1500.5,
      vencimento: "2026-12-05",
      categoria_id: null,
      pago_em: null,
      forma: null,
    });
  });

  it("recusa valor zero, negativo e inválido", () => {
    for (const valor of ["0", "-5", "abc", ""]) {
      expect(erros({ ...base, valor })?.valor).toBe("Informe um valor maior que zero.");
    }
  });

  it("recusa descrição vazia, tipo errado e vencimento inválido", () => {
    expect(erros({ ...base, descricao: " " })?.descricao).toBe("Informe a descrição.");
    expect(erros({ ...base, tipo: "outro" })?.tipo).toBe("Escolha receita ou despesa.");
    expect(erros({ ...base, vencimento: "2026-02-30" })?.vencimento).toBe("Informe o vencimento.");
  });

  it("pago exige a data e a forma; sem pago, os dois são ignorados", () => {
    expect(erros({ ...base, pago: "on" })).toMatchObject({
      pago_em: "Informe a data do pagamento.",
      forma: "Escolha a forma de pagamento.",
    });
    const pago = esquemaLancamento().parse({ ...base, pago: "on", pago_em: "2026-12-06", forma: "pix" });
    expect(pago.pago_em).toBe("2026-12-06");
    expect(pago.forma).toBe("pix");
    const aberto = esquemaLancamento().parse({ ...base, pago_em: "2026-12-06", forma: "pix" });
    expect(aberto.pago_em).toBeNull();
    expect(aberto.forma).toBeNull();
  });

  it("categoria vazia vira nula e uuid inválido é recusado", () => {
    expect(esquemaLancamento().parse({ ...base, categoria_id: "" }).categoria_id).toBeNull();
    expect(erros({ ...base, categoria_id: "xyz" })?.categoria_id).toBe("Escolha uma categoria da lista.");
  });
});

describe("esquemaPacote", () => {
  const base = { nome: "Pacote 10 sessões", sessoes_total: "10", valor: "800", parcelas: "1" };
  const erros = (e: Record<string, unknown>) => {
    const r = esquemaPacote().safeParse(e);
    return r.success ? null : errosPorCampo(r.error);
  };

  it("converte os números e aplica os padrões", () => {
    expect(esquemaPacote().parse(base)).toEqual({
      nome: "Pacote 10 sessões",
      sessoes_total: 10,
      valor: 800,
      parcelas: 1,
      pago: false,
      forma: null,
    });
    expect(esquemaPacote().parse({ ...base, parcelas: undefined }).parcelas).toBe(1);
  });

  it("limites: sessões de 1 a 200, parcelas de 1 a 12, valor não negativo", () => {
    expect(erros({ ...base, sessoes_total: "0" })?.sessoes_total).toBe("De 1 a 200 sessões.");
    expect(erros({ ...base, sessoes_total: "201" })?.sessoes_total).toBe("De 1 a 200 sessões.");
    expect(erros({ ...base, parcelas: "13" })?.parcelas).toBe("De 1 a 12 parcelas.");
    expect(erros({ ...base, valor: "-1" })?.valor).toBe("Informe o valor do pacote.");
    expect(erros({ ...base, nome: "" })?.nome).toBe("Informe o nome do pacote.");
  });

  it("pago exige a forma", () => {
    expect(erros({ ...base, pago: "on" })?.forma).toBe("Escolha a forma de pagamento.");
  });
});

describe("resumoDoMes", () => {
  const hoje = "2026-12-15";

  it("separa recebido, a receber, em atraso, despesas e resultado", () => {
    const l = [
      lanc({ valor: 120, pago_em: "2026-12-02", forma: "pix" }),
      lanc({ valor: 80, pago_em: "2026-12-31", forma: "dinheiro" }), // último dia do mês conta
      lanc({ valor: 50, pago_em: "2026-11-30", forma: "pix", vencimento: "2026-11-30" }), // mês anterior: fora
      lanc({ valor: 200, vencimento: "2026-12-20" }), // a receber, ainda no prazo
      lanc({ valor: 70, vencimento: "2026-12-10" }), // a receber em atraso
      lanc({ tipo: "despesa", valor: 60, pago_em: "2026-12-03", forma: "pix", vencimento: "2026-12-03" }),
      lanc({ tipo: "despesa", valor: 999, vencimento: "2026-12-25" }), // despesa aberta: não entra
    ];
    expect(resumoDoMes(l, "2026-12", hoje)).toEqual({
      recebido: 200,
      aReceber: 270,
      emAtraso: 70,
      despesas: 60,
      resultado: 140,
    });
  });

  it("ignora lançamentos cancelados", () => {
    const l = [
      lanc({ valor: 100, pago_em: "2026-12-02", forma: "pix", cancelado_em: "2026-12-03T10:00:00Z" }),
      lanc({ valor: 50, vencimento: "2026-12-01", cancelado_em: "2026-12-03T10:00:00Z" }),
    ];
    expect(resumoDoMes(l, "2026-12", hoje)).toEqual({ recebido: 0, aReceber: 0, emAtraso: 0, despesas: 0, resultado: 0 });
  });

  it("em atraso conta de qualquer mês e só o que venceu antes de hoje", () => {
    const l = [lanc({ valor: 40, vencimento: "2026-09-01" }), lanc({ valor: 10, vencimento: hoje })];
    expect(resumoDoMes(l, "2026-12", hoje).emAtraso).toBe(40);
  });

  it("fevereiro e a virada de ano", () => {
    const fev = [lanc({ valor: 10, pago_em: "2027-02-28", forma: "pix" }), lanc({ valor: 5, pago_em: "2027-03-01", forma: "pix" })];
    expect(resumoDoMes(fev, "2027-02", "2027-03-02").recebido).toBe(10);
    const jan = [lanc({ valor: 30, pago_em: "2027-01-01", forma: "pix" })];
    expect(resumoDoMes(jan, "2026-12", "2027-01-02").recebido).toBe(0);
    expect(resumoDoMes(jan, "2027-01", "2027-01-02").recebido).toBe(30);
  });

  it("resultado negativo quando gasta mais do que recebe", () => {
    const l = [lanc({ tipo: "despesa", valor: 90, pago_em: "2026-12-01", forma: "pix" })];
    expect(resumoDoMes(l, "2026-12", hoje).resultado).toBe(-90);
  });
});

describe("fluxoSemanal", () => {
  it("semanas de segunda a domingo, com realizado (entradas menos saídas) e previsão", () => {
    const l = [
      lanc({ valor: 100, pago_em: "2026-12-01", forma: "pix" }), // terça, semana de 30/11
      lanc({ tipo: "despesa", valor: 30, pago_em: "2026-12-02", forma: "pix" }), // mesma semana
      lanc({ valor: 200, vencimento: "2026-12-09" }), // aberta, semana de 07/12
      lanc({ valor: 500, vencimento: "2026-12-09", cancelado_em: "2026-12-01T00:00:00Z" }), // cancelada: fora
    ];
    const previstos = [{ data: "2026-12-10", valor: 120 }, { data: "2026-12-17", valor: 60 }];
    const semanas = fluxoSemanal(l, previstos, "2026-12");
    expect(semanas[0]).toEqual({ inicio: "2026-11-30", realizado: 70, previsto: 0 });
    expect(semanas[1]).toEqual({ inicio: "2026-12-07", realizado: 0, previsto: 320 });
    expect(semanas[2]).toEqual({ inicio: "2026-12-14", realizado: 0, previsto: 60 });
    expect(semanas.map((s) => s.inicio)).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  });

  it("a virada de ano mantém as semanas corretas", () => {
    const semanas = fluxoSemanal([lanc({ valor: 10, pago_em: "2027-01-01", forma: "pix" })], [], "2027-01");
    expect(semanas[0].inicio).toBe("2026-12-28");
    expect(semanas[0].realizado).toBe(10);
  });
});

describe("caixaDoDia", () => {
  it("abertura é o saldo pago até o dia anterior; fechamento soma o dia", () => {
    const l = [
      lanc({ valor: 100, pago_em: "2026-12-01", forma: "pix" }),
      lanc({ tipo: "despesa", valor: 30, pago_em: "2026-12-02", forma: "pix" }),
      lanc({ valor: 50, pago_em: "2026-12-03", forma: "dinheiro" }),
      lanc({ tipo: "despesa", valor: 20, pago_em: "2026-12-03", forma: "pix" }),
      lanc({ valor: 999, pago_em: "2026-12-04", forma: "pix" }), // depois do dia
      lanc({ valor: 7, pago_em: "2026-12-03", forma: "pix", cancelado_em: "2026-12-03T10:00:00Z" }), // cancelado
      lanc({ valor: 500, vencimento: "2026-12-03" }), // aberto: não é caixa
    ];
    const c = caixaDoDia(l, "2026-12-03");
    expect(c.abertura).toBe(70);
    expect(c.entradas).toBe(50);
    expect(c.saidas).toBe(20);
    expect(c.fechamento).toBe(100);
    expect(c.itens).toHaveLength(2);
  });

  it("dia sem movimento repete o saldo", () => {
    const c = caixaDoDia([lanc({ valor: 10, pago_em: "2026-12-01", forma: "pix" })], "2026-12-05");
    expect(c).toMatchObject({ abertura: 10, entradas: 0, saidas: 0, fechamento: 10, itens: [] });
  });
});

describe("parcelar", () => {
  it("o resto de centavos vai na primeira parcela e a soma fecha exata", () => {
    const p = parcelar(100, 3, "2026-01-31");
    expect(p.map((x) => x.valor)).toEqual([33.34, 33.33, 33.33]);
    expect(somar(p.map((x) => x.valor))).toBe(100);
  });

  it("vencimentos mensais, ajustando o dia ao fim do mês curto", () => {
    expect(parcelar(100, 3, "2026-01-31").map((x) => x.vencimento)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(parcelar(100, 3, "2026-11-15").map((x) => x.vencimento)).toEqual(["2026-11-15", "2026-12-15", "2027-01-15"]);
  });

  it("uma parcela e doze parcelas", () => {
    expect(parcelar(250.5, 1, "2026-12-01")).toEqual([{ vencimento: "2026-12-01", valor: 250.5 }]);
    const doze = parcelar(100, 12, "2026-12-01");
    expect(doze).toHaveLength(12);
    expect(somar(doze.map((x) => x.valor))).toBe(100);
  });
});

describe("paraCsv", () => {
  const cab = "Vencimento;Tipo;Descrição;Categoria;Paciente;Valor;Pago em;Forma;Situação";

  it("começa com BOM e cabeçalho em português, com vírgula decimal e situação", () => {
    const csv = paraCsv([
      lanc({ descricao: "Atendimento", categoria: "Atendimentos", paciente: "Lourdes", valor: 120, pago_em: "2026-12-02", forma: "pix", vencimento: "2026-12-01" }),
      lanc({ tipo: "despesa", descricao: "Gasolina", valor: 85.5, vencimento: "2026-12-03", cancelado_em: "2026-12-04T10:00:00Z" }),
    ]);
    expect(csv.startsWith("﻿" + cab)).toBe(true);
    const linhas = csv.replace("﻿", "").split("\r\n");
    expect(linhas[1]).toBe("2026-12-01;Receita;Atendimento;Atendimentos;Lourdes;120,00;2026-12-02;Pix;Pago");
    expect(linhas).toHaveLength(2); // o cancelado fica fora: quem soma a coluna Valor não erra o total
  });

  it("protege também células que começam com tab ou retorno de carro", () => {
    const csv = paraCsv([lanc({ descricao: "\tcmd" }), lanc({ descricao: "\rcmd" })]);
    expect(csv).toContain("'\tcmd");
    expect(csv).toContain("\"'\rcmd\"");
  });

  it("protege separador, aspas, quebra de linha e fórmulas", () => {
    const csv = paraCsv([
      lanc({ descricao: 'Pacote; "10 sessões"' }),
      lanc({ descricao: "linha 1\nlinha 2" }),
      lanc({ descricao: "=SOMA(A1:A9)" }),
      lanc({ descricao: "+55 11 99999" }),
      lanc({ descricao: "@usuario" }),
      lanc({ descricao: "-cmd" }),
    ]);
    expect(csv).toContain('"Pacote; ""10 sessões"""');
    expect(csv).toContain('"linha 1\nlinha 2"');
    expect(csv).toContain("'=SOMA(A1:A9)");
    expect(csv).toContain("'+55 11 99999");
    expect(csv).toContain("'@usuario");
    expect(csv).toContain("'-cmd");
  });

  it("lista vazia é só o cabeçalho", () => {
    expect(paraCsv([])).toBe("﻿" + cab);
  });
});
