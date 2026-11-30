import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { dataDoInstante, hojeSP, mesDe, nomeDoMes, semanaDe, somarDias } from "@/lib/agenda";
import { dataValida, type AtendimentoComPaciente } from "@/lib/atendimentos";
import { exigirOrganizacao } from "@/lib/organizacao";
import { atendimentosDoPeriodo } from "./acoes";
import { TiraDias } from "./TiraDias";
import { VisaoDia, VisaoMes, VisaoSemana } from "./Visoes";

type Busca = { d?: string | string[]; v?: string | string[] };
type Visao = "dia" | "semana" | "mes";

const ABAS: { id: Visao; rotulo: string }[] = [
  { id: "dia", rotulo: "Dia" },
  { id: "semana", rotulo: "Semana" },
  { id: "mes", rotulo: "Mês" },
];

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection(); // "hoje" depende do relógio: só na requisição
  const { d: dBruto, v: vBruto } = await searchParams;
  const hoje = hojeSP(new Date());
  const d = typeof dBruto === "string" && dataValida(dBruto) ? dBruto : hoje;
  const visao: Visao = vBruto === "semana" || vBruto === "mes" ? vBruto : "dia";
  const org = await exigirOrganizacao();

  const semana = semanaDe(d);
  const mes = mesDe(d);
  const de = visao === "mes" && mes.primeiro < semana[0] ? mes.primeiro : semana[0];
  const ate = visao === "mes" && mes.ultimo > semana[6] ? mes.ultimo : semana[6];
  const atendimentos = await atendimentosDoPeriodo(de, ate);

  const porDia: Record<string, AtendimentoComPaciente[]> = {};
  for (const a of atendimentos) (porDia[dataDoInstante(new Date(a.inicio))] ??= []).push(a);
  const contagem: Record<string, number> = {};
  for (const [dia, lista] of Object.entries(porDia)) contagem[dia] = lista.filter((a) => a.status !== "cancelado").length;

  const anterior = visao === "dia" ? somarDias(d, -1) : visao === "semana" ? somarDias(d, -7) : somarDias(mes.primeiro, -1);
  const proximo = visao === "dia" ? somarDias(d, 1) : visao === "semana" ? somarDias(d, 7) : somarDias(mes.ultimo, 1);

  return (
    <>
      <div className="titulo-linha">
        <h1 className="titulo-pagina">{nomeDoMes(d)}</h1>
        {org.segmento === "domiciliar" ? (
          <Link className="botao-secundario" href={`/agenda/roteiro?d=${d}`}>
            Roteiro
          </Link>
        ) : null}
      </div>
      <TiraDias dias={semana} selecionada={d} contagem={contagem} visao={visao} />
      <nav className="abas-ficha" aria-label="Visão da agenda">
        {ABAS.map((a) => (
          <Link key={a.id} href={`/agenda?d=${d}&v=${a.id}`} className={a.id === visao ? "on" : undefined} aria-current={a.id === visao ? "page" : undefined}>
            {a.rotulo}
          </Link>
        ))}
      </nav>
      <div className="ficha-acoes">
        <Link className="botao-secundario" href={`/agenda?d=${anterior}&v=${visao}`} aria-label="Período anterior">
          Anterior
        </Link>
        <Link className="botao-secundario" href={`/agenda?d=${hoje}&v=${visao}`}>
          Hoje
        </Link>
        <Link className="botao-secundario" href={`/agenda?d=${proximo}&v=${visao}`} aria-label="Próximo período">
          Próximo
        </Link>
      </div>
      {visao === "dia" ? <VisaoDia data={d} atendimentos={porDia[d] ?? []} segmento={org.segmento} /> : null}
      {visao === "semana" ? <VisaoSemana dias={semana} porDia={porDia} segmento={org.segmento} hoje={hoje} /> : null}
      {visao === "mes" ? (
        <VisaoMes primeiro={mes.primeiro} ultimo={mes.ultimo} contagem={contagem} selecionada={d} hoje={hoje} />
      ) : null}
      <Link className="botao-forte" href={`/agenda/novo?d=${d}`}>
        Novo atendimento
      </Link>
    </>
  );
}

export default function PaginaAgenda({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="agenda" />
    </>
  );
}
