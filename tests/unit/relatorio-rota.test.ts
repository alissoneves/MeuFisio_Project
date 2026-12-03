// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ org: { id: "org1" } as unknown, relatorio: null as unknown, chamadas: [] as unknown[][] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/organizacao", () => ({ organizacaoAtual: async () => estado.org }));
vi.mock("@/app/(app)/pacientes/[id]/relatorio/dados", () => ({
  reunirRelatorio: async (...a: unknown[]) => {
    estado.chamadas.push(a);
    return estado.relatorio;
  },
}));

import { POST } from "@/app/(app)/pacientes/[id]/relatorio/pdf/route";

const relatorio = {
  org: { nome: "Fisio", crefito: null, telefone: null, cidade: null },
  paciente: { nome: "Lourdes Pereira", idade: 76, queixa: null },
  periodo: { de: "2026-11-01", ate: "2026-11-30" },
  geradoEm: "2026-12-01",
  sessoes: 3,
};

function pedido(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return new Request("http://x/pacientes/p1/relatorio/pdf", { method: "POST", body: f });
}
const ctx = { params: Promise.resolve({ id: "p1" }) };
const valido = { de: "2026-11-01", ate: "2026-11-30", secoes: ["sessoes"], resumo: "", proximos: "" };

beforeEach(() => {
  estado.org = { id: "org1" };
  estado.relatorio = relatorio;
  estado.chamadas = [];
});

describe("POST /pacientes/[id]/relatorio/pdf", () => {
  it("sem login responde 401 e não consulta nada", async () => {
    estado.org = null;
    const r = await POST(pedido(valido), ctx);
    expect(r.status).toBe(401);
    expect(estado.chamadas).toHaveLength(0);
  });

  it("pedido inválido responde 400 com a mensagem", async () => {
    const r = await POST(pedido({ ...valido, secoes: [] }), ctx);
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toMatch(/seção/);
    expect(estado.chamadas).toHaveLength(0);
  });

  it("paciente inexistente (ou de outra organização) responde 404", async () => {
    estado.relatorio = null;
    expect((await POST(pedido(valido), ctx)).status).toBe(404);
  });

  it("devolve um PDF como anexo, sem cache, com nome de arquivo sem acento", async () => {
    const r = await POST(pedido(valido), ctx);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="relatorio-lourdes-pereira-2026-11-01_2026-11-30.pdf"');
    const corpo = Buffer.from(await r.arrayBuffer());
    expect(corpo.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(estado.chamadas[0][0]).toBe("p1");
  });
});
