"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { lerYoutube } from "@/lib/exercicios";
import { exigirOrganizacao } from "@/lib/organizacao";
import { errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { CATEGORIAS_INICIAIS, type VideoEncontrado } from "@/lib/youtube-busca";
import { buscarVideos, type ResultadoBusca } from "@/lib/youtube-servidor";
import type { ExercicioDaBiblioteca } from "./acoes";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const erroForm = (mensagem = ERRO_GERAL): ResultadoAcao => ({ ok: false, erros: { _form: mensagem } });
const DUPLICADO = "23505";

export type Categoria = { id: string; nome: string; termos: string; total: number };
export type ItemBiblioteca = ExercicioDaBiblioteca & { categoria_id: string | null; canal: string | null; duracao_seg: number | null };
export type Pendente = { id: string; exercicioId: string; nome: string; youtube_id: string | null; observacao: string | null; criado_em: string };
export type NaBiblioteca = Record<string, { id: string; categoriaId: string | null }>;

const nomeCategoria = z.string().trim().min(1, "Informe o nome.").max(40, "Muito longo (máximo 40 caracteres).");
const termosCategoria = z.string().trim().min(1, "Informe os termos de busca.").max(120, "Muito longo (máximo 120 caracteres).");

function revalidar() {
  revalidatePath("/exercicios");
  revalidatePath("/pacientes");
}

export async function categoriasDaOrganizacao(): Promise<Categoria[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("categorias_exercicio").select("id, nome, termos").eq("org_id", org.id).order("nome");
  let categorias = (data ?? []) as { id: string; nome: string; termos: string }[];
  if (categorias.length === 0) {
    const { data: criadas, error } = await supabase
      .from("categorias_exercicio")
      .insert(CATEGORIAS_INICIAIS.map((c) => ({ org_id: org.id, ...c })))
      .select("id, nome, termos");
    if (error?.code === DUPLICADO) {
      // Outra carga criou as iniciais ao mesmo tempo: só ler de novo.
      const { data: lidas } = await supabase.from("categorias_exercicio").select("id, nome, termos").eq("org_id", org.id).order("nome");
      categorias = (lidas ?? []) as typeof categorias;
    } else {
      categorias = (criadas ?? []) as typeof categorias;
    }
  }
  const { data: usados } = await supabase.from("exercicios").select("categoria_id").eq("org_id", org.id).eq("ativo", true);
  const contagem = new Map<string, number>();
  for (const e of (usados ?? []) as { categoria_id: string | null }[]) {
    if (e.categoria_id) contagem.set(e.categoria_id, (contagem.get(e.categoria_id) ?? 0) + 1);
  }
  return categorias.map((c) => ({ ...c, total: contagem.get(c.id) ?? 0 }));
}

export async function criarCategoria(nome: string, termos: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = z.object({ nome: nomeCategoria, termos: termosCategoria }).safeParse({ nome, termos });
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("categorias_exercicio").insert({ org_id: org.id, ...lido.data }).select("id").single();
  if (error?.code === DUPLICADO) return { ok: false, erros: { nome: "Já existe uma categoria com esse nome." } };
  if (error || !data) return erroForm();
  revalidar();
  return { ok: true, id: (data as { id: string }).id };
}

export async function renomearCategoria(id: string, nome: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = nomeCategoria.safeParse(nome);
  if (!lido.success) return { ok: false, erros: { nome: lido.error.issues[0].message } };
  const supabase = await criarClienteServidor();
  // Termos que ainda são os padrão da categoria (gerados do nome) acompanham o novo nome; os personalizados ficam.
  const { data: atual } = await supabase.from("categorias_exercicio").select("nome, termos").eq("id", id).eq("org_id", org.id).maybeSingle();
  const a = atual as { nome: string; termos: string } | null;
  const termosPadrao = a && a.termos === `exercícios fisioterapia ${a.nome}`;
  const { error } = await supabase
    .from("categorias_exercicio")
    .update(termosPadrao ? { nome: lido.data, termos: `exercícios fisioterapia ${lido.data}` } : { nome: lido.data })
    .eq("id", id)
    .eq("org_id", org.id);
  if (error?.code === DUPLICADO) return { ok: false, erros: { nome: "Já existe uma categoria com esse nome." } };
  if (error) return erroForm();
  revalidar();
  return { ok: true, id };
}

export async function excluirCategoria(id: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: ativos, error: erroLeitura } = await supabase
    .from("exercicios")
    .select("id")
    .eq("org_id", org.id)
    .eq("categoria_id", id)
    .eq("ativo", true)
    .limit(1);
  if (erroLeitura) return erroForm("Não foi possível excluir a categoria.");
  if (((ativos ?? []) as unknown[]).length > 0) {
    return erroForm("Esta categoria ainda tem exercícios. Mova ou remova antes de excluir.");
  }
  // Exercícios já escondidos não devem travar a exclusão.
  await supabase.from("exercicios").update({ categoria_id: null }).eq("org_id", org.id).eq("categoria_id", id).eq("ativo", false);
  const { error } = await supabase.from("categorias_exercicio").delete().eq("id", id).eq("org_id", org.id);
  if (error) return erroForm("Não foi possível excluir a categoria.");
  revalidar();
  return { ok: true, id };
}

export async function buscarNoYoutube(categoriaId: string, consultaLivre: string): Promise<ResultadoBusca & { naBiblioteca: NaBiblioteca }> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const vazio: NaBiblioteca = {};
  const { data: categoria } = await supabase.from("categorias_exercicio").select("termos").eq("id", categoriaId).eq("org_id", org.id).maybeSingle();
  if (!categoria) return { ok: false, motivo: "falha", mensagem: "Categoria não encontrada.", naBiblioteca: vazio };
  const r = await buscarVideos((categoria as { termos: string }).termos, consultaLivre);
  if (!r.ok || r.videos.length === 0) return { ...r, naBiblioteca: vazio };
  const { data } = await supabase
    .from("exercicios")
    .select("id, youtube_id, categoria_id")
    .eq("org_id", org.id)
    .eq("ativo", true)
    .in("youtube_id", r.videos.map((v) => v.youtubeId));
  const naBiblioteca: NaBiblioteca = {};
  for (const e of (data ?? []) as { id: string; youtube_id: string; categoria_id: string | null }[]) {
    naBiblioteca[e.youtube_id] = { id: e.id, categoriaId: e.categoria_id };
  }
  return { ...r, naBiblioteca };
}

export async function adicionarDoYoutube(categoriaId: string, v: VideoEncontrado): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const youtubeId = lerYoutube(v.youtubeId);
  if (!youtubeId) return erroForm("Vídeo inválido.");
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("exercicios").select("id, ativo, categoria_id").eq("org_id", org.id).eq("youtube_id", youtubeId);
  const existentes = (data ?? []) as { id: string; ativo: boolean; categoria_id: string | null }[];
  const ativo = existentes.find((e) => e.ativo);
  const antigo = existentes.find((e) => !e.ativo);
  if (ativo) {
    if (!ativo.categoria_id) {
      const { error } = await supabase.from("exercicios").update({ categoria_id: categoriaId }).eq("id", ativo.id).eq("org_id", org.id);
      if (error) return erroForm();
    }
    revalidar();
    return { ok: true, id: ativo.id };
  }
  if (antigo) {
    const { error } = await supabase.from("exercicios").update({ ativo: true, categoria_id: categoriaId }).eq("id", antigo.id).eq("org_id", org.id);
    if (error) return erroForm();
    revalidar();
    return { ok: true, id: antigo.id };
  }
  const { data: novo, error } = await supabase
    .from("exercicios")
    .insert({
      org_id: org.id,
      nome: Array.from(v.titulo.trim()).slice(0, 80).join("") || "Exercício",
      youtube_id: youtubeId,
      categoria_id: categoriaId,
      canal: v.canal.slice(0, 100) || null,
      duracao_seg: v.duracaoSeg,
    })
    .select("id")
    .single();
  if (error || !novo) return erroForm();
  revalidar();
  return { ok: true, id: (novo as { id: string }).id };
}

export async function definirCategoriaDoExercicio(exercicioId: string, categoriaId: string | null): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("exercicios").update({ categoria_id: categoriaId }).eq("id", exercicioId).eq("org_id", org.id);
  if (error) return erroForm();
  revalidar();
  return { ok: true, id: exercicioId };
}

/** Só esconde: programas existentes seguem usando o exercício; as listas pendentes dos pacientes são limpas. */
export async function removerDaBiblioteca(exercicioId: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  // Primeiro limpa as listas dos pacientes: se isso falhar, o exercício continua visível e o erro aparece.
  const { error: erroLista } = await supabase.from("exercicios_paciente").delete().eq("exercicio_id", exercicioId).eq("org_id", org.id);
  if (erroLista) return erroForm();
  const { error } = await supabase.from("exercicios").update({ ativo: false }).eq("id", exercicioId).eq("org_id", org.id);
  if (error) return erroForm();
  revalidar();
  return { ok: true, id: exercicioId };
}

export async function listarBiblioteca(categoriaId: string | "sem" | null): Promise<ItemBiblioteca[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  let consulta = supabase
    .from("exercicios")
    .select("id, nome, regiao, objetivo, nivel, instrucoes, cuidados, youtube_id, categoria_id, canal, duracao_seg")
    .eq("org_id", org.id)
    .eq("ativo", true);
  if (categoriaId === "sem") consulta = consulta.is("categoria_id", null);
  else if (categoriaId) consulta = consulta.eq("categoria_id", categoriaId);
  const { data } = await consulta.order("nome");
  return (data ?? []) as ItemBiblioteca[];
}

export async function pendentesDoPaciente(pacienteId: string): Promise<Pendente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("exercicios_paciente")
    .select("id, exercicio_id, observacao, criado_em, exercicios(nome, youtube_id)")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em");
  type Linha = { id: string; exercicio_id: string; observacao: string | null; criado_em: string; exercicios: { nome: string; youtube_id: string | null } | null };
  return ((data ?? []) as unknown as Linha[]).map((l) => ({
    id: l.id,
    exercicioId: l.exercicio_id,
    nome: l.exercicios?.nome ?? "Exercício",
    youtube_id: l.exercicios?.youtube_id ?? null,
    observacao: l.observacao,
    criado_em: l.criado_em,
  }));
}

export async function adicionarAoPaciente(pacienteId: string, exercicioId: string, observacao: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lida = z.string().trim().max(300, "Muito longo (máximo 300 caracteres).").safeParse(observacao);
  if (!lida.success) return { ok: false, erros: { observacao: lida.error.issues[0].message } };
  const supabase = await criarClienteServidor();
  const { data: paciente } = await supabase.from("pacientes").select("id, ativo").eq("id", pacienteId).eq("org_id", org.id).maybeSingle();
  if (!paciente || !(paciente as { ativo: boolean }).ativo) return erroForm("Paciente não encontrado ou arquivado.");
  const { data: exercicio } = await supabase.from("exercicios").select("id").eq("id", exercicioId).eq("org_id", org.id).eq("ativo", true).maybeSingle();
  if (!exercicio) return erroForm("Exercício não encontrado na biblioteca.");
  const { data, error } = await supabase
    .from("exercicios_paciente")
    .insert({ org_id: org.id, paciente_id: pacienteId, exercicio_id: exercicioId, observacao: lida.data || null })
    .select("id")
    .single();
  if (error?.code === DUPLICADO) return erroForm("Este exercício já está na lista do paciente.");
  if (error || !data) return erroForm();
  revalidar();
  return { ok: true, id: (data as { id: string }).id };
}

export async function removerDoPaciente(id: string): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("exercicios_paciente").delete().eq("id", id).eq("org_id", org.id);
  if (error) return erroForm();
  revalidar();
  return { ok: true, id };
}
