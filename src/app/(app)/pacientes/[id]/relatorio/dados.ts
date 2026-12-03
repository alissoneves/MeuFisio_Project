import "server-only";
import { dataDoInstante, limitesDoDia } from "@/lib/agenda";
import { hojeSP } from "@/lib/agenda";
import { escalasAplicaveis } from "@/lib/escalas-servidor";
import { exigirOrganizacao } from "@/lib/organizacao";
import { montarRelatorio, type PedidoRelatorio, type Relatorio } from "@/lib/relatorio";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { avaliacoesDoPaciente } from "../../../avaliacoes/acoes";
import { programasDoPaciente } from "../../../exercicios/acoes";
import { evolucoesDoPaciente } from "../../../prontuario/acoes";
import { obterPaciente } from "../../acoes";

/** Reúne o que o relatório precisa (sempre dentro da organização do usuário). Devolve null se o paciente não existe. */
export async function reunirRelatorio(pacienteId: string, pedido: PedidoRelatorio): Promise<Relatorio | null> {
  const org = await exigirOrganizacao();
  const paciente = await obterPaciente(pacienteId);
  if (!paciente) return null;

  const supabase = await criarClienteServidor();
  const [avaliacoes, escalas, evolucoes, programas, realizadas] = await Promise.all([
    avaliacoesDoPaciente(pacienteId),
    escalasAplicaveis(),
    evolucoesDoPaciente(pacienteId),
    programasDoPaciente(pacienteId),
    supabase
      .from("atendimentos")
      .select("id", { count: "exact", head: true })
      .eq("org_id", org.id)
      .eq("paciente_id", pacienteId)
      .eq("status", "realizado")
      .gte("inicio", limitesDoDia(pedido.de).inicio.toISOString())
      .lt("inicio", limitesDoDia(pedido.ate).fim.toISOString()),
  ]);

  return montarRelatorio({
    ...pedido,
    org: { nome: org.nome, crefito: org.crefito, telefone: org.telefone, cidade: org.cidade },
    paciente: { nome: paciente.nome, nascimento: paciente.nascimento, queixa_principal: paciente.queixa_principal },
    hoje: hojeSP(new Date()),
    nomesEscalas: Object.fromEntries(escalas.map((e) => [e.id, e.nome])),
    avaliacoes,
    evolucoes: evolucoes.map((e) => ({ data: dataDoInstante(new Date(e.atendimentos?.inicio ?? e.criado_em)), dor: e.dor })),
    programas: programas.map((p) => ({
      nome: p.nome,
      inicio: p.inicio,
      fim: p.fim,
      dias_semana: p.dias_semana,
      registros: p.registros_execucao.map((r) => ({ data: r.data })),
    })),
    atendimentosRealizados: realizadas.count ?? 0,
  });
}
