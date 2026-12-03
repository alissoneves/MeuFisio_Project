"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Categoria, ItemBiblioteca, Pendente } from "../../exercicios/biblioteca-acoes";
import type { ResultadoAcao } from "@/lib/pacientes";

type Props = {
  pacienteId: string;
  pendentes: Pendente[];
  biblioteca: ItemBiblioteca[];
  categorias: Categoria[];
  adicionar: (pacienteId: string, exercicioId: string, observacao: string) => Promise<ResultadoAcao>;
  remover: (id: string) => Promise<ResultadoAcao>;
};

/** Exercícios que o fisioterapeuta quer ver no próximo atendimento: lembrete só dele, sem envio ao paciente. */
export function ListaProximoAtendimento({ pacienteId, pendentes, biblioteca, categorias, adicionar, remover }: Props) {
  const roteador = useRouter();
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function executar(acao: Promise<ResultadoAcao>) {
    setErro(null);
    const r = await acao.catch(() => null);
    if (r?.ok) roteador.refresh();
    else setErro(r && !r.ok ? (Object.values(r.erros)[0] ?? "Não foi possível salvar.") : "Não foi possível salvar. Tente de novo.");
  }

  const jaNaLista = new Set(pendentes.map((p) => p.exercicioId));
  const disponiveis = biblioteca.filter((e) => !jaNaLista.has(e.id));
  const grupos = [
    ...categorias.map((c) => ({ id: c.id, nome: c.nome, itens: disponiveis.filter((e) => e.categoria_id === c.id) })),
    { id: "sem", nome: "Sem categoria", itens: disponiveis.filter((e) => !e.categoria_id) },
  ].filter((g) => g.itens.length > 0);

  return (
    <section className="cartao campos" aria-label="Para o próximo atendimento">
      <h2 className="rotulo-secao">Para o próximo atendimento</h2>
      {pendentes.length === 0 ? <p className="vazio">Nenhum exercício para o próximo atendimento.</p> : null}
      <ul className="lista-links">
        {pendentes.map((p) => (
          <li key={p.id} className="acoes-linha">
            {p.youtube_id ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`https://i.ytimg.com/vi/${p.youtube_id}/mqdefault.jpg`} alt="" width={84} height={48} loading="lazy" />
            ) : null}
            <div style={{ flex: 1 }}>
              <strong>{p.nome}</strong>
              {p.observacao ? (
                <>
                  <br />
                  <small className="vazio">{p.observacao}</small>
                </>
              ) : null}
            </div>
            {p.youtube_id ? (
              <a className="botao-secundario" href={`https://www.youtube.com/watch?v=${p.youtube_id}`} target="_blank" rel="noopener noreferrer">
                Ver vídeo
              </a>
            ) : null}
            <button type="button" className="botao-secundario" aria-label={`Remover ${p.nome}`} onClick={() => void executar(remover(p.id))}>
              Remover
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="botao-secundario" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        + Adicionar da biblioteca
      </button>
      {aberto && biblioteca.length === 0 ? (
        <p className="vazio">Sua biblioteca está vazia. Em Exercícios, use &ldquo;Descobrir no YouTube&rdquo; para guardar vídeos.</p>
      ) : null}
      {aberto
        ? grupos.map((g) => (
            <div key={g.id} role="group" aria-label={g.nome} className="campos">
              <span className="rotulo-secao">{g.nome}</span>
              <div className="chips">
                {g.itens.map((e) => (
                  <button key={e.id} type="button" className="chip" onClick={() => void executar(adicionar(pacienteId, e.id, ""))}>
                    {e.nome}
                  </button>
                ))}
              </div>
            </div>
          ))
        : null}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </section>
  );
}
