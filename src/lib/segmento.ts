/** Como o profissional atende. O segmento muda rótulos e módulos visíveis, não o código. */
export type Segmento = "domiciliar" | "clinica" | "pilates";

export const SEGMENTOS: readonly Segmento[] = ["domiciliar", "clinica", "pilates"];

export function ehSegmento(v: unknown): v is Segmento {
  return typeof v === "string" && (SEGMENTOS as readonly string[]).includes(v);
}

export type Rotulos = {
  nome: string;
  descricao: string;
  pessoa: { singular: string; plural: string };
  unidade: { singular: string; plural: string };
  enderecoObrigatorio: boolean;
};

const ROTULOS: Record<Segmento, Rotulos> = {
  domiciliar: {
    nome: "Fisioterapia domiciliar",
    descricao: "Atendo na casa dos pacientes",
    pessoa: { singular: "paciente", plural: "pacientes" },
    unidade: { singular: "visita", plural: "visitas" },
    enderecoObrigatorio: true,
  },
  clinica: {
    nome: "Clínica ou consultório",
    descricao: "Atendo no meu espaço",
    pessoa: { singular: "paciente", plural: "pacientes" },
    unidade: { singular: "sessão", plural: "sessões" },
    enderecoObrigatorio: false,
  },
  pilates: {
    nome: "Estúdio de Pilates",
    descricao: "Dou aulas em turmas",
    pessoa: { singular: "aluno", plural: "alunos" },
    unidade: { singular: "aula", plural: "aulas" },
    enderecoObrigatorio: false,
  },
};

export function rotulos(s: Segmento): Rotulos {
  return ROTULOS[s];
}

export function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
