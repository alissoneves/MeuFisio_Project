"use client";

import { useState, type FormEvent } from "react";
import { rotulos, SEGMENTOS } from "@/lib/segmento";
import { criarOrganizacao } from "./acoes";

type Erros = Record<string, string>;

function Campo({ rotulo, nome, erros, ...resto }: { rotulo: string; nome: string; erros: Erros } & React.InputHTMLAttributes<HTMLInputElement>) {
  const erro = erros[nome];
  return (
    <label className="campo">
      {rotulo}
      <input name={nome} aria-invalid={erro ? true : undefined} aria-describedby={erro ? `erro-${nome}` : undefined} {...resto} />
      {erro ? (
        <p role="alert" id={`erro-${nome}`} className="erro-campo">
          {erro}
        </p>
      ) : null}
    </label>
  );
}

export function FormBoasVindas() {
  const [erros, setErros] = useState<Erros>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    const resultado = await criarOrganizacao(new FormData(e.currentTarget));
    // No sucesso a ação redireciona; só chega aqui com erro.
    if (resultado && !resultado.ok) setErros(resultado.erros);
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="pagina" style={{ padding: 0 }} noValidate>
      <fieldset className="grupo-segmento">
        <legend>Como você atende?</legend>
        {SEGMENTOS.map((s) => (
          <label key={s} className="opcao-segmento">
            <input type="radio" name="segmento" value={s} defaultChecked={s === "domiciliar"} />
            <span>
              <b>{rotulos(s).nome}</b>
              <small>{rotulos(s).descricao}</small>
            </span>
          </label>
        ))}
        {erros.segmento ? (
          <p role="alert" className="erro-campo">
            {erros.segmento}
          </p>
        ) : null}
      </fieldset>
      <Campo rotulo="Nome do consultório ou estúdio" nome="nome" erros={erros} autoComplete="organization" />
      <Campo rotulo="CREFITO" nome="crefito" erros={erros} />
      <Campo rotulo="Telefone" nome="telefone" erros={erros} type="tel" autoComplete="tel" />
      <Campo rotulo="Cidade" nome="cidade" erros={erros} autoComplete="address-level2" />
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        Começar a usar
      </button>
    </form>
  );
}
