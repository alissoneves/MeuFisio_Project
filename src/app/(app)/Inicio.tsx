"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AvisoPrivacidade } from "@/components/AvisoPrivacidade";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { CartaoCasoParecido } from "@/components/CartaoCasoParecido";
import { Icone } from "@/components/icones/Icone";
import { NavInferior } from "@/components/NavInferior";
import { TemaToggle } from "@/components/TemaToggle";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { CasoParecido } from "@/lib/casos/tipos";
import { interpretarTexto, type ResultadoTexto } from "@/motor/texto";

const ESPERA_PARECIDOS_MS = 400;

function urlInvestigar(texto: string, regiao?: string, lado?: string | null): string {
  const qs = new URLSearchParams();
  if (texto) qs.set("texto", texto);
  if (regiao) qs.set("regiao", regiao);
  if (regiao && lado) qs.set("lado", lado);
  const s = qs.toString();
  return s ? `/investigar/novo?${s}` : "/investigar/novo";
}

function urlAvaliar(texto: string, diagnosticoId: string): string {
  const qs = new URLSearchParams();
  if (texto) qs.set("texto", texto);
  const s = qs.toString();
  return `/avaliar/${encodeURIComponent(diagnosticoId)}${s ? `?${s}` : ""}`;
}

/** `saudacao` (do servidor, em streaming) substitui o "Olá, {nome}" padrão. */
export function Inicio({ nome = null, saudacao }: { nome?: string | null; saudacao?: ReactNode }) {
  const router = useRouter();
  const { pacote } = usePacoteConteudo();
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState<ResultadoTexto | null>(null);
  // Resposta de parecidos guardada com o texto que a originou: só vale enquanto o texto for o mesmo.
  const [achado, setAchado] = useState<{ chave: string; caso: CasoParecido | null } | null>(null);
  const consulta = useRef(0);

  // Caso parecido: espera a pausa na digitação; só consulta se reconhecer uma região.
  useEffect(() => {
    const id = ++consulta.current;
    const limpo = texto.trim();
    if (!pacote || limpo.length < 4) return;
    const t = setTimeout(async () => {
      const r = interpretarTexto(limpo, pacote);
      if (r.regioes.length === 0) return;
      const qs = new URLSearchParams({ texto: limpo, regiao: r.regioes[0] });
      try {
        const resp = await fetch(`/api/casos/parecidos?${qs}`);
        if (!resp.ok) return;
        const { casos } = (await resp.json()) as { casos: CasoParecido[] };
        if (id === consulta.current) setAchado({ chave: limpo, caso: casos[0] ?? null });
      } catch {
        /* offline: sem aviso */
      }
    }, ESPERA_PARECIDOS_MS);
    return () => clearTimeout(t);
  }, [texto, pacote]);

  function seguir(r: ResultadoTexto, limpo: string) {
    if (r.caminho === "investigar") router.push(urlInvestigar(limpo, r.regioes[0], r.lado));
    else if (r.caminho === "avaliar") router.push(urlAvaliar(limpo, r.diagnosticos[0]));
    else setResultado(r);
  }

  function enviar(e?: FormEvent) {
    e?.preventDefault();
    const limpo = texto.trim();
    if (!pacote || !limpo) return;
    seguir(interpretarTexto(limpo, pacote), limpo);
  }

  const limpo = texto.trim();
  const parecido = achado && achado.chave === limpo ? achado.caso : null;
  const regiaoParecido = parecido?.regiao_id ? pacote?.regioes[parecido.regiao_id]?.nome : undefined;

  return (
    <>
      <CabecalhoApp acao={<TemaToggle />} />
      <main className="pagina">
        {saudacao ?? <Saudacao nome={nome} />}
        <h1 className="titulo-inicio">Qual é o caso de hoje?</h1>

        <form className="busca-inicio" role="search" onSubmit={enviar}>
          <input
            type="search"
            aria-label="Queixa ou diagnóstico"
            placeholder='Queixa ou diagnóstico… ex.: "dor no ombro" ou "AVC"'
            value={texto}
            maxLength={1000}
            onChange={(e) => {
              setTexto(e.target.value);
              setResultado(null);
            }}
          />
          <Link href="/investigar/novo" className="botao-icone" aria-label="Abrir mapa do corpo" title="Mapa do corpo">
            <Icone nome="corpo" tamanho={20} />
          </Link>
          <button type="submit" className="botao-icone botao-busca" aria-label="Buscar" disabled={!pacote}>
            <Icone nome="buscar" tamanho={20} />
          </button>
        </form>
        <AvisoPrivacidade />

        {resultado?.caminho === "ambiguo" ? (
          <section className="opcoes-texto" aria-label="Qual destes?">
            <p>Qual destes você quis dizer?</p>
            <div className="lista-botoes">
              {resultado.regioes.map((id) => (
                <button
                  key={`r-${id}`}
                  type="button"
                  onClick={() => router.push(urlInvestigar(limpo, id, resultado.lado))}
                >
                  {pacote?.regioes[id]?.nome ?? id}
                </button>
              ))}
              {resultado.diagnosticos.map((id) => (
                <button key={`d-${id}`} type="button" onClick={() => router.push(urlAvaliar(limpo, id))}>
                  {pacote?.diagnosticos[id]?.nome ?? id}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {resultado?.caminho === "desconhecido" ? (
          <section className="opcoes-texto">
            <p>Não reconheci a região. Toque no corpo ou escolha a área.</p>
            <div className="lista-botoes">
              <Link href={urlInvestigar(limpo)}>Tocar no corpo</Link>
              <Link href="/avaliar">Escolher a área</Link>
            </div>
          </section>
        ) : null}

        {parecido ? (
          <CartaoCasoParecido caso={parecido} texto={limpo} regiaoNome={regiaoParecido} aoNovoCaso={() => enviar()} />
        ) : null}

        <Link href="/investigar/novo" className="hero hero-escuro">
          <span className="gi" style={{ width: 42, height: 42 }}>
            <Icone nome="investigar" tamanho={24} />
          </span>
          <span>
            <b>Investigar caso</b>
            <small>Paciente com dor ou queixa sem diagnóstico. Mapa do corpo → perguntas → hipóteses.</small>
          </span>
        </Link>
        <Link href="/avaliar" className="hero hero-gradiente">
          <span className="gi gi-escuro" style={{ width: 42, height: 42 }}>
            <Icone nome="avaliar" tamanho={24} />
          </span>
          <span>
            <b>Avaliar paciente</b>
            <small>Paciente com diagnóstico. Escalas, sinais de alerta e conduta por área.</small>
          </span>
        </Link>

        <div className="atalhos">
          <Link href="/glossario" className="atalho">
            <span className="gi" style={{ width: 30, height: 30 }}>
              <Icone nome="glossario" tamanho={16} />
            </span>
            Glossário
          </Link>
          <Link href="/casos" className="atalho">
            <span className="gi" style={{ width: 30, height: 30 }}>
              <Icone nome="casos" tamanho={16} />
            </span>
            Meus casos
          </Link>
        </div>
      </main>
      <NavInferior ativa="inicio" />
    </>
  );
}

export function Saudacao({ nome }: { nome: string | null }) {
  return <p className="saudacao">{nome ? `Olá, ${nome}` : "Olá!"}</p>;
}
