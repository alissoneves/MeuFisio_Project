import { analisarDados, lerBase, type BaseBruta } from "./validar";
import { montarPacote } from "./pacote";
import type { PacoteConteudo } from "./schema";

/** Valida (lança se houver erros) e compila a base em memória. */
export function compilarDados(base: BaseBruta): PacoteConteudo {
  return montarPacote(analisarDados(base));
}

export function compilarBase(dir: string): PacoteConteudo {
  return compilarDados(lerBase(dir));
}
