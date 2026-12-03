import "server-only";
import { hojeSP } from "@/lib/agenda";
import { diasPrescritos } from "@/lib/exercicios";
import { hashToken } from "@/lib/links";
import { criarClienteAdmin } from "@/lib/supabase/admin";

type LinhaItem = {
  id: string;
  ordem: number;
  series: number | null;
  repeticoes: number | null;
  tempo_seg: number | null;
  carga: string | null;
  observacao: string | null;
  exercicios: { nome: string; instrucoes: string | null; cuidados: string | null; youtube_id: string | null } | null;
};

type LinhaPrograma = {
  id: string;
  org_id: string;
  nome: string;
  inicio: string;
  fim: string | null;
  dias_semana: number[];
  ativo: boolean;
  pacientes: { nome: string; ativo: boolean } | null;
  programa_itens: LinhaItem[];
  registros_execucao: { data: string; itens_feitos: string[]; dor: number | null; comentario: string | null }[];
};

export type ItemDoDia = {
  id: string;
  nome: string;
  instrucoes: string | null;
  cuidados: string | null;
  youtube_id: string | null;
  series: number | null;
  repeticoes: number | null;
  tempo_seg: number | null;
  carga: string | null;
  observacao: string | null;
};

export type DadosPrograma = {
  programaId: string;
  orgId: string;
  primeiroNome: string;
  nome: string;
  hoje: string;
  diaDeTreino: boolean;
  /** Data de início quando o programa ainda não começou (senão null). */
  comecaEm: string | null;
  itens: ItemDoDia[];
  registroHoje: { itens_feitos: string[]; dor: number | null; comentario: string | null } | null;
};

/**
 * Lê o programa de um link público (client admin: não há login). Devolve null para link inexistente, expirado,
 * programa encerrado ou já terminado: a mesma resposta, sem dados. O id sai do hash do token, nunca do cliente.
 */
export async function buscarPrograma(token: string): Promise<DadosPrograma | null> {
  const admin = criarClienteAdmin();
  const { data: link } = await admin
    .from("links_publicos")
    .select("alvo_id, org_id, expira_em")
    .eq("token_hash", hashToken(token))
    .eq("tipo", "p")
    .maybeSingle();
  if (!link || new Date(link.expira_em as string).getTime() <= Date.now()) return null;

  const hoje = hojeSP(new Date());
  const { data } = await admin
    .from("programas")
    .select(
      "id, org_id, nome, inicio, fim, dias_semana, ativo, pacientes(nome, ativo), " +
        "programa_itens(id, ordem, series, repeticoes, tempo_seg, carga, observacao, exercicios(nome, instrucoes, cuidados, youtube_id)), " +
        "registros_execucao(data, itens_feitos, dor, comentario)",
    )
    .eq("id", link.alvo_id)
    .eq("org_id", link.org_id)
    .eq("registros_execucao.data", hoje) // só o registro de hoje: o histórico não precisa ir para a página pública
    .maybeSingle();
  const p = data as unknown as LinhaPrograma | null;
  if (!p || !p.ativo || p.org_id !== link.org_id || !p.pacientes || !p.pacientes.ativo || (p.fim && p.fim < hoje)) return null;

  const diaDeTreino = diasPrescritos(p, hoje, hoje).length === 1;
  const itens: ItemDoDia[] = diaDeTreino
    ? [...p.programa_itens]
        .sort((a, b) => a.ordem - b.ordem)
        .filter((i) => i.exercicios)
        .map((i) => ({
          id: i.id,
          nome: i.exercicios!.nome,
          instrucoes: i.exercicios!.instrucoes,
          cuidados: i.exercicios!.cuidados,
          youtube_id: i.exercicios!.youtube_id,
          series: i.series,
          repeticoes: i.repeticoes,
          tempo_seg: i.tempo_seg,
          carga: i.carga,
          observacao: i.observacao,
        }))
    : [];
  const reg = p.registros_execucao.find((r) => r.data === hoje);
  return {
    programaId: p.id,
    orgId: p.org_id,
    primeiroNome: p.pacientes.nome.trim().split(/\s+/)[0] ?? "",
    nome: p.nome,
    hoje,
    diaDeTreino,
    comecaEm: p.inicio > hoje ? p.inicio : null,
    itens,
    registroHoje: reg ? { itens_feitos: reg.itens_feitos, dor: reg.dor, comentario: reg.comentario } : null,
  };
}

/** O paciente marca o que fez hoje: só em dia de treino, só itens do programa, dor de 0 a 10. Refazer atualiza o registro do dia. */
export async function registrarExecucao(
  token: string,
  itensFeitos: string[],
  dor: number | null,
  comentario: string | null,
): Promise<"ok" | "invalido"> {
  if (!Array.isArray(itensFeitos) || itensFeitos.some((i) => typeof i !== "string")) return "invalido";
  if (dor !== null && (!Number.isInteger(dor) || dor < 0 || dor > 10)) return "invalido";
  const texto = typeof comentario === "string" ? comentario.trim() : "";
  if (texto.length > 500) return "invalido";
  // Salvar sem marcar nada e sem dor não é um registro: não conta como adesão.
  if (itensFeitos.length === 0 && dor === null) return "invalido";

  const dados = await buscarPrograma(token);
  if (!dados || !dados.diaDeTreino) return "invalido";
  const validos = new Set(dados.itens.map((i) => i.id));
  if (itensFeitos.some((i) => !validos.has(i))) return "invalido";

  const { error } = await criarClienteAdmin().rpc("registrar_execucao", {
    p_programa: dados.programaId,
    p_org: dados.orgId,
    p_data: dados.hoje,
    p_itens: [...new Set(itensFeitos)],
    p_dor: dor,
    p_comentario: texto || null,
  });
  return error ? "invalido" : "ok";
}
