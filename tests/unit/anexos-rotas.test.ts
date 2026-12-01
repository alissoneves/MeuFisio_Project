// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  org: { id: "org1" } as unknown,
  paciente: { id: "p1", nome: "Lourdes" } as unknown,
  anexoLido: null as unknown,
  uploads: [] as { caminho: string; tipo: string; tamanho: number }[],
  removidos: [] as string[][],
  assinados: [] as { caminho: string; segundos: number }[],
  inseridos: [] as Record<string, unknown>[],
  erroUpload: null as unknown,
  erroInsert: null as unknown,
  filtros: [] as unknown[][],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/organizacao", () => ({ organizacaoAtual: async () => estado.org }));
vi.mock("@/app/(app)/pacientes/acoes", () => ({ obterPaciente: async () => estado.paciente }));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => {
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        eq: (...a: unknown[]) => (estado.filtros.push(["eq", ...a]), cadeia),
        maybeSingle: async () => ({ data: estado.anexoLido, error: null }),
      };
      return cadeia;
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    storage: {
      from: () => ({
        upload: async (caminho: string, corpo: Uint8Array, opc: { contentType: string }) => {
          estado.uploads.push({ caminho, tipo: opc.contentType, tamanho: corpo.length });
          return { data: null, error: estado.erroUpload };
        },
        remove: async (lista: string[]) => (estado.removidos.push(lista), { data: null, error: null }),
        createSignedUrl: async (caminho: string, segundos: number) => {
          estado.assinados.push({ caminho, segundos });
          return { data: { signedUrl: `https://storage.exemplo/assinado/${caminho}?token=abc` }, error: null };
        },
      }),
    },
    from: () => ({
      insert: async (linha: Record<string, unknown>) => {
        estado.inseridos.push(linha);
        return { error: estado.erroInsert };
      },
    }),
  }),
}));

import { GET } from "@/app/(app)/pacientes/[id]/anexos/[anexoId]/route";
import { POST } from "@/app/(app)/pacientes/[id]/anexos/route";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(40).fill(1)]);
const ctx = { params: Promise.resolve({ id: "p1" }) };

function envio(arquivo: File | null) {
  const f = new FormData();
  if (arquivo) f.set("arquivo", arquivo);
  return new Request("http://x/pacientes/p1/anexos", { method: "POST", body: f });
}

beforeEach(() => {
  estado.org = { id: "org1" };
  estado.paciente = { id: "p1", nome: "Lourdes" };
  estado.anexoLido = null;
  estado.uploads = [];
  estado.removidos = [];
  estado.assinados = [];
  estado.inseridos = [];
  estado.erroUpload = null;
  estado.erroInsert = null;
  estado.filtros = [];
});

describe("POST /pacientes/[id]/anexos", () => {
  it("sem login, 401 e nada é enviado", async () => {
    estado.org = null;
    expect((await POST(envio(new File([PNG], "a.png", { type: "image/png" })), ctx)).status).toBe(401);
    expect(estado.uploads).toHaveLength(0);
  });

  it("paciente inexistente ou de outra organização, 404 e nada é enviado", async () => {
    estado.paciente = null;
    expect((await POST(envio(new File([PNG], "a.png", { type: "image/png" })), ctx)).status).toBe(404);
    expect(estado.uploads).toHaveLength(0);
  });

  it("sem arquivo, tipo falso e arquivo vazio: 400 com a mensagem", async () => {
    const semArquivo = await POST(envio(null), ctx);
    expect(semArquivo.status).toBe(400);
    const falso = await POST(envio(new File([new Uint8Array([0x4d, 0x5a, 0, 0])], "foto.png", { type: "image/png" })), ctx);
    expect(falso.status).toBe(400);
    expect((await falso.json()).erro).toMatch(/foto|PDF/);
    expect((await POST(envio(new File([], "a.png", { type: "image/png" })), ctx)).status).toBe(400);
    expect(estado.uploads).toHaveLength(0);
  });

  it("grava no bucket, dentro da pasta org/paciente, e registra o anexo com o tipo pelo conteúdo", async () => {
    const r = await POST(envio(new File([PNG], "Foto do joelho.png", { type: "image/png" })), ctx);
    expect(r.status).toBe(201);
    expect(estado.uploads).toHaveLength(1);
    expect(estado.uploads[0].caminho).toMatch(/^org1\/p1\/[0-9a-f-]{36}-Foto-do-joelho\.png$/);
    expect(estado.uploads[0].tipo).toBe("image/png");
    expect(estado.inseridos[0]).toMatchObject({ org_id: "org1", paciente_id: "p1", nome: "Foto do joelho.png", tipo: "image/png", tamanho: PNG.length, criado_por: "u1" });
    expect(estado.inseridos[0].caminho).toBe(estado.uploads[0].caminho);
  });

  it("se registrar na tabela falha, apaga o arquivo que já subiu", async () => {
    estado.erroInsert = { message: "falhou" };
    const r = await POST(envio(new File([PNG], "a.png", { type: "image/png" })), ctx);
    expect(r.status).toBe(500);
    expect(estado.removidos).toEqual([[estado.uploads[0].caminho]]);
  });

  it("se o upload falha, não registra nada", async () => {
    estado.erroUpload = { message: "falhou" };
    expect((await POST(envio(new File([PNG], "a.png", { type: "image/png" })), ctx)).status).toBe(500);
    expect(estado.inseridos).toHaveLength(0);
  });
});

describe("GET /pacientes/[id]/anexos/[anexoId]", () => {
  const ctxGet = { params: Promise.resolve({ id: "p1", anexoId: "a1" }) };

  it("sem login, 401", async () => {
    estado.org = null;
    expect((await GET(new Request("http://x"), ctxGet)).status).toBe(401);
  });

  it("anexo de outro paciente ou organização, 404 sem URL assinada", async () => {
    estado.anexoLido = null;
    expect((await GET(new Request("http://x"), ctxGet)).status).toBe(404);
    expect(estado.assinados).toHaveLength(0);
    expect(estado.filtros).toContainEqual(["eq", "org_id", "org1"]);
    expect(estado.filtros).toContainEqual(["eq", "paciente_id", "p1"]);
  });

  it("redireciona para a URL assinada de 10 minutos, sem cache", async () => {
    estado.anexoLido = { caminho: "org1/p1/a1-exame.pdf" };
    const r = await GET(new Request("http://x"), ctxGet);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toContain("https://storage.exemplo/assinado/org1/p1/a1-exame.pdf");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(estado.assinados).toEqual([{ caminho: "org1/p1/a1-exame.pdf", segundos: 600 }]);
  });
});
