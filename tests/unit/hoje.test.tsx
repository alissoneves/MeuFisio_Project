import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TelaHoje } from "@/app/(app)/TelaHoje";
import type { AtendimentoComPaciente } from "@/lib/atendimentos";

const pacientes = { singular: "paciente", plural: "pacientes" };

describe("TelaHoje", () => {
  it("mostra a data, o consultório e o estado vazio com o botão de cadastrar", () => {
    render(<TelaHoje dataTexto="Segunda, 30 nov" nomeOrg="Fisio Teste" pessoa={pacientes} totalPessoas={0} />);
    expect(screen.getByRole("heading", { name: "Segunda, 30 nov" })).toBeInTheDocument();
    expect(screen.getByText("Fisio Teste")).toBeInTheDocument();
    expect(screen.getByText("Nenhum atendimento hoje.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cadastrar paciente" })).toHaveAttribute("href", "/pacientes/novo");
  });

  it("usa o rótulo do segmento no botão", () => {
    render(
      <TelaHoje dataTexto="x" nomeOrg="Studio" pessoa={{ singular: "aluno", plural: "alunos" }} totalPessoas={0} />,
    );
    expect(screen.getByRole("link", { name: "Cadastrar aluno" })).toBeInTheDocument();
  });

  it("com pessoas cadastradas, mostra o total ativo e leva à lista", () => {
    render(<TelaHoje dataTexto="x" nomeOrg="Fisio" pessoa={pacientes} totalPessoas={3} />);
    expect(screen.getByRole("link", { name: /3 pacientes ativos/ })).toHaveAttribute("href", "/pacientes");
  });

  it("concorda no singular", () => {
    render(<TelaHoje dataTexto="x" nomeOrg="Fisio" pessoa={pacientes} totalPessoas={1} />);
    expect(screen.getByRole("link", { name: /1 paciente ativo/ })).toBeInTheDocument();
  });
});

function atendimento(extra: Partial<AtendimentoComPaciente> = {}, paciente: Partial<AtendimentoComPaciente["paciente"]> = {}): AtendimentoComPaciente {
  return {
    id: "at1",
    paciente_id: "p1",
    inicio: "2026-12-01T12:30:00Z", // 09:30 em São Paulo
    duracao_min: 50,
    tipo: "sessao",
    local: "domicilio",
    endereco: "R. Itapura, 412, Tatuapé",
    status: "confirmado",
    valor: null,
    observacoes: null,
    remarcacao_pedida_em: null,
    recorrencia_id: null,
    turma_id: null,
    reposicao_de: null,
    pacote_id: null,
    paciente: {
      id: "p1",
      nome: "Lourdes Pereira",
      telefone: "5511987654321",
      logradouro: null,
      numero: null,
      bairro: null,
      cidade: null,
      uf: null,
      ...paciente,
    },
    ...extra,
  };
}

const comAgenda = {
  dataTexto: "Terça, 1 dez",
  nomeOrg: "Fisio",
  pessoa: pacientes,
  totalPessoas: 3,
  segmento: "domiciliar" as const,
  agoraISO: "2026-12-01T12:00:00Z", // 09:00 em São Paulo
  dataAmanha: "2026-12-02",
};

describe("TelaHoje com atendimentos", () => {
  it("destaca o próximo, com Ir, Avisar e Iniciar visita", () => {
    render(<TelaHoje {...comAgenda} atendimentos={[atendimento()]} />);
    expect(screen.queryByText("Nenhum atendimento hoje.")).not.toBeInTheDocument();
    expect(screen.getAllByText("Lourdes Pereira").length).toBeGreaterThan(0);
    const ir = screen.getByRole("link", { name: "Ir" });
    expect(ir).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=R.%20Itapura%2C%20412%2C%20Tatuap%C3%A9");
    const avisar = screen.getByRole("link", { name: "Avisar" });
    expect(avisar.getAttribute("href")!.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    expect(decodeURIComponent(avisar.getAttribute("href")!.split("?text=")[1])).toBe(
      "Olá, Lourdes! Estou a caminho, chego em breve.",
    );
    expect(screen.getByRole("link", { name: "Iniciar visita" })).toHaveAttribute("href", "/agenda/at1");
  });

  it("sem telefone, esconde o Avisar; sem endereço, esconde o Ir", () => {
    render(<TelaHoje {...comAgenda} atendimentos={[atendimento({ endereco: null }, { telefone: null })]} />);
    expect(screen.queryByRole("link", { name: "Avisar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ir" })).not.toBeInTheDocument();
  });

  it("no Pilates o botão diz Iniciar aula", () => {
    render(<TelaHoje {...comAgenda} segmento="pilates" pessoa={{ singular: "aluno", plural: "alunos" }} atendimentos={[atendimento()]} />);
    expect(screen.getByRole("link", { name: "Iniciar aula" })).toBeInTheDocument();
  });

  it("mostra o trajeto com todos os atendimentos do dia", () => {
    render(
      <TelaHoje
        {...comAgenda}
        atendimentos={[atendimento(), atendimento({ id: "at2", inicio: "2026-12-01T14:00:00Z", status: "agendado" }, { nome: "Marta Siqueira" })]}
      />,
    );
    expect(screen.getByLabelText("Trajeto do dia").querySelectorAll("li")).toHaveLength(2);
  });

  it("lembretes de amanhã no plural e no singular", () => {
    const { rerender } = render(
      <TelaHoje {...comAgenda} lembretesAmanha={[{ id: "1", nome: "A" }, { id: "2", nome: "B" }, { id: "3", nome: "C" }]} />,
    );
    expect(screen.getByText("3 lembretes de amanhã para enviar")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enviar" })).toHaveAttribute("href", "/agenda?d=2026-12-02&v=dia");
    rerender(<TelaHoje {...comAgenda} lembretesAmanha={[{ id: "1", nome: "A" }]} />);
    expect(screen.getByText("1 lembrete de amanhã para enviar")).toBeInTheDocument();
  });

  it("pedidos de remarcação com o plural certo", () => {
    const { rerender } = render(<TelaHoje {...comAgenda} pedidosRemarcacao={1} />);
    expect(screen.getByText("1 paciente pediu para remarcar")).toBeInTheDocument();
    rerender(<TelaHoje {...comAgenda} pedidosRemarcacao={2} />);
    expect(screen.getByText("2 pacientes pediram para remarcar")).toBeInTheDocument();
  });

  it("um atendimento realizado e nenhum próximo não mostra o cartão do próximo", () => {
    render(<TelaHoje {...comAgenda} atendimentos={[atendimento({ status: "realizado", inicio: "2026-12-01T11:00:00Z" })]} />);
    expect(screen.queryByRole("link", { name: /Iniciar/ })).not.toBeInTheDocument();
  });

  it("sem pendência de evolução não mostra o aviso", () => {
    render(<TelaHoje {...comAgenda} pendenciasEvolucao={[]} />);
    expect(screen.queryByText(/para assinar/)).not.toBeInTheDocument();
  });

  it("pendências de evolução no singular e no plural, com link para a mais antiga", () => {
    const { rerender } = render(<TelaHoje {...comAgenda} pendenciasEvolucao={[{ id: "a1", paciente: "Lourdes Pereira" }]} />);
    expect(screen.getByText("1 evolução para assinar")).toBeInTheDocument();
    rerender(
      <TelaHoje
        {...comAgenda}
        pendenciasEvolucao={[
          { id: "a1", paciente: "Lourdes Pereira" },
          { id: "a2", paciente: "Marta" },
          { id: "a3", paciente: "Carla" },
        ]}
      />,
    );
    expect(screen.getByText("3 evoluções para assinar")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Registrar" })).toHaveAttribute("href", "/agenda/a1/evolucao");
  });

  it("sem valores em atraso não mostra o aviso financeiro", () => {
    render(<TelaHoje {...comAgenda} atrasoFinanceiro={{ quantidade: 0, total: 0 }} />);
    expect(screen.queryByText(/em atraso/)).not.toBeInTheDocument();
  });

  it("valores em atraso no singular e no plural, com o total e o link para cobrar", () => {
    const { rerender } = render(<TelaHoje {...comAgenda} atrasoFinanceiro={{ quantidade: 1, total: 120 }} />);
    expect(screen.getByText("1 valor em atraso")).toBeInTheDocument();
    rerender(<TelaHoje {...comAgenda} atrasoFinanceiro={{ quantidade: 3, total: 345.5 }} />);
    expect(screen.getByText("3 valores em atraso")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s345,50/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cobrar" })).toHaveAttribute("href", "/financeiro/a-receber");
  });

  it("mostra o questionário que o paciente respondeu, com o escore anterior quando existe", () => {
    render(
      <TelaHoje
        {...comAgenda}
        respostasQuestionarios={[
          { id: "a1", pacienteId: "p1", paciente: "Maria Souza", escala: "END", total: 6, antes: 3 },
          { id: "a2", pacienteId: "p2", paciente: "João Lima", escala: "END", total: 4, antes: null },
        ]}
      />,
    );
    expect(screen.getByText("Maria Souza respondeu a END: 6 (antes 3)")).toBeInTheDocument();
    expect(screen.getByText("João Lima respondeu a END: 4")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Ver" });
    expect(links[0]).toHaveAttribute("href", "/pacientes/p1?aba=avaliacoes");
    expect(links[1]).toHaveAttribute("href", "/pacientes/p2?aba=avaliacoes");
  });

  it("lembrete de reenvio: 'Reenviar END para Maria' com link para a aba Avaliações", () => {
    render(
      <TelaHoje
        {...comAgenda}
        lembretesReenvio={[{ id: "r1", pacienteId: "p1", paciente: "Maria Souza", escalaId: "end_dor", escala: "END" }]}
      />,
    );
    expect(screen.getByText("Reenviar END para Maria")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reenviar END para Maria" })).toHaveAttribute("href", "/pacientes/p1?aba=avaliacoes");
  });

  it("sem lembretes de reenvio não mostra o aviso", () => {
    render(<TelaHoje {...comAgenda} lembretesReenvio={[]} />);
    expect(screen.queryByText(/Reenviar/)).not.toBeInTheDocument();
  });

  it("sem respostas de questionário não mostra o aviso", () => {
    render(<TelaHoje {...comAgenda} respostasQuestionarios={[]} />);
    expect(screen.queryByText(/respondeu a/)).not.toBeInTheDocument();
  });

  it("alerta de exercícios: sem registro há 7 dias e dor subindo, com link para a aba do paciente", () => {
    render(
      <TelaHoje
        {...comAgenda}
        alertasExercicios={[
          { programaId: "g1", pacienteId: "p1", paciente: "Maria Souza", tipo: "sem_registro" },
          { programaId: "g2", pacienteId: "p2", paciente: "João Lima", tipo: "dor_subiu" },
        ]}
      />,
    );
    expect(screen.getByText("Maria Souza está sem registrar os exercícios há 7 dias ou mais")).toBeInTheDocument();
    expect(screen.getByText("João Lima: a dor subiu na última semana")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Ver" });
    expect(links[0]).toHaveAttribute("href", "/pacientes/p1?aba=exercicios");
    expect(links[1]).toHaveAttribute("href", "/pacientes/p2?aba=exercicios");
  });
});
