import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { hojeSP, mesDe, nomeDoMes, somarDias } from "@/lib/agenda";
import { exigirOrganizacao } from "@/lib/organizacao";
import { nomeDiaSemana } from "@/lib/turmas";
import { pacientesParaAgendar } from "../../pacientes/acoes";
import {
  adicionarAluno,
  arquivarTurma,
  aulasDaTurmaNoMes,
  editarTurma,
  gerarAulasDoMes,
  obterTurma,
  reativarTurma,
  removerAluno,
} from "../acoes";
import { AlunosDaTurma } from "../AlunosDaTurma";
import { FormTurma } from "../FormTurma";
import { GerarAulas } from "../GerarAulas";

/** O mês de `data` e os dois seguintes, como opções do seletor. */
function proximosMeses(data: string): { valor: string; rotulo: string }[] {
  const meses: { valor: string; rotulo: string }[] = [];
  let atual = mesDe(data).primeiro;
  for (let i = 0; i < 3; i++) {
    meses.push({ valor: atual.slice(0, 7), rotulo: nomeDoMes(atual) });
    atual = somarDias(mesDe(atual).ultimo, 1);
  }
  return meses;
}

async function Detalhe({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const org = await exigirOrganizacao();
  if (org.segmento !== "pilates") notFound();
  const detalhe = await obterTurma(id);
  if (!detalhe) notFound();
  const { turma, alunos } = detalhe;

  const meses = proximosMeses(hojeSP(new Date()));
  const [todos, aulas] = await Promise.all([
    pacientesParaAgendar(),
    Promise.all(meses.map((m) => aulasDaTurmaNoMes(id, m.valor))),
  ]);
  const naTurma = new Set(alunos.map((a) => a.id));
  const disponiveis = todos.filter((p) => !naTurma.has(p.id));

  async function alternarArquivo() {
    "use server";
    if (turma.ativa) await arquivarTurma(id);
    else await reativarTurma(id);
    redirect("/turmas");
  }

  return (
    <>
      <h1 className="titulo-pagina">
        {turma.nome}
        {turma.ativa ? null : <span className="em-breve" style={{ marginLeft: 8 }}>arquivada</span>}
      </h1>
      <p className="vazio">{`${nomeDiaSemana(turma.dia_semana)}, ${turma.hora} · ${turma.duracao_min} min · até ${turma.capacidade} alunos`}</p>
      <AlunosDaTurma
        turmaId={id}
        capacidade={turma.capacidade}
        alunos={alunos}
        disponiveis={disponiveis}
        adicionar={adicionarAluno}
        remover={removerAluno}
      />
      {turma.ativa ? <GerarAulas turmaId={id} meses={meses} gerar={gerarAulasDoMes} /> : null}
      {meses.map((m, i) => (
        <section key={m.valor} className="cartao" aria-label={`Aulas de ${m.rotulo}`}>
          <h2 className="rotulo-secao">{m.rotulo}</h2>
          {aulas[i].length === 0 ? (
            <p className="vazio">Nenhuma aula gerada.</p>
          ) : (
            <ul className="lista-links">
              {aulas[i].map((a) => (
                <li key={`${a.data}-${a.hora}`}>
                  <Link href={`/agenda?d=${a.data}`}>{`${a.data.split("-").reverse().slice(0, 2).join("/")} às ${a.hora} · ${a.alunos} ${a.alunos === 1 ? "aluno" : "alunos"}`}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <details className="cartao">
        <summary>Editar turma</summary>
        <FormTurma
          acao={editarTurma.bind(null, id)}
          inicial={{
            nome: turma.nome,
            dia_semana: turma.dia_semana,
            hora: turma.hora,
            duracao_min: turma.duracao_min,
            capacidade: turma.capacidade,
          }}
        />
      </details>
      <form action={alternarArquivo}>
        <button type="submit" className="botao-secundario">
          {turma.ativa ? "Arquivar turma" : "Reativar turma"}
        </button>
      </form>
    </>
  );
}

export default function PaginaTurma({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Detalhe params={params} />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
