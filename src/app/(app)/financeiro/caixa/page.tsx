import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import Link from "next/link";
import { hojeSP, somarDias } from "@/lib/agenda";
import { dataValida } from "@/lib/atendimentos";
import { caixaDoDia, rotuloForma } from "@/lib/financeiro";
import { descreverData, valorEmReais } from "@/lib/whatsapp";
import { lancamentosDoPeriodo } from "../acoes";

type Busca = { d?: string | string[] };

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection();
  const { d } = await searchParams;
  const hoje = hojeSP(new Date());
  const dia = typeof d === "string" && dataValida(d) ? d : hoje;
  // A abertura soma tudo que foi pago até o dia anterior.
  const caixa = caixaDoDia(await lancamentosDoPeriodo("2000-01-01", dia), dia);
  const cartoes: [string, number][] = [
    ["Abertura", caixa.abertura],
    ["Entradas", caixa.entradas],
    ["Saídas", caixa.saidas],
    ["Fechamento", caixa.fechamento],
  ];
  return (
    <>
      <div className="titulo-linha-mes">
        <Link className="botao-secundario" href={`/financeiro/caixa?d=${somarDias(dia, -1)}`} aria-label="Dia anterior">
          ‹
        </Link>
        <h1 className="titulo-pagina">{descreverData(dia)}</h1>
        <Link className="botao-secundario" href={`/financeiro/caixa?d=${somarDias(dia, 1)}`} aria-label="Dia seguinte">
          ›
        </Link>
      </div>
      <section className="resumo-mes" aria-label="Caixa do dia">
        {cartoes.map(([rotulo, valor]) => (
          <div key={rotulo} className={`cartao resumo-valor${valor < 0 ? " negativo" : ""}`}>
            <span className="rotulo-secao">{rotulo}</span>
            <strong>{valorEmReais(valor)}</strong>
          </div>
        ))}
      </section>
      {caixa.itens.length === 0 ? (
        <p className="vazio">Nenhum pagamento neste dia.</p>
      ) : (
        <ul className="lista-lanc">
          {caixa.itens.map((l) => (
            <li key={l.id} className="cartao lanc-linha">
              <span>
                <strong>{l.descricao}</strong>
                <br />
                <small className="vazio">{[l.paciente, l.forma ? rotuloForma(l.forma) : null].filter(Boolean).join(" · ")}</small>
              </span>
              <span className={`valor-${l.tipo}`}>{`${l.tipo === "despesa" ? "−" : ""}${valorEmReais(l.valor)}`}</span>
            </li>
          ))}
        </ul>
      )}
      <Link className="botao-secundario" href="/financeiro">
        Voltar ao financeiro
      </Link>
    </>
  );
}

export default function PaginaCaixa({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="financeiro" />
    </>
  );
}
