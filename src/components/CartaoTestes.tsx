"use client";

import type { Teste } from "@/conteudo/schema";
import type { ResultadoTeste } from "@/motor/investigacao";
import { SeloRevisao } from "./SeloRevisao";
import { useVideos, VideoYoutube } from "./VideoYoutube";

type Props = {
  testes: Teste[];
  hashes: Record<string, string>;
  aoRegistrar(testeId: string, resultado: ResultadoTeste): void;
  aoVerResultado(): void;
};

const BOTOES: { r: ResultadoTeste; rotulo: string }[] = [
  { r: "positivo", rotulo: "Positivo" },
  { r: "negativo", rotulo: "Negativo" },
  { r: "nao_realizado", rotulo: "Não fiz" },
];

/** Testes sugeridos: como fazer, interpretação, vídeo (se houver) e registro do resultado. */
export function CartaoTestes({ testes, hashes, aoRegistrar, aoVerResultado }: Props) {
  const videos = useVideos();
  return (
    <div className="cartao-testes">
      <h2 className="rotulo-secao">Testes sugeridos</h2>
      {testes.map((t) => (
        <section key={t.id} className="cartao teste" aria-labelledby={`t-${t.id}`}>
          <h3 id={`t-${t.id}`}>{t.nome}</h3>
          <SeloRevisao item={`teste:${t.id}`} hash={hashes[`teste:${t.id}`]} />
          {videos[t.id] ? <VideoYoutube youtubeId={videos[t.id]} titulo={t.nome} /> : null}
          <p>
            <b>Como fazer:</b> {t.como_fazer}
          </p>
          <p>
            <b>Interpretação:</b> {t.interpretacao}
          </p>
          <div className="opcoes opcoes-linha">
            {BOTOES.map((b) => (
              <button key={b.r} type="button" className={`opcao opcao-${b.r}`} onClick={() => aoRegistrar(t.id, b.r)}>
                {b.rotulo}
              </button>
            ))}
          </div>
        </section>
      ))}
      <button type="button" className="link-acao" onClick={aoVerResultado}>
        Ver resultado agora
      </button>
    </div>
  );
}
