import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;

const estado = vi.hoisted(() => ({
  segmento: "domiciliar" as string,
  paciente: null as Linha | null,
  atendimentoUnico: null as Linha | null,
  atendimentosLista: [] as Linha[],
  paginasAtendimentos: [] as Linha[][],
  mensagens: [] as Linha[],
  inseridos: [] as Linha[],
  atualizacoes: [] as { valores: Linha; filtros: [string, unknown][] }[],
  consultas: [] as unknown[][],
}));

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  },
}));
const linkServidor = vi.hoisted(() => ({ erro: null as string | null }));
vi.mock("@/lib/links-servidor", () => ({
  criarLinkConfirmacao: async (id: string) => {
    if (linkServidor.erro) throw new Error(linkServidor.erro);
    return `/c/token-${id}`;
  },
}));
vi.mock("@/lib/organizacao", () => ({
  exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: estado.segmento }),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (tabela: string) => {
      const filtros: [string, unknown][] = [];
      const registrar = (nome: string) => (...a: unknown[]) => {
        estado.consultas.push([nome, ...a]);
        if (nome === "eq") filtros.push([a[0] as string, a[1]]);
        return cadeia;
      };
      const cadeia: Record<string, unknown> = {
        select: registrar("select"),
        eq: registrar("eq"),
        gte: registrar("gte"),
        lt: registrar("lt"),
        neq: registrar("neq"),
        in: registrar("in"),
        not: registrar("not"),
        order: registrar("order"),
        limit: registrar("limit"),
        range: registrar("range"),
        insert: (linhas: Linha | Linha[]) => {
          if (tabela === "atendimentos" || tabela === "mensagens_enviadas") {
            estado.inseridos.push(...(Array.isArray(linhas) ? linhas : [linhas]).map((l) => ({ tabela, ...l })));
          }
          return cadeia;
        },
        update: (valores: Linha) => {
          estado.atualizacoes.push({ valores, filtros });
          return cadeia;
        },
        maybeSingle: async () => ({
          data: tabela === "pacientes" ? estado.paciente : estado.atendimentoUnico,
          error: null,
        }),
        then: (ok: (v: unknown) => unknown) =>
          ok({ data: tabela === "atendimentos" ? (estado.paginasAtendimentos.length ? estado.paginasAtendimentos.shift() : estado.atendimentosLista) : tabela === "mensagens_enviadas" ? estado.mensagens : [], error: null }),
      };
      return cadeia;
    },
  }),
}));

import {
  atendimentosDoPeriodo,
  criarAtendimento,
  gerarLinkConfirmacao,
  lembretesDeAmanha,
  mudarStatus,
  pedidosDeRemarcacao,
  registrarMensagem,
  remarcarAtendimento,
} from "@/app/(app)/agenda/acoes";

const PACIENTE = "11111111-1111-4111-8111-111111111111";

function formulario(campos: Record<string, string>, dias: string[] = []) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  dias.forEach((d) => f.append("dias", d));
  return f;
}

const basico = { paciente_id: PACIENTE, data: "2026-11-30", hora: "23:30", tipo: "sessao", local: "consultorio" };
const linhas = () => estado.inseridos.filter((l) => l.tabela === "atendimentos");

beforeEach(() => {
  estado.segmento = "domiciliar";
  estado.paciente = { id: PACIENTE, nome: "Lourdes Pereira", logradouro: null };
  estado.atendimentoUnico = null;
  estado.atendimentosLista = [];
  estado.paginasAtendimentos = [];
  estado.mensagens = [];
  estado.inseridos.length = 0;
  estado.atualizacoes.length = 0;
  estado.consultas.length = 0;
});

describe("criarAtendimento", () => {
  it("grava um atendimento com a organização, o profissional e o instante em UTC, e abre a agenda do dia", async () => {
    await expect(criarAtendimento(formulario(basico))).rejects.toThrow("REDIRECT:/agenda?d=2026-11-30");
    expect(linhas()).toHaveLength(1);
    expect(linhas()[0]).toMatchObject({
      org_id: "org1",
      paciente_id: PACIENTE,
      profissional_id: "u1",
      inicio: "2026-12-01T02:30:00.000Z",
      duracao_min: 50,
      recorrencia_id: null,
    });
  });

  it("recorrência às terças e quintas por duas semanas grava 5 linhas com a mesma série", async () => {
    await expect(
      criarAtendimento(
        formulario({ ...basico, data: "2026-12-01", hora: "10:00", repetir: "on", ate: "2026-12-15" }, ["2", "4"]),
      ),
    ).rejects.toThrow("REDIRECT:/agenda?d=2026-12-01");
    expect(linhas()).toHaveLength(5);
    const serie = new Set(linhas().map((l) => l.recorrencia_id));
    expect(serie.size).toBe(1);
    expect(typeof [...serie][0]).toBe("string");
  });

  it("série acima de 60 atendimentos não grava e explica", async () => {
    const r = await criarAtendimento(
      formulario({ ...basico, data: "2026-12-01", repetir: "on", ate: "2031-12-01" }, ["0", "1", "2", "3", "4", "5", "6"]),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros._form).toBe("A série passa de 60 atendimentos. Escolha uma data final mais próxima.");
    expect(linhas()).toHaveLength(0);
  });

  it("com conflito e sem confirmação não grava e devolve quem conflita", async () => {
    estado.atendimentosLista = [
      { id: "x", inicio: "2026-11-30T12:00:00Z", duracao_min: 50, status: "agendado", pacientes: { nome: "Jorge Alves" } },
    ];
    const r = await criarAtendimento(formulario({ ...basico, hora: "09:30" }));
    expect(r.ok).toBe(false);
    expect("conflitos" in r && r.conflitos).toEqual([{ id: "x", hora: "09:00", nome: "Jorge Alves" }]);
    expect(linhas()).toHaveLength(0);
  });

  it("acima de 1000 atendimentos no período, o conflito da 2ª página também é achado", async () => {
    const outros = Array.from({ length: 1000 }, (_, i) => ({ id: `o${i}`, inicio: "2026-11-20T12:00:00Z", duracao_min: 50, status: "agendado", pacientes: { nome: "Outro" } }));
    estado.paginasAtendimentos = [
      outros,
      [{ id: "x", inicio: "2026-11-30T12:00:00Z", duracao_min: 50, status: "agendado", pacientes: { nome: "Jorge Alves" } }],
    ];
    const r = await criarAtendimento(formulario({ ...basico, hora: "09:30" }));
    expect("conflitos" in r && r.conflitos).toEqual([{ id: "x", hora: "09:00", nome: "Jorge Alves" }]);
    const faixas = estado.consultas.filter((c) => c[0] === "range").map((c) => [c[1], c[2]]);
    expect(faixas).toEqual([[0, 999], [1000, 1999]]);
  });

  it("com ignorar_conflito grava mesmo assim", async () => {
    estado.atendimentosLista = [
      { id: "x", inicio: "2026-11-30T12:00:00Z", duracao_min: 50, status: "agendado", pacientes: { nome: "Jorge Alves" } },
    ];
    await expect(criarAtendimento(formulario({ ...basico, hora: "09:30", ignorar_conflito: "on" }))).rejects.toThrow("REDIRECT");
    expect(linhas()).toHaveLength(1);
  });

  it("atendimento cancelado no mesmo horário não conflita", async () => {
    estado.atendimentosLista = [
      { id: "x", inicio: "2026-11-30T12:00:00Z", duracao_min: 50, status: "cancelado", pacientes: { nome: "Jorge Alves" } },
    ];
    await expect(criarAtendimento(formulario({ ...basico, hora: "09:30" }))).rejects.toThrow("REDIRECT");
  });

  it("no domicílio, sem endereço digitado, usa o endereço do paciente", async () => {
    estado.paciente = { id: PACIENTE, nome: "Lourdes", logradouro: "R. Itapura", numero: "412", bairro: "Tatuapé", cidade: "São Paulo", uf: "SP" };
    await expect(criarAtendimento(formulario({ ...basico, local: "domicilio" }))).rejects.toThrow("REDIRECT");
    expect(linhas()[0].endereco).toBe("R. Itapura, 412, Tatuapé, São Paulo - SP");
  });

  it("no domicílio, sem endereço nenhum, pede o endereço", async () => {
    const r = await criarAtendimento(formulario({ ...basico, local: "domicilio" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros.endereco).toBe("Informe o endereço da visita.");
    expect(linhas()).toHaveLength(0);
  });

  it("paciente que não é da organização (a consulta não o encontra) é recusado", async () => {
    estado.paciente = null;
    const r = await criarAtendimento(formulario(basico));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros.paciente_id).toBe("Paciente não encontrado.");
    expect(linhas()).toHaveLength(0);
  });

  it("erro de validação não toca no banco", async () => {
    const r = await criarAtendimento(formulario({ ...basico, hora: "" }));
    expect(r.ok).toBe(false);
    expect(estado.consultas).toHaveLength(0);
  });
});

describe("mudarStatus", () => {
  it("realizado é final: não volta para agendado", async () => {
    estado.atendimentoUnico = { status: "realizado" };
    expect((await mudarStatus("at1", "agendado")).ok).toBe(false);
    expect(estado.atualizacoes).toHaveLength(0);
  });

  it("confirmar atualiza só na organização atual", async () => {
    estado.atendimentoUnico = { status: "agendado" };
    expect((await mudarStatus("at1", "confirmado")).ok).toBe(true);
    expect(estado.atualizacoes[0].valores).toEqual({ status: "confirmado" });
    expect(estado.atualizacoes[0].filtros).toEqual([
      ["id", "at1"],
      ["org_id", "org1"],
    ]);
  });

  it("voltar para agendado limpa o pedido de remarcação", async () => {
    estado.atendimentoUnico = { status: "cancelado" };
    await mudarStatus("at1", "agendado");
    expect(estado.atualizacoes[0].valores).toEqual({ status: "agendado", remarcacao_pedida_em: null });
  });

  it("atendimento inexistente devolve erro sem gravar", async () => {
    estado.atendimentoUnico = null;
    expect((await mudarStatus("x", "confirmado")).ok).toBe(false);
    expect(estado.atualizacoes).toHaveLength(0);
  });
});

describe("remarcarAtendimento", () => {
  it("muda o horário, volta para agendado e zera o pedido de remarcação", async () => {
    estado.atendimentoUnico = { id: "at1", status: "confirmado", duracao_min: 50, profissional_id: "u1" };
    await expect(remarcarAtendimento("at1", formulario({ data: "2026-12-02", hora: "11:00" }))).rejects.toThrow(
      "REDIRECT:/agenda/at1",
    );
    expect(estado.atualizacoes[0].valores).toEqual({
      inicio: "2026-12-02T14:00:00.000Z",
      status: "agendado",
      remarcacao_pedida_em: null,
    });
  });

  it("não reagenda o que já foi realizado", async () => {
    estado.atendimentoUnico = { id: "at1", status: "realizado", duracao_min: 50, profissional_id: "u1" };
    const r = await remarcarAtendimento("at1", formulario({ data: "2026-12-02", hora: "11:00" }));
    expect(r.ok).toBe(false);
    expect(estado.atualizacoes).toHaveLength(0);
  });

  it("data inválida devolve o erro do campo", async () => {
    estado.atendimentoUnico = { id: "at1", status: "agendado", duracao_min: 50, profissional_id: "u1" };
    const r = await remarcarAtendimento("at1", formulario({ data: "", hora: "11:00" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros.data).toBe("Informe a data.");
  });
});

describe("consultas", () => {
  it("atendimentosDoPeriodo cobre de 00:00 do primeiro dia a 00:00 depois do último, em São Paulo", async () => {
    await atendimentosDoPeriodo("2026-11-30", "2026-11-30");
    expect(estado.consultas).toContainEqual(["gte", "inicio", "2026-11-30T03:00:00.000Z"]);
    expect(estado.consultas).toContainEqual(["lt", "inicio", "2026-12-01T03:00:00.000Z"]);
    expect(estado.consultas).toContainEqual(["order", "inicio"]);
  });

  it("registrarMensagem grava o tipo e ignora tipo inválido", async () => {
    await registrarMensagem(PACIENTE, "at1", "lembrete");
    await registrarMensagem(PACIENTE, "at1", "invalido" as never);
    const msgs = estado.inseridos.filter((l) => l.tabela === "mensagens_enviadas");
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ org_id: "org1", paciente_id: PACIENTE, atendimento_id: "at1", tipo: "lembrete" });
  });
});

describe("gerarLinkConfirmacao", () => {
  it("devolve o caminho do link", async () => {
    linkServidor.erro = null;
    expect(await gerarLinkConfirmacao("at1")).toEqual({ ok: true, caminho: "/c/token-at1" });
  });

  it("devolve a mensagem quando o atendimento não aceita confirmação", async () => {
    linkServidor.erro = "Atendimento não aceita confirmação.";
    expect(await gerarLinkConfirmacao("at1")).toEqual({ ok: false, erro: "Atendimento não aceita confirmação." });
  });
});

describe("pendências da tela Hoje", () => {
  it("lembretesDeAmanha lista os atendimentos de amanhã que ainda não receberam lembrete", async () => {
    estado.atendimentosLista = [
      { id: "a1", status: "agendado", pacientes: { nome: "Ana Souza" } },
      { id: "a2", status: "confirmado", pacientes: { nome: "Bruno Lima" } },
      { id: "a3", status: "cancelado", pacientes: { nome: "Carla Dias" } },
      { id: "a4", status: "realizado", pacientes: { nome: "Davi Rocha" } },
    ];
    estado.mensagens = [{ atendimento_id: "a2" }];
    expect(await lembretesDeAmanha("2026-12-01")).toEqual([{ id: "a1", nome: "Ana Souza" }]);
    expect(estado.consultas).toContainEqual(["gte", "inicio", "2026-12-01T03:00:00.000Z"]);
    expect(estado.consultas).toContainEqual(["lt", "inicio", "2026-12-02T03:00:00.000Z"]);
  });

  it("sem atendimentos amanhã, não consulta as mensagens", async () => {
    estado.atendimentosLista = [];
    expect(await lembretesDeAmanha("2026-12-01")).toEqual([]);
    expect(estado.consultas.some((c) => c[0] === "in")).toBe(false);
  });

  it("pedidosDeRemarcacao conta os que pediram e ainda não foram reagendados", async () => {
    estado.atendimentosLista = [{ id: "a1" }, { id: "a2" }];
    expect(await pedidosDeRemarcacao()).toBe(2);
    expect(estado.consultas).toContainEqual(["not", "remarcacao_pedida_em", "is", null]);
  });
});
