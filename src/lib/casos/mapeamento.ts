import type { CasoLocal, CasoSalvo } from "./tipos";

/** Linha da tabela `casos` (colunas em snake_case). */
export type LinhaCaso = Record<string, unknown>;

/** `CasoLocal` → colunas graváveis de `casos` (sem `usuario_id`, `numero`, `criado_em`). */
export function paraLinha(c: CasoLocal): LinhaCaso {
  return {
    id: c.id,
    tipo: c.tipo,
    sexo: c.sexo,
    idade: c.idade,
    queixa: c.queixa,
    regiao_id: c.regiaoId,
    lado: c.lado,
    diagnostico_id: c.diagnosticoId,
    estado: c.estado,
    resultado: c.resultado,
    versao_conteudo: c.versaoConteudo,
    status: c.status,
    principal_id: c.principalId,
    hipotese_final: c.hipoteseFinal,
    red_flag: c.redFlag,
    anotacoes: c.anotacoes,
    revisao: c.revisao,
    atualizado_em: c.atualizadoEm,
  };
}

/** Linha de `casos` → `CasoSalvo`. */
export function deLinha(l: LinhaCaso): CasoSalvo {
  return {
    id: l.id as string,
    tipo: l.tipo as CasoSalvo["tipo"],
    sexo: (l.sexo ?? null) as CasoSalvo["sexo"],
    idade: (l.idade ?? null) as number | null,
    queixa: (l.queixa ?? "") as string,
    regiaoId: (l.regiao_id ?? null) as string | null,
    lado: (l.lado ?? null) as CasoSalvo["lado"],
    diagnosticoId: (l.diagnostico_id ?? null) as string | null,
    estado: l.estado as CasoSalvo["estado"],
    resultado: l.resultado ?? null,
    versaoConteudo: l.versao_conteudo as string,
    status: l.status as CasoSalvo["status"],
    principalId: (l.principal_id ?? null) as string | null,
    hipoteseFinal: (l.hipotese_final ?? null) as string | null,
    redFlag: Boolean(l.red_flag),
    anotacoes: (l.anotacoes ?? "") as string,
    revisao: l.revisao as number,
    atualizadoEm: l.atualizado_em as string,
    numero: l.numero as number,
    criadoEm: l.criado_em as string,
  };
}
