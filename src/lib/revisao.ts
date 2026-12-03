import { AREAS, type PacoteConteudo } from "@/conteudo/schema";
import { NOMES_AREAS } from "@/lib/casos/apresentacao";
import { rotaNovaAvaliacao, rotaNovaInvestigacao } from "@/lib/rotas";

const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS_YOUTUBE = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const HOSTS_NOCOOKIE = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);

/** Id do vídeo para links do YouTube (watch, youtu.be, shorts, embed, nocookie); outros domínios → null. */
export function extrairIdYoutube(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  const partes = u.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host === "youtu.be") id = partes[0] ?? null;
  else if (HOSTS_YOUTUBE.has(host)) {
    if (partes[0] === "watch") id = u.searchParams.get("v");
    else if (partes[0] === "shorts" || partes[0] === "embed") id = partes[1] ?? null;
  } else if (HOSTS_NOCOOKIE.has(host) && partes[0] === "embed") id = partes[1] ?? null;
  return id && ID_YOUTUBE.test(id) ? id : null;
}

export type ItemPendente = { item: string; rotulo: string; hash: string; href: string | null };
export type GrupoRevisao = {
  chave: string;
  rotulo: string;
  revisados: number;
  total: number;
  pendentes: ItemPendente[];
};

const GERAIS: Record<string, string> = {
  "geral:escalas": "Escalas",
  "geral:glossario": "Glossário",
  "geral:testes": "Testes sem região",
  "geral:outros": "Outros",
};

/** Grupo (região, área ou geral), rótulo legível e tela onde o item aparece. */
function classificar(item: string, p: PacoteConteudo): { grupo: string; rotulo: string; href: string | null } {
  const i = item.indexOf(":");
  const tipo = i >= 0 ? item.slice(0, i) : item;
  const resto = i >= 0 ? item.slice(i + 1) : "";
  const partes = resto.split(".");
  const tem = <T,>(o: Record<string, T>, k: string | undefined): k is string => !!k && Object.hasOwn(o, k);
  const investigar = (r: string) => rotaNovaInvestigacao({ regiao: r });
  const avaliar = (d: string) => rotaNovaAvaliacao(d);

  if (tipo === "regiao" && tem(p.regioes, resto))
    return { grupo: `regiao:${resto}`, rotulo: `Região: ${p.regioes[resto].nome}`, href: investigar(resto) };
  if ((tipo === "pergunta" || tipo === "condicao") && tem(p.regioes, partes[0])) {
    const r = p.regioes[partes[0]];
    const rotulo =
      tipo === "pergunta"
        ? (r.perguntas.find((x) => x.id === partes[1])?.texto ?? item)
        : `Condição: ${r.condicoes.find((x) => x.id === partes[1])?.nome ?? partes[1]}`;
    return { grupo: `regiao:${r.id}`, rotulo, href: investigar(r.id) };
  }
  if (tipo === "conduta" && partes.length === 3 && tem(p.regioes, partes[0])) {
    const c = p.regioes[partes[0]].condicoes.find((x) => x.id === partes[1]);
    const desc = c?.conduta.find((x) => x.id === partes[2])?.descricao ?? partes[2];
    return { grupo: `regiao:${partes[0]}`, rotulo: `Conduta: ${desc}`, href: investigar(partes[0]) };
  }
  if (tipo === "conduta" && partes.length === 2 && tem(p.diagnosticos, partes[0])) {
    const d = p.diagnosticos[partes[0]];
    const desc = d.conduta.find((x) => x.id === partes[1])?.descricao ?? partes[1];
    return { grupo: `area:${d.area}`, rotulo: `Conduta: ${desc}`, href: avaliar(d.id) };
  }
  if (tipo === "diagnostico" && tem(p.diagnosticos, resto)) {
    const d = p.diagnosticos[resto];
    return { grupo: `area:${d.area}`, rotulo: `Diagnóstico: ${d.nome}`, href: avaliar(d.id) };
  }
  if (tipo === "teste" && tem(p.testes, resto)) {
    const t = p.testes[resto];
    return tem(p.regioes, t.regiao)
      ? { grupo: `regiao:${t.regiao}`, rotulo: `Teste: ${t.nome}`, href: investigar(t.regiao) }
      : { grupo: "geral:testes", rotulo: `Teste: ${t.nome}`, href: null };
  }
  if (tipo === "escala" && tem(p.escalas, resto))
    return { grupo: "geral:escalas", rotulo: `Escala: ${p.escalas[resto].nome}`, href: null };
  if (tipo === "termo") {
    const t = p.glossario.find((x) => x.id === resto);
    return { grupo: "geral:glossario", rotulo: `Termo: ${t?.termo ?? resto}`, href: `/glossario#termo-${resto}` };
  }
  return { grupo: "geral:outros", rotulo: item, href: null };
}

/**
 * Progresso da revisão sobre os `hashes` do pacote atual: item revisado só se o
 * hash salvo em `revisoes` é igual ao atual (conteúdo mudou → volta a pendente).
 */
export function progressoRevisao(pacote: PacoteConteudo, revisoes: Record<string, string>) {
  const grupos = new Map<string, GrupoRevisao>();
  const rotuloGrupo = (chave: string) => {
    const [t, id] = chave.split(":");
    if (t === "regiao") return pacote.regioes[id]?.nome ?? id;
    if (t === "area") return NOMES_AREAS[id as keyof typeof NOMES_AREAS] ?? id;
    return GERAIS[chave] ?? chave;
  };
  for (const [item, hash] of Object.entries(pacote.hashes)) {
    const c = classificar(item, pacote);
    const g = grupos.get(c.grupo) ?? { chave: c.grupo, rotulo: rotuloGrupo(c.grupo), revisados: 0, total: 0, pendentes: [] };
    g.total++;
    if (Object.hasOwn(revisoes, item) && revisoes[item] === hash) g.revisados++;
    else g.pendentes.push({ item, rotulo: c.rotulo, hash, href: c.href });
    grupos.set(c.grupo, g);
  }
  const ordem = [
    ...Object.keys(pacote.regioes).map((r) => `regiao:${r}`),
    ...AREAS.map((a) => `area:${a}`),
    ...Object.keys(GERAIS),
  ];
  const lista = [...grupos.values()].sort((a, b) => ordem.indexOf(a.chave) - ordem.indexOf(b.chave));

  /** % revisado de `regiao:<id>` ou `area:<id>` (ortopedia inclui as regiões); null sem itens. */
  function percentual(chave: string): number | null {
    const incluidos = lista.filter(
      (g) => g.chave === chave || (chave === "area:ortopedia" && g.chave.startsWith("regiao:")),
    );
    const total = incluidos.reduce((s, g) => s + g.total, 0);
    if (total === 0) return null;
    return Math.floor((incluidos.reduce((s, g) => s + g.revisados, 0) / total) * 100);
  }

  return { grupos: lista, percentual };
}
