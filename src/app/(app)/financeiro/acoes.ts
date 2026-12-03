"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dataDoInstante, hojeSP, limitesDoDia, mesDe } from "@/lib/agenda";
import { registrarMensagem } from "@/app/(app)/agenda/acoes";
import { dataValida } from "@/lib/atendimentos";
import {
  FORMAS,
  esquemaLancamento,
  esquemaPacote,
  parcelar,
  somar,
  type Lancamento,
} from "@/lib/financeiro";
import { exigirOrganizacao } from "@/lib/organizacao";
import { errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const NAO_ENCONTRADO = "Lançamento não encontrado ou já cancelado.";
const TAMANHO_PAGINA = 1000;
const MAX_PAGINAS = 100;
const COLUNAS = "id, tipo, descricao, valor, vencimento, pago_em, forma, cancelado_em";

function dadosDoFormulario(form: FormData): Record<string, unknown> {
  const dados: Record<string, unknown> = {};
  for (const [chave, valor] of form.entries()) if (typeof valor === "string") dados[chave] = valor;
  return dados;
}

type LinhaLancamento = {
  id: string;
  tipo: "receita" | "despesa";
  descricao: string;
  valor: string | number;
  vencimento: string;
  pago_em: string | null;
  forma: string | null;
  cancelado_em: string | null;
  categorias?: { nome: string } | null;
  pacientes?: { nome: string } | null;
};

function paraLancamento(l: LinhaLancamento): Lancamento {
  return {
    id: l.id,
    tipo: l.tipo,
    descricao: l.descricao,
    valor: Number(l.valor),
    vencimento: l.vencimento,
    pago_em: l.pago_em,
    forma: l.forma,
    cancelado_em: l.cancelado_em,
    categoria: l.categorias?.nome ?? null,
    paciente: l.pacientes?.nome ?? null,
  };
}

export async function criarLancamento(form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = esquemaLancamento().safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("lancamentos").insert({ org_id: org.id, ...lido.data });
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  redirect("/financeiro");
}

export async function marcarPago(id: string, form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const dados = dadosDoFormulario(form);
  const data = typeof dados.pago_em === "string" && dados.pago_em.trim() ? dados.pago_em.trim() : hojeSP(new Date());
  if (!dataValida(data)) return { ok: false, erros: { pago_em: "Informe a data do pagamento." } };
  const forma = dados.forma;
  if (typeof forma !== "string" || !(FORMAS as readonly string[]).includes(forma)) {
    return { ok: false, erros: { forma: "Escolha a forma de pagamento." } };
  }
  const supabase = await criarClienteServidor();
  const { data: linhas, error } = await supabase
    .from("lancamentos")
    .update({ pago_em: data, forma })
    .eq("id", id)
    .eq("org_id", org.id)
    .is("cancelado_em", null)
    .select("id");
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  if (!linhas || linhas.length === 0) return { ok: false, erros: { _form: NAO_ENCONTRADO } };
  return { ok: true, id };
}

export async function desfazerPagamento(id: string): Promise<{ erro: string } | void> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("lancamentos")
    .update({ pago_em: null, forma: null })
    .eq("id", id)
    .eq("org_id", org.id)
    .is("cancelado_em", null)
    .select("id");
  if (error) return { erro: "Não foi possível desfazer. Tente novamente." };
  if (!data || data.length === 0) return { erro: NAO_ENCONTRADO };
}

export async function cancelarLancamento(id: string): Promise<{ erro: string } | void> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("lancamentos")
    .update({ cancelado_em: new Date().toISOString() })
    .eq("id", id)
    .eq("org_id", org.id)
    .is("cancelado_em", null)
    .select("id");
  if (error) return { erro: "Não foi possível cancelar. Tente novamente." };
  if (!data || data.length === 0) return { erro: NAO_ENCONTRADO };
}

/** Vende o pacote: cria o saldo de sessões e a cobrança (à vista ou parcelada; marcar "pago" quita a primeira). */
export async function venderPacote(pacienteId: string, form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = esquemaPacote().safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const d = lido.data;

  const supabase = await criarClienteServidor();
  const { data: paciente } = await supabase.from("pacientes").select("id").eq("id", pacienteId).eq("org_id", org.id).maybeSingle();
  if (!paciente) return { ok: false, erros: { _form: "Paciente não encontrado." } };
  const { data: categoria } = await supabase
    .from("categorias")
    .select("id")
    .eq("org_id", org.id)
    .eq("nome", "Pacotes")
    .maybeSingle();

  const { data: pacote, error: erroPacote } = await supabase
    .from("pacotes")
    .insert({ org_id: org.id, paciente_id: pacienteId, nome: d.nome, sessoes_total: d.sessoes_total, valor: d.valor })
    .select("id")
    .single();
  if (erroPacote || !pacote) return { ok: false, erros: { _form: ERRO_GERAL } };
  const pacoteId = (pacote as { id: string }).id;

  if (d.valor > 0) {
    const hoje = hojeSP(new Date());
    const linhas = parcelar(d.valor, d.parcelas, hoje).map((p, i) => ({
      org_id: org.id,
      tipo: "receita" as const,
      categoria_id: (categoria as { id: string } | null)?.id ?? null,
      descricao: d.parcelas === 1 ? d.nome : `${d.nome} (${i + 1}/${d.parcelas})`,
      valor: p.valor,
      vencimento: p.vencimento,
      paciente_id: pacienteId,
      pacote_id: pacoteId,
      pago_em: d.pago && i === 0 ? hoje : null,
      forma: d.pago && i === 0 ? d.forma : null,
    }));
    const { error } = await supabase.from("lancamentos").insert(linhas);
    if (error) {
      // Pacote sem cobrança não pode ficar valendo: desativa e avisa.
      await supabase.from("pacotes").update({ ativo: false }).eq("id", pacoteId).eq("org_id", org.id);
      return { ok: false, erros: { _form: ERRO_GERAL } };
    }
  }
  redirect(`/pacientes/${pacienteId}?aba=financeiro`);
}

export async function lancamentosDoPeriodo(de: string, ate: string): Promise<Lancamento[]> {
  if (!dataValida(de) || !dataValida(ate)) return [];
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  // O PostgREST devolve no máximo 1000 linhas por consulta: pagina até esgotar (ordem estável por vencimento e id).
  const linhas: LinhaLancamento[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const { data, error } = await supabase
      .from("lancamentos")
      .select(`${COLUNAS}, categorias(nome), pacientes(nome)`)
      .eq("org_id", org.id)
      .or(`and(vencimento.gte.${de},vencimento.lte.${ate}),and(pago_em.gte.${de},pago_em.lte.${ate})`)
      .order("vencimento")
      .order("id")
      .range(pagina * TAMANHO_PAGINA, (pagina + 1) * TAMANHO_PAGINA - 1);
    // Totais, caixa e CSV não podem sair incompletos sem aviso: erro de leitura derruba a tela.
    if (error) throw new Error("Falha ao ler os lançamentos.");
    const lote = (data ?? []) as unknown as LinhaLancamento[];
    linhas.push(...lote);
    if (lote.length < TAMANHO_PAGINA) break;
  }
  return linhas.map(paraLancamento);
}

export async function categorias(): Promise<{ id: string; nome: string; tipo: string }[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("categorias")
    .select("id, nome, tipo")
    .eq("org_id", org.id)
    .eq("ativa", true)
    .order("nome");
  return (data ?? []) as { id: string; nome: string; tipo: string }[];
}

export type DevedorPaciente = {
  paciente_id: string;
  nome: string;
  telefone: string | null;
  total: number;
  /** Parte do total com vencimento até hoje: é só isso que a cobrança pede. */
  vencido: number;
  emAtraso: boolean;
  itens: Lancamento[];
};

/** O que cada paciente ainda deve (receitas abertas e não canceladas); quem está em atraso vem primeiro. */
export async function aReceberPorPaciente(): Promise<DevedorPaciente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const dados: unknown[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const { data: lote, error } = await supabase
      .from("lancamentos")
      .select(`${COLUNAS}, paciente_id, pacientes(id, nome, telefone)`)
      .eq("org_id", org.id)
      .eq("tipo", "receita")
      .is("pago_em", null)
      .is("cancelado_em", null)
      .not("paciente_id", "is", null)
      .order("vencimento")
      .order("id")
      .range(pagina * TAMANHO_PAGINA, (pagina + 1) * TAMANHO_PAGINA - 1);
    if (error) throw new Error("Falha ao ler os lançamentos.");
    dados.push(...(lote ?? []));
    if ((lote ?? []).length < TAMANHO_PAGINA) break;
  }
  const data = dados;
  const hoje = hojeSP(new Date());
  const grupos = new Map<string, DevedorPaciente>();
  type Linha = LinhaLancamento & { paciente_id: string; pacientes: { id: string; nome: string; telefone: string | null } };
  for (const l of (data ?? []) as unknown as Linha[]) {
    const g = grupos.get(l.paciente_id) ?? {
      paciente_id: l.paciente_id,
      nome: l.pacientes.nome,
      telefone: l.pacientes.telefone,
      total: 0,
      vencido: 0,
      emAtraso: false,
      itens: [],
    };
    g.itens.push(paraLancamento(l));
    g.total = somar(g.itens.map((i) => i.valor));
    g.vencido = somar(g.itens.filter((i) => i.vencimento <= hoje).map((i) => i.valor));
    g.emAtraso = g.emAtraso || l.vencimento < hoje;
    grupos.set(l.paciente_id, g);
  }
  return [...grupos.values()].sort((a, b) => Number(b.emAtraso) - Number(a.emAtraso) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export type PacoteDoPaciente = {
  id: string;
  nome: string;
  sessoes_total: number;
  sessoes_usadas: number;
  saldo: number;
  valor: number;
  ativo: boolean;
};

export async function pacotesDoPaciente(pacienteId: string): Promise<PacoteDoPaciente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("pacotes")
    .select("id, nome, sessoes_total, sessoes_usadas, valor, ativo, criado_em")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em", { ascending: false });
  return ((data ?? []) as { id: string; nome: string; sessoes_total: number; sessoes_usadas: number; valor: string | number; ativo: boolean }[]).map(
    (p) => ({
      id: p.id,
      nome: p.nome,
      sessoes_total: p.sessoes_total,
      sessoes_usadas: p.sessoes_usadas,
      saldo: p.sessoes_total - p.sessoes_usadas,
      valor: Number(p.valor),
      ativo: p.ativo,
    }),
  );
}

/** Atendimentos agendados ou confirmados, de agora até o fim do mês, com valor: alimentam a previsão do fluxo. */
export async function previstosDoMes(mes: string): Promise<{ data: string; valor: number }[]> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return [];
  const org = await exigirOrganizacao();
  const { primeiro, ultimo } = mesDe(`${mes}-01`);
  const agora = new Date();
  const desde = new Date(Math.max(agora.getTime(), limitesDoDia(primeiro).inicio.getTime()));
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("atendimentos")
    .select("inicio, valor")
    .eq("org_id", org.id)
    .in("status", ["agendado", "confirmado"])
    .not("valor", "is", null)
    .gte("inicio", desde.toISOString())
    .lt("inicio", limitesDoDia(ultimo).fim.toISOString())
    .order("inicio");
  return ((data ?? []) as { inicio: string; valor: string | number }[]).map((a) => ({
    data: dataDoInstante(new Date(a.inicio)),
    valor: Number(a.valor),
  }));
}

/** O toque em "Cobrar no WhatsApp" fica registrado como mensagem de cobrança do paciente. */
export async function registrarCobranca(pacienteId: string): Promise<void> {
  await registrarMensagem(pacienteId, null, "cobranca");
}

/** O que a sessão realizada gerou: o valor lançado a receber ou o pacote que baixou uma sessão. */
export async function financeiroDoAtendimento(
  atendimentoId: string,
  pacoteId: string | null,
): Promise<{ lancamento: number | null; pacote: string | null }> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: l } = await supabase
    .from("lancamentos")
    .select("valor")
    .eq("atendimento_id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  let pacote: string | null = null;
  if (pacoteId) {
    const { data: p } = await supabase.from("pacotes").select("nome").eq("id", pacoteId).eq("org_id", org.id).maybeSingle();
    pacote = (p as { nome: string } | null)?.nome ?? null;
  }
  return { lancamento: l ? Number((l as { valor: string | number }).valor) : null, pacote };
}

/** Desfaz uma venda: o pacote para de baixar sessões (as parcelas se cancelam à parte, em Financeiro). */
export async function desativarPacote(id: string): Promise<void> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  await supabase.from("pacotes").update({ ativo: false }).eq("id", id).eq("org_id", org.id);
  revalidatePath("/pacientes");
}
