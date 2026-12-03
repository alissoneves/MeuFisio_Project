import "fake-indexeddb/auto";
import { clear, createStore } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CasoLocal } from "@/lib/casos/tipos";
import {
  guardarDoServidor,
  limparLocal,
  obterRegistroLocal,
  listarPendentes,
  obterLocal,
  registrarSincronizacaoAutomatica,
  salvarLocal,
  sincronizar,
} from "@/lib/casos/fila-offline";

function novoCaso(id: string, extra: Partial<CasoLocal> = {}): CasoLocal {
  return {
    id,
    tipo: "investigacao",
    sexo: "F",
    idade: 30,
    queixa: "dor no ombro direito",
    regiaoId: "ombro",
    lado: "direito",
    diagnosticoId: null,
    estado: { regiaoId: "ombro", lado: "direito", respostas: {}, testes: {}, alertasVistos: [], encerrado: false },
    resultado: null,
    versaoConteudo: "abc123",
    status: "em_investigacao",
    principalId: null,
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 0,
    atualizadoEm: "2026-11-01T00:00:00.000Z",
    ...extra,
  };
}

const ok = () => new Response(JSON.stringify({ numero: 1 }), { status: 200 });

beforeEach(async () => {
  await clear(createStore("meufisio-casos", "casos"));
});

describe("salvarLocal", () => {
  it("salvar duas vezes incrementa revisao 1→2 e marca pendente", async () => {
    const caso = novoCaso("a");
    await salvarLocal(caso);
    expect((await obterLocal("a"))?.revisao).toBe(1);
    await salvarLocal(caso);
    expect((await obterLocal("a"))?.revisao).toBe(2);
    expect((await listarPendentes()).map((c) => c.id)).toEqual(["a"]);
  });

  it("obterLocal de id inexistente devolve undefined", async () => {
    expect(await obterLocal("nada")).toBeUndefined();
  });
});

describe("sincronizar", () => {
  it("com 200 esvazia pendentes, enviando em ordem", async () => {
    await salvarLocal(novoCaso("a"));
    await salvarLocal(novoCaso("b"));
    const enviados: string[] = [];
    const r = await sincronizar(async (c) => {
      enviados.push(c.id);
      return ok();
    });
    expect(enviados).toEqual(["a", "b"]);
    expect(r).toEqual({ enviados: 2, conflitos: [] });
    expect(await listarPendentes()).toEqual([]);
    expect((await obterLocal("a"))?.revisao).toBe(1);
  });

  it("com rede falhando mantém pendentes e enviados=0", async () => {
    await salvarLocal(novoCaso("a"));
    await salvarLocal(novoCaso("b"));
    const enviar = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const r = await sincronizar(enviar);
    expect(r).toEqual({ enviados: 0, conflitos: [] });
    expect(enviar).toHaveBeenCalledTimes(1); // para no primeiro erro de rede
    expect((await listarPendentes()).map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("com 409 substitui a cópia local pelo atual e retorna em conflitos", async () => {
    await salvarLocal(novoCaso("a"));
    const atual = novoCaso("a", { revisao: 5, hipoteseFinal: "Tendinopatia", status: "confirmado" });
    const r = await sincronizar(async () => new Response(JSON.stringify({ atual }), { status: 409 }));
    expect(r).toEqual({ enviados: 0, conflitos: [atual] });
    expect(await obterLocal("a")).toEqual(atual);
    expect(await listarPendentes()).toEqual([]);
  });

  it("caso salvo de novo durante o envio continua pendente", async () => {
    await salvarLocal(novoCaso("a"));
    const r = await sincronizar(async (c) => {
      await salvarLocal({ ...c, anotacoes: "editado durante o envio" });
      return ok();
    });
    expect(r.enviados).toBe(1);
    const pendentes = await listarPendentes();
    expect(pendentes.map((c) => [c.id, c.revisao])).toEqual([["a", 2]]);
  });

  it("401 para e mantém pendentes", async () => {
    await salvarLocal(novoCaso("a"));
    await salvarLocal(novoCaso("b"));
    const enviar = vi.fn(async () => new Response("{}", { status: 401 }));
    const r = await sincronizar(enviar);
    expect(r.enviados).toBe(0);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(await listarPendentes()).toHaveLength(2);
  });
});

describe("registrarSincronizacaoAutomatica", () => {
  it("sincroniza ao registrar e a cada evento online, até cancelar", async () => {
    await salvarLocal(novoCaso("a"));
    const enviar = vi.fn(async () => ok());
    const cancelar = registrarSincronizacaoAutomatica(enviar);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect(await listarPendentes()).toEqual([]));

    await salvarLocal(novoCaso("b"));
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledTimes(2));
    await vi.waitFor(async () => expect(await listarPendentes()).toEqual([]));

    cancelar();
    await salvarLocal(novoCaso("c"));
    window.dispatchEvent(new Event("online"));
    await new Promise((r) => setTimeout(r, 20));
    expect(enviar).toHaveBeenCalledTimes(2);
  });
});

describe("limparLocal", () => {
  it("apaga todos os casos guardados no aparelho", async () => {
    await salvarLocal(novoCaso("44444444-4444-4444-8444-444444444444"));
    expect(await listarPendentes()).toHaveLength(1);
    await limparLocal();
    expect(await listarPendentes()).toHaveLength(0);
    expect(await obterLocal("44444444-4444-4444-8444-444444444444")).toBeUndefined();
  });
});

describe("guardarDoServidor / obterRegistroLocal", () => {
  const id = "55555555-5555-4555-8555-555555555555";

  it("guarda a versão do servidor como não pendente", async () => {
    await guardarDoServidor(novoCaso(id, { revisao: 4, anotacoes: "do servidor" }));
    expect(await obterRegistroLocal(id)).toMatchObject({ pendente: false, caso: { revisao: 4, anotacoes: "do servidor" } });
    expect(await listarPendentes()).toHaveLength(0);
  });

  it("substitui cópia local não pendente mais antiga", async () => {
    await guardarDoServidor(novoCaso(id, { revisao: 2 }));
    await guardarDoServidor(novoCaso(id, { revisao: 5, anotacoes: "nova" }));
    expect((await obterLocal(id))).toMatchObject({ revisao: 5, anotacoes: "nova" });
  });

  it("não sobrescreve cópia pendente (a fila resolve o conflito)", async () => {
    await salvarLocal(novoCaso(id, { anotacoes: "local" }));
    await guardarDoServidor(novoCaso(id, { revisao: 9, anotacoes: "servidor" }));
    expect(await obterRegistroLocal(id)).toMatchObject({ pendente: true, caso: { anotacoes: "local" } });
  });
});
