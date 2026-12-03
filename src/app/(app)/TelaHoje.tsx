import Link from "next/link";
import { TrajetoDoDia } from "@/components/TrajetoDoDia";
import { estadoDasParadas, horaCurta, rotuloStatus } from "@/lib/agenda";
import type { AtendimentoComPaciente } from "@/lib/atendimentos";
import { enderecoCompleto, urlRota } from "@/lib/pacientes";
import { rotulos, type Segmento } from "@/lib/segmento";
import {
  MODELOS_PADRAO,
  primeiroNome,
  renderizarModelo,
  urlWhatsAppComTexto,
  valorEmReais,
  type TipoMensagem,
} from "@/lib/whatsapp";

type Props = {
  dataTexto: string;
  nomeOrg: string;
  pessoa: { singular: string; plural: string };
  totalPessoas: number;
  segmento?: Segmento;
  /** Atendimentos de hoje, em ordem de horário. */
  atendimentos?: AtendimentoComPaciente[];
  /** Instante atual (ISO): define qual é o próximo atendimento. */
  agoraISO?: string;
  lembretesAmanha?: { id: string; nome: string }[];
  dataAmanha?: string;
  pedidosRemarcacao?: number;
  /** Atendimentos realizados sem evolução assinada, do mais antigo ao mais recente. */
  pendenciasEvolucao?: { id: string; paciente: string }[];
  /** Programas de exercícios com 7 dias sem registro ou dor subindo. */
  alertasExercicios?: { programaId: string; pacienteId: string; paciente: string; tipo: "sem_registro" | "dor_subiu" }[];
  /** Questionários que pacientes responderam na última semana. */
  respostasQuestionarios?: { id: string; pacienteId: string; paciente: string; escala: string; total: number; antes: number | null }[];
  /** Lembretes de reenvio do questionário que venceram até hoje. */
  lembretesReenvio?: { id: string; pacienteId: string; paciente: string; escalaId: string; escala: string }[];
  /** Receitas abertas com vencimento antes de hoje. */
  atrasoFinanceiro?: { quantidade: number; total: number };
  modelos?: Record<TipoMensagem, string>;
};

const plural = (n: number, singular: string, mais: string) => (n === 1 ? singular : mais);

/** Tela Hoje: o próximo atendimento, o dia como trajeto e as pendências. */
export function TelaHoje({
  dataTexto,
  nomeOrg,
  pessoa,
  totalPessoas,
  segmento = "clinica",
  atendimentos = [],
  agoraISO,
  lembretesAmanha = [],
  dataAmanha,
  pedidosRemarcacao = 0,
  pendenciasEvolucao = [],
  respostasQuestionarios = [],
  alertasExercicios = [],
  lembretesReenvio = [],
  atrasoFinanceiro = { quantidade: 0, total: 0 },
  modelos = MODELOS_PADRAO,
}: Props) {
  const um = totalPessoas === 1;
  const agora = agoraISO ?? (atendimentos.length > 0 ? new Date().toISOString() : "");
  const estados = atendimentos.length
    ? estadoDasParadas(
        atendimentos.map((a) => ({ status: a.status, inicio: new Date(a.inicio), duracaoMin: a.duracao_min })),
        new Date(agora),
      )
    : [];
  const proximo = atendimentos[estados.indexOf("proxima")];
  const enderecoDoProximo = proximo ? (proximo.endereco ?? enderecoCompleto(proximo.paciente)) : null;
  const unidade = rotulos(segmento).unidade.singular;

  return (
    <>
      <div>
        <h1 className="titulo-pagina">{dataTexto}</h1>
        <p className="saudacao">{nomeOrg}</p>
      </div>

      {proximo ? (
        <section className="proximo-atendimento" aria-label="Próximo atendimento">
          <div className="topo">
            <span className="hora-grande">{horaCurta(new Date(proximo.inicio))}</span>
            <span className={`selo-status selo-${proximo.status}`}>{rotuloStatus(proximo.status)}</span>
          </div>
          <strong className="nome">{proximo.paciente.nome}</strong>
          {enderecoDoProximo ? <span className="onde">{enderecoDoProximo}</span> : null}
          <div className="acoes">
            {enderecoDoProximo ? (
              <a href={urlRota(enderecoDoProximo)} target="_blank" rel="noopener noreferrer">
                Ir
              </a>
            ) : null}
            {proximo.paciente.telefone ? (
              <a
                href={urlWhatsAppComTexto(
                  proximo.paciente.telefone,
                  renderizarModelo(modelos.a_caminho, { primeiro_nome: primeiroNome(proximo.paciente.nome), nome: proximo.paciente.nome }),
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                Avisar
              </a>
            ) : null}
            <Link className="principal" href={`/agenda/${proximo.id}`}>
              Iniciar {unidade}
            </Link>
          </div>
        </section>
      ) : null}

      {atendimentos.length > 0 ? (
        <section className="cartao" aria-label="O dia">
          <TrajetoDoDia
            agoraISO={agora}
            paradas={atendimentos.map((a) => ({
              id: a.id,
              hora: horaCurta(new Date(a.inicio)),
              nome: a.paciente.nome,
              status: a.status,
              inicio: a.inicio,
              duracaoMin: a.duracao_min,
            }))}
          />
        </section>
      ) : (
        <section className="cartao hoje-vazio">
          <p style={{ margin: 0 }}>Nenhum atendimento hoje.</p>
          {totalPessoas === 0 ? (
            <Link className="botao-forte" href="/pacientes/novo">
              Cadastrar {pessoa.singular}
            </Link>
          ) : (
            <Link className="botao-secundario" href="/agenda/novo">
              Agendar {unidade}
            </Link>
          )}
        </section>
      )}

      {lembretesAmanha.length > 0 || pedidosRemarcacao > 0 || pendenciasEvolucao.length > 0 || atrasoFinanceiro.quantidade > 0 || respostasQuestionarios.length > 0 || alertasExercicios.length > 0 || lembretesReenvio.length > 0 ? (
        <section className="cartao" aria-label="Pendências">
          {lembretesAmanha.length > 0 ? (
            <div className="pendencia">
              <span>
                {lembretesAmanha.length} {plural(lembretesAmanha.length, "lembrete", "lembretes")} de amanhã para enviar
              </span>
              <Link className="botao-whats" href={`/agenda?d=${dataAmanha ?? ""}&v=dia`}>
                Enviar
              </Link>
            </div>
          ) : null}
          {pendenciasEvolucao.length > 0 ? (
            <div className="pendencia">
              <span>
                {pendenciasEvolucao.length} {plural(pendenciasEvolucao.length, "evolução", "evoluções")} para assinar
              </span>
              <Link className="botao-secundario" href={`/agenda/${pendenciasEvolucao[0].id}/evolucao`}>
                Registrar
              </Link>
            </div>
          ) : null}
          {alertasExercicios.map((a) => (
            <div className="pendencia" key={a.programaId}>
              <span>
                {a.tipo === "sem_registro"
                  ? `${a.paciente} está sem registrar os exercícios há 7 dias ou mais`
                  : `${a.paciente}: a dor subiu na última semana`}
              </span>
              <Link className="botao-secundario" href={`/pacientes/${a.pacienteId}?aba=exercicios`}>
                Ver
              </Link>
            </div>
          ))}
          {respostasQuestionarios.map((r) => (
            <div className="pendencia" key={r.id}>
              <span>{`${r.paciente} respondeu a ${r.escala}: ${r.total}${r.antes !== null ? ` (antes ${r.antes})` : ""}`}</span>
              <Link className="botao-secundario" href={`/pacientes/${r.pacienteId}?aba=avaliacoes`}>
                Ver
              </Link>
            </div>
          ))}
          {lembretesReenvio.map((l) => {
            const texto = `Reenviar ${l.escala} para ${primeiroNome(l.paciente)}`;
            return (
              <div className="pendencia" key={l.id}>
                <span>{texto}</span>
                <Link className="botao-secundario" href={`/pacientes/${l.pacienteId}?aba=avaliacoes`} aria-label={texto}>
                  Reenviar
                </Link>
              </div>
            );
          })}
          {atrasoFinanceiro.quantidade > 0 ? (
            <div className="pendencia">
              <span>
                <span>{`${atrasoFinanceiro.quantidade} ${plural(atrasoFinanceiro.quantidade, "valor", "valores")} em atraso`}</span>
                <br />
                <small className="vazio">{valorEmReais(atrasoFinanceiro.total)}</small>
              </span>
              <Link className="botao-secundario" href="/financeiro/a-receber">
                Cobrar
              </Link>
            </div>
          ) : null}
          {pedidosRemarcacao > 0 ? (
            <div className="pendencia">
              <span>
                {pedidosRemarcacao} {plural(pedidosRemarcacao, pessoa.singular, pessoa.plural)}{" "}
                {plural(pedidosRemarcacao, "pediu", "pediram")} para remarcar
              </span>
            </div>
          ) : null}
        </section>
      ) : null}

      {totalPessoas > 0 ? (
        <Link className="cartao hoje-total" href="/pacientes">
          <strong>{totalPessoas}</strong> {um ? pessoa.singular : pessoa.plural} {um ? "ativo" : "ativos"}
        </Link>
      ) : null}
    </>
  );
}
