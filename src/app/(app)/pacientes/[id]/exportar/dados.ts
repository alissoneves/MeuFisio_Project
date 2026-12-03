import "server-only";
import { exigirOrganizacao } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/** Tabelas com `paciente_id` exportadas junto com a ficha, e o que cada uma traz aninhado. */
const TABELAS: { chave: string; tabela: string; selecao: string }[] = [
  { chave: "atendimentos", tabela: "atendimentos", selecao: "*" },
  { chave: "evolucoes", tabela: "evolucoes", selecao: "*, adendos(*)" },
  { chave: "avaliacoes", tabela: "avaliacoes", selecao: "*" },
  { chave: "questionarios_enviados", tabela: "questionarios_enviados", selecao: "*" },
  { chave: "anexos", tabela: "anexos", selecao: "*" },
  { chave: "fichas_preenchidas", tabela: "fichas_preenchidas", selecao: "*" },
  { chave: "reenvios_programados", tabela: "reenvios_programados", selecao: "*" },
  { chave: "exercicios_paciente", tabela: "exercicios_paciente", selecao: "*, exercicios(nome, youtube_id)" },
  { chave: "programas", tabela: "programas", selecao: "*, programa_itens(*, exercicios(nome)), registros_execucao(*)" },
  { chave: "turma_alunos", tabela: "turma_alunos", selecao: "*" },
  { chave: "pacotes", tabela: "pacotes", selecao: "*" },
  { chave: "lancamentos", tabela: "lancamentos", selecao: "*" },
  { chave: "mensagens_enviadas", tabela: "mensagens_enviadas", selecao: "*" },
];

export type ExportacaoPaciente = {
  versao: 1;
  geradoEm: string;
  paciente: Record<string, unknown>;
  [secao: string]: unknown;
};

/** Todos os dados do paciente na organização do usuário (a RLS e o filtro de org valem juntos). Null se não existe. */
export async function exportarPaciente(pacienteId: string): Promise<ExportacaoPaciente | null> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: paciente } = await supabase.from("pacientes").select("*").eq("id", pacienteId).eq("org_id", org.id).maybeSingle();
  if (!paciente) return null;

  const resultado: ExportacaoPaciente = { versao: 1, geradoEm: new Date().toISOString(), paciente: paciente as Record<string, unknown> };
  const consultas = await Promise.all(
    TABELAS.map((t) => supabase.from(t.tabela).select(t.selecao).eq("org_id", org.id).eq("paciente_id", pacienteId)),
  );
  TABELAS.forEach((t, i) => {
    // Um arquivo incompleto não pode passar por "todos os dados": qualquer falha derruba a exportação.
    if (consultas[i].error) throw new Error(`Falha ao ler ${t.tabela}.`);
    resultado[t.chave] = consultas[i].data ?? [];
  });
  return resultado;
}
