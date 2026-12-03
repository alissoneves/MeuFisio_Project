"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AvisoPrivacidade } from "@/components/AvisoPrivacidade";
import { Icone } from "@/components/icones/Icone";
import { ResultadoInvestigacao } from "@/components/ResultadoInvestigacao";
import { useAgora } from "@/components/TempoRelativo";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import {
  fichaDoCaso,
  iconeDoCaso,
  localDoCaso,
  rotaContinuar,
  tempoRelativo,
  tituloDoCaso,
} from "@/lib/casos/apresentacao";
import { guardarDoServidor } from "@/lib/casos/fila-offline";
import type { CasoSalvo } from "@/lib/casos/tipos";
import type { ResumoAvaliacao } from "@/motor/avaliacao";
import type { EstadoInvestigacao, ResultadoInvestigacao as Resultado } from "@/motor/investigacao";
import { alterarStatus, definirHipoteseFinal, salvarAnotacoes, type ResultadoAcao } from "../acoes";

export type OutroCaso = { id: string; numero: number; titulo: string };

const ESPERA_ANOTACOES_MS = 800;
const ROTULO_TESTE = { positivo: "Positivo", negativo: "Negativo", nao_realizado: "Não fiz" } as const;
const CLASSE_TESTE = { positivo: "pos", negativo: "neg", nao_realizado: "nf" } as const;

function RespostasInvestigacao({ caso, pacote }: { caso: CasoSalvo; pacote: PacoteConteudo }) {
  const estado = caso.estado as EstadoInvestigacao;
  const regiao = caso.regiaoId && Object.hasOwn(pacote.regioes, caso.regiaoId) ? pacote.regioes[caso.regiaoId] : null;
  const respostas = Object.entries(estado.respostas ?? {}).flatMap(([pid, oid]) => {
    const p = regiao?.perguntas.find((x) => x.id === pid);
    const o = p?.opcoes.find((x) => x.id === oid);
    return p && o ? [{ id: pid, texto: p.texto, rotulo: o.rotulo }] : [];
  });
  const testes = Object.entries(estado.testes ?? {});
  return (
    <>
      {respostas.length > 0 ? (
        <section className="cartao">
          <h2 className="rotulo-secao">Respostas</h2>
          <ul className="lista-resumo">
            {respostas.map((r) => (
              <li key={r.id}>
                <span>{r.texto}</span>
                <span>{r.rotulo}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {testes.length > 0 ? (
        <section className="cartao">
          <h2 className="rotulo-secao">Testes realizados</h2>
          <ul className="lista-resumo" aria-label="Testes realizados">
            {testes.map(([id, r]) => (
              <li key={id}>
                <span>{Object.hasOwn(pacote.testes, id) ? pacote.testes[id].nome : id}</span>
                <span className={CLASSE_TESTE[r]}>{ROTULO_TESTE[r]}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function ResumoSalvo({ resumo, caso }: { resumo: ResumoAvaliacao; caso: CasoSalvo }) {
  return (
    <section className="cartao">
      <h2 className="rotulo-secao">Escalas e medidas</h2>
      {resumo.escalas.length + resumo.medidas.length === 0 ? (
        <p className="vazio">Nenhuma escala ou medida registrada.</p>
      ) : (
        <ul className="lista-resumo">
          {resumo.escalas.map((e) => (
            <li key={e.escalaId}>
              <span>{e.nome}</span>
              <span>
                {e.maximo > 0 ? `${e.total}/${e.maximo}` : `Total ${e.total}`}
                {e.maximo > 0 && !e.completo ? " · Parcial" : ""}
                {e.interpretacao ? ` · ${e.interpretacao}` : ""}
              </span>
            </li>
          ))}
          {resumo.medidas.map((m) => (
            <li key={m.rotulo}>
              <span>{m.rotulo}</span>
              <span>
                {m.valor} {m.unidade}
              </span>
            </li>
          ))}
        </ul>
      )}
      {resumo.conduta.length > 0 ? (
        <div className="conduta">
          <h3>Conduta</h3>
          <ul>
            {resumo.conduta.map((item) => (
              <li key={`${caso.id}-${item.id}`}>
                <p>{item.descricao}</p>
                <ul className="artigos">
                  {item.pmids.map((pmid, i) =>
                    item.artigos[i] ? (
                      <li key={pmid}>
                        <a href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`} target="_blank" rel="noopener noreferrer">
                          {item.artigos[i].titulo}
                        </a>
                      </li>
                    ) : null,
                  )}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

const ehResultadoInvestigacao = (r: unknown): r is Resultado =>
  Boolean(r && typeof r === "object" && Array.isArray((r as Resultado).hipoteses) && "encaminhar" in (r as object));
const ehResumo = (r: unknown): r is ResumoAvaliacao =>
  Boolean(r && typeof r === "object" && Array.isArray((r as ResumoAvaliacao).escalas));

/** Detalhe do caso salvo: ficha, hipótese final, status, respostas/testes ou escalas, resultado e anotações. */
export function DetalheCaso({ caso: inicial, outros }: { caso: CasoSalvo; outros: OutroCaso[] }) {
  const { pacote } = usePacoteConteudo();
  const agora = useAgora();
  const [caso, setCaso] = useState(inicial);
  const [hipotese, setHipotese] = useState(inicial.hipoteseFinal ?? "");
  const [anotacoes, setAnotacoes] = useState(inicial.anotacoes);
  const [msg, setMsg] = useState<string | null>(null);
  const salvas = useRef(inicial.anotacoes);

  function aplicar(r: ResultadoAcao, ok?: string) {
    if (!r.ok) return setMsg(r.erro);
    setCaso(r.caso);
    setMsg(ok ?? null);
    void guardarDoServidor(r.caso).catch(() => undefined);
  }

  useEffect(() => {
    if (anotacoes === salvas.current) return;
    const t = setTimeout(async () => {
      const texto = anotacoes;
      try {
        const r = await salvarAnotacoes(caso.id, texto);
        if (r.ok) salvas.current = texto;
        aplicar(r);
      } catch {
        setMsg("Sem conexão: as anotações não foram salvas.");
      }
    }, ESPERA_ANOTACOES_MS);
    return () => clearTimeout(t);
    // aplicar/caso.id são estáveis o bastante; só o texto dispara o autosave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anotacoes]);

  async function trocarStatus() {
    const novo = caso.status === "confirmado" ? "em_investigacao" : "confirmado";
    try {
      aplicar(await alterarStatus(caso.id, novo));
    } catch {
      setMsg("Sem conexão: não foi possível alterar o status.");
    }
  }

  async function salvarHipotese() {
    try {
      aplicar(await definirHipoteseFinal(caso.id, hipotese), "Hipótese salva.");
    } catch {
      setMsg("Sem conexão: não foi possível salvar a hipótese.");
    }
  }

  const ficha = [fichaDoCaso(caso), localDoCaso(caso, pacote)].filter(Boolean).join(" · ");
  const confirmado = caso.status === "confirmado";

  return (
    <div className="detalhe-caso">
      <div className="detalhe-topo">
        <span className="gi" style={{ width: 40, height: 40 }}>
          <Icone nome={iconeDoCaso(caso, pacote)} tamanho={21} />
        </span>
        <div>
          <h1 className="titulo-pagina">Caso #{caso.numero}</h1>
          <p className="subtitulo-caso">{ficha}</p>
          <p className="vazio">
            {tituloDoCaso(caso, pacote)}
            {agora === null ? null : ` · ${tempoRelativo(caso.criadoEm, agora)}`}
          </p>
        </div>
      </div>
      {caso.queixa ? (
        <p className="cartao">
          <b>Queixa:</b> {caso.queixa}
        </p>
      ) : null}

      <section className="cartao">
        <label className="campo">
          <span>Hipótese final</span>
          <input type="text" value={hipotese} maxLength={300} onChange={(e) => setHipotese(e.target.value)} />
        </label>
        <div className="acoes-linha">
          <span className={confirmado ? "tag ok" : "tag pend"}>{confirmado ? "Confirmado" : "Em investigação"}</span>
          {caso.redFlag ? <span className="tag alerta">Encaminhado</span> : null}
          <span style={{ flex: 1 }} />
          <button type="button" className="botao-secundario" onClick={trocarStatus}>
            {confirmado ? "Marcar como em investigação" : "Marcar como confirmado"}
          </button>
          <button type="button" className="botao-primario" onClick={salvarHipotese}>
            Salvar hipótese
          </button>
        </div>
      </section>
      {msg ? (
        <p className="vazio" role="status">
          {msg}
        </p>
      ) : null}

      {pacote && caso.tipo === "investigacao" ? <RespostasInvestigacao caso={caso} pacote={pacote} /> : null}
      {pacote && caso.tipo === "investigacao" && caso.regiaoId && ehResultadoInvestigacao(caso.resultado) ? (
        <ResultadoInvestigacao resultado={caso.resultado} regiaoId={caso.regiaoId} pacote={pacote} />
      ) : null}
      {caso.tipo === "avaliacao" && ehResumo(caso.resultado) ? <ResumoSalvo resumo={caso.resultado} caso={caso} /> : null}

      <section className="cartao">
        <label className="campo">
          <span>Anotações</span>
          <textarea rows={4} maxLength={5000} value={anotacoes} onChange={(e) => setAnotacoes(e.target.value)} />
        </label>
        <AvisoPrivacidade />
      </section>

      <div className="acoes-linha">
        <Link href={rotaContinuar(caso)} className="botao-primario">
          Continuar
        </Link>
      </div>

      {outros.length > 0 ? (
        <form className="cartao comparar-form" action="/casos/comparar">
          <input type="hidden" name="a" value={caso.id} />
          <label className="campo">
            <span>Comparar com outro caso</span>
            <select name="b" defaultValue={outros[0].id}>
              {outros.map((o) => (
                <option key={o.id} value={o.id}>
                  #{o.numero} · {o.titulo}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="botao-secundario">
            Comparar
          </button>
        </form>
      ) : null}
    </div>
  );
}
