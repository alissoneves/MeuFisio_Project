const FUSO = "America/Sao_Paulo";

/** "Segunda, 30 nov" no fuso de São Paulo. */
export function dataCurta(d: Date): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    weekday: "long",
    day: "numeric",
    month: "short",
  }).formatToParts(d);
  const pega = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  const dia = pega("weekday").split("-")[0];
  const semana = dia.charAt(0).toUpperCase() + dia.slice(1);
  return `${semana}, ${pega("day")} ${pega("month").replace(".", "")}`;
}

/** Idade em anos completos; `nascimento` no formato YYYY-MM-DD. */
export function idadeEm(nascimento: string, hoje: Date): number {
  const [a, m, d] = nascimento.split("-").map(Number);
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(hoje)
    .split("-")
    .map(Number);
  const [ha, hm, hd] = partes;
  return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
}
