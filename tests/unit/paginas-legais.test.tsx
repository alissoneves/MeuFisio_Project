import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/CabecalhoApp", () => ({ CabecalhoApp: () => null }));
vi.mock("@/components/auth/Formulario", () => ({ Botao: () => null, estiloCartao: {} }));
vi.mock("@/app/termos/acoes", () => ({ aceitarTermos: vi.fn() }));

import PrivacidadePage from "@/app/privacidade/page";
import TermosPage from "@/app/termos/page";

describe("política de privacidade", () => {
  it("diz quem é o responsável pelos dados dos pacientes", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/controlador/)).toBeInTheDocument();
  });

  it("avisa que ditado e IA enviam dados a terceiros, e o que não vai", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/enviado ao fornecedor do navegador/)).toBeInTheDocument();
    expect(screen.getByText(/enviados à Anthropic/)).toBeInTheDocument();
    expect(screen.getByText(/não leva nome, CPF, telefone nem endereço/)).toBeInTheDocument();
    expect(screen.getByText(/Supabase/)).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp \(Meta\)/)).toBeInTheDocument();
    expect(screen.getByText(/YouTube/, { selector: "strong" })).toBeInTheDocument();
  });

  it("diz tudo o que a IA recebe, não só o ditado", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/queixa principal, o diagnóstico clínico e a última evolução assinada/)).toBeInTheDocument();
  });

  it("diz que o endereço vai ao Google Maps ao abrir a rota, e que a hospedagem passa pela Vercel", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/Rota no mapa/, { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/endereço do paciente é enviado ao Google Maps/)).toBeInTheDocument();
    expect(screen.getByText(/Hospedagem do aplicativo \(Vercel\)/, { selector: "strong" })).toBeInTheDocument();
  });

  it("lista o que a IA recebe do histórico, inclusive os resultados de avaliações", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/resultados das avaliações mais recentes \(escala, pontuação e data\)/)).toBeInTheDocument();
  });

  it("cita CPF, convênio e o contato de emergência (dado de terceiro)", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/CPF, convênio/)).toBeInTheDocument();
    expect(screen.getByText(/contato de emergência/)).toBeInTheDocument();
  });

  it("cita as fichas preenchidas e diz que ficam guardadas sem alteração", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/fichas de avaliação que você preenche/)).toBeInTheDocument();
    expect(screen.getByText(/fichas preenchidas não são alteradas nem apagadas/)).toBeInTheDocument();
  });

  it("avisa que a busca de vídeos envia só o termo digitado ao Google, nunca dados de paciente", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/Busca de vídeos de exercícios/, { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/só o termo que você digita e o da categoria/)).toBeInTheDocument();
    expect(screen.getByText(/nunca dados de pacientes/)).toBeInTheDocument();
  });

  it("cita os anexos, diz que eles não vão à IA e que a IA também resume e sugere plano", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/fotos, exames e PDFs anexados/)).toBeInTheDocument();
    expect(screen.getByText(/resumir o histórico ou sugerir objetivos e plano/)).toBeInTheDocument();
    expect(screen.getByText(/evoluções assinadas mais recentes/)).toBeInTheDocument();
    expect(screen.getByText(/Os anexos nunca são enviados à IA/)).toBeInTheDocument();
  });

  it("diz que anexo não se apaga e que a exportação traz a lista deles", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/não apaga evolução nem anexo/)).toBeInTheDocument();
    expect(screen.getByText(/lista dos anexos/)).toBeInTheDocument();
  });

  it("fala de transferência para fora do Brasil, dos dados guardados no aparelho e da trilha de auditoria", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/fora do Brasil/)).toBeInTheDocument();
    expect(screen.getByText(/não guarda telas de pacientes no aparelho/)).toBeInTheDocument();
    expect(screen.getByText(/atendimentos, turmas e pacotes/)).toBeInTheDocument();
  });

  it("explica a guarda do prontuário, os links do paciente e a exportação de dados", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/não apaga evolução/)).toBeInTheDocument();
    expect(screen.getByText(/sem login/)).toBeInTheDocument();
    expect(screen.getByText(/Exportar dados do paciente/)).toBeInTheDocument();
  });

  it("não fala mais do produto antigo de estudo", () => {
    const { container } = render(<PrivacidadePage />);
    expect(container.textContent).not.toMatch(/estudante|casos de estudo|progresso de revisão|casos simulados/i);
  });
});

describe("termos de uso", () => {
  it("descrevem a ferramenta de gestão e a responsabilidade do profissional, sem o texto de estudo", async () => {
    render(await TermosPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/Ele não substitui o seu julgamento clínico/)).toBeInTheDocument();
    expect(screen.getByText(/dados dos seus pacientes/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/estudante|fins de estudo|casos simulados/i);
  });

  it("deixam claro que sugestões de IA são apoio e a decisão é do profissional", async () => {
    render(await TermosPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/A decisão clínica é sempre do profissional/)).toBeInTheDocument();
  });
});
