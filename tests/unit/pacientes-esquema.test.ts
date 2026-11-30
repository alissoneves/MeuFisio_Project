import { describe, expect, it } from "vitest";
import { errosPorCampo, esquemaPaciente } from "@/lib/pacientes";

const base = { nome: "Lourdes Pereira", consentimento: true };
const endereco = { logradouro: "R. Itapura", numero: "412", bairro: "Tatuapé", cidade: "São Paulo" };

describe("esquemaPaciente", () => {
  it("clínica aceita só nome e consentimento", () => {
    expect(esquemaPaciente("clinica").safeParse(base).success).toBe(true);
  });

  it("domiciliar exige endereço, com a mensagem no campo logradouro", () => {
    const r = esquemaPaciente("domiciliar").safeParse(base);
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(errosPorCampo(r.error).logradouro).toBe("Endereço é obrigatório para atendimento domiciliar.");
    }
  });

  it("domiciliar com endereço completo é válido", () => {
    expect(esquemaPaciente("domiciliar").safeParse({ ...base, ...endereco }).success).toBe(true);
  });

  it("exige o consentimento", () => {
    const r = esquemaPaciente("clinica").safeParse({ ...base, consentimento: false });
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).consentimento).toBe("Registre o consentimento do paciente.");
  });

  it("exige o nome", () => {
    const r = esquemaPaciente("clinica").safeParse({ ...base, nome: " " });
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).nome).toBe("Informe o nome.");
  });

  it("campos vazios viram null e o telefone sai normalizado", () => {
    const r = esquemaPaciente("clinica").parse({ ...base, telefone: "(11) 98765-4321", email: "", convenio: "  " });
    expect(r.email).toBeNull();
    expect(r.convenio).toBeNull();
    expect(r.telefone).toBe("5511987654321");
  });

  it("recusa telefone sem DDD com mensagem clara", () => {
    const r = esquemaPaciente("clinica").safeParse({ ...base, telefone: "98765-4321" });
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).telefone).toBe("Telefone com DDD, ex.: (11) 98765-4321.");
  });

  it("CPF aceita pontuação e guarda só dígitos; recusa tamanho errado", () => {
    expect(esquemaPaciente("clinica").parse({ ...base, cpf: "123.456.789-09" }).cpf).toBe("12345678909");
    expect(esquemaPaciente("clinica").safeParse({ ...base, cpf: "123" }).success).toBe(false);
  });

  it("UF vira maiúscula e precisa de 2 letras", () => {
    expect(esquemaPaciente("clinica").parse({ ...base, uf: "sp" }).uf).toBe("SP");
    expect(esquemaPaciente("clinica").safeParse({ ...base, uf: "SPX" }).success).toBe(false);
  });

  it("nascimento precisa ser uma data passada", () => {
    expect(esquemaPaciente("clinica").safeParse({ ...base, nascimento: "1948-05-10" }).success).toBe(true);
    expect(esquemaPaciente("clinica").safeParse({ ...base, nascimento: "2999-01-01" }).success).toBe(false);
    expect(esquemaPaciente("clinica").safeParse({ ...base, nascimento: "31/02/2020" }).success).toBe(false);
  });
});
