import type { Artigo, Diagnostico, Etapa, ItemConduta, PacoteConteudo } from "@/conteudo/schema";
import { calcularEscala } from "./escalas";

/* Funções puras: sem I/O, relógio ou aleatoriedade. */

export type EstadoAvaliacao = {
  diagnosticoId: string;
  etapas: Record<
    string,
    {
      checklist?: Record<string, boolean>;
      escala?: Record<string, number>;
      medida?: number | null;
      observacao?: string;
    }
  >;
  concluido: boolean;
};
export type StatusEtapa = "feita" | "atual" | "pendente";

function diagnosticoDe(estado: EstadoAvaliacao, pacote: PacoteConteudo): Diagnostico {
  const d = Object.hasOwn(pacote.diagnosticos, estado.diagnosticoId)
    ? pacote.diagnosticos[estado.diagnosticoId]
    : undefined;
  if (!d) throw new Error(`Diagnóstico inexistente: ${estado.diagnosticoId}`);
  return d;
}

const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Etapa feita: medida com número finito; checklist com ao menos um item marcado;
 * escala livre completa. Escala protegida não tem itens: fica feita quando o
 * estudante digitou o total (guardado em `medida`).
 */
function etapaFeita(etapa: Etapa, estado: EstadoAvaliacao, pacote: PacoteConteudo): boolean {
  const e = estado.etapas[etapa.id];
  if (!e) return false;
  switch (etapa.tipo) {
    case "medida":
      return numero(e.medida);
    case "checklist":
      return Object.values(e.checklist ?? {}).some((v) => v === true);
    case "escala": {
      const escala = Object.hasOwn(pacote.escalas, etapa.escala) ? pacote.escalas[etapa.escala] : undefined;
      if (!escala) return false;
      if (escala.licenca === "protegida") return numero(e.medida);
      return calcularEscala(escala, e.escala ?? {}).completo;
    }
  }
}

export function progressoAvaliacao(
  estado: EstadoAvaliacao,
  pacote: PacoteConteudo,
): { etapas: { id: string; titulo: string; status: StatusEtapa }[]; atualId: string | null } {
  const diag = diagnosticoDe(estado, pacote);
  let atualId: string | null = null;
  const etapas = diag.etapas.map((et) => {
    let status: StatusEtapa;
    if (etapaFeita(et, estado, pacote)) status = "feita";
    else if (atualId === null) {
      atualId = et.id;
      status = "atual";
    } else status = "pendente";
    return { id: et.id, titulo: et.titulo, status };
  });
  return { etapas, atualId };
}

export type ResumoAvaliacao = {
  escalas: {
    escalaId: string;
    nome: string;
    total: number;
    maximo: number;
    completo: boolean;
    interpretacao: string | null;
  }[];
  medidas: { rotulo: string; valor: number; unidade: string }[];
  objetivos: Diagnostico["objetivos"];
  conduta: (ItemConduta & { artigos: Artigo[] })[];
  seguranca: string[];
};

export function resumoAvaliacao(estado: EstadoAvaliacao, pacote: PacoteConteudo): ResumoAvaliacao {
  const diag = diagnosticoDe(estado, pacote);
  const escalas: ResumoAvaliacao["escalas"] = [];
  const medidas: ResumoAvaliacao["medidas"] = [];
  for (const et of diag.etapas) {
    const e = estado.etapas[et.id];
    if (et.tipo === "medida") {
      if (numero(e?.medida)) medidas.push({ rotulo: et.medida.rotulo, valor: e.medida, unidade: et.medida.unidade });
    } else if (et.tipo === "escala") {
      const escala = Object.hasOwn(pacote.escalas, et.escala) ? pacote.escalas[et.escala] : undefined;
      if (!escala) continue;
      if (escala.licenca === "protegida") {
        // Só o total digitado pelo estudante; sem itens nem interpretação.
        if (numero(e?.medida))
          escalas.push({ escalaId: escala.id, nome: escala.nome, total: e.medida, maximo: 0, completo: false, interpretacao: null });
        continue;
      }
      const r = calcularEscala(escala, e?.escala ?? {});
      if (r.respondidos === 0) continue;
      escalas.push({
        escalaId: escala.id,
        nome: escala.nome,
        total: r.total,
        maximo: r.maximo,
        completo: r.completo,
        interpretacao: r.faixa?.interpretacao ?? null,
      });
    }
  }
  return {
    escalas,
    medidas,
    objetivos: diag.objetivos,
    // Conduta só com artigo listado: item sem nenhum PMID resolvido não é exibido.
    conduta: diag.conduta
      .map((item) => ({
        ...item,
        artigos: item.pmids.flatMap((pmid) => (Object.hasOwn(pacote.artigos, pmid) ? [pacote.artigos[pmid]] : [])),
      }))
      .filter((item) => item.artigos.length > 0),
    seguranca: diag.seguranca,
  };
}
