import type { PacoteConteudo } from "@/conteudo/schema";
import type { ResultadoInvestigacao as Resultado } from "@/motor/investigacao";
import { FRASE_HIPOTESES, ROTULO_NIVEL } from "./GavetaHipoteses";
import { Icone } from "./icones/Icone";
import { SeloRevisao } from "./SeloRevisao";

type Props = {
  resultado: Resultado;
  regiaoId: string;
  pacote: PacoteConteudo;
  aoContinuar?: () => void;
};

/** Resultado: hipóteses; com red flag, encaminhamento no lugar da conduta; senão conduta com artigos PubMed. */
export function ResultadoInvestigacao({ resultado, regiaoId, pacote, aoContinuar }: Props) {
  const regiao = pacote.regioes[regiaoId];
  return (
    <section className="resultado" aria-labelledby="resultado-titulo">
      <h2 id="resultado-titulo" className="titulo-pagina">
        Resultado
      </h2>
      <p className="frase-obrigatoria">{FRASE_HIPOTESES}</p>

      {resultado.dadosInsuficientes ? (
        <p className="cartao aviso">
          Faltam dados para sugerir hipóteses — tente os testes da região ou converse com seu preceptor
        </p>
      ) : (
        <ul className="cartao lista-hipoteses">
          {resultado.hipoteses.map((h) => (
            <li key={h.condicaoId}>
              <span>{h.nome}</span>
              <span className={`nivel nivel-${h.nivel}`}>{ROTULO_NIVEL[h.nivel]}</span>
            </li>
          ))}
        </ul>
      )}

      {resultado.encaminhar ? (
        <div className="cartao encaminhar" role="note">
          <p className="encaminhar-titulo">
            <Icone nome="alerta" tamanho={20} /> Encaminhar / discutir com o preceptor
          </p>
          <ul>
            {resultado.alertas.map((a) => (
              <li key={a.chave}>
                <b>{a.motivo}</b> — {a.orientacao}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        resultado.conduta.map((c) => {
          const condicao = regiao?.condicoes.find((x) => x.id === c.condicaoId);
          return (
            <div key={c.condicaoId} className="cartao conduta">
              <h3>Conduta — {condicao?.nome ?? c.condicaoId}</h3>
              <ul>
                {c.itens.map((item) => (
                  <li key={item.id}>
                    <p>
                      <span>{item.descricao}</span>{" "}
                      <SeloRevisao
                        item={`conduta:${regiaoId}.${c.condicaoId}.${item.id}`}
                        hash={pacote.hashes[`conduta:${regiaoId}.${c.condicaoId}.${item.id}`]}
                      />
                    </p>
                    <ul className="artigos">
                      {item.pmids
                        .filter((pmid) => pmid in pacote.artigos)
                        .map((pmid) => {
                          const a = pacote.artigos[pmid];
                          return (
                            <li key={pmid}>
                              <a
                                href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {a.titulo}
                              </a>{" "}
                              <small>
                                {a.revista}, {a.ano} · PubMed
                              </small>
                            </li>
                          );
                        })}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          );
        })
      )}

      {aoContinuar ? (
        <button type="button" className="link-acao" onClick={aoContinuar}>
          Voltar às perguntas
        </button>
      ) : null}
    </section>
  );
}
