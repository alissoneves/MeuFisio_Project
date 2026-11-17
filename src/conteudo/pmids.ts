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
