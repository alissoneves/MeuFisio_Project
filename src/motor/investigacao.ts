import type {
  Artigo,
  CasoExemplo,
  ItemConduta,
  PacoteConteudo,
  Pergunta,
  Regiao,
  Teste,
} from "@/conteudo/schema";
import { avaliarExpressao } from "./expressao";

/*
 * Motor determinístico de investigação: funções puras (sem I/O, relógio ou
 * aleatoriedade). Mesmas entradas → mesmas saídas.
 */

export type ResultadoTeste = "positivo" | "negativo" | "nao_realizado";
export type EstadoInvestigacao = {
  regiaoId: string;
  lado: "direito" | "esquerdo" | "central" | null;
  /** perguntaId → opcaoId */
  respostas: Record<string, string>;
  /** testeId → resultado */
  testes: Record<string, ResultadoTeste>;
  /** `perguntaId.opcaoId` dos red flags já confirmados pelo estudante */
  alertasVistos: string[];
  /** o estudante pediu o resultado */
  encerrado: boolean;
};
export type NivelHipotese = "alta" | "media" | "baixa";
export type Hipotese = { condicaoId: string; nome: string; nivel: NivelHipotese; pontos: number };
/** `aviso: true` = pede atenção antes de seguir, mas não encaminha (não é red flag). */
export type Alerta = { chave: string; motivo: string; orientacao: string; aviso?: true };
export type PassoInvestigacao =
  | { tipo: "pergunta"; pergunta: Pergunta }
  | { tipo: "alerta"; alerta: Alerta }
  | { tipo: "testes"; testes: Teste[] }
  | { tipo: "resultado" };
export type CondutaHipotese = {
  condicaoId: string;
  itens: (ItemConduta & { artigos: Artigo[] })[];
};
export type ResultadoInvestigacao = {
  hipoteses: Hipotese[];
  alertas: Alerta[];
  conduta: CondutaHipotese[];
  encaminhar: boolean;
  dadosInsuficientes: boolean;
};

const MAX_HIPOTESES = 5;
const MAX_TESTES = 3;

function regiaoDe(estado: EstadoInvestigacao, pacote: PacoteConteudo): Regiao {
  const r = pacote.regioes[estado.regiaoId];
  if (!r) throw new Error(`Região inexistente: ${estado.regiaoId}`);
  return r;
}

function maximo(pontos: Record<string, number>): number {
  const valores = Object.values(pontos);
  return valores.length > 0 ? Math.max(...valores) : 0;
}

/**
 * Respostas que valem agora: percorre as perguntas na ordem do YAML e mantém a
 * resposta só se `mostrar_se` é verdadeiro frente às respostas efetivas já
 * mantidas. Respostas de perguntas ocultas ficam no estado (voltam a valer se a
 * resposta anterior for revertida), mas não pontuam, não geram alerta e não
 * contam como respondidas.
 */
export function respostasEfetivas(regiao: Regiao, respostas: Record<string, string>): Record<string, string> {
  const efetivas: Record<string, string> = {};
  for (const p of regiao.perguntas)
    if (p.id in respostas && avaliarExpressao(p.mostrar_se, efetivas)) efetivas[p.id] = respostas[p.id];
  return efetivas;
}

/** Remove respostas cuja pergunta/opção não existe mais e testes inexistentes. Não muta a entrada. */
export function limparOrfaos(
  estado: EstadoInvestigacao,
  pacote: PacoteConteudo,
): { estado: EstadoInvestigacao; removidos: number } {
  const regiao = regiaoDe(estado, pacote);
  let removidos = 0;
  const respostas: Record<string, string> = {};
  for (const [perguntaId, opcaoId] of Object.entries(estado.respostas)) {
    const pergunta = regiao.perguntas.find((p) => p.id === perguntaId);
    if (pergunta?.opcoes.some((o) => o.id === opcaoId)) respostas[perguntaId] = opcaoId;
    else removidos++;
  }
  const testes: Record<string, ResultadoTeste> = {};
  for (const [testeId, resultado] of Object.entries(estado.testes)) {
    if (testeId in pacote.testes) testes[testeId] = resultado;
    else removidos++;
  }
  return { estado: { ...estado, respostas, testes }, removidos };
}

/** Soma os pesos das opções respondidas e dos testes realizados. Toda condição da região aparece (0 se sem pontos). */
export function pontuar(estado: EstadoInvestigacao, pacote: PacoteConteudo): Record<string, number> {
  const regiao = regiaoDe(estado, pacote);
  const pontos: Record<string, number> = Object.fromEntries(regiao.condicoes.map((c) => [c.id, 0]));
  const somar = (pesos: Record<string, number>) => {
    for (const [condicaoId, peso] of Object.entries(pesos))
      if (condicaoId in pontos) pontos[condicaoId] += peso;
  };
  const respostas = respostasEfetivas(regiao, estado.respostas);
  for (const p of regiao.perguntas) {
    const opcao = p.opcoes.find((o) => o.id === respostas[p.id]);
    if (opcao) somar(opcao.pesos);
  }
  for (const [testeId, resultado] of Object.entries(estado.testes)) {
    const teste = pacote.testes[testeId];
    if (teste && resultado !== "nao_realizado") somar(teste.pesos[resultado]);
  }
  return pontos;
}

/**
 * Ordena por pontos (desempate: ordem no YAML) e classifica relativo ao máximo:
 * alta ≥ 75% do máximo; média ≥ 40% e > 0; senão baixa. Máximo ≤ 0 → todas baixa.
 */
export function classificar(pontos: Record<string, number>, regiao: Regiao): Hipotese[] {
  const max = maximo(pontos);
  const nivel = (p: number): NivelHipotese => {
    if (max <= 0) return "baixa";
    if (p >= 0.75 * max) return "alta";
    if (p >= 0.4 * max && p > 0) return "media";
    return "baixa";
  };
  return regiao.condicoes
    .map((c, ordem) => ({ c, ordem, p: pontos[c.id] ?? 0 }))
    .sort((a, b) => b.p - a.p || a.ordem - b.ordem)
    .slice(0, MAX_HIPOTESES)
    .map(({ c, p }) => ({ condicaoId: c.id, nome: c.nome, nivel: nivel(p), pontos: p }));
}

/** Red flags e avisos das respostas efetivas, na ordem das perguntas no YAML. */
function alertasDe(estado: EstadoInvestigacao, regiao: Regiao): Alerta[] {
  const respostas = respostasEfetivas(regiao, estado.respostas);
  const out: Alerta[] = [];
  for (const p of regiao.perguntas) {
    const opcao = p.opcoes.find((o) => o.id === respostas[p.id]);
    if (opcao?.red_flag) out.push({ chave: `${p.id}.${opcao.id}`, ...opcao.red_flag });
    else if (opcao?.aviso) out.push({ chave: `${p.id}.${opcao.id}`, ...opcao.aviso, aviso: true });
  }
  return out;
}

const redFlags = (alertas: Alerta[]) => alertas.filter((a) => !a.aviso);

/** Testes ainda não registrados das condições alta/média (ou de todas, se não houver), no máximo 3. */
function testesSugeridos(estado: EstadoInvestigacao, pacote: PacoteConteudo, regiao: Regiao): Teste[] {
  const hipoteses = classificar(pontuar(estado, pacote), regiao);
  const relevantes = hipoteses.filter((h) => h.nivel !== "baixa").map((h) => h.condicaoId);
  const condicoes = relevantes.length > 0 ? relevantes : regiao.condicoes.map((c) => c.id);
  const out: Teste[] = [];
  for (const condicaoId of condicoes) {
    const condicao = regiao.condicoes.find((c) => c.id === condicaoId)!;
    for (const testeId of condicao.testes) {
      const teste = pacote.testes[testeId];
      if (!teste || testeId in estado.testes || out.includes(teste)) continue;
      out.push(teste);
      if (out.length === MAX_TESTES) return out;
    }
  }
  return out;
}

export function proximoPasso(estado: EstadoInvestigacao, pacote: PacoteConteudo): PassoInvestigacao {
  const regiao = regiaoDe(estado, pacote);
  const alertas = alertasDe(estado, regiao);
  const alerta = alertas.find((a) => !estado.alertasVistos.includes(a.chave));
  if (alerta) return { tipo: "alerta", alerta };
  if (!estado.encerrado) {
    const respostas = respostasEfetivas(regiao, estado.respostas);
    const pergunta = regiao.perguntas.find(
      (p) => !(p.id in respostas) && avaliarExpressao(p.mostrar_se, respostas),
    );
    if (pergunta) return { tipo: "pergunta", pergunta };
    // Com sinal de alerta, o caminho é encaminhar: testes provocativos podem ser contraindicados.
    if (redFlags(alertas).length > 0) return { tipo: "resultado" };
    const testes = testesSugeridos(estado, pacote, regiao);
    if (testes.length > 0) return { tipo: "testes", testes };
  }
  return { tipo: "resultado" };
}

export function resultadoInvestigacao(
  estado: EstadoInvestigacao,
  pacote: PacoteConteudo,
): ResultadoInvestigacao {
  const regiao = regiaoDe(estado, pacote);
  const pontos = pontuar(estado, pacote);
  const max = maximo(pontos);
  const hipoteses = classificar(pontos, regiao);
  const alertas = redFlags(alertasDe(estado, regiao));
  const encaminhar = alertas.length > 0;

  let comConduta: Hipotese[] = [];
  if (!encaminhar) {
    comConduta = hipoteses.filter((h) => h.nivel === "alta");
    if (comConduta.length === 0 && max > 0) comConduta = hipoteses.slice(0, 1);
  }
  const conduta = comConduta.map((h) => {
    const condicao = regiao.condicoes.find((c) => c.id === h.condicaoId)!;
    return {
      condicaoId: h.condicaoId,
      itens: condicao.conduta.map((item) => ({
        ...item,
        artigos: item.pmids.flatMap((pmid) => (pmid in pacote.artigos ? [pacote.artigos[pmid]] : [])),
      })),
    };
  });

  return { hipoteses, alertas, conduta, encaminhar, dadosInsuficientes: max <= 0 };
}

/** Confere um caso de exemplo da base: null se bate com `espera`, senão a mensagem do problema. */
export function avaliarCasoExemplo(c: CasoExemplo, pacote: PacoteConteudo): string | null {
  if (!(c.regiao in pacote.regioes)) return `região inexistente: ${c.regiao}`;
  const estado: EstadoInvestigacao = {
    regiaoId: c.regiao,
    lado: null,
    respostas: c.respostas,
    testes: c.testes,
    alertasVistos: [],
    encerrado: true,
  };
  const { estado: limpo, removidos } = limparOrfaos(estado, pacote);
  if (removidos > 0) {
    const orfaos = [
      ...Object.keys(c.respostas).filter((p) => !(p in limpo.respostas)).map((p) => `resposta ${p}: ${c.respostas[p]}`),
      ...Object.keys(c.testes).filter((t) => !(t in limpo.testes)).map((t) => `teste ${t}`),
    ];
    return `cita itens inexistentes (${orfaos.join(", ")})`;
  }

  const resultado = resultadoInvestigacao(estado, pacote);
  if (resultado.encaminhar !== (c.espera.encaminhar ?? false))
    return resultado.encaminhar
      ? `o caso tem sinal de alerta (${resultado.alertas.map((a) => a.chave).join(", ")}): declare espera.encaminhar: true`
      : "espera.encaminhar: true, mas o caso não tem sinal de alerta";
  const primeira = resultado.hipoteses[0];
  if (!primeira) return "nenhuma hipótese gerada";
  if (primeira.condicaoId !== c.espera.primeira || primeira.nivel !== c.espera.nivel)
    return `esperava ${c.espera.primeira} (${c.espera.nivel}), obteve ${primeira.condicaoId} (${primeira.nivel})`;
  return null;
}
