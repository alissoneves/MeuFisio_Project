import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { hojeSP, somarDias } from "@/lib/agenda";
import { dataCurta } from "@/lib/datas";
import { somar } from "@/lib/financeiro";
import { modelosDaOrganizacao } from "@/lib/modelos-mensagem";
import { exigirOrganizacao } from "@/lib/organizacao";
import { rotulos } from "@/lib/segmento";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { atendimentosDoPeriodo, lembretesDeAmanha, pedidosDeRemarcacao } from "./agenda/acoes";
import { respostasRecentes } from "./avaliacoes/acoes";
import { lembretesDeHoje } from "./avaliacoes/reenvios";
import { alertasDeMonitoramento } from "./exercicios/acoes";
import { aReceberPorPaciente } from "./financeiro/acoes";
import { atendimentosPendentesDeEvolucao } from "./prontuario/acoes";
import { TelaHoje } from "./TelaHoje";

async function ConteudoHoje() {
  await connection(); // data, usuário e contagens: só na requisição
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const agora = new Date();
  const hoje = hojeSP(agora);
  const amanha = somarDias(hoje, 1);

  const [{ count }, atendimentos, lembretes, pedidos, modelos, pendentes, devedores, respostas, alertas, lembretesReenvio] = await Promise.all([
    supabase.from("pacientes").select("id", { count: "exact", head: true }).eq("ativo", true),
    atendimentosDoPeriodo(hoje, hoje),
    lembretesDeAmanha(amanha),
    pedidosDeRemarcacao(),
    modelosDaOrganizacao(),
    atendimentosPendentesDeEvolucao(),
    aReceberPorPaciente(),
    respostasRecentes(),
    alertasDeMonitoramento(),
    lembretesDeHoje(),
  ]);
  const atrasados = devedores.flatMap((d) => d.itens).filter((l) => l.vencimento < hoje);

  return (
    <TelaHoje
      dataTexto={dataCurta(agora)}
      nomeOrg={org.nome}
      pessoa={rotulos(org.segmento).pessoa}
      totalPessoas={count ?? 0}
      segmento={org.segmento}
      atendimentos={atendimentos}
      agoraISO={agora.toISOString()}
      lembretesAmanha={lembretes}
      dataAmanha={amanha}
      pedidosRemarcacao={pedidos}
      atrasoFinanceiro={{ quantidade: atrasados.length, total: somar(atrasados.map((l) => l.valor)) }}
      respostasQuestionarios={respostas}
      alertasExercicios={alertas}
      lembretesReenvio={lembretesReenvio}
      pendenciasEvolucao={pendentes.map((a) => ({ id: a.id, paciente: a.paciente.nome }))}
      modelos={modelos}
    />
  );
}

export default function PaginaHoje() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <ConteudoHoje />
        </Suspense>
      </main>
      <NavApp ativa="hoje" />
    </>
  );
}
