"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

type Erros = Record<string, string>;

function Erro({ nome, erros }: { nome: string; erros: Erros }) {
  return erros[nome] ? (
    <p role="alert" id={`erro-${nome}`} className="erro-campo">
      {erros[nome]}
    </p>
  ) : null;
}

/** Campo de texto com rótulo, erro por campo (`erros[nome]`) e aria-invalid. O erro fica fora do rótulo. */
export function CampoTexto({
  rotulo,
  nome,
  erros,
  ...resto
}: { rotulo: string; nome: string; erros: Erros } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const erro = erros[nome];
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        name={nome}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `erro-${nome}` : undefined}
        {...resto}
      />
      <Erro nome={nome} erros={erros} />
    </div>
  );
}

export function CampoArea({
  rotulo,
  nome,
  erros,
  ...resto
}: { rotulo: string; nome: string; erros: Erros } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  const erro = erros[nome];
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <textarea
        id={id}
        name={nome}
        rows={3}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `erro-${nome}` : undefined}
        {...resto}
      />
      <Erro nome={nome} erros={erros} />
    </div>
  );
}

export function CampoSelect({
  rotulo,
  nome,
  erros,
  children,
  ...resto
}: { rotulo: string; nome: string; erros: Erros; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const erro = erros[nome];
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <select
        id={id}
        name={nome}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `erro-${nome}` : undefined}
        {...resto}
      >
        {children}
      </select>
      <Erro nome={nome} erros={erros} />
    </div>
  );
}
