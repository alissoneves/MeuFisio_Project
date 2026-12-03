"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";
import { formatarDuracao } from "@/lib/youtube-busca";
import { AdicionarAPaciente } from "./AdicionarAPaciente";
import type { ItemBiblioteca } from "./biblioteca-acoes";

type Props = {
  item: ItemBiblioteca;
  buscarPacientes: (q: string) => Promise<{ id: string; nome: string }[]>;
  adicionar: (pacienteId: string, exercicioId: string, observacao: string) => Promise<ResultadoAcao>;
  remover: (exercicioId: string) => Promise<ResultadoAcao>;
};

/** Um exercício da biblioteca, com "Adicionar a paciente" e "Remover da biblioteca". */
export function CartaoBiblioteca({ item, buscarPacientes, adicionar, remover }: Props) {
  const roteador = useRouter();
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const detalhe = [item.canal, formatarDuracao(item.duracao_seg)].filter(Boolean).join(" · ");

  async function aoRemover() {
    if (!window.confirm("Remover este exercício da biblioteca? Ele sai também das listas dos pacientes.")) return;
    const r = await remover(item.id).catch(() => null);
    if (r?.ok) roteador.refresh();
    else setErro("Não foi possível remover. Tente de novo.");
  }

  return (
    <li className="cartao campos">
      <div className="acoes-linha">
        {item.youtube_id ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`https://i.ytimg.com/vi/${item.youtube_id}/mqdefault.jpg`} alt="" width={84} height={48} loading="lazy" />
        ) : null}
        <div style={{ flex: 1 }}>
          <strong>{item.nome}</strong>
          {detalhe ? (
            <>
              <br />
              <small className="vazio">{detalhe}</small>
            </>
          ) : null}
        </div>
        {item.youtube_id ? (
          <a className="botao-secundario" href={`https://www.youtube.com/watch?v=${item.youtube_id}`} target="_blank" rel="noopener noreferrer">
            Ver vídeo
          </a>
        ) : null}
      </div>
      <div className="acoes-linha">
        <button type="button" className="botao-forte" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
          Adicionar a paciente
        </button>
        <button type="button" className="botao-secundario" onClick={() => void aoRemover()}>
          Remover da biblioteca
        </button>
      </div>
      {aberto ? <AdicionarAPaciente exercicioId={item.id} buscarPacientes={buscarPacientes} adicionar={adicionar} /> : null}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </li>
  );
}
