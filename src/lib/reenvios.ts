import { somarDias } from "@/lib/agenda";

export const INTERVALOS_REENVIO = [7, 14, 30] as const;

/** Data do próximo lembrete: hoje mais o intervalo escolhido. */
export function proximaData(hoje: string, intervalo: number): string {
  return somarDias(hoje, intervalo);
}

/** O lembrete aparece em Hoje no próprio dia e continua aparecendo até ser cumprido. */
export function lembreteVencido(proximoEm: string, hoje: string): boolean {
  return proximoEm <= hoje;
}
