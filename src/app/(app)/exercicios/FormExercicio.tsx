"use client";

import { useState, type FormEvent } from "react";
import { CampoArea, CampoSelect, CampoTexto } from "@/components/CampoForm";
import { NIVEIS, OBJETIVOS, rotuloNivel, rotuloObjetivo } from "@/lib/exercicios";
import type { ResultadoAcao } from "@/lib/pacientes";

export function FormExercicio({ acao }: { acao: (form: FormData) => Promise<ResultadoAcao> }) {
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    const r = await acao(new FormData(e.currentTarget));
    // No sucesso a ação redireciona para a biblioteca; só chega aqui com erro.
    if (r && !r.ok) setErros(r.erros);
    setEnviando(false);
  }

  return (
    <form className="campos" onSubmit={enviar} noValidate>
      <section className="cartao campos">
        <CampoTexto rotulo="Nome do exercício" nome="nome" erros={erros} autoComplete="off" />
        <CampoTexto rotulo="Região do corpo" nome="regiao" erros={erros} placeholder="Quadril, ombro, coluna…" />
        <CampoSelect rotulo="Objetivo" nome="objetivo" erros={erros} defaultValue="">
          <option value="">Escolha…</option>
          {OBJETIVOS.map((o) => (
            <option key={o} value={o}>
              {rotuloObjetivo(o)}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect rotulo="Nível" nome="nivel" erros={erros} defaultValue="">
          <option value="">Escolha…</option>
          {NIVEIS.map((n) => (
            <option key={n} value={n}>
              {rotuloNivel(n)}
            </option>
          ))}
        </CampoSelect>
        <CampoArea rotulo="Instruções (opcional)" nome="instrucoes" erros={erros} />
        <CampoArea rotulo="Cuidados (opcional)" nome="cuidados" erros={erros} />
        <CampoTexto rotulo="Vídeo do YouTube (opcional)" nome="video" erros={erros} placeholder="Cole o link ou o ID do vídeo" />
      </section>
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        Salvar exercício
      </button>
    </form>
  );
}
