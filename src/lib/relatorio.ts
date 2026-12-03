import { dataDoInstante } from "@/lib/agenda";
import { dataValida } from "@/lib/atendimentos";
import { agruparPorEscala, type LinhaAvaliacao } from "@/lib/avaliacoes";
import { idadeEm } from "@/lib/datas";
import { adesaoSemanal, diasPrescritos } from "@/lib/exercicios";

export const SECOES = ["identificacao", "avaliacoes", "dor", "adesao", "sessoes", "resumo", "proximos"] as const;
export type Secao = (typeof SECOES)[number];

export const ROTULOS_SECAO: Record<Secao, string> = {
  identificacao: "Identificação e queixa",
  avaliacoes: "Avaliações (inicial e atual)",
  dor: "Dor ao longo do período",
  adesao: "Adesão aos exercícios",
  sessoes: "Número de sessões",
  resumo: "Resumo da evolução",
  proximos: "Próximos passos",
};

export type PedidoRelatorio = { de: string; ate: string; secoes: Secao[]; resumo: string | null; proximos: string | null };

const UM_ANO_EM_DIAS = 366;

function dias(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

/** Valida o pedido do formulário: período de até um ano, seções conhecidas (sem repetir) e textos com limite. */
export function lerPedidoRelatorio(entrada: unknown): { ok: true; dados: PedidoRelatorio } | { ok: false; erro: string } {
  const e = (entrada ?? {}) as Record<string, unknown>;
  const de = typeof e.de === "string" ? e.de : "";
  const ate = typeof e.ate === "string" ? e.ate : "";
  if (!dataValida(de) || !dataValida(ate)) return { ok: false, erro: "Informe o período do relatório." };
  if (de > ate) return { ok: false, erro: "O início não pode ser depois do fim." };
  if (dias(de, ate) > UM_ANO_EM_DIAS) return { ok: false, erro: "O período pode ter no máximo um ano." };

  const brutas = Array.isArray(e.secoes) ? e.secoes : [];
  if (brutas.some((s) => typeof s !== "string" || !(SECOES as readonly string[]).includes(s))) {
    return { ok: false, erro: "Seção desconhecida." };
  }
  const secoes = [...new Set(brutas as Secao[])];
  if (secoes.length === 0) return { ok: false, erro: "Escolha ao menos uma seção." };

  const texto = (v: unknown, max: number): string | null | undefined => {
    const t = typeof v === "string" ? v.trim() : "";
    if (t.length > max) return undefined;
    return t || null;
  };
  const resumo = texto(e.resumo, 2000);
  const proximos = texto(e.proximos, 1000);
  if (resumo === undefined) return { ok: false, erro: "O resumo é longo demais (máximo 2000 caracteres)." };
  if (proximos === undefined) return { ok: false, erro: "Os próximos passos são longos demais (máximo 1000 caracteres)." };
  return { ok: true, dados: { de, ate, secoes, resumo, proximos } };
}

export type EntradaRelatorio = PedidoRelatorio & {
  org: { nome: string; crefito: string | null; telefone: string | null; cidade: string | null };
  paciente: { nome: string; nascimento: string | null; queixa_principal: string | null };
  /** Hoje (AAAA-MM-DD, São Paulo): a adesão só conta dias que já chegaram. */
  hoje: string;
  nomesEscalas: Record<string, string>;
  avaliacoes: LinhaAvaliacao[];
  evolucoes: { data: string; dor: number | null }[];
  programas: { nome: string; inicio: string; fim: string | null; dias_semana: number[]; registros: { data: string }[] }[];
  atendimentosRealizados: number;
};

export type PontoAvaliacao = { data: string; total: number; maximo: number };

export type Relatorio = {
  org: EntradaRelatorio["org"];
  paciente: { nome: string; idade: number | null; queixa: string | null };
  periodo: { de: string; ate: string };
  geradoEm: string;
  avaliacoes?: { nome: string; inicial: PontoAvaliacao; atual: PontoAvaliacao; variacao: number | null; quantidade: number }[];
  dor?: { data: string; dor: number }[];
  adesao?: { programa: string; feitos: number; prescritos: number; percentual: number | null }[];
  sessoes?: number;
  resumo?: string;
  proximos?: string;
};

const noPeriodo = (data: string, de: string, ate: string) => data >= de && data <= ate;

/** Monta o que o PDF mostra, só com as seções pedidas e só com dados do período. */
export function montarRelatorio(e: EntradaRelatorio): Relatorio {
  const pediu = (s: Secao) => e.secoes.includes(s);
  const r: Relatorio = {
    org: e.org,
    paciente: {
      nome: e.paciente.nome,
      // O nome sempre sai (identifica o relatório); idade e queixa só com a seção de identificação.
      idade: pediu("identificacao") && e.paciente.nascimento ? idadeEm(e.paciente.nascimento, new Date(`${e.hoje}T12:00:00Z`)) : null,
      queixa: pediu("identificacao") ? e.paciente.queixa_principal : null,
    },
    periodo: { de: e.de, ate: e.ate },
    geradoEm: e.hoje,
  };

  if (pediu("avaliacoes")) {
    const doPeriodo = e.avaliacoes.filter((a) => noPeriodo(dataDoInstante(new Date(a.criado_em)), e.de, e.ate));
    r.avaliacoes = agruparPorEscala(doPeriodo).map((g) => {
      const ponto = (p: (typeof g.pontos)[number]): PontoAvaliacao => ({
        data: dataDoInstante(new Date(p.criado_em)),
        total: p.total,
        maximo: p.maximo,
      });
      const inicial = g.pontos[0];
      const atual = g.pontos[g.pontos.length - 1];
      return {
        nome: e.nomesEscalas[g.escala_id] ?? g.escala_id,
        inicial: ponto(inicial),
        atual: ponto(atual),
        variacao: g.pontos.length > 1 ? atual.total - inicial.total : null,
        quantidade: g.pontos.length,
      };
    });
  }

  if (pediu("dor")) {
    r.dor = e.evolucoes
      .filter((v): v is { data: string; dor: number } => v.dor !== null && noPeriodo(v.data, e.de, e.ate))
      .sort((a, b) => a.data.localeCompare(b.data));
  }

  if (pediu("adesao")) {
    const fimJanela = [e.ate, e.hoje].sort()[0];
    r.adesao = e.programas.map((p) => {
      const inicioJanela = p.inicio > e.de ? p.inicio : e.de;
      const prescritos = fimJanela >= inicioJanela ? diasPrescritos(p, inicioJanela, fimJanela) : [];
      const a = adesaoSemanal(prescritos, p.registros.map((x) => x.data));
      return { programa: p.nome, ...a };
    });
  }

  if (pediu("sessoes")) r.sessoes = e.atendimentosRealizados;
  if (pediu("resumo") && e.resumo) r.resumo = e.resumo;
  if (pediu("proximos") && e.proximos) r.proximos = e.proximos;
  return r;
}
