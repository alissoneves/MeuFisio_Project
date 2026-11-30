"use server";

import { COLUNAS_COM_PACIENTE, comPaciente, type AtendimentoComPaciente } from "@/lib/atendimentos";
import { exigirOrganizacao } from "@/lib/organizacao";
import { errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { esquemaAdendo, esquemaEvolucao } from "@/lib/prontuario";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const DIAS_PENDENCIA = 30;

export type Adendo = { id: string; texto: string; criado_em: string };
export type EvolucaoCompleta = {
  id: string;
  atendimento_id: string;
  paciente_id: string;
  subjetivo: string;
  objetivo: string;
  avaliacao: string;
  plano: string;
  dor: number | null;
  condutas: string[];
  origem: "manual" | "ia";
  assinada_em: string | null;
  adendos: Adendo[];
};
export type EvolucaoResumo = {
  id: string;
  atendimento_id: string;
  dor: number | null;
  condutas: string[];
  origem: "manual" | "ia";
  assinada_em: string | null;
  criado_em: string;
  subjetivo: string;
  atendimentos: { inicio: string } | null;
};

function dadosDoFormulario(form: FormData): Record<string, unknown> {
  const dados: Record<string, unknown> = {};
  for (const [chave, valor] of form.entries()) if (typeof valor === "string") dados[chave] = valor;
  return dados;
}

/** Salva o rascunho (ou, com `assinar`, grava e assina na mesma escrita). */
async function gravar(atendimentoId: string, form: FormData, assinar: boolean): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = esquemaEvolucao().safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const d = lido.data;
  if (assinar && ![d.subjetivo, d.objetivo, d.avaliacao, d.plano].some((t) => t.trim() !== "")) {
    return { ok: false, erros: { subjetivo: "Preencha ao menos um campo da evolução para assinar." } };
  }

  const supabase = await criarClienteServidor();
  const { data: atendimento } = await supabase
    .from("atendimentos")
    .select("id, paciente_id, status")
    .eq("id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!atendimento) return { ok: false, erros: { _form: "Atendimento não encontrado." } };
  // Registro assinado não se desfaz: só uma sessão que aconteceu pode ser assinada.
  if (assinar && (atendimento as { status: string }).status !== "realizado") {
    return { ok: false, erros: { _form: "Marque o atendimento como realizado antes de assinar." } };
  }

  const { data: existente } = await supabase
    .from("evolucoes")
    .select("id, assinada_em")
    .eq("atendimento_id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  const atual = existente as { id: string; assinada_em: string | null } | null;
  if (atual?.assinada_em) return { ok: false, erros: { _form: "Evolução assinada não pode ser alterada." } };

  const valores = { ...d, ...(assinar ? { assinada_em: new Date().toISOString() } : {}) };
  const { error } = atual
    ? await supabase.from("evolucoes").update(valores).eq("id", atual.id).eq("org_id", org.id)
    : await supabase.from("evolucoes").insert({
        org_id: org.id,
        paciente_id: (atendimento as { paciente_id: string }).paciente_id,
        atendimento_id: atendimentoId,
        ...valores,
      });
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  return { ok: true, id: atendimentoId };
}

export async function salvarEvolucao(atendimentoId: string, form: FormData): Promise<ResultadoAcao> {
  return gravar(atendimentoId, form, false);
}

export async function assinarEvolucao(atendimentoId: string, form: FormData): Promise<ResultadoAcao> {
  return gravar(atendimentoId, form, true);
}

export async function adicionarAdendo(evolucaoId: string, form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = esquemaAdendo().safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("adendos").insert({ org_id: org.id, evolucao_id: evolucaoId, texto: lido.data.texto });
  if (error) {
    return {
      ok: false,
      erros: { _form: error.code === "42501" ? "Só uma evolução assinada recebe adendo." : ERRO_GERAL },
    };
  }
  return { ok: true, id: evolucaoId };
}

export async function obterEvolucao(atendimentoId: string): Promise<EvolucaoCompleta | null> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("evolucoes")
    .select(
      "id, atendimento_id, paciente_id, subjetivo, objetivo, avaliacao, plano, dor, condutas, origem, assinada_em, adendos(id, texto, criado_em)",
    )
    .eq("atendimento_id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!data) return null;
  const e = data as unknown as EvolucaoCompleta;
  return { ...e, adendos: [...(e.adendos ?? [])].sort((a, b) => a.criado_em.localeCompare(b.criado_em)) };
}

export async function evolucoesDoPaciente(pacienteId: string): Promise<EvolucaoResumo[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("evolucoes")
    .select("id, atendimento_id, dor, condutas, origem, assinada_em, criado_em, subjetivo, atendimentos(inicio)")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em", { ascending: false });
  return (data ?? []) as unknown as EvolucaoResumo[];
}

/**
 * Atendimentos individuais realizados nos últimos 30 dias que ainda não têm evolução assinada.
 * Uma consulta só, com a evolução embutida (relação 1:1): nada de lista de ids na URL.
 * Aula de turma (Pilates) não gera pendência: a evolução é opcional para aulas em grupo.
 */
export async function atendimentosPendentesDeEvolucao(): Promise<AtendimentoComPaciente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const desde = new Date(Date.now() - DIAS_PENDENCIA * 86_400_000).toISOString();
  const { data } = await supabase
    .from("atendimentos")
    .select(`${COLUNAS_COM_PACIENTE}, evolucoes(assinada_em)`)
    .eq("org_id", org.id)
    .eq("status", "realizado")
    .gte("inicio", desde)
    .order("inicio");
  type Embutida = { assinada_em: string | null };
  const assinada = (e: unknown): boolean => {
    const lista = Array.isArray(e) ? (e as Embutida[]) : e ? [e as Embutida] : [];
    return lista.some((x) => x.assinada_em !== null);
  };
  return ((data ?? []) as unknown as Record<string, unknown>[])
    .filter((l) => !assinada(l.evolucoes) && !(l.tipo === "aula" && l.turma_id))
    .map((l) => {
      const resto = { ...l };
      delete resto.evolucoes; // só serviu para decidir a pendência
      return comPaciente(resto);
    });
}
