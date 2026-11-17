/** Normaliza título: minúsculas, sem acentos/pontuação, espaços colapsados. */
export function normalizarTitulo(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titulosIguais(a: string, b: string): boolean {
  return normalizarTitulo(a) === normalizarTitulo(b);
}

/** Divide a lista em lotes de no máximo `tamanho` itens. */
export function lotes<T>(itens: T[], tamanho: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) out.push(itens.slice(i, i + tamanho));
  return out;
}
