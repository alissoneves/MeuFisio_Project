import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { z } from "zod";
import {
  ArtigosSchema,
  CasoExemploSchema,
  DiagnosticoSchema,
  EscalaSchema,
  GlossarioSchema,
  RegiaoSchema,
  TesteSchema,
  type CasoExemplo,
  type Expressao,
  type ItemConduta,
  type PacoteConteudo,
} from "./schema";
import { listarHashes, montarPacote, type Analisado, type Arquivado } from "./pacote";

/** Arquivos YAML já lidos: caminho relativo (com "/") -> conteúdo parseado. */
export type BaseBruta = { arquivos: Record<string, unknown>; errosLeitura: string[] };

export type OpcoesValidacao = {
  /** Injetada pela Task 4: devolve mensagem de erro, ou null se o caso bate com `espera`. */
  avaliarCasoExemplo?: (c: CasoExemplo, pacote: PacoteConteudo) => string | null;
};

export function lerBase(dir: string): BaseBruta {
  const arquivos: Record<string, unknown> = {};
  const errosLeitura: string[] = [];
  const andar = (rel: string) => {
    const abs = rel ? join(dir, rel) : dir;
    if (!existsSync(abs)) return;
    for (const nome of readdirSync(abs).sort()) {
      const relNome = rel ? `${rel}/${nome}` : nome;
      if (statSync(join(dir, relNome)).isDirectory()) andar(relNome);
      else if (/\.ya?ml$/.test(nome)) {
        try {
          arquivos[relNome] = parse(readFileSync(join(dir, relNome), "utf8"));
        } catch (e) {
          errosLeitura.push(`${relNome}: YAML inválido: ${(e as Error).message.split("\n")[0]}`);
        }
      }
    }
  };
  andar("");
  return { arquivos, errosLeitura };
}

/* ---------- pergunta inalcançável ---------- */

const OUTRA = "\u0000outra"; // "não respondida / opção não citada"
const LIMITE_COMBINACOES = 200_000;

function coletar(e: Expressao, out: Map<string, Set<string>>): void {
  if ("resposta" in e) {
    const s = out.get(e.resposta.pergunta) ?? new Set<string>();
    e.resposta.em.forEach((o) => s.add(o));
    out.set(e.resposta.pergunta, s);
  } else if ("todas" in e) e.todas.forEach((x) => coletar(x, out));
  else if ("alguma" in e) e.alguma.forEach((x) => coletar(x, out));
  else coletar(e.nao, out);
}

function avaliar(e: Expressao, resp: Map<string, string>): boolean {
  if ("resposta" in e) return e.resposta.em.includes(resp.get(e.resposta.pergunta) ?? OUTRA);
  if ("todas" in e) return e.todas.every((x) => avaliar(x, resp));
  if ("alguma" in e) return e.alguma.some((x) => avaliar(x, resp));
  return !avaliar(e.nao, resp);
}

/**
 * Uma expressão é satisfazível se existe uma atribuição de respostas às
 * perguntas ANTERIORES que a torna verdadeira. Só as perguntas citadas na
 * expressão importam, e de cada uma só importa quais das opções citadas ela
 * recebeu (ou "outra", que cobre não respondida/opção não citada). Logo a busca
 * é um produto cartesiano sobre (opções citadas existentes + 1) por pergunta
 * citada — exaustivo e exato. Perguntas citadas que não estão antes, e opções
 * inexistentes, nunca casam. Acima de LIMITE_COMBINACOES assume-se satisfazível
 * (conservador: não acusa erro falso).
 */
export function satisfazivel(e: Expressao, anteriores: Map<string, Set<string>>): boolean {
  const citadas = new Map<string, Set<string>>();
  coletar(e, citadas);
  const vars = [...citadas.keys()].map((p) => {
    const existentes = anteriores.get(p);
    const dom = existentes ? [...citadas.get(p)!].filter((o) => existentes.has(o)) : [];
    return { p, dom: [...dom, OUTRA] };
  });
  let total = 1;
  for (const v of vars) {
    total *= v.dom.length;
    if (total > LIMITE_COMBINACOES) return true;
  }
  const resp = new Map<string, string>();
  const rec = (i: number): boolean => {
    if (i === vars.length) return avaliar(e, resp);
    for (const o of vars[i].dom) {
      resp.set(vars[i].p, o);
      if (rec(i + 1)) return true;
    }
    return false;
  };
  return rec(0);
}

function perguntasCitadas(e: Expressao, out: Set<string>): void {
  const m = new Map<string, Set<string>>();
  coletar(e, m);
  m.forEach((_, p) => out.add(p));
}

/* ---------- validação ---------- */

function somaMax(itens: { opcoes: { valor: number }[] }[]): number {
  return itens.reduce((s, i) => s + Math.max(...i.opcoes.map((o) => o.valor)), 0);
}

export function validarDados(base: BaseBruta, opts: OpcoesValidacao = {}): { erros: string[] } {
  const erros: string[] = [...base.errosLeitura];
  const erro = (arq: string, id: string | null, msg: string) =>
    erros.push(`${arq}${id ? ` [${id}]` : ""}: ${msg}`);

  const invalidos = new Set<string>();
  const parseCom = <S extends z.ZodType>(arq: string, schema: S, dados: unknown): z.infer<S> | null => {
    const r = schema.safeParse(dados);
    if (r.success) return r.data;
    const id = (dados as { id?: unknown } | null)?.id;
    // arquivo com schema inválido: lembra o ID para não gerar "referência inexistente" em cascata
    if (typeof id === "string") invalidos.add(id);
    for (const issue of r.error.issues) {
      const caminho = issue.path.length ? `${issue.path.join(".")}: ` : "";
      erro(arq, typeof id === "string" ? id : null, `schema: ${caminho}${issue.message}`);
    }
    return null;
  };

  // 1. Schema por arquivo
  const a: Analisado = {
    artigos: {},
    testes: [],
    escalas: [],
    regioes: [],
    diagnosticos: [],
    glossario: [],
    casos: [],
  };
  const pasta = (arq: string) => arq.split("/")[0];
  for (const [arq, dados] of Object.entries(base.arquivos)) {
    if (arq === "artigos.yaml") {
      a.artigos = parseCom(arq, ArtigosSchema, dados ?? {}) ?? {};
    } else if (arq === "glossario.yaml") {
      a.glossario = parseCom(arq, GlossarioSchema, dados ?? []) ?? [];
    } else if (pasta(arq) === "testes") {
      const t = parseCom(arq, TesteSchema, dados);
      if (t) a.testes.push({ arquivo: arq, item: t });
    } else if (pasta(arq) === "escalas") {
      const e = parseCom(arq, EscalaSchema, dados);
      if (e) a.escalas.push({ arquivo: arq, item: e });
    } else if (pasta(arq) === "investigar") {
      const r = parseCom(arq, RegiaoSchema, dados);
      if (r) a.regioes.push({ arquivo: arq, item: r });
    } else if (pasta(arq) === "avaliar") {
      const d = parseCom(arq, DiagnosticoSchema, dados);
      if (d) a.diagnosticos.push({ arquivo: arq, item: d });
    } else if (pasta(arq) === "casos-exemplo") {
      const c = parseCom(arq, CasoExemploSchema, dados);
      if (c) a.casos.push({ arquivo: arq, item: c });
    } else {
      erro(arq, null, "arquivo fora das pastas conhecidas (testes, escalas, investigar, avaliar, casos-exemplo)");
    }
  }

  // 2. IDs duplicados
  const duplicados = (tipo: string, itens: { arquivo: string; id: string }[]) => {
    const vistos = new Map<string, string>();
    for (const { arquivo, id } of itens) {
      const anterior = vistos.get(id);
      if (anterior !== undefined) erro(arquivo, id, `ID duplicado em ${tipo} (já definido em ${anterior})`);
      else vistos.set(id, arquivo);
    }
  };
  const com = <T extends { id: string }>(l: Arquivado<T>[]) =>
    l.map((x) => ({ arquivo: x.arquivo, id: x.item.id }));
  duplicados("testes", com(a.testes));
  duplicados("escalas", com(a.escalas));
  duplicados("regiões", com(a.regioes));
  duplicados("diagnósticos", com(a.diagnosticos));
  duplicados("glossário", a.glossario.map((t) => ({ arquivo: "glossario.yaml", id: t.id })));

  const regioes = new Map(a.regioes.map((x) => [x.item.id, x.item]));
  const testes = new Map(a.testes.map((x) => [x.item.id, x.item]));
  const escalas = new Map(a.escalas.map((x) => [x.item.id, x.item]));
  const pmidsOk = (arq: string, dono: string, conduta: ItemConduta[]) => {
    duplicados(`condutas de ${dono}`, conduta.map((c) => ({ arquivo: arq, id: c.id })));
    for (const c of conduta) {
      if (c.pmids.length === 0) erro(arq, c.id, `conduta sem PMID (em ${dono})`);
      for (const p of c.pmids)
        if (!(p in a.artigos)) erro(arq, c.id, `PMID ${p} não existe em artigos.yaml (em ${dono})`);
    }
  };

  // 3. Testes
  for (const { arquivo, item: t } of a.testes) {
    const regiao = regioes.get(t.regiao);
    if (!regiao) {
      if (!invalidos.has(t.regiao)) erro(arquivo, t.id, `região inexistente: ${t.regiao}`);
      continue;
    }
    const condicoes = new Set(regiao.condicoes.map((c) => c.id));
    for (const lado of ["positivo", "negativo"] as const)
      for (const c of Object.keys(t.pesos[lado]))
        if (!condicoes.has(c)) erro(arquivo, t.id, `peso (${lado}) cita condição inexistente na região ${t.regiao}: ${c}`);
  }

  // 4. Escalas
  for (const { arquivo, item: e } of a.escalas) {
    if (e.licenca === "protegida" && e.itens) erro(arquivo, e.id, "escala protegida não pode ter itens");
    if (e.licenca === "protegida" && !e.fonte_licenca)
      erro(arquivo, e.id, "escala protegida exige fonte_licenca (quem detém os direitos)");
    if (e.licenca === "livre") {
      if (!e.itens || e.itens.length === 0) erro(arquivo, e.id, "escala livre exige itens");
      if (!e.fonte_licenca) erro(arquivo, e.id, "escala livre exige fonte_licenca");
    }
    if (e.itens) duplicados(`itens da escala ${e.id}`, e.itens.map((i) => ({ arquivo, id: i.id })));
    const faixas = [...e.faixas].sort((x, y) => x.min - y.min);
    faixas.forEach((f) => {
      if (f.min > f.max) erro(arquivo, e.id, `faixa invertida: ${f.min}–${f.max}`);
    });
    if (faixas[0].min !== 0) erro(arquivo, e.id, `faixas devem começar em 0 (começam em ${faixas[0].min})`);
    for (let i = 1; i < faixas.length; i++) {
      const esperado = faixas[i - 1].max + 1;
      if (faixas[i].min !== esperado)
        erro(
          arquivo,
          e.id,
          `faixas ${faixas[i - 1].min}–${faixas[i - 1].max} e ${faixas[i].min}–${faixas[i].max} ${faixas[i].min > esperado ? "deixam buraco" : "se sobrepõem"}`,
        );
    }
    if (e.licenca === "livre" && e.itens && e.itens.length > 0) {
      const total = somaMax(e.itens);
      const ultimo = faixas[faixas.length - 1].max;
      if (ultimo !== total) erro(arquivo, e.id, `faixas terminam em ${ultimo}, mas o total máximo é ${total}`);
    }
  }

  // 5. Regiões
  for (const { arquivo, item: r } of a.regioes) {
    duplicados(`perguntas de ${r.id}`, r.perguntas.map((p) => ({ arquivo, id: p.id })));
    duplicados(`condições de ${r.id}`, r.condicoes.map((c) => ({ arquivo, id: c.id })));
    const condicoes = new Set(r.condicoes.map((c) => c.id));
    const todasPerguntas = new Map(r.perguntas.map((p) => [p.id, new Set(p.opcoes.map((o) => o.id))]));

    for (const c of r.condicoes) {
      if (c.testes.length === 0) erro(arquivo, c.id, "condição sem teste");
      for (const t of c.testes)
        if (!testes.has(t) && !invalidos.has(t)) erro(arquivo, c.id, `teste referenciado não existe: ${t}`);
      if (c.conduta.length === 0) erro(arquivo, c.id, "condição sem conduta");
      pmidsOk(arquivo, c.id, c.conduta);
    }

    const anteriores = new Map<string, Set<string>>();
    for (const p of r.perguntas) {
      duplicados(`opções de ${p.id}`, p.opcoes.map((o) => ({ arquivo, id: o.id })));
      for (const o of p.opcoes)
        for (const c of Object.keys(o.pesos))
          if (!condicoes.has(c)) erro(arquivo, p.id, `peso da opção ${o.id} cita condição inexistente: ${c}`);
      for (const pr of p.pre_resposta ?? [])
        if (!todasPerguntas.get(p.id)!.has(pr.opcao))
          erro(arquivo, p.id, `pre_resposta cita opção inexistente: ${pr.opcao}`);

      if (p.mostrar_se) {
        const citadas = new Set<string>();
        perguntasCitadas(p.mostrar_se, citadas);
        const desconhecidas = [...citadas].filter((q) => !todasPerguntas.has(q));
        for (const q of desconhecidas) erro(arquivo, p.id, `mostrar_se cita pergunta inexistente: ${q}`);
        if (desconhecidas.length === 0 && !satisfazivel(p.mostrar_se, anteriores))
          erro(arquivo, p.id, "pergunta inalcançável: nenhuma combinação das respostas anteriores satisfaz mostrar_se");
      }
      anteriores.set(p.id, todasPerguntas.get(p.id)!);
    }
  }

  // 6. Diagnósticos
  for (const { arquivo, item: d } of a.diagnosticos) {
    duplicados(`etapas de ${d.id}`, d.etapas.map((e) => ({ arquivo, id: e.id })));
    for (const et of d.etapas)
      if (et.tipo === "escala" && !escalas.has(et.escala) && !invalidos.has(et.escala))
        erro(arquivo, d.id, `etapa ${et.id} cita escala inexistente: ${et.escala}`);
    pmidsOk(arquivo, d.id, d.conduta);
  }

  // 7. Casos de exemplo
  for (const { arquivo, item: c } of a.casos)
    if (!regioes.has(c.regiao)) erro(arquivo, null, `região inexistente: ${c.regiao}`);

  if (erros.length === 0) {
    const vistas = new Set<string>();
    for (const [chave] of listarHashes(a)) {
      if (vistas.has(chave)) erro("(base)", null, `chave de hash duplicada: ${chave}`);
      vistas.add(chave);
    }
  }

  if (opts.avaliarCasoExemplo && erros.length === 0) {
    const pacote = montarPacote(a);
    for (const { arquivo, item: c } of a.casos) {
      const msg = opts.avaliarCasoExemplo(c, pacote);
      if (msg) erro(arquivo, null, `caso de exemplo não bate com o esperado: ${msg}`);
    }
  }

  return { erros };
}

export function validarBase(dir: string, opts: OpcoesValidacao = {}): { erros: string[] } {
  return validarDados(lerBase(dir), opts);
}

/** Uso interno do compilador: valida e devolve o conteúdo analisado (ou lança). */
export function analisarDados(base: BaseBruta): Analisado {
  const { erros } = validarDados(base);
  if (erros.length > 0) throw new Error(`Base de conteúdo inválida:\n${erros.join("\n")}`);
  return analisarSemValidar(base);
}

function analisarSemValidar(base: BaseBruta): Analisado {
  const a: Analisado = { artigos: {}, testes: [], escalas: [], regioes: [], diagnosticos: [], glossario: [], casos: [] };
  for (const [arq, dados] of Object.entries(base.arquivos)) {
    const p = arq.split("/")[0];
    if (arq === "artigos.yaml") a.artigos = ArtigosSchema.parse(dados ?? {});
    else if (arq === "glossario.yaml") a.glossario = GlossarioSchema.parse(dados ?? []);
    else if (p === "testes") a.testes.push({ arquivo: arq, item: TesteSchema.parse(dados) });
    else if (p === "escalas") a.escalas.push({ arquivo: arq, item: EscalaSchema.parse(dados) });
    else if (p === "investigar") a.regioes.push({ arquivo: arq, item: RegiaoSchema.parse(dados) });
    else if (p === "avaliar") a.diagnosticos.push({ arquivo: arq, item: DiagnosticoSchema.parse(dados) });
    else if (p === "casos-exemplo") a.casos.push({ arquivo: arq, item: CasoExemploSchema.parse(dados) });
  }
  return a;
}
