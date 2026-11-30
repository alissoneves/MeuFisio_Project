"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FORMAS, rotuloForma, type Lancamento } from "@/lib/financeiro";
import type { ResultadoAcao } from "@/lib/pacientes";
import { valorEmReais } from "@/lib/whatsapp";

type Props = {
  lancamentos: Lancamento[];
  hoje: string;
  marcarPago: (id: string, form: FormData) => Promise<ResultadoAcao>;
  desfazer: (id: string) => Promise<{ erro: string } | void>;
  cancelar: (id: string) => Promise<{ erro: string } | void>;
};

const diaMes = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);

function situacao(l: Lancamento, hoje: string): { texto: string; classe: string } {
  if (l.cancelado_em) return { texto: "Cancelado", classe: "cancelado" };
  if (l.pago_em) return { texto: "Pago", classe: "pago" };
  if (l.vencimento < hoje) return { texto: "Em atraso", classe: "atraso" };
  return { texto: "Aberto", classe: "aberto" };
}

export function ListaLancamentos({ lancamentos, hoje, marcarPago, desfazer, cancelar }: Props) {
  const router = useRouter();
  const [modo, setModo] = useState<{ id: string; tipo: "pagar" | "cancelar" } | null>(null);
  const [forma, setForma] = useState("");
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function executar(id: string, tarefa: () => Promise<{ erro?: string } | void>) {
    setOcupado(true);
    setErro(null);
    try {
      const r = await tarefa();
      if (r && r.erro) setErro({ id, texto: r.erro });
      else {
        setModo(null);
        setForma("");
        router.refresh();
      }
    } catch {
      setErro({ id, texto: "Não foi possível concluir. Tente novamente." });
    } finally {
      setOcupado(false);
    }
  }

  if (lancamentos.length === 0) return <p className="vazio">Nenhum lançamento neste mês.</p>;

  return (
    <ul className="lista-lanc">
      {lancamentos.map((l) => {
        const s = situacao(l, hoje);
        const aberto = !l.cancelado_em;
        return (
          <li key={l.id} className={`cartao lanc ${l.tipo} ${s.classe}`}>
            <div className="lanc-linha">
              <span>
                <strong>{l.descricao}</strong>
                <br />
                <small className="vazio">
                  {[`vence ${diaMes(l.vencimento)}`, l.categoria, l.paciente, l.pago_em ? `pago ${diaMes(l.pago_em)}${l.forma ? ` (${rotuloForma(l.forma)})` : ""}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <span className="lanc-valor">
                <span className={`valor-${l.tipo}`}>{`${l.tipo === "despesa" ? "−" : ""}${valorEmReais(l.valor)}`}</span>
                <span className={`selo-lanc ${s.classe}`}>{s.texto}</span>
              </span>
            </div>

            {aberto && modo?.id !== l.id ? (
              <div className="ficha-acoes">
                {l.pago_em ? (
                  <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => void executar(l.id, () => desfazer(l.id))}>
                    Desfazer pagamento
                  </button>
                ) : (
                  <button
                    type="button"
                    className="botao-secundario"
                    onClick={() => {
                      setModo({ id: l.id, tipo: "pagar" });
                      setErro(null);
                    }}
                  >
                    Marcar pago
                  </button>
                )}
                <button
                  type="button"
                  className="botao-secundario"
                  onClick={() => {
                    setModo({ id: l.id, tipo: "cancelar" });
                    setErro(null);
                  }}
                >
                  Cancelar lançamento
                </button>
              </div>
            ) : null}

            {modo?.id === l.id && modo.tipo === "pagar" ? (
              <div className="campos">
                <div className="campo">
                  <label htmlFor={`forma-${l.id}`}>Forma de pagamento</label>
                  <select id={`forma-${l.id}`} value={forma} onChange={(e) => setForma(e.target.value)}>
                    <option value="">Escolha</option>
                    {FORMAS.map((f) => (
                      <option key={f} value={f}>
                        {rotuloForma(f)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="campo">
                  <label htmlFor={`data-${l.id}`}>Data do pagamento</label>
                  <input id={`data-${l.id}`} type="date" value={data} onChange={(e) => setData(e.target.value)} />
                </div>
                <div className="ficha-acoes">
                  <button
                    type="button"
                    className="botao-forte"
                    disabled={ocupado}
                    onClick={() =>
                      void executar(l.id, async () => {
                        const f = new FormData();
                        f.set("forma", forma);
                        f.set("pago_em", data);
                        const r = await marcarPago(l.id, f);
                        return r.ok ? undefined : { erro: r.erros.forma ?? r.erros.pago_em ?? r.erros._form ?? "Não foi possível marcar." };
                      })
                    }
                  >
                    Confirmar pagamento
                  </button>
                  <button type="button" className="botao-secundario" onClick={() => setModo(null)}>
                    Voltar
                  </button>
                </div>
              </div>
            ) : null}

            {modo?.id === l.id && modo.tipo === "cancelar" ? (
              <div className="ficha-acoes">
                <button type="button" className="botao-forte" disabled={ocupado} onClick={() => void executar(l.id, () => cancelar(l.id))}>
                  Confirmar cancelamento
                </button>
                <button type="button" className="botao-secundario" onClick={() => setModo(null)}>
                  Voltar
                </button>
              </div>
            ) : null}

            {erro?.id === l.id ? (
              <p role="alert" className="erro-campo">
                {erro.texto}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
