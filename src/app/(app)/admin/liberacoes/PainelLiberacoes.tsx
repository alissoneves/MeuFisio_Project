"use client";

import { useState } from "react";
import { usePacoteConteudo } from "@/conteudo/carregar";
import { AREAS } from "@/conteudo/schema";
import { NOMES_AREAS } from "@/lib/casos/apresentacao";
import { useLiberacoes } from "@/lib/liberacoes";
import { progressoRevisao } from "@/lib/revisao";
import { definirLiberacao } from "../revisao/acoes";

type Linha = { item: string; rotulo: string; percentual: number | null };

/** Interruptores de liberação por área e por região de ortopedia, com o percentual revisado. */
export function PainelLiberacoes() {
  const { pacote, carregando } = usePacoteConteudo();
  const lib = useLiberacoes();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!pacote) return <p className="vazio">{carregando ? "Carregando…" : "Não foi possível carregar o conteúdo."}</p>;
  const prog = progressoRevisao(pacote, lib.revisoes);
  const areas: Linha[] = AREAS.map((a) => ({ item: `area:${a}`, rotulo: NOMES_AREAS[a], percentual: prog.percentual(`area:${a}`) }));
  const regioes: Linha[] = Object.values(pacote.regioes).map((r) => ({
    item: `regiao:${r.id}`,
    rotulo: r.nome,
    percentual: prog.percentual(`regiao:${r.id}`),
  }));

  async function alternar(l: Linha) {
    const novo = lib.liberacoes[l.item] !== true;
    if (
      novo &&
      (l.percentual ?? 0) < 100 &&
      !window.confirm(
        `${l.rotulo}: só ${l.percentual ?? 0}% do conteúdo foi revisado. Os estudantes verão o selo "conteúdo em revisão". Liberar mesmo assim?`,
      )
    )
      return;
    setOcupado(l.item);
    setMsg(null);
    try {
      await definirLiberacao(l.item, novo);
      lib.atualizarLiberacao(l.item, novo);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setOcupado(null);
    }
  }

  const lista = (titulo: string, linhas: Linha[]) => (
    <section className="cartao">
      <h2 className="rotulo-secao">{titulo}</h2>
      {linhas.length === 0 ? <p className="vazio">Nenhuma região no conteúdo ainda.</p> : null}
      <ul className="lista-liberacoes">
        {linhas.map((l) => {
          const on = lib.liberacoes[l.item] === true;
          return (
            <li key={l.item}>
              <span>
                <b>{l.rotulo}</b>
                <small>{l.percentual === null ? "sem conteúdo" : `${l.percentual}% revisado`}</small>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`Liberar ${l.rotulo}`}
                className={on ? "interruptor on" : "interruptor"}
                disabled={ocupado === l.item}
                onClick={() => alternar(l)}
              >
                <span aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="painel-admin">
      <p className="vazio">
        Áreas e regiões não liberadas aparecem como &quot;em breve&quot; para estudantes. Revisores e admins veem tudo.
      </p>
      {msg ? (
        <p className="erro" role="alert">
          {msg}
        </p>
      ) : null}
      {lista("Áreas (Avaliar paciente)", areas)}
      {lista("Regiões de ortopedia (Investigar caso)", regioes)}
    </div>
  );
}
