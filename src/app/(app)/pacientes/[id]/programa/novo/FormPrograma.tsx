"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { CampoArea, CampoSelect, CampoTexto } from "@/components/CampoForm";
import { DIAS_DA_SEMANA } from "@/lib/exercicios";
import type { ResultadoAcao } from "@/lib/pacientes";
import type { ExercicioDaBiblioteca } from "../../../../exercicios/acoes";

type Linha = { exercicio_id: string; series: string; repeticoes: string; tempo: string; carga: string; observacao: string };
const LINHA_VAZIA: Linha = { exercicio_id: "", series: "", repeticoes: "", tempo: "", carga: "", observacao: "" };

type Props = {
  pacienteId: string;
  hoje: string;
  exercicios: ExercicioDaBiblioteca[];
  criar: (pacienteId: string, entrada: unknown) => Promise<ResultadoAcao>;
  /** Chamado quando o programa foi criado (volta para a ficha). */
  aoCriar: () => void;
};

const numero = (v: string): number | null => (v.trim() === "" ? null : Number(v));

export function FormPrograma({ pacienteId, hoje, exercicios, criar, aoCriar }: Props) {
  const [dias, setDias] = useState<number[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([LINHA_VAZIA]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  if (exercicios.length === 0) {
    return (
      <section className="cartao campos">
        <p className="vazio">A biblioteca está vazia. Cadastre os exercícios antes de montar um programa.</p>
        <Link className="botao-forte" href="/exercicios/novo">
          Cadastrar exercício
        </Link>
      </section>
    );
  }

  function mudar(i: number, campo: keyof Linha, valor: string) {
    setLinhas((ls) => ls.map((l, n) => (n === i ? { ...l, [campo]: valor } : l)));
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    const dados = new FormData(e.currentTarget);
    const texto = (c: string) => String(dados.get(c) ?? "");
    const r = await criar(pacienteId, {
      nome: texto("nome"),
      observacoes: texto("observacoes"),
      inicio: texto("inicio"),
      fim: texto("fim") || null,
      dias_semana: [...dias].sort((a, b) => a - b),
      itens: linhas.map((l) => ({
        exercicio_id: l.exercicio_id,
        series: numero(l.series),
        repeticoes: numero(l.repeticoes),
        tempo_seg: numero(l.tempo),
        carga: l.carga,
        observacao: l.observacao,
      })),
    });
    if (r.ok) aoCriar();
    else setErros(r.erros);
    setEnviando(false);
  }

  return (
    <form className="campos" onSubmit={enviar} noValidate>
      <section className="cartao campos">
        <CampoTexto rotulo="Nome do programa" nome="nome" erros={erros} autoComplete="off" />
        <CampoTexto rotulo="Início" nome="inicio" erros={erros} type="date" defaultValue={hoje} />
        <CampoTexto rotulo="Término (opcional)" nome="fim" erros={erros} type="date" />
        <fieldset className="campo">
          <legend>Dias da semana</legend>
          <div className="acoes-linha">
            {DIAS_DA_SEMANA.map((nome, d) => (
              <label key={nome} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={dias.includes(d)}
                  onChange={(e) => setDias((ds) => (e.target.checked ? [...ds, d] : ds.filter((x) => x !== d)))}
                />
                {nome}
              </label>
            ))}
          </div>
          {erros.dias_semana ? (
            <p role="alert" className="erro-campo">
              {erros.dias_semana}
            </p>
          ) : null}
        </fieldset>
        <CampoArea rotulo="Observações (opcional)" nome="observacoes" erros={erros} />
      </section>

      {linhas.map((l, i) => (
        <section key={i} className="cartao campos" aria-label={`Item ${i + 1}`}>
          <CampoSelect
            rotulo={`Exercício ${i + 1}`}
            nome={`exercicio_${i}`}
            erros={{}}
            value={l.exercicio_id}
            onChange={(e) => mudar(i, "exercicio_id", e.target.value)}
          >
            <option value="">Escolha…</option>
            {exercicios.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.nome}
              </option>
            ))}
          </CampoSelect>
          <div className="acoes-linha">
            <CampoTexto rotulo={`Séries do exercício ${i + 1}`} nome={`series_${i}`} erros={{}} inputMode="numeric" value={l.series} onChange={(e) => mudar(i, "series", e.target.value)} />
            <CampoTexto rotulo={`Repetições do exercício ${i + 1}`} nome={`repeticoes_${i}`} erros={{}} inputMode="numeric" value={l.repeticoes} onChange={(e) => mudar(i, "repeticoes", e.target.value)} />
            <CampoTexto rotulo={`Tempo (s) do exercício ${i + 1}`} nome={`tempo_${i}`} erros={{}} inputMode="numeric" value={l.tempo} onChange={(e) => mudar(i, "tempo", e.target.value)} />
          </div>
          <CampoTexto rotulo={`Carga do exercício ${i + 1}`} nome={`carga_${i}`} erros={{}} value={l.carga} onChange={(e) => mudar(i, "carga", e.target.value)} />
          <CampoTexto rotulo={`Observação do exercício ${i + 1}`} nome={`obs_${i}`} erros={{}} value={l.observacao} onChange={(e) => mudar(i, "observacao", e.target.value)} />
          {linhas.length > 1 ? (
            <button type="button" className="botao-secundario" onClick={() => setLinhas((ls) => ls.filter((_, n) => n !== i))}>
              {`Remover exercício ${i + 1}`}
            </button>
          ) : null}
        </section>
      ))}
      {erros.itens ? (
        <p role="alert" className="erro-campo">
          {erros.itens}
        </p>
      ) : null}
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="button" className="botao-secundario" onClick={() => setLinhas((ls) => [...ls, LINHA_VAZIA])}>
        Adicionar exercício
      </button>
      <button type="submit" className="botao-forte" disabled={enviando}>
        Criar programa
      </button>
    </form>
  );
}
