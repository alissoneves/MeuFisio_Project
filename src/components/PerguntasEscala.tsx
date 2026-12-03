"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Escala } from "@/conteudo/schema";

type Props = {
  escala: Escala;
  rotuloEnviar: string;
  /** Devolve uma mensagem de erro, ou null quando deu certo. */
  aoEnviar(respostas: Record<string, number>): Promise<string | null>;
};

/** Uma pergunta por tela, com botões grandes. Funciona para o paciente (celular, sem login) e para o profissional. */
export function PerguntasEscala({ escala, rotuloEnviar, aoEnviar }: Props) {
  const itens = escala.itens ?? [];
  const [respostas, setRespostas] = useState<Record<string, number>>({});
  const [indice, setIndice] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const titulo = useRef<HTMLHeadingElement>(null);
  const idTitulo = useId();
  const primeira = useRef(true);
  // Ao trocar de pergunta o foco vai para o título: o leitor de tela anuncia a nova pergunta.
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    titulo.current?.focus();
  }, [indice]);

  const item = itens[Math.min(indice, itens.length - 1)];
  if (!item) return null;
  const completo = itens.every((i) => i.id in respostas);
  const ehNumerica = item.opcoes.every((o) => o.rotulo === String(o.valor));

  function responder(valor: number) {
    setRespostas((r) => ({ ...r, [item.id]: valor }));
    if (indice < itens.length - 1) setIndice(indice + 1);
  }

  async function enviar() {
    setEnviando(true);
    setErro(null);
    const mensagem = await aoEnviar(respostas);
    if (mensagem) setErro(mensagem);
    setEnviando(false);
  }

  return (
    <section className="cartao etapa-escala" aria-label={escala.nome}>
      <p className="item-contador">{`Pergunta ${indice + 1} de ${itens.length}`}</p>
      <h2 className="pergunta-texto" id={idTitulo} ref={titulo} tabIndex={-1}>
        {item.texto}
      </h2>
      {ehNumerica ? (
        <div className="pontos" role="group" aria-labelledby={idTitulo}>
          {item.opcoes.map((o) => (
            <button
              key={o.valor}
              type="button"
              className={respostas[item.id] === o.valor ? "ponto on" : "ponto"}
              aria-pressed={respostas[item.id] === o.valor}
              onClick={() => responder(o.valor)}
            >
              {o.rotulo}
            </button>
          ))}
        </div>
      ) : (
        <div className="campos" role="group" aria-labelledby={idTitulo}>
          {item.opcoes.map((o) => (
            <button
              key={o.valor}
              type="button"
              className={respostas[item.id] === o.valor ? "opcao on" : "opcao"}
              aria-pressed={respostas[item.id] === o.valor}
              onClick={() => responder(o.valor)}
            >
              {o.rotulo}
            </button>
          ))}
        </div>
      )}
      <div className="acoes-linha">
        <button type="button" className="botao-secundario" disabled={indice === 0} onClick={() => setIndice(indice - 1)}>
          Voltar
        </button>
        {completo ? (
          <button type="button" className="botao-forte" disabled={enviando} onClick={enviar}>
            {rotuloEnviar}
          </button>
        ) : null}
      </div>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </section>
  );
}
