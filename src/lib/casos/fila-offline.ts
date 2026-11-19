import { clear, createStore, entries, get, set, update } from "idb-keyval";
import { limparCachesPrivados } from "@/lib/caches";
import type { CasoLocal } from "./tipos";

/**
 * Registro no IndexedDB: a cópia local do caso, se ainda falta enviá-la e de
 * quem é (`dono`). Num aparelho compartilhado, os casos de uma conta nunca são
 * listados, abertos nem enviados na sessão de outra.
 */
type Registro = { caso: CasoLocal; pendente: boolean; ordem: number; dono?: string };

let loja: ReturnType<typeof createStore> | null = null;
const store = () => (loja ??= createStore("meufisio-casos", "casos"));

let sequencia = 0;
const proximaOrdem = () => Date.now() * 1000 + (sequencia++ % 1000);

const CHAVE_USUARIO = "meufisio-usuario";

/**
 * Usuário logado. Vem da sessão do Supabase guardada no navegador; offline com
 * o token vencido a sessão não se renova, então usa o último id conhecido
 * neste aparelho. Ao perceber troca de conta, apaga os caches de páginas.
 */
export async function usuarioDaSessao(): Promise<string | null> {
  let id: string | null = null;
  try {
    const { criarClienteNavegador } = await import("@/lib/supabase/navegador");
    const { data } = await criarClienteNavegador().auth.getSession();
    id = data.session?.user.id ?? null;
  } catch {
    /* sem cliente/sessão */
  }
  try {
    const anterior = localStorage.getItem(CHAVE_USUARIO);
    if (!id) return anterior;
    if (anterior !== id) {
      if (anterior) void limparCachesPrivados().catch(() => undefined);
      localStorage.setItem(CHAVE_USUARIO, id);
    }
  } catch {
    /* localStorage indisponível */
  }
  return id;
}

let fonteUsuario: () => Promise<string | null> = usuarioDaSessao;

/** Esquece o usuário deste aparelho (ao sair da conta). */
export function esquecerUsuario(): void {
  try {
    localStorage.removeItem(CHAVE_USUARIO);
  } catch {
    /* localStorage indisponível */
  }
}

/** Troca a fonte do usuário atual (testes). */
export function definirFonteUsuario(fn: () => Promise<string | null>): void {
  fonteUsuario = fn;
}

const usuarioAtual = () => fonteUsuario().catch(() => null);
const doUsuario = (r: Registro | undefined, usuario: string | null): r is Registro =>
  !!r && !!usuario && r.dono === usuario;

/** Guarda o caso no aparelho, incrementa `revisao` e marca como pendente de envio. */
export async function salvarLocal(caso: CasoLocal): Promise<void> {
  const dono = await usuarioAtual();
  if (!dono) throw new Error("Sessão não identificada.");
  await update<Registro>(
    caso.id,
    (anterior) => {
      const meu = doUsuario(anterior, dono) ? anterior : undefined;
      return {
        caso: {
          ...caso,
          revisao: Math.max(meu?.caso.revisao ?? 0, caso.revisao) + 1,
          atualizadoEm: new Date().toISOString(),
        },
        pendente: true,
        ordem: meu?.pendente ? meu.ordem : proximaOrdem(),
        dono,
      };
    },
    store(),
  );
}

export async function obterLocal(id: string): Promise<CasoLocal | undefined> {
  return (await obterRegistroLocal(id))?.caso;
}

/** Cópia local (do usuário atual) com a indicação de pendência de envio. */
export async function obterRegistroLocal(id: string): Promise<{ caso: CasoLocal; pendente: boolean } | undefined> {
  const [r, usuario] = await Promise.all([get<Registro>(id, store()), usuarioAtual()]);
  return doUsuario(r, usuario) ? { caso: r.caso, pendente: r.pendente } : undefined;
}

/**
 * Atualiza a cópia do aparelho com a versão do servidor (não pendente).
 * Se houver cópia pendente ou mais nova, não mexe: o envio da fila resolve o conflito (409).
 */
export async function guardarDoServidor(caso: CasoLocal): Promise<void> {
  const dono = await usuarioAtual();
  if (!dono) return;
  await update<Registro>(
    caso.id,
    (anterior) =>
      doUsuario(anterior, dono) && (anterior.pendente || anterior.caso.revisao > caso.revisao)
        ? anterior
        : { caso, pendente: false, ordem: 0, dono },
    store(),
  );
}

/** Casos do usuário atual ainda não enviados, na ordem em que foram salvos. */
export async function listarPendentes(): Promise<CasoLocal[]> {
  const [todos, usuario] = await Promise.all([entries<string, Registro>(store()), usuarioAtual()]);
  return todos
    .map(([, r]) => r)
    .filter((r) => r.pendente && doUsuario(r, usuario))
    .sort((a, b) => a.ordem - b.ordem)
    .map((r) => r.caso);
}

/** Apaga todos os casos do aparelho (ao sair da conta). */
export async function limparLocal(): Promise<void> {
  await clear(store());
}

/** JSON com chaves ordenadas (o jsonb do Postgres não preserva a ordem). */
function estavel(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(estavel).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${estavel(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

/** Mesmo conteúdo e mesma revisao (ignora data e campos só do servidor). */
function mesmoConteudo(enviado: CasoLocal, atual: CasoLocal): boolean {
  if (enviado.revisao !== atual.revisao) return false;
  const chaves = Object.keys(enviado).filter((k) => k !== "atualizadoEm") as (keyof CasoLocal)[];
  return chaves.every((k) => estavel(enviado[k]) === estavel(atual[k]));
}

/** Tira a pendência se a cópia local ainda é a que foi enviada. */
async function marcarEnviado(caso: CasoLocal): Promise<void> {
  await update<Registro>(
    caso.id,
    (r) => (r && r.caso.revisao === caso.revisao ? { ...r, pendente: false } : r!),
    store(),
  );
}

/**
 * Envia os pendentes um por vez, em ordem.
 * - 200: tira a pendência (se o caso não foi salvo de novo durante o envio).
 * - 409 com o mesmo conteúdo enviado (reenvio após resposta perdida): como 200.
 * - 409 com versão mais velha que uma edição local ainda pendente (envio
 *   atrasado): mantém a edição local, que será enviada em seguida.
 * - 409 de verdade: substitui a cópia local pelo `atual` e devolve em `conflitos`.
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
      await marcarEnviado(caso);
    } else if (resposta.status === 409) {
      const { atual } = (await resposta.json()) as { atual: CasoLocal };
      if (mesmoConteudo(caso, atual)) {
        enviados++;
        await marcarEnviado(caso);
        continue;
      }
      const anterior = await get<Registro>(caso.id, store());
      if (anterior?.pendente && anterior.caso.revisao > Math.max(caso.revisao, atual.revisao)) continue;
      await set(caso.id, { caso: atual, pendente: false, ordem: 0, dono: anterior?.dono } satisfies Registro, store());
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

type Resultado = { enviados: number; conflitos: CasoLocal[] };
const ouvintes = new Set<(conflitos: CasoLocal[]) => void>();

/** Avisa quando a sincronização substituir casos pela versão de outro aparelho. */
export function aoConflitar(fn: (conflitos: CasoLocal[]) => void): () => void {
  ouvintes.add(fn);
  return () => void ouvintes.delete(fn);
}

let emAndamento: Promise<Resultado> | null = null;
let repetir = false;

/**
 * Sincroniza agora, nunca duas vezes ao mesmo tempo no app: quem chama durante
 * um envio recebe a mesma promessa, e o envio roda de novo ao terminar (pegando
 * o que foi salvo nesse meio-tempo). Conflitos vão para os ouvintes de `aoConflitar`.
 */
export function sincronizarAgora(enviar: (c: CasoLocal) => Promise<Response> = enviarCaso): Promise<Resultado> {
  if (emAndamento) {
    repetir = true;
    return emAndamento;
  }
  emAndamento = (async () => {
    const total: Resultado = { enviados: 0, conflitos: [] };
    try {
      do {
        repetir = false;
        const r = await sincronizar(enviar);
        total.enviados += r.enviados;
        total.conflitos.push(...r.conflitos);
        if (r.conflitos.length) for (const f of ouvintes) f(r.conflitos);
      } while (repetir);
    } catch {
      // IndexedDB indisponível: tenta de novo na próxima chamada.
    } finally {
      emAndamento = null;
    }
    return total;
  })();
  return emAndamento;
}

/**
 * Sincroniza agora (ao abrir o app) e a cada evento `online`.
 * Devolve a função que cancela.
 */
export function registrarSincronizacaoAutomatica(
  enviar: (c: CasoLocal) => Promise<Response> = enviarCaso,
  aoConflito?: (conflitos: CasoLocal[]) => void,
): () => void {
  const pararDeOuvir = aoConflito ? aoConflitar(aoConflito) : () => undefined;
  const aoFicarOnline = () => void sincronizarAgora(enviar);
  window.addEventListener("online", aoFicarOnline);
  void sincronizarAgora(enviar);
  return () => {
    pararDeOuvir();
    window.removeEventListener("online", aoFicarOnline);
  };
}
