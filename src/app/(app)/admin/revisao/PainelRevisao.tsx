"use client";

import Link from "next/link";
import { useState } from "react";
import { BotaoRevisao } from "@/components/BotaoRevisao";
import { usePacoteConteudo } from "@/conteudo/carregar";
import { useLiberacoes } from "@/lib/liberacoes";
import { progressoRevisao } from "@/lib/revisao";
import { definirVideo } from "./acoes";

function FormVideo({ testeId, nome, aoSalvar }: { testeId: string; nome: string; aoSalvar(id: string): void }) {
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  return (
    <form
      className="form-video"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        setMsg(null);
        try {
          const r = await definirVideo(testeId, url);
          if (r.youtubeId) aoSalvar(r.youtubeId);
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Não foi possível salvar.");
        } finally {
          setOcupado(false);
        }
      }}
    >
      <label className="campo">
        <span>{nome}</span>
        <input
          type="url"
          inputMode="url"
          placeholder="https://youtu.be/…"
          value={url}
          maxLength={300}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <button type="submit" className="botao-secundario" disabled={ocupado || !url.trim()}>
        Salvar vídeo
      </button>
      {msg ? (
        <p className="erro" role="alert">
          {msg}
        </p>
      ) : null}
    </form>
  );
}

/** Progresso da revisão por região/área, itens pendentes (com controles) e testes sem vídeo. */
export function PainelRevisao({ videos: iniciais }: { videos: Record<string, string> }) {
  const { pacote, carregando } = usePacoteConteudo();
  const lib = useLiberacoes();
  const [videos, setVideos] = useState(iniciais);

  if (!pacote) return <p className="vazio">{carregando ? "Carregando…" : "Não foi possível carregar o conteúdo."}</p>;
  const { grupos } = progressoRevisao(pacote, lib.revisoes);
  const total = grupos.reduce((s, g) => s + g.total, 0);
  const revisados = grupos.reduce((s, g) => s + g.revisados, 0);
  const semVideo = Object.values(pacote.testes).filter((t) => !Object.hasOwn(videos, t.id));

  return (
    <div className="painel-admin">
      <p className="cartao">
        <b>
          {revisados} de {total}
        </b>{" "}
        itens revisados na versão atual do conteúdo ({pacote.versao}).
      </p>

      {grupos.length === 0 ? <p className="vazio">O pacote de conteúdo ainda não tem itens.</p> : null}
      {grupos.map((g) => (
        <details key={g.chave} className="cartao grupo-revisao">
          <summary>
            <span className="grupo-nome">{g.rotulo}</span>
            <span className="grupo-numeros">
              {g.revisados}/{g.total}
            </span>
            <span className="barra" aria-hidden="true">
              <span style={{ width: `${g.total ? (g.revisados / g.total) * 100 : 0}%` }} />
            </span>
          </summary>
          {g.pendentes.length === 0 ? (
            <p className="vazio">Tudo revisado.</p>
          ) : (
            <ul className="lista-pendentes">
              {g.pendentes.map((p) => (
                <li key={p.item}>
                  <span className="pendente-rotulo">
                    {p.href ? <Link href={p.href}>{p.rotulo}</Link> : p.rotulo}
                    <small>{p.item}</small>
                  </span>
                  <BotaoRevisao item={p.item} hash={p.hash} />
                </li>
              ))}
            </ul>
          )}
        </details>
      ))}

      <section className="cartao">
        <h2 className="rotulo-secao">Testes sem vídeo ({semVideo.length})</h2>
        {semVideo.length === 0 ? (
          <p className="vazio">Todos os testes têm vídeo.</p>
        ) : (
          semVideo.map((t) => (
            <FormVideo
              key={t.id}
              testeId={t.id}
              nome={t.nome}
              aoSalvar={(yt) => setVideos((v) => ({ ...v, [t.id]: yt }))}
            />
          ))
        )}
      </section>
    </div>
  );
}
