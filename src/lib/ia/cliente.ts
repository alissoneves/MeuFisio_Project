import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** Modelo da evolução (decisão do spec: Sonnet 5.5, mais barato que o Opus e suficiente para organizar texto). */
const MODELO = "claude-sonnet-5-5";

/** Único ponto que fala com o Claude; os testes da rota trocam este módulo por um falso. */
export async function chamarClaude(p: {
  sistema: string;
  usuario: string;
}): Promise<{ texto: string; tokensEntrada: number; tokensSaida: number }> {
  const cliente = new Anthropic(); // lê ANTHROPIC_API_KEY do ambiente do servidor
  const resposta = await cliente.messages.create({
    model: MODELO,
    max_tokens: 4000,
    output_config: { effort: "low" }, // organizar texto não pede raciocínio longo: menos custo e menos espera
    system: p.sistema,
    messages: [{ role: "user", content: p.usuario }],
  });
  if (resposta.stop_reason === "refusal") throw new Error("O modelo recusou a solicitação.");
  const texto = resposta.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return { texto, tokensEntrada: resposta.usage.input_tokens, tokensSaida: resposta.usage.output_tokens };
}
