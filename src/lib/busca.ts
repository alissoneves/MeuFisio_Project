import type { PacoteConteudo, TermoGlossario } from "@/conteudo/schema";
import { normalizar } from "@/motor/texto";

const contem = (alvos: string[], q: string) => alvos.some((a) => normalizar(a).includes(q));

/** Termos cujo `termo` ou sinônimo contém o texto (sem acento/caixa), em ordem alfabética. */
export function filtrarGlossario(glossario: TermoGlossario[], texto: string): TermoGlossario[] {
  const q = normalizar(texto);
  if (!q) return [];
  return glossario
    .filter((t) => contem([t.termo, ...t.sinonimos], q))
    .sort((a, b) => normalizar(a.termo).localeCompare(normalizar(b.termo), "pt-BR"));
}

/** IDs dos testes cujo nome ou sinônimo contém o texto (para buscar casos por teste registrado). */
export function testesQueCasam(pacote: Pick<PacoteConteudo, "testes">, texto: string): string[] {
  const q = normalizar(texto);
  if (q.length < 2) return [];
  return Object.values(pacote.testes)
    .filter((t) => contem([t.nome, ...t.sinonimos], q))
    .map((t) => t.id);
}
