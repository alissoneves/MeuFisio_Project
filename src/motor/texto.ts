import type { PacoteConteudo } from "@/conteudo/schema";

/*
 * Interpretação do texto livre por palavras-chave: função pura (sem I/O).
 */

export type CaminhoTexto = "investigar" | "avaliar" | "ambiguo" | "desconhecido";
export type ResultadoTexto = {
  caminho: CaminhoTexto;
  regioes: string[];
  lado: "direito" | "esquerdo" | null;
  diagnosticos: string[];
  preRespostas: Record<string, string>;
  /** termos casados (normalizados), na ordem de aparição, sem duplicatas */
  reconhecidos: string[];
};

/** Termos genéricos → regiões (só as que existem no pacote entram). */
const GENERICOS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["perna", ["quadril", "joelho", "tornozelo_pe"]],
  ["costas", ["toracica", "lombar"]],
  ["braco", ["ombro", "cotovelo"]],
  ["pescoco", ["cervical"]],
];

export function normalizar(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Posição da frase (palavras inteiras) no texto normalizado, ou -1. */
function posicao(textoNorm: string, termo: string): number {
  const t = normalizar(termo);
  if (!t) return -1;
  const i = ` ${textoNorm} `.indexOf(` ${t} `);
  return i;
}

type Achado = { termo: string; pos: number };

function melhor(textoNorm: string, termos: string[]): Achado | null {
  let achado: Achado | null = null;
  for (const termo of termos) {
    const pos = posicao(textoNorm, termo);
    if (pos >= 0 && (!achado || pos < achado.pos)) achado = { termo: normalizar(termo), pos };
  }
  return achado;
}

export function interpretarTexto(texto: string, pacote: PacoteConteudo): ResultadoTexto {
  const norm = normalizar(texto);
  const achados: Achado[] = [];

  // Regiões específicas (palavras_chave + nome).
  const especificas = new Map<string, number>();
  for (const [id, regiao] of Object.entries(pacote.regioes)) {
    const a = melhor(norm, [regiao.nome, ...regiao.palavras_chave]);
    if (a) {
      especificas.set(id, a.pos);
      achados.push(a);
    }
  }

  // Genéricas: ignoradas se alguma região mapeada já casou especificamente.
  const doGenerico = new Map<string, number>();
  for (const [termo, ids] of GENERICOS) {
    const pos = posicao(norm, termo);
    const existentes = ids.filter((id) => Object.hasOwn(pacote.regioes, id));
    if (pos < 0 || existentes.length === 0) continue;
    achados.push({ termo, pos });
    if (existentes.some((id) => especificas.has(id))) continue;
    for (const id of existentes) if (!doGenerico.has(id)) doGenerico.set(id, pos);
  }

  const todas = new Map(especificas);
  for (const [id, pos] of doGenerico) if (!todas.has(id)) todas.set(id, pos);
  const regioes = [...todas.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);

  // Diagnósticos (nome + sinônimos).
  const dx: Array<[string, number]> = [];
  for (const [id, d] of Object.entries(pacote.diagnosticos)) {
    const a = melhor(norm, [d.nome, ...d.sinonimos]);
    if (a) {
      dx.push([id, a.pos]);
      achados.push(a);
    }
  }
  const diagnosticos = dx.sort((a, b) => a[1] - b[1]).map(([id]) => id);

  const dir = /(^| )direit\w*( |$)/.test(norm);
  const esq = /(^| )esquerd\w*( |$)/.test(norm);
  const lado = dir && !esq ? "direito" : esq && !dir ? "esquerdo" : null;

  let caminho: CaminhoTexto;
  if (regioes.length === 1 && diagnosticos.length === 0) caminho = "investigar";
  else if (diagnosticos.length === 1 && regioes.length === 0) caminho = "avaliar";
  else if (regioes.length === 0 && diagnosticos.length === 0) caminho = "desconhecido";
  else caminho = "ambiguo";

  const preRespostas: Record<string, string> = {};
  if (caminho === "investigar" && Object.hasOwn(pacote.regioes, regioes[0])) {
    for (const p of pacote.regioes[regioes[0]].perguntas) {
      const regra = (p.pre_resposta ?? []).find(
        (r) => p.opcoes.some((o) => o.id === r.opcao) && melhor(norm, r.termos),
      );
      if (regra) preRespostas[p.id] = regra.opcao;
    }
  }

  const reconhecidos: string[] = [];
  for (const a of achados.sort((x, y) => x.pos - y.pos)) {
    if (!reconhecidos.includes(a.termo)) reconhecidos.push(a.termo);
  }

  return { caminho, regioes, lado, diagnosticos, preRespostas, reconhecidos };
}
