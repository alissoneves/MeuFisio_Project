import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  org: { id: "org1" } as { id: string } | null,
  lancamentosDoPeriodo: vi.fn(),
}));

vi.mock("@/lib/organizacao", () => ({ organizacaoAtual: async () => estado.org }));
vi.mock("@/app/(app)/financeiro/acoes", () => ({ lancamentosDoPeriodo: estado.lancamentosDoPeriodo }));

import { GET } from "@/app/(app)/financeiro/exportar/route";

const pedir = (query: string) => GET(new Request(`http://localhost/financeiro/exportar${query}`));

beforeEach(() => {
  estado.org = { id: "org1" };
  estado.lancamentosDoPeriodo.mockReset();
  estado.lancamentosDoPeriodo.mockResolvedValue([
    { id: "l1", tipo: "receita", descricao: "Atendimento", valor: 120, vencimento: "2026-12-01", pago_em: "2026-12-02", forma: "pix", cancelado_em: null, categoria: "Atendimentos", paciente: "Lourdes" },
  ]);
});

describe("GET /financeiro/exportar", () => {
  it("401 sem login", async () => {
    estado.org = null;
    expect((await pedir("?de=2026-12-01&ate=2026-12-31")).status).toBe(401);
    expect(estado.lancamentosDoPeriodo).not.toHaveBeenCalled();
  });

  it("400 para período inválido ou invertido", async () => {
    expect((await pedir("")).status).toBe(400);
    expect((await pedir("?de=abc&ate=2026-12-31")).status).toBe(400);
    expect((await pedir("?de=2026-12-31&ate=2026-12-01")).status).toBe(400);
    expect(estado.lancamentosDoPeriodo).not.toHaveBeenCalled();
  });

  it("devolve o CSV do período com os cabeçalhos de download", async () => {
    const r = await pedir("?de=2026-12-01&ate=2026-12-31");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="meufisio-financeiro-2026-12-01_2026-12-31.csv"');
    expect(r.headers.get("cache-control")).toBe("no-store");
    const bytes = new Uint8Array(await r.clone().arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8, para o Excel abrir os acentos
    const corpo = await r.text(); // text() já descarta o BOM
    expect(corpo.startsWith("Vencimento;Tipo;")).toBe(true);
    expect(corpo).toContain("2026-12-01;Receita;Atendimento;Atendimentos;Lourdes;120,00;2026-12-02;Pix;Pago");
    expect(estado.lancamentosDoPeriodo).toHaveBeenCalledWith("2026-12-01", "2026-12-31");
  });
});
