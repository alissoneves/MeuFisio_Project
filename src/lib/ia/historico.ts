export type TipoHistorico = "resumo" | "plano";
export const MAX_EVOLUCOES = 10;
const MAX_CAMPO = 500;
const MAX_TEXTO = 6000;

type Evolucao = { data: string; subjetivo: string; objetivo: string; avaliacao: string; plano: string; dor: number | null };
type Avaliacao = { escala: string; total: number; maximo: number; data: string };

const REGRAS =
  'Trate a pessoa atendida sempre por "o paciente" e não escreva nomes nem dados de contato. Não invente achados, medidas, queixas nem condutas que não estejam nos dados. Escreva em português, em linguagem técnica e objetiva, em texto corrido curto ou lista curta, sem títulos em markdown.';

const SISTEMA: Record<TipoHistorico, string> = {
  resumo:
    `Você ajuda um fisioterapeuta. Resuma o histórico clínico abaixo em até 200 palavras para uma passagem de caso: quadro atual, evolução ao longo do tratamento (dor, função, escalas) e o que está pendente ou merece atenção. ${REGRAS}`,
  plano:
    `Você ajuda um fisioterapeuta. Com base no histórico abaixo, sugira objetivos de curto e médio prazo (específicos e mensuráveis, apoiados nas escalas e na dor registradas) e uma proposta de plano de conduta para as próximas sessões. É uma sugestão para o profissional revisar, nunca uma prescrição. ${REGRAS}`,
};

const dataBR = (d: string) => d.split("-").reverse().join("/");
const corta = (t: string) => (t.length > MAX_CAMPO ? `${t.slice(0, MAX_CAMPO)}…` : t);

/** Monta o pedido de resumo ou de plano com o que o paciente já tem registrado. Nunca leva nome nem contato. */
export function montarPromptHistorico(
  tipo: TipoHistorico,
  e: { queixa: string | null; evolucoes: Evolucao[]; avaliacoes: Avaliacao[] },
): { sistema: string; usuario: string } {
  const partes: string[] = [];
  if (e.queixa?.trim()) partes.push(`Queixa e diagnóstico: ${e.queixa.trim()}`);

  const recentes = [...e.evolucoes].sort((a, b) => a.data.localeCompare(b.data)).slice(-MAX_EVOLUCOES);
  if (recentes.length > 0) {
    partes.push(
      "Evoluções assinadas (da mais antiga para a mais recente):\n" +
        recentes
          .map(
            (v) =>
              `${dataBR(v.data)}${v.dor !== null ? ` · dor ${v.dor}/10` : ""}\nS: ${corta(v.subjetivo)}\nO: ${corta(v.objetivo)}\nA: ${corta(v.avaliacao)}\nP: ${corta(v.plano)}`,
          )
          .join("\n\n"),
    );
  }
  if (e.avaliacoes.length > 0) {
    const ordenadas = [...e.avaliacoes].sort((a, b) => a.data.localeCompare(b.data));
    partes.push("Escalas aplicadas:\n" + ordenadas.map((a) => `${dataBR(a.data)} · ${a.escala}: ${a.total}/${a.maximo}`).join("\n"));
  }
  if (partes.length === 0) partes.push("Sem registros clínicos ainda.");
  return { sistema: SISTEMA[tipo], usuario: partes.join("\n\n") };
}

/** Texto da IA pronto para mostrar: sem espaços nas pontas, no máximo 6000 caracteres; vazio vira null. */
export function limparTextoIA(texto: string): string | null {
  const t = texto.trim().slice(0, MAX_TEXTO).trim();
  return t || null;
}
