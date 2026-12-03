import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { dataDoInstante, horaCurta, rotuloStatus } from "@/lib/agenda";
import { idadeEm } from "@/lib/datas";
import { exigirOrganizacao } from "@/lib/organizacao";
import {
  enderecoCompleto,
  formatarTelefone,
  urlRota,
  urlWhatsApp,
  type Paciente,
} from "@/lib/pacientes";
import { rotulos } from "@/lib/segmento";
import { descreverData } from "@/lib/whatsapp";
import { atendimentosDoPaciente } from "../../agenda/acoes";
import { aReceberPorPaciente, desativarPacote, pacotesDoPaciente } from "../../financeiro/acoes";
import { evolucoesDoPaciente } from "../../prontuario/acoes";
import { arquivarPaciente, obterPaciente, reativarPaciente } from "../acoes";
import { anexosDoPaciente } from "./anexos/dados";
import { agruparPorEscala, ESCALAS_PACIENTE } from "@/lib/avaliacoes";
import { escalasAplicaveis } from "@/lib/escalas-servidor";
import { modelosDaOrganizacao } from "@/lib/modelos-mensagem";
import { primeiroNome } from "@/lib/whatsapp";
import { registrarMensagem } from "../../agenda/acoes";
import { avaliacoesDoPaciente, criarQuestionario } from "../../avaliacoes/acoes";
import { AbaAvaliacoes } from "./AbaAvaliacoes";
import { hojeSP } from "@/lib/agenda";
import { criarLinkPrograma, encerrarPrograma, programasDoPaciente } from "../../exercicios/acoes";
import { adicionarAoPaciente, categoriasDaOrganizacao, listarBiblioteca, pendentesDoPaciente, removerDoPaciente } from "../../exercicios/biblioteca-acoes";
import { programarReenvio, reenviosDoPaciente } from "../../avaliacoes/reenvios";
import { fichasDoPaciente, listarModelos } from "../../mais/fichas/acoes";
import { AbaExercicios } from "./AbaExercicios";
import { ListaProximoAtendimento } from "./ListaProximoAtendimento";
import { AbaFinanceiro } from "./AbaFinanceiro";
import { AbaProntuario } from "./AbaProntuario";
import { AcoesIA } from "./AcoesIA";
import { AnexosDoPaciente } from "./AnexosDoPaciente";
import { BotaoArquivar } from "./BotaoArquivar";

const ABAS = [
  { id: "resumo", rotulo: "Resumo" },
  { id: "agenda", rotulo: "Agenda" },
  { id: "prontuario", rotulo: "Prontuário" },
  { id: "avaliacoes", rotulo: "Avaliações" },
  { id: "exercicios", rotulo: "Exercícios" },
  { id: "financeiro", rotulo: "Financeiro" },
] as const;

async function Avaliacoes({ paciente }: { paciente: Paciente }) {
  const [linhas, escalas, modelos, modelosFicha, fichas, reenvios] = await Promise.all([
    avaliacoesDoPaciente(paciente.id),
    escalasAplicaveis(),
    modelosDaOrganizacao(),
    listarModelos(),
    fichasDoPaciente(paciente.id),
    reenviosDoPaciente(paciente.id),
  ]);
  const nomes = new Map(escalas.map((e) => [e.id, e.nome]));
  return (
    <AbaAvaliacoes
      pacienteId={paciente.id}
      telefone={paciente.telefone}
      primeiroNome={primeiroNome(paciente.nome)}
      modelo={modelos.questionario}
      historico={agruparPorEscala(linhas).map((g) => ({ ...g, nome: nomes.get(g.escala_id) ?? g.escala_id }))}
      escalas={escalas.map((e) => ({ id: e.id, nome: e.nome, paciente: ESCALAS_PACIENTE.includes(e.id) }))}
      criar={criarQuestionario}
      registrar={registrarMensagem}
      modelosFicha={modelosFicha.map((m) => ({ id: m.id, nome: m.nome }))}
      fichas={fichas}
      reenvios={reenvios}
      programar={programarReenvio}
    />
  );
}

async function Exercicios({ paciente }: { paciente: Paciente }) {
  const [programas, modelos, pendentes, biblioteca, categorias] = await Promise.all([
    programasDoPaciente(paciente.id),
    modelosDaOrganizacao(),
    pendentesDoPaciente(paciente.id),
    listarBiblioteca(null),
    categoriasDaOrganizacao(),
  ]);
  return (
    <AbaExercicios
      pacienteId={paciente.id}
      telefone={paciente.telefone}
      primeiroNome={primeiroNome(paciente.nome)}
      modelo={modelos.exercicios}
      hoje={hojeSP(new Date())}
      programas={programas}
      criarLink={criarLinkPrograma}
      registrar={registrarMensagem}
      encerrar={encerrarPrograma}
      proximoAtendimento={
        <ListaProximoAtendimento
          pacienteId={paciente.id}
          pendentes={pendentes}
          biblioteca={biblioteca}
          categorias={categorias}
          adicionar={adicionarAoPaciente}
          remover={removerDoPaciente}
        />
      }
    />
  );
}

async function Financeiro({ pacienteId }: { pacienteId: string }) {
  const [pacotes, devedores] = await Promise.all([pacotesDoPaciente(pacienteId), aReceberPorPaciente()]);
  const aReceber = devedores.find((d) => d.paciente_id === pacienteId)?.itens ?? [];
  return <AbaFinanceiro pacienteId={pacienteId} pacotes={pacotes} aReceber={aReceber} desativar={desativarPacote} />;
}

function Resumo({ p }: { p: Paciente }) {
  const endereco = enderecoCompleto(p);
  const linhas: [string, string | null][] = [
    ["Telefone", p.telefone ? formatarTelefone(p.telefone) : null],
    ["E-mail", p.email],
    ["Endereço", endereco ? [endereco, p.complemento].filter(Boolean).join(", ") : null],
    ["Referência", p.referencia],
    [
      "Contato de emergência",
      p.contato_emergencia_nome
        ? [p.contato_emergencia_nome, p.contato_emergencia_telefone].filter(Boolean).join(" · ")
        : null,
    ],
    ["Convênio", p.convenio],
    ["Queixa principal", p.queixa_principal],
    ["Diagnóstico clínico", p.diagnostico_clinico],
    ["Observações", p.observacoes],
    [
      "Consentimento (LGPD)",
      new Date(p.consentimento_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
    ],
  ];
  return (
    <>
      <dl className="cartao lista-dados">
        {linhas
          .filter(([, valor]) => valor)
          .map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
      </dl>
      <section className="cartao campos" aria-label="Relatório e dados">
        <Link className="botao-secundario" href={`/pacientes/${p.id}/relatorio`}>
          Gerar relatório em PDF
        </Link>
        <a className="botao-secundario" href={`/pacientes/${p.id}/exportar`} download>
          Exportar dados do paciente
        </a>
      </section>
    </>
  );
}

async function AbaAgenda({ pacienteId }: { pacienteId: string }) {
  const atendimentos = await atendimentosDoPaciente(pacienteId);
  if (atendimentos.length === 0) return <p className="vazio">Nenhum atendimento ainda.</p>;
  return (
    <ul className="lista-pacientes">
      {atendimentos.map((a) => (
        <li key={a.id}>
          <Link className="cartao item-lista" href={`/agenda/${a.id}`}>
            <span>
              <strong>
                {descreverData(dataDoInstante(new Date(a.inicio)))}, às {horaCurta(new Date(a.inicio))}
              </strong>
              <br />
              <small className="vazio">{rotuloStatus(a.status)}</small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function Ficha({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aba?: string | string[] }>;
}) {
  const { id } = await params;
  const { aba: abaBruta } = await searchParams;
  const aba = ABAS.find((a) => a.id === abaBruta)?.id ?? "resumo";
  const org = await exigirOrganizacao();
  const paciente = await obterPaciente(id);
  if (!paciente) notFound();
  const { pessoa, unidade } = rotulos(org.segmento);
  const endereco = enderecoCompleto(paciente);

  return (
    <>
      <div>
        <h1 className="titulo-pagina">
          {paciente.nome}
          {paciente.ativo ? null : <span className="em-breve" style={{ marginLeft: 8 }}>arquivado</span>}
        </h1>
        <p className="saudacao">
          {[paciente.nascimento ? `${idadeEm(paciente.nascimento, new Date())} anos` : null, paciente.queixa_principal]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <div className="ficha-acoes">
        {paciente.telefone ? (
          <a className="botao-secundario" href={urlWhatsApp(paciente.telefone)} target="_blank" rel="noopener noreferrer">
            WhatsApp
          </a>
        ) : null}
        {endereco ? (
          <a className="botao-secundario" href={urlRota(endereco)} target="_blank" rel="noopener noreferrer">
            Ir
          </a>
        ) : null}
        <Link className="botao-secundario" href={`/pacientes/${id}/editar`}>
          Editar
        </Link>
        <Link className="botao-forte" href={`/agenda/novo?paciente=${id}`}>
          Agendar {unidade.singular}
        </Link>
      </div>

      <nav className="abas-ficha" aria-label="Seções da ficha">
        {ABAS.map((a) => (
          <Link
            key={a.id}
            href={`/pacientes/${id}?aba=${a.id}`}
            className={a.id === aba ? "on" : undefined}
            aria-current={a.id === aba ? "page" : undefined}
          >
            {a.rotulo}
          </Link>
        ))}
      </nav>

      {aba === "resumo" ? <Resumo p={paciente} /> : null}
      {aba === "agenda" ? <AbaAgenda pacienteId={id} /> : null}
      {aba === "prontuario" ? (
        <>
          <AbaProntuario evolucoes={await evolucoesDoPaciente(id)} />
          <AcoesIA pacienteId={id} />
          <AnexosDoPaciente pacienteId={id} anexos={await anexosDoPaciente(id)} />
        </>
      ) : null}
      {aba === "avaliacoes" ? <Avaliacoes paciente={paciente} /> : null}
      {aba === "exercicios" ? <Exercicios paciente={paciente} /> : null}
      {aba === "financeiro" ? <Financeiro pacienteId={id} /> : null}
      {!["resumo", "agenda", "prontuario", "avaliacoes", "exercicios", "financeiro"].includes(aba) ? <p className="vazio">Disponível em breve.</p> : null}

      {paciente.ativo ? (
        <BotaoArquivar acao={arquivarPaciente.bind(null, id)} pessoa={pessoa.singular} />
      ) : (
        <form action={reativarPaciente.bind(null, id)}>
          <button type="submit" className="botao-forte">
            Reativar {pessoa.singular}
          </button>
        </form>
      )}
    </>
  );
}

export default function PaginaFicha(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aba?: string | string[] }>;
}) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Ficha params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="pacientes" />
    </>
  );
}
