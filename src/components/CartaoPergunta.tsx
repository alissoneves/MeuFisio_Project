import type { Pergunta } from "@/conteudo/schema";
import { SeloRevisao } from "./SeloRevisao";

type Props = {
  pergunta: Pergunta;
  regiaoId: string;
  hash: string | undefined;
  aoResponder(opcaoId: string): void;
  aoVerResultado(): void;
};

/** Uma pergunta por vez: texto, "por que perguntamos" recolhível e opções em botões. */
export function CartaoPergunta({ pergunta, regiaoId, hash, aoResponder, aoVerResultado }: Props) {
  return (
    <section className="cartao cartao-pergunta" aria-labelledby={`p-${pergunta.id}`}>
      <h2 id={`p-${pergunta.id}`} className="pergunta-texto">
        {pergunta.texto}
      </h2>
      <SeloRevisao item={`pergunta:${regiaoId}.${pergunta.id}`} hash={hash} />
      <details className="porque">
        <summary>Por que perguntamos?</summary>
        <p>{pergunta.porque}</p>
      </details>
      <div className="opcoes">
        {pergunta.opcoes.map((o) => (
          <button key={o.id} type="button" className="opcao" onClick={() => aoResponder(o.id)}>
            {o.rotulo}
          </button>
        ))}
      </div>
      <button type="button" className="link-acao" onClick={aoVerResultado}>
        Ver resultado agora
      </button>
    </section>
  );
}
