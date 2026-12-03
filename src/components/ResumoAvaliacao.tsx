import type { Diagnostico, PacoteConteudo } from "@/conteudo/schema";
import type { ResumoAvaliacao as Resumo } from "@/motor/avaliacao";
import { AvisoPrivacidade } from "./AvisoPrivacidade";
import { FRASE_HIPOTESES } from "./GavetaHipoteses";
import { SeloRevisao } from "./SeloRevisao";

type Props = {
  resumo: Resumo;
  diagnostico: Diagnostico;
  pacote: PacoteConteudo;
  observacao: string;
  aoObservar(texto: string): void;
  aoVoltar(): void;
};

/** Resumo final: escalas, medidas, objetivos, conduta com artigos PubMed e observação. */
export function ResumoAvaliacao({ resumo, diagnostico, pacote, observacao, aoObservar, aoVoltar }: Props) {
  return (
    <section className="resultado" aria-labelledby="resumo-titulo">
      <h2 id="resumo-titulo" className="titulo-pagina">
        Resumo da avaliação
      </h2>
      <p className="frase-obrigatoria">{FRASE_HIPOTESES}</p>

      <div className="cartao">
        <h3 className="rotulo-secao">Escalas e medidas</h3>
        {resumo.escalas.length === 0 && resumo.medidas.length === 0 ? (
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
      </div>

      {resumo.objetivos.length > 0 ? (
        <div className="cartao">
          <h3 className="rotulo-secao">Objetivos</h3>
          <ul className="lista-resumo">
            {resumo.objetivos.map((o) => (
              <li key={`${o.fase}-${o.texto}`}>
                <span className="vazio">{o.fase}</span>
                <span>{o.texto}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {resumo.conduta.length > 0 ? (
        <div className="cartao conduta">
          <h3>Conduta — {diagnostico.nome}</h3>
          <ul>
            {resumo.conduta.map((item) => (
              <li key={item.id}>
                <p>
                  <span>{item.descricao}</span>{" "}
                  <SeloRevisao
                    item={`conduta:${diagnostico.id}.${item.id}`}
                    hash={pacote.hashes[`conduta:${diagnostico.id}.${item.id}`]}
                  />
                </p>
                <ul className="artigos">
                  {item.pmids
                    .filter((pmid) => Object.hasOwn(pacote.artigos, pmid))
                    .map((pmid) => {
                      const a = pacote.artigos[pmid];
                      return (
                        <li key={pmid}>
                          <a href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`} target="_blank" rel="noopener noreferrer">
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
      ) : null}

      <label className="campo">
        <span>Observações</span>
        <textarea
          rows={4}
          maxLength={5000}
          value={observacao}
          onChange={(e) => aoObservar(e.target.value)}
        />
      </label>
      <AvisoPrivacidade />

      <button type="button" className="link-acao" onClick={aoVoltar}>
        Voltar ao roteiro
      </button>
    </section>
  );
}
