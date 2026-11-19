"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import {
  NOMES_AREAS,
  areaDoCaso,
  fichaDoCaso,
  iconeDoCaso,
  localDoCaso,
  rotaContinuar,
  tempoRelativo,
  tituloDoCaso,
} from "@/lib/casos/apresentacao";
import { listarPendentes } from "@/lib/casos/fila-offline";
import type { CasoLocal, CasoSalvo } from "@/lib/casos/tipos";
import { normalizar } from "@/motor/texto";
import { Icone } from "./icones/Icone";
import { useAgora } from "./TempoRelativo";

type Item = { caso: CasoLocal; numero: number | null; criadoEm: string | null; pendente: boolean };
type FiltroTipo = "todos" | "investigacao" | "avaliacao";

/** Junta os casos do servidor com as cópias pendentes do aparelho (a pendente é a mais nova). */
function juntar(servidor: CasoSalvo[], pendentes: CasoLocal[]): Item[] {
  const porId = new Map<string, Item>(
    servidor.map((c) => [c.id, { caso: c, numero: c.numero, criadoEm: c.criadoEm, pendente: false }]),
  );
  for (const p of pendentes) {
    const s = porId.get(p.id);
    porId.set(p.id, { caso: p, numero: s?.numero ?? null, criadoEm: s?.criadoEm ?? null, pendente: true });
  }
  return [...porId.values()].sort((a, b) => b.caso.atualizadoEm.localeCompare(a.caso.atualizadoEm));
}

/** Chave do filtro de região/área: região (investigação) ou área (avaliação). */
function chaveLocal(c: CasoLocal, pacote: PacoteConteudo | null): { chave: string; rotulo: string } | null {
  if (c.tipo === "investigacao") {
    if (!c.regiaoId) return null;
    const nome = pacote && Object.hasOwn(pacote.regioes, c.regiaoId) ? pacote.regioes[c.regiaoId].nome : c.regiaoId;
    return { chave: `regiao:${c.regiaoId}`, rotulo: nome };
  }
  const area = areaDoCaso(c, pacote);
  return area ? { chave: `area:${area}`, rotulo: NOMES_AREAS[area] } : null;
}

/** Texto pesquisável: título, queixa, hipótese, local, diagnóstico e testes registrados. */
function textoBusca(c: CasoLocal, pacote: PacoteConteudo | null): string {
  const partes = [tituloDoCaso(c, pacote), c.queixa, c.hipoteseFinal ?? "", localDoCaso(c, pacote) ?? ""];
  if (c.diagnosticoId && pacote && Object.hasOwn(pacote.diagnosticos, c.diagnosticoId))
    partes.push(...pacote.diagnosticos[c.diagnosticoId].sinonimos);
  const testes = (c.estado as { testes?: Record<string, string> }).testes ?? {};
  for (const id of Object.keys(testes)) {
    const t = pacote && Object.hasOwn(pacote.testes, id) ? pacote.testes[id] : null;
    partes.push(t ? [t.nome, ...t.sinonimos].join(" ") : id);
  }
  return normalizar(partes.join(" "));
}

/** Meus casos: busca, filtros por tipo e região/área, cartões com etiquetas. */
export function ListaCasos({ casos }: { casos: CasoSalvo[] }) {
  const { pacote } = usePacoteConteudo();
  const agora = useAgora();
  const [pendentes, setPendentes] = useState<CasoLocal[]>([]);
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [local, setLocal] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    let vivo = true;
    listarPendentes()
      .then((p) => vivo && setPendentes(p))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const itens = juntar(casos, pendentes);
  const locais = new Map<string, string>();
  for (const i of itens) {
    const l = chaveLocal(i.caso, pacote);
    if (l) locais.set(l.chave, l.rotulo);
  }
  const q = normalizar(busca);
  const visiveis = itens.filter(
    (i) =>
      (tipo === "todos" || i.caso.tipo === tipo) &&
      (!local || chaveLocal(i.caso, pacote)?.chave === local) &&
      (!q || textoBusca(i.caso, pacote).includes(q)),
  );

  return (
    <div className="lista-casos">
      <form className="busca-inicio" role="search" onSubmit={(e) => e.preventDefault()}>
        <input
          type="search"
          aria-label="Buscar em meus casos"
          placeholder="Buscar por queixa, hipótese ou teste…"
          value={busca}
          maxLength={200}
          onChange={(e) => setBusca(e.target.value)}
        />
      </form>

      <div className="chips" role="group" aria-label="Tipo">
        {(
          [
            ["todos", `Todos · ${itens.length}`],
            ["investigacao", "Investigação"],
            ["avaliacao", "Avaliação"],
          ] as const
        ).map(([v, rotulo]) => (
          <button
            key={v}
            type="button"
            className={tipo === v ? "chip on" : "chip"}
            aria-pressed={tipo === v}
            onClick={() => setTipo(v)}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {locais.size > 1 ? (
        <div className="chips" role="group" aria-label="Região ou área">
          <button
            type="button"
            className={local === null ? "chip on" : "chip"}
            aria-pressed={local === null}
            onClick={() => setLocal(null)}
          >
            Todas
          </button>
          {[...locais.entries()]
            .sort((a, b) => a[1].localeCompare(b[1], "pt-BR"))
            .map(([chave, rotulo]) => (
              <button
                key={chave}
                type="button"
                className={local === chave ? "chip on" : "chip"}
                aria-pressed={local === chave}
                onClick={() => setLocal(local === chave ? null : chave)}
              >
                {rotulo}
              </button>
            ))}
        </div>
      ) : null}

      {itens.length === 0 ? (
        <p className="vazio">Nenhum caso salvo ainda. Comece pela página inicial.</p>
      ) : visiveis.length === 0 ? (
        <p className="vazio">Nenhum caso com esses filtros.</p>
      ) : (
        <ul className="cartoes-casos">
          {visiveis.map((i) => {
            const c = i.caso;
            const href = i.numero === null ? rotaContinuar(c) : `/casos/${c.id}`;
            const meta = [
              i.numero === null ? "Caso novo" : `Caso #${i.numero}`,
              fichaDoCaso(c),
              localDoCaso(c, pacote),
              agora === null ? null : tempoRelativo(i.criadoEm ?? c.atualizadoEm, agora),
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={c.id}>
                <Link href={href} className="cartao-caso">
                  <span className="gi" style={{ width: 36, height: 36 }}>
                    <Icone nome={iconeDoCaso(c, pacote)} tamanho={19} />
                  </span>
                  <span className="cartao-caso-corpo">
                    <b>{tituloDoCaso(c, pacote)}</b>
                    <span className="meta">{meta}</span>
                    <span className="etiquetas">
                      <span className={c.status === "confirmado" ? "tag ok" : "tag pend"}>
                        {c.status === "confirmado" ? "Confirmado" : "Em investigação"}
                      </span>
                      {c.redFlag ? <span className="tag alerta">Encaminhado</span> : null}
                      {i.pendente ? <span className="tag sync">não sincronizado</span> : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
