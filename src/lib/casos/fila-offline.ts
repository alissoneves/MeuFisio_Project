import { clear, createStore, entries, get, set, update } from "idb-keyval";
import type { CasoLocal } from "./tipos";

/** Registro no IndexedDB: a cópia local do caso e se ainda falta enviá-la. */
type Registro = { caso: CasoLocal; pendente: boolean; ordem: number };

let loja: ReturnType<typeof createStore> | null = null;
const store = () => (loja ??= createStore("meufisio-casos", "casos"));

let sequencia = 0;
const proximaOrdem = () => Date.now() * 1000 + (sequencia++ % 1000);

/** Guarda o caso no aparelho, incrementa `revisao` e marca como pendente de envio. */
export async function salvarLocal(caso: CasoLocal): Promise<void> {
  await update<Registro>(
    caso.id,
    (anterior) => ({
      caso: {
        ...caso,
        revisao: Math.max(anterior?.caso.revisao ?? 0, caso.revisao) + 1,
        atualizadoEm: new Date().toISOString(),
      },
      pendente: true,
      ordem: anterior?.pendente ? anterior.ordem : proximaOrdem(),
    }),
    store(),
  );
}

export async function obterLocal(id: string): Promise<CasoLocal | undefined> {
  return (await get<Registro>(id, store()))?.caso;
}

/** Cópia local com a indicação de pendência de envio. */
export async function obterRegistroLocal(id: string): Promise<{ caso: CasoLocal; pendente: boolean } | undefined> {
  const r = await get<Registro>(id, store());
  return r ? { caso: r.caso, pendente: r.pendente } : undefined;
}

/**
 * Atualiza a cópia do aparelho com a versão do servidor (não pendente).
 * Se houver cópia pendente, não mexe: o envio da fila resolve o conflito (409).
 */
export async function guardarDoServidor(caso: CasoLocal): Promise<void> {
  await update<Registro>(
    caso.id,
    (anterior) =>
      anterior?.pendente
        ? anterior
        : anterior && anterior.caso.revisao > caso.revisao
          ? anterior
          : { caso, pendente: false, ordem: 0 },
    store(),
  );
}

/** Casos ainda não enviados, na ordem em que foram salvos. */
export async function listarPendentes(): Promise<CasoLocal[]> {
  const todos = await entries<string, Registro>(store());
  return todos
    .map(([, r]) => r)
    .filter((r) => r.pendente)
    .sort((a, b) => a.ordem - b.ordem)
    .map((r) => r.caso);
}

/** Apaga todos os casos do aparelho (ao sair da conta). */
export async function limparLocal(): Promise<void> {
  await clear(store());
}

/**
 * Envia os pendentes um por vez, em ordem.
 * - 200: tira a pendência (se o caso não foi salvo de novo durante o envio).
 * - 409: substitui a cópia local pelo `atual` do servidor e devolve em `conflitos`.
 * - 400/404: o caso não pode ser aceito; continua pendente e passa ao próximo.
 * - Erro de rede ou outro status (401, 5xx): para e mantém os pendentes.
 */
export async function sincronizar(
  enviar: (c: CasoLocal) => Promise<Response>,
): Promise<{ enviados: number; conflitos: CasoLocal[] }> {
  let enviados = 0;
  const conflitos: CasoLocal[] = [];
  for (const caso of await listarPendentes()) {
    let resposta: Response;
    try {
      resposta = await enviar(caso);
    } catch {
      break;
    }
    if (resposta.ok) {
      enviados++;
      const r = await get<Registro>(caso.id, store());
      if (r?.caso.revisao === caso.revisao) {
        await update<Registro>(
          caso.id,
          (atual) => (atual && atual.caso.revisao === caso.revisao ? { ...atual, pendente: false } : atual!),
          store(),
        );
      }
    } else if (resposta.status === 409) {
      const { atual } = (await resposta.json()) as { atual: CasoLocal };
      await set(caso.id, { caso: atual, pendente: false, ordem: 0 } satisfies Registro, store());
      conflitos.push(atual);
    } else if (resposta.status === 400 || resposta.status === 404) {
      continue;
    } else {
      break;
    }
  }
  return { enviados, conflitos };
}

/** Envio padrão: `PUT /api/casos/:id`. */
export function enviarCaso(caso: CasoLocal): Promise<Response> {
  return fetch(`/api/casos/${caso.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(caso),
  });
}

/**
 * Sincroniza agora (ao abrir o app) e a cada evento `online`.
 * Nunca roda duas sincronizações ao mesmo tempo. Devolve a função que cancela.
 */
export function registrarSincronizacaoAutomatica(
  enviar: (c: CasoLocal) => Promise<Response> = enviarCaso,
  aoConflito?: (conflitos: CasoLocal[]) => void,
): () => void {
  let ativo = true;
  let rodando = false;
  let repetir = false;

  const rodar = async () => {
    if (!ativo) return;
    if (rodando) {
      repetir = true;
      return;
    }
    rodando = true;
    try {
      do {
        repetir = false;
        const r = await sincronizar(enviar);
        if (r.conflitos.length && aoConflito) aoConflito(r.conflitos);
      } while (repetir && ativo);
    } catch {
      // IndexedDB indisponível: tenta de novo no próximo `online`.
    } finally {
      rodando = false;
    }
  };

  const aoFicarOnline = () => void rodar();
  window.addEventListener("online", aoFicarOnline);
  void rodar();
  return () => {
    ativo = false;
    window.removeEventListener("online", aoFicarOnline);
  };
}
