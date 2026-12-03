export const TIPOS_CAMPO = ["numero", "texto", "nota", "sim_nao"] as const;
export type TipoCampo = (typeof TIPOS_CAMPO)[number];
export type CampoModelo = { id: string; rotulo: string; tipo: TipoCampo; unidade?: string };
export type CampoPreenchido = { rotulo: string; tipo: TipoCampo; unidade?: string; valor: number | string | boolean | null };

export const MAX_CAMPOS = 20;
const MAX_ROTULO = 60;
const MAX_NOME = 60;
const MAX_UNIDADE = 20;
const ID_CAMPO = /^c[a-z0-9]{1,12}$/;
const MAX_TEXTO = 200;

type Erros = Record<string, string>;
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export function lerModelo(entrada: unknown): { ok: true; dados: { nome: string; campos: CampoModelo[] } } | { ok: false; erros: Erros } {
  const e = obj(entrada);
  const erros: Erros = {};
  const nome = texto(e.nome);
  if (!nome) erros.nome = "Informe o nome da ficha.";
  else if (nome.length > MAX_NOME) erros.nome = `Muito longo (máximo ${MAX_NOME} caracteres).`;

  const bruto = Array.isArray(e.campos) ? e.campos : [];
  if (bruto.length === 0) erros.campos = "Inclua pelo menos um campo.";
  else if (bruto.length > MAX_CAMPOS) erros.campos = `No máximo ${MAX_CAMPOS} campos.`;
  const campos: CampoModelo[] = [];
  const vistos = new Set<string>();
  // Ids estáveis: um campo que já existia guarda o id ao editar o modelo (mesmo reordenado ou renomeado), e o id de
  // um campo apagado nunca é reaproveitado. Assim um formulário aberto antes da edição não grava valor no campo errado.
  const reservados = new Map<number, string>();
  const idsEmUso = new Set<string>();
  if (!erros.campos) {
    for (const [i, item] of bruto.entries()) {
      const id = obj(item).id;
      if (typeof id === "string" && ID_CAMPO.test(id) && !idsEmUso.has(id)) {
        reservados.set(i, id);
        idsEmUso.add(id);
      }
    }
  }
  const novoId = (): string => {
    let id: string;
    do id = `c${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
    while (idsEmUso.has(id));
    idsEmUso.add(id);
    return id;
  };
  if (!erros.campos) {
    for (const [i, item] of bruto.entries()) {
      const c = obj(item);
      const rotulo = texto(c.rotulo);
      const tipo = TIPOS_CAMPO.find((t) => t === c.tipo);
      const unidade = texto(c.unidade);
      if (!rotulo || rotulo.length > MAX_ROTULO) {
        erros.campos = `O campo ${i + 1} precisa de um nome de até ${MAX_ROTULO} caracteres.`;
        break;
      }
      if (!tipo) {
        erros.campos = `Escolha o tipo do campo "${rotulo}".`;
        break;
      }
      if (unidade.length > MAX_UNIDADE) {
        erros.campos = `A unidade de "${rotulo}" passa de ${MAX_UNIDADE} caracteres.`;
        break;
      }
      if (vistos.has(rotulo.toLowerCase())) {
        erros.campos = `Há dois campos chamados "${rotulo}".`;
        break;
      }
      vistos.add(rotulo.toLowerCase());
      campos.push({ id: reservados.get(i) ?? novoId(), rotulo, tipo, ...(unidade && tipo === "numero" ? { unidade } : {}) });
    }
  }
  return Object.keys(erros).length > 0 ? { ok: false, erros } : { ok: true, dados: { nome, campos } };
}

function lerValor(campo: CampoModelo, bruto: unknown): { ok: true; valor: CampoPreenchido["valor"] } | { ok: false; erro: string } {
  if (campo.tipo === "sim_nao" && typeof bruto === "boolean") return { ok: true, valor: bruto };
  // Só texto ou número chega de um formulário honesto; qualquer outro tipo é erro, não "campo vazio".
  if (bruto !== undefined && bruto !== null && typeof bruto !== "string" && !(typeof bruto === "number" && campo.tipo !== "sim_nao" && campo.tipo !== "texto")) {
    return { ok: false, erro: "Valor inválido para este campo." };
  }
  const t = typeof bruto === "number" ? String(bruto) : texto(bruto);
  if (t === "") return { ok: true, valor: null };
  switch (campo.tipo) {
    case "texto":
      return t.length > MAX_TEXTO ? { ok: false, erro: `Muito longo (máximo ${MAX_TEXTO} caracteres).` } : { ok: true, valor: t };
    case "nota": {
      if (!/^\d{1,2}$/.test(t) || Number(t) > 10) return { ok: false, erro: "Use um número inteiro de 0 a 10." };
      return { ok: true, valor: Number(t) };
    }
    case "numero": {
      if (!/^-?\d{1,12}([.,]\d{1,3})?$/.test(t)) return { ok: false, erro: "Use um número, com até 3 casas decimais." };
      return { ok: true, valor: Number(t.replace(",", ".")) };
    }
    case "sim_nao": {
      const n = t.toLowerCase();
      if (n === "sim") return { ok: true, valor: true };
      if (n === "nao" || n === "não") return { ok: true, valor: false };
      return { ok: false, erro: "Escolha sim ou não." };
    }
  }
}

/** Valida os valores contra o modelo e devolve a cópia que fica gravada com a ficha (o modelo pode mudar depois). */
export function lerPreenchimento(
  campos: CampoModelo[],
  valores: Record<string, unknown>,
): { ok: true; copia: CampoPreenchido[] } | { ok: false; erros: Erros } {
  const erros: Erros = {};
  const copia: CampoPreenchido[] = [];
  // Valor para um campo que não existe mais: a ficha mudou depois de o formulário abrir. Recusa em vez de gravar torto.
  const ids = new Set(campos.map((c) => c.id));
  if (Object.keys(valores).some((k) => !ids.has(k))) {
    return { ok: false, erros: { _form: "A ficha foi alterada. Volte e preencha de novo." } };
  }
  for (const campo of campos) {
    const r = lerValor(campo, valores[campo.id]);
    if (!r.ok) {
      erros[campo.id] = r.erro;
      continue;
    }
    copia.push({ rotulo: campo.rotulo, tipo: campo.tipo, ...(campo.unidade ? { unidade: campo.unidade } : {}), valor: r.valor });
  }
  if (Object.keys(erros).length > 0) return { ok: false, erros };
  if (copia.every((c) => c.valor === null)) return { ok: false, erros: { _form: "Preencha pelo menos um campo." } };
  return { ok: true, copia };
}
