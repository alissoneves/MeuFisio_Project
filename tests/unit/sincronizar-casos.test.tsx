import "fake-indexeddb/auto";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clear, createStore } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { salvarLocal, sincronizarAgora } from "@/lib/casos/fila-offline";
import type { CasoLocal } from "@/lib/casos/tipos";
import { SincronizarCasos } from "@/components/SincronizarCasos";

const rota = vi.hoisted(() => ({ atual: "/casos" }));
vi.mock("next/navigation", () => ({ usePathname: () => rota.atual }));

const caso = (id: string, extra: Partial<CasoLocal> = {}): CasoLocal => ({
  id,
  tipo: "investigacao",
  sexo: null,
  idade: null,
  queixa: "dor",
  regiaoId: "ombro",
  lado: null,
  diagnosticoId: null,
  estado: { regiaoId: "ombro", lado: null, respostas: {}, testes: {}, alertasVistos: [], encerrado: false },
  resultado: null,
  versaoConteudo: "v",
  status: "em_investigacao",
  principalId: null,
  hipoteseFinal: null,
  redFlag: false,
  anotacoes: "",
  revisao: 0,
  atualizadoEm: "2026-11-01T00:00:00.000Z",
  ...extra,
});

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

beforeEach(async () => {
  await clear(createStore("meufisio-casos", "casos"));
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
});

async function conflitar() {
  await salvarLocal(caso(A));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ atual: caso(A, { revisao: 7, anotacoes: "outro" }) }), { status: 409 })));
  await act(async () => void (await sincronizarAgora()));
}

describe("SincronizarCasos", () => {
  it("avisa quando um caso foi substituído pela versão de outro aparelho; Ok fecha", async () => {
    rota.atual = "/casos";
    render(<SincronizarCasos />);
    await conflitar();
    expect(await screen.findByText(/1 caso foi alterado em outro aparelho/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ok" }));
    expect(screen.queryByText(/alterado em outro aparelho/)).not.toBeInTheDocument();
  });

  it("não repete o aviso do caso que já está aberto na tela (a tela avisa)", async () => {
    rota.atual = `/investigar/${A}`;
    render(<SincronizarCasos />);
    await conflitar();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/alterado em outro aparelho/)).not.toBeInTheDocument();
  });
});
