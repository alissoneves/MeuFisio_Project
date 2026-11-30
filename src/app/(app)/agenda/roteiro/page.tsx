import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { dataDoInstante, horaCurta, hojeSP } from "@/lib/agenda";
import { dataValida } from "@/lib/atendimentos";
import { exigirOrganizacao } from "@/lib/organizacao";
import { enderecoCompleto, urlRota } from "@/lib/pacientes";
import { descreverData } from "@/lib/whatsapp";
import { atendimentosDoPeriodo } from "../acoes";

type Busca = { d?: string | string[] };

async function Roteiro({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection();
  const { d: bruto } = await searchParams;
  const d = typeof bruto === "string" && dataValida(bruto) ? bruto : hojeSP(new Date());
  await exigirOrganizacao();
  const paradas = (await atendimentosDoPeriodo(d, d)).filter((a) => a.status !== "cancelado");

  return (
    <>
      <div>
        <h1 className="titulo-pagina">Roteiro do dia</h1>
        <p className="saudacao">{descreverData(dataDoInstante(new Date(`${d}T12:00:00-03:00`)))}</p>
      </div>
      {paradas.length === 0 ? (
        <section className="cartao hoje-vazio">
          <p style={{ margin: 0 }}>Nenhum atendimento neste dia.</p>
          <Link className="botao-secundario" href={`/agenda?d=${d}`}>
            Voltar à agenda
          </Link>
        </section>
      ) : (
        <ol className="lista-pacientes">
          {paradas.map((a) => {
            const endereco = a.endereco ?? enderecoCompleto(a.paciente);
            return (
              <li key={a.id} className="cartao parada-roteiro">
                <div className="topo">
                  <span className="hora-roteiro">{horaCurta(new Date(a.inicio))}</span>
                  <Link href={`/agenda/${a.id}`}>
                    <strong>{a.paciente.nome}</strong>
                  </Link>
                </div>
                {endereco ? (
                  <>
                    <span className="vazio">{endereco}</span>
                    <div className="ficha-acoes">
                      <a className="botao-secundario" href={urlRota(endereco)} target="_blank" rel="noopener noreferrer">
                        Maps
                      </a>
                      <a
                        className="botao-secundario"
                        href={`https://waze.com/ul?q=${encodeURIComponent(endereco)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Waze
                      </a>
                    </div>
                  </>
                ) : (
                  <span className="vazio">Sem endereço cadastrado.</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

export default function PaginaRoteiro({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Roteiro searchParams={searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="agenda" />
    </>
  );
}
