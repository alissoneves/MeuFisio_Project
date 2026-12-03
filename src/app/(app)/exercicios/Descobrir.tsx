"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";
import { formatarDuracao, type VideoEncontrado } from "@/lib/youtube-busca";
import type { ResultadoBusca } from "@/lib/youtube-servidor";
import type { NaBiblioteca } from "./biblioteca-acoes";

type Props = {
  categoriaId: string;
  nomeCategoria: string;
  buscar: (categoriaId: string, consulta: string) => Promise<ResultadoBusca & { naBiblioteca: NaBiblioteca }>;
  adicionar: (categoriaId: string, v: VideoEncontrado) => Promise<ResultadoAcao>;
  definirCategoria: (exercicioId: string, categoriaId: string | null) => Promise<ResultadoAcao>;
};

/** Busca vídeos do YouTube na categoria e guarda na biblioteca com um toque. */
export function Descobrir({ categoriaId, nomeCategoria, buscar, adicionar, definirCategoria }: Props) {
  const [consulta, setConsulta] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [videos, setVideos] = useState<VideoEncontrado[] | null>(null);
  const [guardados, setGuardados] = useState<NaBiblioteca>({});

  function aoBuscar(e: FormEvent) {
    e.preventDefault();
    void executarBusca(consulta);
  }

  async function executarBusca(texto: string) {
    setCarregando(true);
    setErro(null);
    try {
      const r = await buscar(categoriaId, texto);
      if (r.ok) {
        setVideos(r.videos);
        setGuardados(r.naBiblioteca);
      } else {
        setVideos(null);
        setErro(r.mensagem);
      }
    } catch {
      setVideos(null);
      setErro("Não foi possível buscar no YouTube agora. Tente de novo.");
    } finally {
      setCarregando(false);
    }
  }

  // Escolher a categoria já busca (o cache de 24 h do servidor torna a repetição de graça).
  useEffect(() => {
    void executarBusca("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoriaId]);

  async function guardar(v: VideoEncontrado) {
    setErro(null);
    const r = await adicionar(categoriaId, v).catch(() => null);
    if (r?.ok) setGuardados((g) => ({ ...g, [v.youtubeId]: { id: r.id, categoriaId } }));
    else setErro("Não foi possível guardar. Tente de novo.");
  }

  async function classificar(v: VideoEncontrado, exercicioId: string) {
    setErro(null);
    const r = await definirCategoria(exercicioId, categoriaId).catch(() => null);
    if (r?.ok) setGuardados((g) => ({ ...g, [v.youtubeId]: { id: exercicioId, categoriaId } }));
    else setErro("Não foi possível definir a categoria. Tente de novo.");
  }

  return (
    <section className="campos" aria-label="Descobrir no YouTube">
      <form className="campos" onSubmit={aoBuscar}>
        <div className="campo">
          <label htmlFor="busca-youtube">Buscar em {nomeCategoria}</label>
          <input id="busca-youtube" type="search" value={consulta} maxLength={150} placeholder="ex.: equilíbrio AVC" onChange={(e) => setConsulta(e.target.value)} />
        </div>
        <button type="submit" className="botao-forte" disabled={carregando}>
          {carregando ? "Buscando…" : "Buscar"}
        </button>
      </form>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      {videos && videos.length === 0 ? <p className="vazio">Nenhum vídeo encontrado. Tente outras palavras.</p> : null}
      {videos && videos.length > 0 ? (
        <ul className="lista-pacientes">
          {videos.map((v) => {
            const g = guardados[v.youtubeId];
            return (
              <li key={v.youtubeId} className="cartao acoes-linha">
                {v.miniatura ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.miniatura} alt="" width={84} height={48} loading="lazy" />
                ) : null}
                <div style={{ flex: 1 }}>
                  <strong>{v.titulo}</strong>
                  <br />
                  <small className="vazio">{[v.canal, formatarDuracao(v.duracaoSeg)].filter(Boolean).join(" · ")}</small>
                </div>
                {!g ? (
                  <button type="button" className="botao-forte" onClick={() => void guardar(v)}>
                    + Biblioteca
                  </button>
                ) : g.categoriaId ? (
                  <span className="selo-lanc">Na biblioteca</span>
                ) : (
                  <button type="button" className="botao-secundario" onClick={() => void classificar(v, g.id)}>
                    Definir categoria
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
