import type { AreaId } from "@/conteudo/schema";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { deLinha, paraLinha, type LinhaCaso } from "./mapeamento";
import type { CasoLocal, CasoSalvo, StatusCaso } from "./tipos";

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

export type ResultadoGravar =
  | { tipo: "ok"; numero: number }
  | { tipo: "conflito"; atual: CasoSalvo }
  | { tipo: "nao_encontrado" };

export class ErroRepositorio extends Error {}

/**
 * Upsert de um caso vindo do aparelho. Se o servidor já tem `revisao` maior
 * ou igual (outro aparelho ou edição no detalhe chegou antes), não grava e
 * devolve o atual (conflito). Caso de outro usuário é invisível
 * pela RLS: o insert colide na chave primária → `nao_encontrado`.
 */
export async function gravarCaso(
  supabase: Cliente,
  usuarioId: string,
  caso: CasoLocal,
  tentativa = 0,
): Promise<ResultadoGravar> {
  const lido = await supabase.from("casos").select("*").eq("id", caso.id).maybeSingle();
  if (lido.error) throw new ErroRepositorio(lido.error.message);
  const existente = lido.data as LinhaCaso | null;

  if (existente) {
    if ((existente.revisao as number) >= caso.revisao) {
      return { tipo: "conflito", atual: deLinha(existente) };
    }
    // `lt` protege contra outra gravação (mesma revisao ou mais nova) entre a leitura e o update.
    const atualizado = await supabase
      .from("casos")
      .update(paraLinha(caso))
      .eq("id", caso.id)
      .lt("revisao", caso.revisao)
      .select("*")
      .maybeSingle();
    if (atualizado.error) throw new ErroRepositorio(atualizado.error.message);
    if (atualizado.data) return { tipo: "ok", numero: (atualizado.data as LinhaCaso).numero as number };
    if (tentativa > 0) throw new ErroRepositorio("gravação concorrente");
    return gravarCaso(supabase, usuarioId, caso, tentativa + 1);
  }

  const inserido = await supabase
    .from("casos")
    .insert({ ...paraLinha(caso), usuario_id: usuarioId })
    .select("*")
    .single();
  if (!inserido.error) return { tipo: "ok", numero: (inserido.data as LinhaCaso).numero as number };
  if (inserido.error.code === "23505") {
    // Já existe: ou outra requisição nossa acabou de inserir (relê uma vez),
    // ou é de outro usuário (continua invisível).
    if (tentativa > 0) return { tipo: "nao_encontrado" };
    return gravarCaso(supabase, usuarioId, caso, tentativa + 1);
  }
  throw new ErroRepositorio(inserido.error.message);
}

export type FiltroCasos = {
  /** Texto livre: queixa (busca textual em português) e hipótese final. */
  busca?: string;
  /** IDs dos testes cujo nome casou com `busca` (resolvidos pelo pacote de conteúdo). */
  testes?: string[];
  regiaoId?: string;
  /** Área + diagnósticos dela (o vínculo diagnóstico→área está no pacote de conteúdo). */
  area?: { id: AreaId; diagnosticoIds: string[] };
};

/** Casos do usuário logado (a RLS restringe ao dono), mais recentes primeiro. */
export async function listarCasos(filtro: FiltroCasos = {}): Promise<CasoSalvo[]> {
  const supabase = await criarClienteServidor();
  const busca = filtro.busca?.trim();
  let q = busca
    ? supabase.rpc("buscar_casos", { p_texto: busca, p_testes: filtro.testes ?? [] }).select("*")
    : supabase.from("casos").select("*");
  if (filtro.regiaoId) q = q.eq("regiao_id", filtro.regiaoId);
  if (filtro.area) {
    const ids = filtro.area.diagnosticoIds.map((d) => `"${d.replace(/"/g, "")}"`).join(",");
    if (filtro.area.id === "ortopedia") {
      q = ids ? q.or(`tipo.eq.investigacao,diagnostico_id.in.(${ids})`) : q.eq("tipo", "investigacao");
    } else {
      q = q.in("diagnostico_id", filtro.area.diagnosticoIds);
    }
  }
  const { data, error } = await q.order("atualizado_em", { ascending: false });
  if (error) throw new ErroRepositorio(error.message);
  return ((data ?? []) as LinhaCaso[]).map(deLinha);
}

export async function obterCaso(id: string): Promise<CasoSalvo | null> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("casos").select("*").eq("id", id).maybeSingle();
  if (error) throw new ErroRepositorio(error.message);
  return data ? deLinha(data as LinhaCaso) : null;
}

/**
 * Edita campos do detalhe do caso e incrementa `revisao` (assim a cópia do
 * aparelho, se mais velha, recebe 409 e é substituída).
 */
export async function atualizarCampos(
  id: string,
  campos: Partial<{ status: StatusCaso; hipoteseFinal: string | null; anotacoes: string }>,
): Promise<CasoSalvo | null> {
  const supabase = await criarClienteServidor();
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const atual = await obterCaso(id);
    if (!atual) return null;
    const valores: LinhaCaso = { revisao: atual.revisao + 1, atualizado_em: new Date().toISOString() };
    if (campos.status !== undefined) valores.status = campos.status;
    if (campos.hipoteseFinal !== undefined) valores.hipotese_final = campos.hipoteseFinal;
    if (campos.anotacoes !== undefined) valores.anotacoes = campos.anotacoes;
    const { data, error } = await supabase
      .from("casos")
      .update(valores)
      .eq("id", id)
      .eq("revisao", atual.revisao)
      .select("*")
      .maybeSingle();
    if (error) throw new ErroRepositorio(error.message);
    if (data) return deLinha(data as LinhaCaso);
  }
  throw new ErroRepositorio("gravação concorrente");
}
