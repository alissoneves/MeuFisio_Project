"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CampoSelect, CampoTexto } from "@/components/CampoForm";
import type { ResultadoAcao } from "@/lib/pacientes";
import { DIAS_SEMANA, type DadosTurma } from "@/lib/turmas";

type Props = {
  inicial?: DadosTurma;
  acao: (form: FormData) => Promise<ResultadoAcao>;
};

export function FormTurma({ inicial, acao }: Props) {
  const router = useRouter();
  const edicao = inicial !== undefined;
  const [salvo, setSalvo] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    setSalvo(false);
    const resultado = await acao(new FormData(e.currentTarget));
    // No sucesso a ação redireciona (criar) ou volta ok (editar); só há erros a mostrar se falhou.
    if (resultado && !resultado.ok) setErros(resultado.erros);
    else if (edicao) {
      setSalvo(true);
      router.refresh();
    }
    setEnviando(false);
  }

  return (
    <form className="campos" onSubmit={enviar} noValidate>
      <section className="cartao campos">
        <CampoTexto rotulo="Nome da turma" nome="nome" erros={erros} defaultValue={inicial?.nome ?? ""} autoComplete="off" />
        <CampoSelect rotulo="Dia da semana" nome="dia_semana" erros={erros} defaultValue={inicial ? String(inicial.dia_semana) : ""}>
          <option value="" disabled>
            Escolha o dia
          </option>
          {DIAS_SEMANA.map((nome, i) => (
            <option key={nome} value={String(i)}>
              {nome}
            </option>
          ))}
        </CampoSelect>
        <CampoTexto rotulo="Hora" nome="hora" erros={erros} type="time" defaultValue={inicial?.hora ?? ""} />
        <CampoTexto
          rotulo="Duração (min)"
          nome="duracao_min"
          erros={erros}
          type="number"
          inputMode="numeric"
          defaultValue={inicial?.duracao_min ?? 50}
        />
        <CampoTexto
          rotulo="Capacidade"
          nome="capacidade"
          erros={erros}
          type="number"
          inputMode="numeric"
          defaultValue={inicial?.capacidade ?? ""}
        />
      </section>
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      {salvo ? <p role="status">Turma salva. Se mudou o dia ou a hora, gere as aulas de novo.</p> : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        {edicao ? "Salvar turma" : "Criar turma"}
      </button>
    </form>
  );
}
