"use client";

import Link from "next/link";
import { ROTULO_NIVEL } from "@/components/GavetaHipoteses";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import { fichaDoCaso, localDoCaso, tituloDoCaso } from "@/lib/casos/apresentacao";
import type { CasoSalvo } from "@/lib/casos/tipos";
import type { ResumoAvaliacao } from "@/motor/avaliacao";
import type { EstadoInvestigacao, ResultadoInvestigacao } from "@/motor/investigacao";
import { interpretarTexto } from "@/motor/texto";

const ROTULO_TESTE = { positivo: "Positivo", negativo: "Negativo", nao_realizado: "Não fiz" } as const;
const CLASSE_TESTE = { positivo: "pos", negativo: "neg", nao_realizado: "nf" } as const;

function ColunaCaso({ caso, pacote }: { caso: CasoSalvo; pacote: PacoteConteudo | null }) {
  const r = caso.resultado as Partial<ResultadoInvestigacao & ResumoAvaliacao> | null;
  const testes = caso.tipo === "investigacao" ? Object.entries((caso.estado as EstadoInvestigacao).testes ?? {}) : [];
  return (
    <section className="cartao coluna-comparar" aria-label={`Caso #${caso.numero}`}>
      <h2 className="rotulo-secao">Caso #{caso.numero}</h2>
      <b>{tituloDoCaso(caso, pacote)}</b>
      <p className="vazio">{[fichaDoCaso(caso), localDoCaso(caso, pacote)].filter(Boolean).join(" · ")}</p>
      {caso.queixa ? <p>{caso.queixa}</p> : null}
      <p>
        <span className={caso.status === "confirmado" ? "tag ok" : "tag pend"}>
          {caso.status === "confirmado" ? "Confirmado" : "Em investigação"}
        </span>
        {caso.redFlag ? <span className="tag alerta">Encaminhado</span> : null}
      </p>
      {Array.isArray(r?.hipoteses) && r.hipoteses.length > 0 ? (
        <ul className="lista-hipoteses">
          {r.hipoteses.slice(0, 3).map((h) => (
            <li key={h.condicaoId}>
              <span>{h.nome}</span>
              <span className={`nivel nivel-${h.nivel}`}>{ROTULO_NIVEL[h.nivel]}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {Array.isArray(r?.escalas) && r.escalas.length > 0 ? (
        <ul className="lista-resumo">
          {r.escalas.map((e) => (
            <li key={e.escalaId}>
              <span>{e.nome}</span>
              <span>{e.maximo > 0 ? `${e.total}/${e.maximo}` : `Total ${e.total}`}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {testes.length > 0 ? (
        <ul className="lista-resumo">
          {testes.map(([id, res]) => (
            <li key={id}>
              <span>{pacote && Object.hasOwn(pacote.testes, id) ? pacote.testes[id].nome : id}</span>
              <span className={CLASSE_TESTE[res]}>{ROTULO_TESTE[res]}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <Link href={`/casos/${caso.id}`} className="link-acao">
        Abrir caso
      </Link>
    </section>
  );
}

function ColunaNova({ texto, pacote }: { texto: string; pacote: PacoteConteudo | null }) {
  const r = pacote ? interpretarTexto(texto, pacote) : null;
  const qs = new URLSearchParams({ texto });
  let href = `/investigar/novo?${qs}`;
  if (r?.caminho === "investigar") {
    qs.set("regiao", r.regioes[0]);
    if (r.lado) qs.set("lado", r.lado);
    href = `/investigar/novo?${qs}`;
  } else if (r?.caminho === "avaliar") {
    href = `/avaliar/${encodeURIComponent(r.diagnosticos[0])}?${new URLSearchParams({ texto })}`;
  }
  const regioes = r?.regioes.map((id) => pacote?.regioes[id]?.nome ?? id) ?? [];
  return (
    <section className="cartao coluna-comparar" aria-label="Nova queixa">
      <h2 className="rotulo-secao">Nova queixa</h2>
      <p>{texto}</p>
      {regioes.length > 0 ? (
        <p className="vazio">
          Região: {regioes.join(", ")}
          {r?.lado ? ` · lado ${r.lado}` : ""}
        </p>
      ) : null}
      {r && r.reconhecidos.length > 0 ? <p className="vazio">Entendido: {r.reconhecidos.join(", ")}</p> : null}
      <Link href={href} className="botao-primario">
        Investigar este novo caso
      </Link>
    </section>
  );
}

/** Caso salvo × nova queixa (`texto`) ou dois casos lado a lado (`b`). */
export function Comparacao({ a, b, texto }: { a: CasoSalvo; b: CasoSalvo | null; texto: string | null }) {
  const { pacote } = usePacoteConteudo();
  return (
    <div className="comparar">
      <ColunaCaso caso={a} pacote={pacote} />
      {b ? <ColunaCaso caso={b} pacote={pacote} /> : <ColunaNova texto={texto ?? ""} pacote={pacote} />}
    </div>
  );
}
