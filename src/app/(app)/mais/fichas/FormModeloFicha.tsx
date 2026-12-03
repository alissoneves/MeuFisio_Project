"use client";

import { useState, type FormEvent } from "react";
import { MAX_CAMPOS, type CampoModelo, type TipoCampo } from "@/lib/fichas";
import { MSG_SEM_REDE } from "@/lib/mensagens";
import type { ResultadoAcao } from "@/lib/pacientes";

type CampoEdicao = { id?: string; rotulo: string; tipo: TipoCampo; unidade: string };
type Props = {
  salvar: (entrada: { nome: string; campos: CampoEdicao[] }) => Promise<ResultadoAcao>;
  inicial?: { nome: string; campos: CampoModelo[] };
  aoSalvar?: () => void;
};

const ROTULOS_TIPO: Record<TipoCampo, string> = { numero: "Número", texto: "Texto curto", nota: "Nota de 0 a 10", sim_nao: "Sim ou não" };

/** Cria ou edita um modelo de ficha: nome e lista de campos (tipo, nome e, nos números, a unidade). */
export function FormModeloFicha({ salvar, inicial, aoSalvar }: Props) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [campos, setCampos] = useState<CampoEdicao[]>(
    inicial?.campos.map((c) => ({ id: c.id, rotulo: c.rotulo, tipo: c.tipo, unidade: c.unidade ?? "" })) ?? [{ rotulo: "", tipo: "texto", unidade: "" }],
  );
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  const mudar = (i: number, parte: Partial<CampoEdicao>) => setCampos((cs) => cs.map((c, j) => (j === i ? { ...c, ...parte } : c)));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    try {
      const r = await salvar({ nome, campos });
      if (r.ok) {
        if (!inicial) {
          setNome("");
          setCampos([{ rotulo: "", tipo: "texto", unidade: "" }]);
        }
        aoSalvar?.();
      } else setErros(r.erros);
    } catch {
      setErros({ _form: MSG_SEM_REDE });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="campos" onSubmit={(e) => void enviar(e)}>
      <div className="campo">
        <label htmlFor="ficha-nome">Nome da ficha</label>
        <input id="ficha-nome" value={nome} maxLength={60} aria-invalid={erros.nome ? true : undefined} onChange={(e) => setNome(e.target.value)} />
        {erros.nome ? (
          <p role="alert" className="erro-campo">
            {erros.nome}
          </p>
        ) : null}
      </div>
      {campos.map((c, i) => (
        <fieldset key={i} className="campos">
          <legend className="rotulo-secao">{`Campo ${i + 1}`}</legend>
          <div className="campo">
            <label htmlFor={`ficha-rotulo-${i}`}>{`Nome do campo ${i + 1}`}</label>
            <input id={`ficha-rotulo-${i}`} value={c.rotulo} maxLength={60} onChange={(e) => mudar(i, { rotulo: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor={`ficha-tipo-${i}`}>{`Tipo do campo ${i + 1}`}</label>
            <select id={`ficha-tipo-${i}`} value={c.tipo} onChange={(e) => mudar(i, { tipo: e.target.value as TipoCampo })}>
              {(Object.keys(ROTULOS_TIPO) as TipoCampo[]).map((t) => (
                <option key={t} value={t}>
                  {ROTULOS_TIPO[t]}
                </option>
              ))}
            </select>
          </div>
          {c.tipo === "numero" ? (
            <div className="campo">
              <label htmlFor={`ficha-unidade-${i}`}>{`Unidade do campo ${i + 1}`}</label>
              <input id={`ficha-unidade-${i}`} value={c.unidade} maxLength={20} placeholder="ex.: graus" onChange={(e) => mudar(i, { unidade: e.target.value })} />
            </div>
          ) : null}
          {campos.length > 1 ? (
            <button type="button" className="botao-secundario" onClick={() => setCampos((cs) => cs.filter((_, j) => j !== i))}>
              {`Remover campo ${i + 1}`}
            </button>
          ) : null}
        </fieldset>
      ))}
      {erros.campos ? (
        <p role="alert" className="erro-campo">
          {erros.campos}
        </p>
      ) : null}
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <div className="acoes-linha">
        <button type="button" className="botao-secundario" disabled={campos.length >= MAX_CAMPOS} onClick={() => setCampos((cs) => [...cs, { rotulo: "", tipo: "texto", unidade: "" }])}>
          Adicionar campo
        </button>
        <button type="submit" className="botao-forte" disabled={enviando}>
          Salvar ficha
        </button>
      </div>
    </form>
  );
}
