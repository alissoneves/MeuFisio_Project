import { describe, expect, it } from "vitest";
import {
  CATEGORIAS_INICIAIS,
  decodificarEntidades,
  duracaoISOParaSegundos,
  formatarDuracao,
  lerRespostaBusca,
  montarConsulta,
} from "@/lib/youtube-busca";

describe("duracaoISOParaSegundos", () => {
  it("lê horas, minutos e segundos", () => {
    expect(duracaoISOParaSegundos("PT1H2M3S")).toBe(3723);
    expect(duracaoISOParaSegundos("PT45S")).toBe(45);
    expect(duracaoISOParaSegundos("PT6M12S")).toBe(372);
  });
  it("transmissão ao vivo (P0D) e lixo viram nulo", () => {
    expect(duracaoISOParaSegundos("P0D")).toBeNull();
    expect(duracaoISOParaSegundos("abc")).toBeNull();
    expect(duracaoISOParaSegundos("")).toBeNull();
  });
});

describe("formatarDuracao", () => {
  it("formata minutos:segundos e horas", () => {
    expect(formatarDuracao(372)).toBe("6:12");
    expect(formatarDuracao(3723)).toBe("1:02:03");
    expect(formatarDuracao(5)).toBe("0:05");
  });
  it("nulo vira texto vazio", () => {
    expect(formatarDuracao(null)).toBe("");
  });
});

describe("decodificarEntidades", () => {
  it("troca as entidades que o YouTube devolve", () => {
    expect(decodificarEntidades("A &amp; B &lt;c&gt; &quot;d&quot; e&#39;f")).toBe(`A & B <c> "d" e'f`);
  });
});

describe("montarConsulta", () => {
  it("sem consulta livre usa só os termos da categoria", () => {
    expect(montarConsulta("a b", "   ")).toBe("a b");
  });
  it("junta categoria e consulta livre, aparadas", () => {
    expect(montarConsulta(" a ", " equilíbrio ")).toBe("a equilíbrio");
  });
  it("a busca livre passa de 100 caracteres: recusada; no limite, aceita mesmo com termos longos de categoria", () => {
    expect(montarConsulta("a", "x".repeat(101))).toBeNull();
    expect(montarConsulta("a", "x".repeat(200))).toBeNull();
    expect(montarConsulta("t".repeat(120), "x".repeat(100))).toBe(`${"t".repeat(120)} ${"x".repeat(100)}`);
  });
  it("termos vazios e consulta vazia são recusados", () => {
    expect(montarConsulta("  ", "  ")).toBeNull();
  });
});

describe("CATEGORIAS_INICIAIS", () => {
  it("traz as cinco categorias do spec, com termos", () => {
    expect(CATEGORIAS_INICIAIS.map((c) => c.nome)).toEqual(["Neuro", "Ortopedia", "Respiratório", "Idoso", "Pilates"]);
    for (const c of CATEGORIAS_INICIAIS) expect(c.termos.length).toBeGreaterThan(5);
  });
});

describe("lerRespostaBusca", () => {
  const busca = {
    items: [
      { id: { videoId: "abcdefghijk" }, snippet: { title: "A &amp; B", channelTitle: "Canal", thumbnails: { medium: { url: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg" } } } },
      { id: { videoId: "curto" }, snippet: { title: "inválido", channelTitle: "X" } },
      { id: {}, snippet: { title: "sem id", channelTitle: "X" } },
    ],
  };
  const detalhes = { items: [{ id: "abcdefghijk", contentDetails: { duration: "PT6M12S" } }] };

  it("devolve só vídeos com id válido, título decodificado e duração", () => {
    expect(lerRespostaBusca(busca, detalhes)).toEqual([
      { youtubeId: "abcdefghijk", titulo: "A & B", canal: "Canal", duracaoSeg: 372, miniatura: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg" },
    ]);
  });
  it("vídeo sem detalhes fica com duração nula", () => {
    expect(lerRespostaBusca(busca, {})[0].duracaoSeg).toBeNull();
  });
  it("resposta sem items ou lixo vira lista vazia", () => {
    expect(lerRespostaBusca({}, {})).toEqual([]);
    expect(lerRespostaBusca(null, undefined)).toEqual([]);
  });
});
