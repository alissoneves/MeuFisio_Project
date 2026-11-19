"use client";

import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { criarClienteNavegador } from "@/lib/supabase/navegador";

export type Papel = "estudante" | "revisor" | "admin";

export type DadosLiberacoes = {
  papel: Papel;
  /** `area:<id>` / `regiao:<id>` → liberado */
  liberacoes: Record<string, boolean>;
  /** ID global do item → hash revisado */
  revisoes: Record<string, string>;
};

export type Verificadores = {
  liberado(item: string): boolean;
  revisado(itemGlobal: string, hashAtual: string): boolean;
};

/** Revisor/admin veem tudo; os demais só o que está liberado. Revisado só se o hash bate. */
export function criarVerificadores(d: DadosLiberacoes): Verificadores {
  const tudo = d.papel === "revisor" || d.papel === "admin";
  return {
    liberado: (item) => tudo || d.liberacoes[item] === true,
    revisado: (item, hash) => Object.hasOwn(d.revisoes, item) && d.revisoes[item] === hash,
  };
}

const CHAVE = "meufisio-liberacoes";
const VAZIO: DadosLiberacoes = { papel: "estudante", liberacoes: {}, revisoes: {} };

function lerCache(): DadosLiberacoes | null {
  try {
    const bruto = localStorage.getItem(CHAVE);
    return bruto ? (JSON.parse(bruto) as DadosLiberacoes) : null;
  } catch {
    return null;
  }
}

async function buscar(): Promise<DadosLiberacoes> {
  const supabase = criarClienteNavegador();
  const { data: u } = await supabase.auth.getUser();
  const [lib, rev, perfil] = await Promise.all([
    supabase.from("liberacoes").select("item, liberado"),
    supabase.from("revisoes").select("item, hash"),
    u.user
      ? supabase.from("perfis").select("papel").eq("id", u.user.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (lib.error || rev.error || perfil.error) throw new Error("falha ao ler liberações");
  const papel = (perfil.data as { papel?: string } | null)?.papel;
  return {
    papel: papel === "revisor" || papel === "admin" ? papel : "estudante",
    liberacoes: Object.fromEntries(
      ((lib.data ?? []) as { item: string; liberado: boolean }[]).map((l) => [l.item, l.liberado]),
    ),
    revisoes: Object.fromEntries(((rev.data ?? []) as { item: string; hash: string }[]).map((r) => [r.item, r.hash])),
  };
}

export type EstadoLiberacoes = Verificadores & {
  carregando: boolean;
  papel: Papel;
  revisoes: Record<string, string>;
  liberacoes: Record<string, boolean>;
  /** Atualiza a leitura local após marcar/desmarcar (hash null = desmarcado). */
  atualizarRevisao(item: string, hash: string | null): void;
  atualizarLiberacao(item: string, liberado: boolean): void;
};

/** Lê do Supabase (se `ativo`), usando a última leitura salva enquanto carrega ou offline. */
function useCarregar(ativo: boolean): EstadoLiberacoes {
  const [dados, setDados] = useState<DadosLiberacoes | null>(null);
  const [carregando, setCarregando] = useState(ativo);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    const cache = lerCache();
    if (cache) queueMicrotask(() => vivo && setDados((d) => d ?? cache));
    buscar()
      .then((d) => {
        if (!vivo) return;
        setDados(d);
        try {
          localStorage.setItem(CHAVE, JSON.stringify(d));
        } catch {
          /* armazenamento indisponível */
        }
      })
      .catch(() => {
        /* offline: fica com o cache */
      })
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [ativo]);

  return useMemo(() => {
    const d = dados ?? VAZIO;
    const alterar = (fn: (x: DadosLiberacoes) => DadosLiberacoes) => setDados((atual) => fn(atual ?? VAZIO));
    return {
      ...criarVerificadores(d),
      carregando,
      papel: d.papel,
      revisoes: d.revisoes,
      liberacoes: d.liberacoes,
      atualizarRevisao: (item, hash) =>
        alterar((x) => {
          const revisoes = { ...x.revisoes };
          if (hash === null) delete revisoes[item];
          else revisoes[item] = hash;
          return { ...x, revisoes };
        }),
      atualizarLiberacao: (item, liberado) =>
        alterar((x) => ({ ...x, liberacoes: { ...x.liberacoes, [item]: liberado } })),
    };
  }, [dados, carregando]);
}

const Contexto = createContext<EstadoLiberacoes | null>(null);

/** Uma leitura compartilhada por todas as telas logadas (evita uma consulta por selo). */
export function ProvedorLiberacoes({ children }: { children: ReactNode }) {
  return createElement(Contexto.Provider, { value: useCarregar(true) }, children);
}

/** Liberações (área/região) e revisões do conteúdo para o usuário logado. */
export function useLiberacoes(): EstadoLiberacoes {
  const doProvedor = useContext(Contexto);
  const proprio = useCarregar(doProvedor === null);
  return doProvedor ?? proprio;
}

/** Esquece a leitura salva (ao sair da conta). */
export function limparCacheLiberacoes() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* armazenamento indisponível */
  }
}
