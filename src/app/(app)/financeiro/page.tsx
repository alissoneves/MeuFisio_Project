import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import Link from "next/link";
import { hojeSP, mesDe, nomeDoMes, semanaDe, somarDias } from "@/lib/agenda";
import { fluxoSemanal, resumoDoMes } from "@/lib/financeiro";
import { somar } from "@/lib/financeiro";
import {
  aReceberPorPaciente,
  cancelarLancamento,
  desfazerPagamento,
  lancamentosDoPeriodo,
  marcarPago,
  previstosDoMes,
} from "./acoes";
import { FluxoSemanal } from "./FluxoSemanal";
import { ListaLancamentos } from "./ListaLancamentos";
import { ResumoMes } from "./ResumoMes";

type Busca = { m?: string | string[] };

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection(); // data de hoje e dados da organização: só na requisição
  const { m } = await searchParams;
  const hoje = hojeSP(new Date());
  const mes = typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : hoje.slice(0, 7);
  const { primeiro, ultimo } = mesDe(`${mes}-01`);
  // O fluxo mostra semanas inteiras: busca de segunda a domingo ao redor do mês.
  const de = semanaDe(primeiro)[0];
  const ate = somarDias(semanaDe(ultimo)[0], 6);
  const [lancamentos, previstos, devedores] = await Promise.all([
    lancamentosDoPeriodo(de, ate),
    previstosDoMes(mes),
    aReceberPorPaciente(),
  ]);
  const resumo = resumoDoMes(lancamentos, mes, hoje);
  // Em atraso vale para qualquer mês: vem de tudo que está em aberto.
  resumo.emAtraso = somar(devedores.flatMap((d) => d.itens).filter((l) => l.vencimento < hoje).map((l) => l.valor));
  const doMes = lancamentos.filter(
    (l) => l.vencimento.slice(0, 7) === mes || (l.pago_em !== null && l.pago_em.slice(0, 7) === mes),
  );
  const anterior = mesDe(somarDias(primeiro, -1)).primeiro.slice(0, 7);
  const proximo = somarDias(ultimo, 1).slice(0, 7);

  return (
    <>
      <div className="titulo-linha-mes">
        <Link className="botao-secundario" href={`/financeiro?m=${anterior}`} aria-label="Mês anterior">
          ‹
        </Link>
        <h1 className="titulo-pagina">{nomeDoMes(primeiro)}</h1>
        <Link className="botao-secundario" href={`/financeiro?m=${proximo}`} aria-label="Próximo mês">
          ›
        </Link>
      </div>
      <div className="ficha-acoes">
        <Link className="botao-forte" href="/financeiro/novo">
          Novo lançamento
        </Link>
        <Link className="botao-secundario" href="/financeiro/a-receber">
          A receber
        </Link>
        <Link className="botao-secundario" href={`/financeiro/caixa?d=${hoje}`}>
          Caixa do dia
        </Link>
        <a className="botao-secundario" href={`/financeiro/exportar?de=${primeiro}&ate=${ultimo}`}>
          Exportar CSV
        </a>
      </div>
      <ResumoMes resumo={resumo} />
      <FluxoSemanal semanas={fluxoSemanal(lancamentos, previstos, mes)} />
      <h2 className="rotulo-secao">Lançamentos</h2>
      <ListaLancamentos
        lancamentos={doMes}
        hoje={hoje}
        marcarPago={marcarPago}
        desfazer={desfazerPagamento}
        cancelar={cancelarLancamento}
      />
    </>
  );
}

export default function PaginaFinanceiro({ searchParams }: { searchParams: Promise<Busca> }) {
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
