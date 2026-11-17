export interface ResultadoTap {
  plano: number | null;
  ok: number;
  falhas: string[];
  problemas: string[];
}

/** Interpreta linhas TAP do pgTAP; `problemas` vazio significa sucesso. */
export function analisarTap(linhas: string[]): ResultadoTap {
  let plano: number | null = null;
  let ok = 0;
  const falhas: string[] = [];
  for (const linha of linhas) {
    const plan = /^1\.\.(\d+)/.exec(linha);
    if (plan) plano = Number(plan[1]);
    else if (linha.startsWith("not ok")) falhas.push(linha);
    else if (linha.startsWith("ok")) ok++;
  }
  const problemas: string[] = [];
  if (falhas.length > 0) problemas.push(`${falhas.length} teste(s) falharam`);
  if (plano === null) problemas.push("plano ausente");
  else if (plano !== ok + falhas.length)
    problemas.push(`plano ${plano} difere de ${ok + falhas.length} teste(s) executados`);
  return { plano, ok, falhas, problemas };
}
