import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Escala, PacoteConteudo } from "@/conteudo/schema";

let cache: Promise<Record<string, Escala>> | null = null;

async function carregar(): Promise<Record<string, Escala>> {
  const pasta = path.join(process.cwd(), "public", "conteudo");
  const { versao } = JSON.parse(await readFile(path.join(pasta, "atual.json"), "utf-8")) as { versao: string };
  if (!/^[a-z0-9]+$/i.test(versao)) throw new Error("versão do conteúdo inválida");
  const pacote = JSON.parse(await readFile(path.join(pasta, `${versao}.json`), "utf-8")) as PacoteConteudo;
  return pacote.escalas;
}

function escalas(): Promise<Record<string, Escala>> {
  cache ??= carregar().catch((e) => {
    cache = null;
    throw e;
  });
  return cache;
}

/** Só escalas livres e com itens podem ser aplicadas ou respondidas pelo paciente. */
function aplicavel(e: Escala | undefined): e is Escala {
  return !!e && e.licenca === "livre" && !!e.itens && e.itens.length > 0;
}

export async function escalasAplicaveis(): Promise<Escala[]> {
  return Object.values(await escalas()).filter(aplicavel);
}

export async function obterEscala(id: string): Promise<Escala | null> {
  const todas = await escalas();
  const e = Object.hasOwn(todas, id) ? todas[id] : undefined;
  return aplicavel(e) ? e : null;
}

export function _limparCacheEscalas(): void {
  cache = null;
}
