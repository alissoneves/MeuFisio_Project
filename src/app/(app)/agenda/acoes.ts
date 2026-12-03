"use server";

import { redirect } from "next/navigation";
import {
  conflitosCom,
  dataDoInstante,
  gerarOcorrencias,
  horaCurta,
  limitesDoDia,
  paraInstante,
  podeMudarStatus,
  type Janela,
  type StatusAtendimento,
} from "@/lib/agenda";
import {
  COLUNAS_ATENDIMENTO,
  COLUNAS_COM_PACIENTE,
  comPaciente,
  dadosDoFormularioAtendimento,
  esquemaAtendimento,
  esquemaRemarcacao,
  type Atendimento,
  type AtendimentoComPaciente,
} from "@/lib/atendimentos";
import { criarLinkConfirmacao } from "@/lib/links-servidor";
import { exigirOrganizacao } from "@/lib/organizacao";
import { enderecoCompleto, errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { candidatasReposicao, vagasLivres, type AulaComVagas } from "@/lib/turmas";
import { TIPOS_MENSAGEM, type TipoMensagem } from "@/lib/whatsapp";

export type ConflitoInfo = { id: string; hora: string; nome: string };
export type ResultadoAgendar = ResultadoAcao | { ok: false; erros: Record<string, string>; conflitos: ConflitoInfo[] };

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const MSG_CONFLITO = "Já existe atendimento nesse horário.";
type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

/** Atendimentos do mesmo profissional que se sobrepõem às janelas (cancelados não contam). */
async function conflitosNoPeriodo(
  supabase: Cliente,
  orgId: string,
  profissionalId: string,
  janelas: Janela[],
  ignorarId?: string,
): Promise<ConflitoInfo[]> {
  if (janelas.length === 0) return [];
  const inicios = janelas.map((j) => j.inicio.getTime());
  // Um atendimento longo (até 8 h) que começou antes ainda pode atravessar a primeira janela.
  const de = new Date(Math.min(...inicios) - 480 * 60_000);
  const ate = new Date(Math.max(...inicios) + 480 * 60_000);
  // O PostgREST devolve no máximo 1000 linhas por consulta: pagina para não perder conflitos em séries longas.
  const todos: Record<string, unknown>[] = [];
  for (let pagina = 0; pagina < 50; pagina++) {
    const { data } = await supabase
      .from("atendimentos")
      .select("id, inicio, duracao_min, status, pacientes(nome)")
      .eq("org_id", orgId)
      .eq("profissional_id", profissionalId)
      .gte("inicio", de.toISOString())
      .lt("inicio", ate.toISOString())
      .order("inicio")
      .order("id")
      .range(pagina * 1000, (pagina + 1) * 1000 - 1);
    const lote = (data ?? []) as Record<string, unknown>[];
    todos.push(...lote);
    if (lote.length < 1000) break;
  }
  const existentes = todos
    .filter((e) => e.id !== ignorarId)
    .map((e) => ({
      id: e.id as string,
      inicio: new Date(e.inicio as string),
      duracaoMin: e.duracao_min as number,
      status: e.status as StatusAtendimento,
      nome: ((e.pacientes as { nome?: string } | null)?.nome ?? "") as string,
    }));
  const achados = new Map<string, ConflitoInfo>();
  for (const janela of janelas) {
    for (const id of conflitosCom(janela, existentes)) {
      const e = existentes.find((x) => x.id === id)!;
      achados.set(id, { id, hora: horaCurta(e.inicio), nome: e.nome });
    }
  }
  return [...achados.values()];
}

export async function criarAtendimento(form: FormData): Promise<ResultadoAgendar> {
  const org = await exigirOrganizacao();
  const lido = esquemaAtendimento().safeParse(dadosDoFormularioAtendimento(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const d = lido.data;

  const supabase = await criarClienteServidor();
  const { data: paciente } = await supabase
    .from("pacientes")
    .select("id, nome, logradouro, numero, bairro, cidade, uf")
    .eq("id", d.paciente_id)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!paciente) return { ok: false, erros: { paciente_id: "Paciente não encontrado." } };

  const endereco = d.local === "domicilio" ? (d.endereco ?? enderecoCompleto(paciente)) : d.endereco;
  if (d.local === "domicilio" && !endereco) return { ok: false, erros: { endereco: "Informe o endereço da visita." } };

  const primeiro = paraInstante(d.data, d.hora);
  let instantes = [primeiro];
  if (d.repetir) {
    const serie = gerarOcorrencias(primeiro, d.dias, d.ate as string);
    if (serie.truncado) {
      return { ok: false, erros: { _form: "A série passa de 60 atendimentos. Escolha uma data final mais próxima." } };
    }
    if (serie.datas.length === 0) {
      return { ok: false, erros: { dias: "Nenhuma data cai nos dias marcados até a data final." } };
    }
    instantes = serie.datas;
  }

  const { data: auth } = await supabase.auth.getUser();
  const profissionalId = auth.user?.id ?? "";
  if (!d.ignorar_conflito) {
    const conflitos = await conflitosNoPeriodo(
      supabase,
      org.id,
      profissionalId,
      instantes.map((inicio) => ({ inicio, duracaoMin: d.duracao_min })),
    );
    if (conflitos.length > 0) return { ok: false, erros: { _conflito: MSG_CONFLITO }, conflitos };
  }

  const recorrenciaId = d.repetir ? crypto.randomUUID() : null;
  const { error } = await supabase.from("atendimentos").insert(
    instantes.map((inicio) => ({
      org_id: org.id,
      paciente_id: d.paciente_id,
      profissional_id: profissionalId,
      inicio: inicio.toISOString(),
      duracao_min: d.duracao_min,
      tipo: d.tipo,
      local: d.local,
      endereco: endereco ?? null,
      valor: d.valor,
      observacoes: d.observacoes,
      recorrencia_id: recorrenciaId,
    })),
  );
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  redirect(`/agenda?d=${d.data}`);
}

export async function mudarStatus(id: string, status: StatusAtendimento): Promise<{ ok: boolean; erro?: string }> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase
    .from("atendimentos")
    .select("status")
    .eq("id", id)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!atual) return { ok: false, erro: "Atendimento não encontrado." };
  if (!podeMudarStatus(atual.status as StatusAtendimento, status)) {
    return { ok: false, erro: "Não é possível mudar para esse status." };
  }
  const valores: Record<string, unknown> = { status };
  if (status === "agendado") valores.remarcacao_pedida_em = null;
  const { error } = await supabase.from("atendimentos").update(valores).eq("id", id).eq("org_id", org.id);
  if (error) return { ok: false, erro: error.code === "P0001" ? "Essa aula já está cheia." : ERRO_GERAL };
  return { ok: true };
}

export async function remarcarAtendimento(id: string, form: FormData): Promise<ResultadoAgendar> {
  const org = await exigirOrganizacao();
  const lido = esquemaRemarcacao().safeParse({
    data: form.get("data"),
    hora: form.get("hora"),
    ignorar_conflito: form.get("ignorar_conflito") === "on",
  });
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };

  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase
    .from("atendimentos")
    .select("id, status, duracao_min, profissional_id")
    .eq("id", id)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!atual) return { ok: false, erros: { _form: "Atendimento não encontrado." } };
  if (atual.status === "realizado") {
    return { ok: false, erros: { _form: "Atendimento já realizado não pode ser reagendado." } };
  }

  const inicio = paraInstante(lido.data.data, lido.data.hora);
  if (!lido.data.ignorar_conflito) {
    const { data: auth } = await supabase.auth.getUser();
    const conflitos = await conflitosNoPeriodo(
      supabase,
      org.id,
      (atual.profissional_id as string | null) ?? auth.user?.id ?? "",
      [{ inicio, duracaoMin: atual.duracao_min as number }],
      id,
    );
    if (conflitos.length > 0) return { ok: false, erros: { _conflito: MSG_CONFLITO }, conflitos };
  }

  const { error } = await supabase
    .from("atendimentos")
    .update({ inicio: inicio.toISOString(), status: "agendado", remarcacao_pedida_em: null })
    .eq("id", id)
    .eq("org_id", org.id);
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  redirect(`/agenda/${id}`);
}

/** Cada toque em "enviar no WhatsApp" fica registrado (o envio em si é do profissional). */
export async function registrarMensagem(
  pacienteId: string,
  atendimentoId: string | null,
  tipo: TipoMensagem,
): Promise<void> {
  if (!TIPOS_MENSAGEM.includes(tipo)) return;
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  await supabase
    .from("mensagens_enviadas")
    .insert({ org_id: org.id, paciente_id: pacienteId, atendimento_id: atendimentoId, tipo });
}

/** Atendimentos de `de` a `ate` (datas YYYY-MM-DD, inclusive), em horário de São Paulo, ordenados. */
export async function atendimentosDoPeriodo(de: string, ate: string): Promise<AtendimentoComPaciente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("atendimentos")
    .select(COLUNAS_COM_PACIENTE)
    .eq("org_id", org.id)
    .gte("inicio", limitesDoDia(de).inicio.toISOString())
    .lt("inicio", limitesDoDia(ate).fim.toISOString())
    .order("inicio");
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(comPaciente);
}

export async function obterAtendimento(id: string): Promise<AtendimentoComPaciente | null> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("atendimentos")
    .select(COLUNAS_COM_PACIENTE)
    .eq("id", id)
    .eq("org_id", org.id)
    .maybeSingle();
  if (error || !data) return null;
  return comPaciente(data as unknown as Record<string, unknown>);
}

export async function atendimentosDoPaciente(pacienteId: string): Promise<Atendimento[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("atendimentos")
    .select(COLUNAS_ATENDIMENTO)
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("inicio", { ascending: false })
    .limit(50);
  return ((data ?? []) as unknown as Atendimento[]).map((a) => ({
    ...a,
    valor: a.valor == null ? null : Number(a.valor),
  }));
}

export async function mensagensDoAtendimento(id: string): Promise<{ tipo: TipoMensagem; enviada_em: string }[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("mensagens_enviadas")
    .select("tipo, enviada_em")
    .eq("org_id", org.id)
    .eq("atendimento_id", id)
    .order("enviada_em", { ascending: false });
  return (data ?? []) as { tipo: TipoMensagem; enviada_em: string }[];
}

/** Gera o link público de confirmação (o caminho; quem chama completa com a origem do site). */
export async function gerarLinkConfirmacao(
  atendimentoId: string,
): Promise<{ ok: true; caminho: string } | { ok: false; erro: string }> {
  try {
    return { ok: true, caminho: await criarLinkConfirmacao(atendimentoId) };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não foi possível gerar o link." };
  }
}

/** Atendimentos de amanhã (YYYY-MM-DD) que ainda não receberam o lembrete pelo WhatsApp. */
export async function lembretesDeAmanha(amanha: string): Promise<{ id: string; nome: string }[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { inicio, fim } = limitesDoDia(amanha);
  const { data } = await supabase
    .from("atendimentos")
    .select("id, status, pacientes(nome)")
    .eq("org_id", org.id)
    .gte("inicio", inicio.toISOString())
    .lt("inicio", fim.toISOString())
    .order("inicio");
  const abertos = ((data ?? []) as unknown as Record<string, unknown>[]).filter(
    (a) => a.status === "agendado" || a.status === "confirmado",
  );
  if (abertos.length === 0) return [];
  const { data: enviados } = await supabase
    .from("mensagens_enviadas")
    .select("atendimento_id")
    .eq("org_id", org.id)
    .eq("tipo", "lembrete")
    .in(
      "atendimento_id",
      abertos.map((a) => a.id as string),
    );
  const jaEnviados = new Set(((enviados ?? []) as { atendimento_id: string }[]).map((m) => m.atendimento_id));
  return abertos
    .filter((a) => !jaEnviados.has(a.id as string))
    .map((a) => ({ id: a.id as string, nome: ((a.pacientes as { nome?: string } | null)?.nome ?? "") as string }));
}

/** Quantos atendimentos futuros têm um pedido de remarcação do paciente ainda sem resposta. */
export async function pedidosDeRemarcacao(): Promise<number> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("atendimentos")
    .select("id")
    .eq("org_id", org.id)
    .in("status", ["agendado", "confirmado"])
    .not("remarcacao_pedida_em", "is", null)
    .gte("inicio", new Date().toISOString());
  return (data ?? []).length;
}

/** Próximas aulas (30 dias) de outras turmas ativas com vaga, onde o aluno da aula perdida pode repor. */
export async function aulasComVaga(atendimentoId: string): Promise<AulaComVagas[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: origem } = await supabase
    .from("atendimentos")
    .select("id, paciente_id, turma_id, inicio")
    .eq("id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  const o = origem as { paciente_id: string; turma_id: string | null; inicio: string } | null;
  if (!o || !o.turma_id) return [];
  const agora = new Date();
  const { data } = await supabase
    .from("atendimentos")
    .select("turma_id, paciente_id, inicio, status, turmas(nome, capacidade, ativa)")
    .eq("org_id", org.id)
    .not("turma_id", "is", null)
    .gte("inicio", agora.toISOString())
    .lt("inicio", new Date(agora.getTime() + 30 * 86_400_000).toISOString())
    .order("inicio");
  type Linha = {
    turma_id: string;
    paciente_id: string;
    inicio: string;
    status: string;
    turmas: { nome: string; capacidade: number; ativa: boolean };
  };
  const grupos = new Map<string, { aula: AulaComVagas; capacidade: number; ocupadas: number; alunos: Set<string> }>();
  for (const l of (data ?? []) as unknown as Linha[]) {
    if (!l.turmas.ativa) continue;
    const chave = `${l.turma_id}|${new Date(l.inicio).getTime()}`;
    const g = grupos.get(chave) ?? {
      aula: { turma_id: l.turma_id, turma_nome: l.turmas.nome, inicio: new Date(l.inicio), vagas: 0 },
      capacidade: l.turmas.capacidade,
      ocupadas: 0,
      alunos: new Set<string>(),
    };
    if (l.status !== "cancelado") g.ocupadas += 1;
    g.alunos.add(l.paciente_id); // inclusive cancelada: o índice único recusaria outra linha do mesmo aluno
    grupos.set(chave, g);
  }
  const aulas = [...grupos.values()]
    .filter((g) => !g.alunos.has(o.paciente_id))
    .map((g) => ({ ...g.aula, vagas: vagasLivres(g.capacidade, g.ocupadas) }));
  return candidatasReposicao(aulas, { turma_id: o.turma_id, inicio: new Date(o.inicio) }, agora);
}

/** Marca a reposição: o aluno da aula perdida entra numa aula de outra turma com vaga. */
export async function marcarReposicao(origemId: string, turmaId: string, inicioISO: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const falha = (texto: string): ResultadoAcao => ({ ok: false, erros: { _form: texto } });

  const { data: origem } = await supabase
    .from("atendimentos")
    .select("id, paciente_id, turma_id, status")
    .eq("id", origemId)
    .eq("org_id", org.id)
    .maybeSingle();
  const o = origem as { paciente_id: string; turma_id: string | null; status: string } | null;
  if (!o) return falha("Aula não encontrada.");
  if (!o.turma_id || !["faltou", "cancelado"].includes(o.status)) {
    return falha("Só uma aula perdida (falta ou cancelamento) pode ter reposição.");
  }
  if (turmaId === o.turma_id) return falha("Escolha a aula de outra turma.");

  const { data: jaTem } = await supabase
    .from("atendimentos")
    .select("id")
    .eq("org_id", org.id)
    .eq("reposicao_de", origemId)
    .neq("status", "cancelado")
    .limit(1);
  if (((jaTem ?? []) as unknown[]).length > 0) return falha("Essa aula já tem reposição.");

  const inicio = new Date(inicioISO);
  const { data: existentes } = await supabase
    .from("atendimentos")
    .select("id, duracao_min, profissional_id")
    .eq("org_id", org.id)
    .eq("turma_id", turmaId)
    .eq("inicio", inicio.toISOString())
    .limit(1);
  const destino = ((existentes ?? []) as { duracao_min: number; profissional_id: string | null }[])[0];
  if (!destino || Number.isNaN(inicio.getTime()) || inicio.getTime() <= Date.now()) return falha("Essa aula não existe mais.");

  const { error } = await supabase.from("atendimentos").insert({
    org_id: org.id,
    paciente_id: o.paciente_id,
    turma_id: turmaId,
    tipo: "aula",
    local: "consultorio",
    status: "agendado",
    duracao_min: destino.duracao_min,
    profissional_id: destino.profissional_id,
    reposicao_de: origemId,
    inicio: inicio.toISOString(),
  });
  if (error) {
    if (error.code === "P0001") return falha("Essa aula ficou sem vaga.");
    if (error.code === "23505") return falha("O aluno já está nessa aula.");
    return falha(ERRO_GERAL);
  }
  redirect(`/agenda?d=${dataDoInstante(inicio)}`);
}
