"use client";

import { useState } from "react";
import { CampoArea } from "@/components/CampoForm";
import { VideoYoutube } from "@/components/VideoYoutube";
import { descreverPrescricao } from "@/lib/exercicios";
import type { ItemDoDia } from "@/lib/programa-servidor";
import { MSG_SEM_REDE } from "@/lib/mensagens";

type Props = {
  token: string;
  primeiroNome: string;
  nomePrograma: string;
  itens: ItemDoDia[];
  inicial: { itens_feitos: string[]; dor: number | null; comentario: string | null } | null;
  enviar: (token: string, itens: string[], dor: number | null, comentario: string | null) => Promise<"ok" | "invalido">;
};

/** Exercícios do dia: "Fiz" em cada um, dor de 0 a 10 e comentário opcional no fim. */
export function ProgramaDoDia({ token, primeiroNome, nomePrograma, itens, inicial, enviar }: Props) {
  const [feitos, setFeitos] = useState<string[]>(inicial?.itens_feitos ?? []);
  const [dor, setDor] = useState<number | null>(inicial?.dor ?? null);
  const [comentario, setComentario] = useState(inicial?.comentario ?? "");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  function alternar(id: string) {
    setSalvo(false);
    setFeitos((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  }

  async function salvar() {
    setEnviando(true);
    setErro(null);
    try {
      const r = await enviar(token, feitos, dor, comentario.trim() || null);
      if (r === "ok") setSalvo(true);
      else setErro("Link inválido ou expirado.");
    } catch {
      setErro(MSG_SEM_REDE);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <h1 className="grande-titulo">Seus exercícios de hoje</h1>
      <p className="saudacao">{`${primeiroNome} · ${nomePrograma}`}</p>
      <ul className="lista-lanc">
        {itens.map((i) => (
          <li key={i.id} className="cartao campos">
            <h2 className="pergunta-texto">{i.nome}</h2>
            <p>{descreverPrescricao(i)}</p>
            {i.observacao ? <p className="vazio">{i.observacao}</p> : null}
            {i.instrucoes ? <p>{i.instrucoes}</p> : null}
            {i.cuidados ? <p>{i.cuidados}</p> : null}
            {i.youtube_id ? <VideoYoutube youtubeId={i.youtube_id} titulo={i.nome} /> : null}
            <button
              type="button"
              className={feitos.includes(i.id) ? "botao-forte" : "botao-secundario"}
              aria-pressed={feitos.includes(i.id)}
              aria-label={`Fiz: ${i.nome}`}
              onClick={() => alternar(i.id)}
            >
              Fiz
            </button>
          </li>
        ))}
      </ul>
      <section className="cartao campos" aria-label="Como foi hoje">
        <h2 className="pergunta-texto" id="titulo-dor">
          Quanto doeu hoje? (0 = nada, 10 = pior dor)
        </h2>
        <div className="pontos" role="group" aria-labelledby="titulo-dor">
          {Array.from({ length: 11 }, (_, v) => (
            <button
              key={v}
              type="button"
              className={dor === v ? "ponto on" : "ponto"}
              aria-pressed={dor === v}
              onClick={() => {
                setSalvo(false);
                setDor(v);
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <CampoArea
          rotulo="Comentário (opcional)"
          nome="comentario"
          erros={{}}
          value={comentario}
          maxLength={500}
          onChange={(e) => {
            setSalvo(false);
            setComentario(e.target.value);
          }}
        />
        <button type="button" className="botao-forte" disabled={enviando || (feitos.length === 0 && dor === null)} onClick={salvar}>
          Salvar o dia
        </button>
        {salvo ? (
          <p role="status" className="grande-aviso">
            Registrado. Bom trabalho, {primeiroNome}.
          </p>
        ) : null}
        {erro ? (
          <p role="alert" className="erro-campo">
            {erro}
          </p>
        ) : null}
      </section>
    </>
  );
}
