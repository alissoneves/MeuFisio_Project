import type { AreaId, PacoteConteudo } from "@/conteudo/schema";
import type { NomeIcone } from "@/components/icones/Icone";
import type { CasoLocal } from "./tipos";
import { rotaAvaliacao, rotaInvestigacao } from "@/lib/rotas";

const DIA = 86_400_000;

export const NOMES_AREAS: Record<AreaId, string> = {
  ortopedia: "Ortopedia",
  neurologica: "Neurológica",
  cardiorrespiratoria: "Cardiorrespiratória",
  pelvica: "Pélvica",
  pediatrica: "Pediátrica",
  geriatria: "Geriatria",
};

/** "hoje", "há 1 dia", "há 12 dias", "há 3 semanas", "há 2 meses". */
export function tempoRelativo(iso: string, agora = Date.now()): string {
  const dias = Math.max(0, Math.floor((agora - new Date(iso).getTime()) / DIA));
  if (dias === 0) return "hoje";
  if (dias < 14) return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
  if (dias < 60) return `há ${Math.floor(dias / 7)} semanas`;
  const meses = Math.floor(dias / 30);
  return meses === 1 ? "há 1 mês" : `há ${meses} meses`;
}

/** Área do caso: avaliação → área do diagnóstico; investigação → ortopedia. */
export function areaDoCaso(c: CasoLocal, pacote: PacoteConteudo | null): AreaId | null {
  if (c.tipo === "investigacao") return "ortopedia";
  const d = c.diagnosticoId && pacote && Object.hasOwn(pacote.diagnosticos, c.diagnosticoId)
    ? pacote.diagnosticos[c.diagnosticoId]
    : null;
  return d?.area ?? null;
}

/** "Ombro D", "Coluna lombar" (investigação) ou nome da área (avaliação). */
export function localDoCaso(c: CasoLocal, pacote: PacoteConteudo | null): string | null {
  if (c.tipo === "investigacao") {
    if (!c.regiaoId) return null;
    const nome = pacote && Object.hasOwn(pacote.regioes, c.regiaoId) ? pacote.regioes[c.regiaoId].nome : c.regiaoId;
    const lado = c.lado === "direito" ? " D" : c.lado === "esquerdo" ? " E" : "";
    return `${nome}${lado}`;
  }
  const area = areaDoCaso(c, pacote);
  return area ? NOMES_AREAS[area] : null;
}

/** Título: hipótese final, senão diagnóstico, senão queixa. */
export function tituloDoCaso(c: CasoLocal, pacote: PacoteConteudo | null): string {
  const diag =
    c.diagnosticoId && pacote && Object.hasOwn(pacote.diagnosticos, c.diagnosticoId)
      ? pacote.diagnosticos[c.diagnosticoId].nome
      : null;
  return c.hipoteseFinal || diag || c.queixa || (c.tipo === "avaliacao" ? "Avaliação" : "Investigação");
}

/** "M, 34a" — só sexo e idade (nunca nome). */
export function fichaDoCaso(c: CasoLocal): string {
  const sexo = c.sexo === "outro" ? "Outro" : c.sexo;
  return [sexo, c.idade !== null ? `${c.idade}a` : null].filter(Boolean).join(", ");
}

export function iconeDoCaso(c: CasoLocal, pacote: PacoteConteudo | null): NomeIcone {
  return areaDoCaso(c, pacote) ?? (c.tipo === "avaliacao" ? "avaliar" : "investigar");
}

/** Rota para continuar o caso no caminho certo. */
export const rotaContinuar = (c: CasoLocal) =>
  c.tipo === "avaliacao" ? rotaAvaliacao(c.id) : rotaInvestigacao(c.id);
