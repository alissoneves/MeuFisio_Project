"use client";

import { useState } from "react";
import type { Escala } from "@/conteudo/schema";
import { calcularEscala } from "@/motor/escalas";
import { CampoNumero } from "./EtapaMedida";
import { SeloRevisao } from "./SeloRevisao";
import { TotalEscala } from "./TotalEscala";

type Props = {
  escala: Escala;
  hash: string | undefined;
  respostas: Record<string, number>;
  /** Total digitado (escala protegida). */
  totalDigitado: number | null;
  aoResponder(itemId: string, valor: number): void;
  aoDigitarTotal(total: number | null): void;
};

/** Escala livre: um item por vez, com total parcial/final. Escala protegida: só referência e total digitado. */
export function EtapaEscala({ escala, hash, respostas, totalDigitado, aoResponder, aoDigitarTotal }: Props) {
  const itens = escala.licenca === "protegida" ? [] : (escala.itens ?? []);
  const primeiroAberto = Math.max(0, itens.findIndex((i) => !(i.id in respostas)));
  const [indice, setIndice] = useState(primeiroAberto);

  if (escala.licenca === "protegida") {
    return (
      <section className="cartao etapa-escala" aria-label={escala.nome}>
        <h3>{escala.nome}</h3>
        <SeloRevisao item={`escala:${escala.id}`} hash={hash} />
        <p className="aviso-protegida">Escala protegida por direitos autorais — consulte: {escala.referencia}</p>
        <CampoNumero rotulo="Total obtido" valor={totalDigitado} aoMudar={aoDigitarTotal} />
      </section>
    );
  }

  const item = itens[Math.min(indice, itens.length - 1)];
  if (!item) return null;
  const escolhido = item.opcoes.find((o) => o.valor === respostas[item.id]);

  function responder(valor: number) {
    aoResponder(item.id, valor);
    const proximo = itens.findIndex((i, n) => n > indice && !(i.id in respostas));
    if (proximo >= 0) setIndice(proximo);
  }

  return (
    <section className="cartao etapa-escala" aria-label={escala.nome}>
      <p className="rotulo-secao">
        {escala.nome} <SeloRevisao item={`escala:${escala.id}`} hash={hash} />
      </p>
      <p className="item-contador">
        Item {indice + 1} de {itens.length}
      </p>
      <h3 className="pergunta-texto">{item.texto}</h3>
      <div className="pontos">
        {item.opcoes.map((o) => (
          <button
            key={o.valor}
            type="button"
            className={escolhido?.valor === o.valor ? "ponto on" : "ponto"}
            aria-pressed={escolhido?.valor === o.valor}
            aria-label={`${o.valor}: ${o.rotulo}`}
            title={o.rotulo}
            onClick={() => responder(o.valor)}
          >
            {o.valor}
          </button>
        ))}
      </div>
      <p className="vazio">{escolhido ? `${escolhido.valor} = ${escolhido.rotulo}` : "Escolha um valor."}</p>
      <div className="acoes-linha">
        <button type="button" className="botao-secundario" disabled={indice === 0} onClick={() => setIndice(indice - 1)}>
          Anterior
        </button>
        <button
          type="button"
          className="botao-secundario"
          disabled={indice >= itens.length - 1}
          onClick={() => setIndice(indice + 1)}
        >
          Próximo
        </button>
      </div>
      <TotalEscala resultado={calcularEscala(escala, respostas)} />
    </section>
  );
}
