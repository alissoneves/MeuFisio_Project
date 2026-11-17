import { hashItem } from "./hash";
import type {
  Artigo,
  CasoExemplo,
  Diagnostico,
  Escala,
  PacoteConteudo,
  Regiao,
  Teste,
  TermoGlossario,
} from "./schema";

export type Arquivado<T> = { arquivo: string; item: T };

/** Conteúdo já validado por schema, mantendo o arquivo de origem. */
export type Analisado = {
  artigos: Record<string, Artigo>;
  testes: Arquivado<Teste>[];
  escalas: Arquivado<Escala>[];
  regioes: Arquivado<Regiao>[];
  diagnosticos: Arquivado<Diagnostico>[];
  glossario: TermoGlossario[];
  casos: Arquivado<CasoExemplo>[];
};

/**
 * Monta o pacote. Hashes são por item: itens "pai" (região, condição,
 * diagnóstico) são hasheados sem seus filhos (perguntas, condições, condutas),
 * que têm hash próprio — assim mudar um texto muda só o hash daquele item.
 * A versão é o hash do pacote inteiro (sem o campo `versao`), 12 caracteres.
 */
export function montarPacote(a: Analisado): PacoteConteudo {
  const ordenarChaves = <T>(o: Record<string, T>) =>
    Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
  const indexar = <T extends { id: string }>(l: Arquivado<T>[]) =>
    Object.fromEntries(l.map(({ item }) => [item.id, item]));

  const hashes: Record<string, string> = {};
  for (const { item: t } of a.testes) hashes[`teste:${t.id}`] = hashItem(t);
  for (const { item: e } of a.escalas) hashes[`escala:${e.id}`] = hashItem(e);
  for (const { item: r } of a.regioes) {
    const { perguntas, condicoes, ...resto } = r;
    hashes[`regiao:${r.id}`] = hashItem(resto);
    for (const p of perguntas) hashes[`pergunta:${r.id}.${p.id}`] = hashItem(p);
    for (const c of condicoes) {
      const { conduta, ...restoC } = c;
      hashes[`condicao:${r.id}.${c.id}`] = hashItem(restoC);
      for (const i of conduta) hashes[`conduta:${c.id}.${i.id}`] = hashItem(i);
    }
  }
  for (const { item: d } of a.diagnosticos) {
    const { conduta, ...restoD } = d;
    hashes[`diagnostico:${d.id}`] = hashItem(restoD);
    for (const i of conduta) hashes[`conduta:${d.id}.${i.id}`] = hashItem(i);
  }
  for (const t of a.glossario) hashes[`termo:${t.id}`] = hashItem(t);

  const semVersao = {
    artigos: ordenarChaves(a.artigos),
    testes: ordenarChaves(indexar(a.testes)),
    escalas: ordenarChaves(indexar(a.escalas)),
    regioes: ordenarChaves(indexar(a.regioes)),
    diagnosticos: ordenarChaves(indexar(a.diagnosticos)),
    glossario: a.glossario,
    hashes: ordenarChaves(hashes),
  };
  return { versao: hashItem(semVersao).slice(0, 12), ...semVersao };
}
