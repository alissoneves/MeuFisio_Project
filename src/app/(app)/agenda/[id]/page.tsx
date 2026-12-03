import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { dataDoInstante, horaCurta, rotuloLocal, rotuloStatus, rotuloTipo } from "@/lib/agenda";
import { modelosDaOrganizacao } from "@/lib/modelos-mensagem";
import { exigirOrganizacao } from "@/lib/organizacao";
import { urlRota } from "@/lib/pacientes";
import {
  descreverData,
  primeiroNome,
  rotuloMensagem,
  valorEmReais,
  type Variaveis,
} from "@/lib/whatsapp";
import {
  gerarLinkConfirmacao,
  mensagensDoAtendimento,
  mudarStatus,
  obterAtendimento,
  registrarMensagem,
  remarcarAtendimento,
} from "../acoes";
import { financeiroDoAtendimento } from "../../financeiro/acoes";
import { AcoesAtendimento } from "./AcoesAtendimento";
import { BotoesWhatsApp } from "./BotoesWhatsApp";
import { LinhaFinanceira } from "./LinhaFinanceira";

async function Detalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const org = await exigirOrganizacao();
  const a = await obterAtendimento(id);
  if (!a) notFound();
  const financeiro = a.status === "realizado" ? await financeiroDoAtendimento(id, a.pacote_id) : null;
  const [mensagens, modelos] = await Promise.all([mensagensDoAtendimento(id), modelosDaOrganizacao()]);

  const inicio = new Date(a.inicio);
  const dia = dataDoInstante(inicio);
  const hora = horaCurta(inicio);
  const vars: Variaveis = {
    nome: a.paciente.nome,
    primeiro_nome: primeiroNome(a.paciente.nome),
    data: descreverData(dia),
    hora,
    endereco: a.endereco ?? "",
    profissional: org.nome,
    valor: a.valor == null ? "" : valorEmReais(a.valor),
  };

  return (
    <>
      <div>
        <h1 className="titulo-pagina">
          {a.paciente.nome}
          <span className={`selo-status selo-${a.status}`}>{rotuloStatus(a.status)}</span>
        </h1>
        <p className="saudacao">
          {descreverData(dia)}, às {hora} · {a.duracao_min} min · {rotuloTipo(a.tipo, org.segmento)}
        </p>
      </div>

      {a.remarcacao_pedida_em ? (
        <p className="aviso-conflito" role="status">
          O paciente pediu para remarcar. Combine um novo horário e use Reagendar.
        </p>
      ) : null}

      <section className="cartao lista-dados">
        <dl className="lista-dados" style={{ margin: 0 }}>
          <div>
            <dt>Local</dt>
            <dd>{rotuloLocal(a.local, org.segmento)}</dd>
          </div>
          {a.endereco ? (
            <div>
              <dt>Endereço</dt>
              <dd>{a.endereco}</dd>
            </div>
          ) : null}
          {a.valor != null ? (
            <div>
              <dt>Valor</dt>
              <dd>{valorEmReais(a.valor)}</dd>
            </div>
          ) : null}
        </dl>
        {a.endereco ? (
          <div className="ficha-acoes">
            <a className="botao-secundario" href={urlRota(a.endereco)} target="_blank" rel="noopener noreferrer">
              Maps
            </a>
            <a className="botao-secundario" href={`https://waze.com/ul?q=${encodeURIComponent(a.endereco)}`} target="_blank" rel="noopener noreferrer">
              Waze
            </a>
          </div>
        ) : null}
      </section>

      {financeiro ? <LinhaFinanceira lancamento={financeiro.lancamento} pacote={financeiro.pacote} /> : null}

      <AcoesAtendimento
        status={a.status}
        data={dia}
        hora={hora}
        mudar={mudarStatus.bind(null, id)}
        remarcar={remarcarAtendimento.bind(null, id)}
      />

      <BotoesWhatsApp
        paciente={{ id: a.paciente.id, telefone: a.paciente.telefone }}
        atendimentoId={id}
        modelos={modelos}
        vars={vars}
        registrar={registrarMensagem}
        gerarLink={gerarLinkConfirmacao}
      />

      {mensagens.length > 0 ? (
        <section className="cartao" aria-label="Mensagens enviadas">
          <h2 className="rotulo-secao">Mensagens enviadas</h2>
          <ul className="lista-links">
            {mensagens.map((m, i) => (
              <li key={i}>
                {rotuloMensagem(m.tipo)} enviada em {descreverData(dataDoInstante(new Date(m.enviada_em)))} às {horaCurta(new Date(m.enviada_em))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {a.status !== "cancelado" ? (
        <Link className="botao-forte" href={`/agenda/${id}/evolucao`}>
          {a.status === "realizado" ? "Registrar evolução" : "Evolução"}
        </Link>
      ) : null}

      {a.turma_id && ["faltou", "cancelado"].includes(a.status) ? (
        <Link className="botao-forte" href={`/agenda/${id}/reposicao`}>
          Marcar reposição
        </Link>
      ) : null}

      <Link className="botao-secundario" href={`/pacientes/${a.paciente.id}`}>
        Ver ficha do paciente
      </Link>
    </>
  );
}

export default function PaginaAtendimento({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Detalhe params={params} />
        </Suspense>
      </main>
      <NavApp ativa="agenda" />
    </>
  );
}
