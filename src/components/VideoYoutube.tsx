"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/navegador";

const ID_VALIDO = /^[A-Za-z0-9_-]{11}$/;

let promessa: Promise<Record<string, string>> | null = null;

/** Vídeos cadastrados pelo revisor (`videos`: teste → id do YouTube), lidos uma vez por sessão. */
function carregarVideos(): Promise<Record<string, string>> {
  promessa ??= (async () => {
    const { data, error } = await criarClienteNavegador().from("videos").select("teste_id, youtube_id");
    if (error) throw new Error(error.message);
    return Object.fromEntries(
      ((data ?? []) as { teste_id: string; youtube_id: string }[]).map((v) => [v.teste_id, v.youtube_id]),
    );
  })().catch((e) => {
    promessa = null;
    throw e;
  });
  return promessa;
}

export function useVideos(): Record<string, string> {
  const [videos, setVideos] = useState<Record<string, string>>({});
  useEffect(() => {
    let vivo = true;
    carregarVideos()
      .then((v) => vivo && setVideos(v))
      .catch(() => {
        /* offline: sem vídeos */
      });
    return () => {
      vivo = false;
    };
  }, []);
  return videos;
}

/** Vídeo curto do teste, sem cookies (youtube-nocookie). */
export function VideoYoutube({ youtubeId, titulo }: { youtubeId: string; titulo: string }) {
  if (!ID_VALIDO.test(youtubeId)) return null;
  return (
    <div className="video-youtube">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
        title={`Vídeo: ${titulo}`}
        loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
