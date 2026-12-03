import { describe, expect, it } from "vitest";
import { lerModelo, lerPreenchimento, type CampoModelo } from "@/lib/fichas";

const modeloValido = { nome: "Medidas do joelho", campos: [{ rotulo: "Flexão", tipo: "numero", unidade: "graus" }, { rotulo: "Dor", tipo: "nota" }] };

describe("lerModelo", () => {
  it("aceita o modelo, apara os textos e gera ids únicos para campos novos", () => {
    const r = lerModelo({ nome: "  Medidas do joelho ", campos: modeloValido.campos });
    expect(r).toEqual({
      ok: true,
      dados: {
        nome: "Medidas do joelho",
        campos: [
          { id: expect.stringMatching(/^c[a-z0-9]{8}$/), rotulo: "Flexão", tipo: "numero", unidade: "graus" },
          { id: expect.stringMatching(/^c[a-z0-9]{8}$/), rotulo: "Dor", tipo: "nota" },
        ],
      },
    });
    if (r.ok) expect(new Set(r.dados.campos.map((c) => c.id)).size).toBe(2);
  });

  it("ao editar, mantém o id dos campos que já existiam (mesmo reordenados ou com outro rótulo) e dá id novo ao resto", () => {
    const r = lerModelo({
      nome: "x",
      campos: [
        { id: "c2", rotulo: "Altura", tipo: "numero" },
        { id: "c1", rotulo: "Peso (kg)", tipo: "numero" },
        { rotulo: "Observação", tipo: "texto" },
      ],
    });
    expect(r.ok && r.dados.campos.map((c) => c.id).slice(0, 2)).toEqual(["c2", "c1"]);
    expect(r.ok && r.dados.campos[2].id).toMatch(/^c[a-z0-9]{8}$/);
  });

  it("id repetido ou inválido recebido não vale: o campo ganha um id novo e único", () => {
    const r = lerModelo({
      nome: "x",
      campos: [
        { id: "c1", rotulo: "A", tipo: "texto" },
        { id: "c1", rotulo: "B", tipo: "texto" },
        { id: "../etc", rotulo: "C", tipo: "texto" },
      ],
    });
    const ids = r.ok ? r.dados.campos.map((c) => c.id) : [];
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe("c1");
    expect(ids.every((i) => /^c[a-z0-9]{1,12}$/.test(i))).toBe(true);
  });
  it("recusa nome vazio, sem campos e mais de 20 campos", () => {
    expect(lerModelo({ nome: " ", campos: modeloValido.campos })).toMatchObject({ ok: false, erros: { nome: expect.any(String) } });
    expect(lerModelo({ nome: "x", campos: [] })).toMatchObject({ ok: false, erros: { campos: expect.any(String) } });
    const muitos = Array.from({ length: 21 }, (_, i) => ({ rotulo: `C${i}`, tipo: "texto" }));
    expect(lerModelo({ nome: "x", campos: muitos })).toMatchObject({ ok: false, erros: { campos: expect.any(String) } });
  });
  it("recusa rótulo repetido, rótulo vazio e tipo desconhecido", () => {
    expect(lerModelo({ nome: "x", campos: [{ rotulo: "A", tipo: "texto" }, { rotulo: "a", tipo: "nota" }] })).toMatchObject({ ok: false });
    expect(lerModelo({ nome: "x", campos: [{ rotulo: " ", tipo: "texto" }] })).toMatchObject({ ok: false });
    expect(lerModelo({ nome: "x", campos: [{ rotulo: "A", tipo: "foto" }] })).toMatchObject({ ok: false });
  });
  it("lixo (null, string) não quebra", () => {
    expect(lerModelo(null)).toMatchObject({ ok: false });
    expect(lerModelo("x")).toMatchObject({ ok: false });
  });
});

describe("lerPreenchimento", () => {
  const campos: CampoModelo[] = [
    { id: "c1", rotulo: "Flexão", tipo: "numero", unidade: "graus" },
    { id: "c2", rotulo: "Dor", tipo: "nota" },
    { id: "c3", rotulo: "Observação", tipo: "texto" },
    { id: "c4", rotulo: "Edema", tipo: "sim_nao" },
  ];

  it("gera a cópia com rótulo, tipo, unidade e valor já convertido", () => {
    const r = lerPreenchimento(campos, { c1: "7,5", c2: "6", c3: " ok ", c4: "sim" });
    expect(r).toEqual({
      ok: true,
      copia: [
        { rotulo: "Flexão", tipo: "numero", unidade: "graus", valor: 7.5 },
        { rotulo: "Dor", tipo: "nota", valor: 6 },
        { rotulo: "Observação", tipo: "texto", valor: "ok" },
        { rotulo: "Edema", tipo: "sim_nao", valor: true },
      ],
    });
  });
  it("campo vazio vira null, mas a ficha inteira vazia é recusada", () => {
    expect(lerPreenchimento(campos, { c2: "3" })).toMatchObject({ ok: true });
    expect(lerPreenchimento(campos, { c2: "3" }).ok && (lerPreenchimento(campos, { c2: "3" }) as { copia: { valor: unknown }[] }).copia[0].valor).toBeNull();
    expect(lerPreenchimento(campos, {})).toMatchObject({ ok: false, erros: { _form: expect.any(String) } });
    expect(lerPreenchimento(campos, { c1: "  ", c3: "" })).toMatchObject({ ok: false });
  });
  it("recusa nota 11, nota decimal, número 'abc' e sim/não desconhecido, apontando o campo", () => {
    expect(lerPreenchimento(campos, { c2: "11" })).toMatchObject({ ok: false, erros: { c2: expect.any(String) } });
    expect(lerPreenchimento(campos, { c2: "2,5" })).toMatchObject({ ok: false, erros: { c2: expect.any(String) } });
    expect(lerPreenchimento(campos, { c1: "abc" })).toMatchObject({ ok: false, erros: { c1: expect.any(String) } });
    expect(lerPreenchimento(campos, { c4: "talvez" })).toMatchObject({ ok: false, erros: { c4: expect.any(String) } });
  });
  it("recusa texto acima de 200 caracteres e número com mais de 3 casas ou infinito", () => {
    expect(lerPreenchimento(campos, { c3: "x".repeat(201) })).toMatchObject({ ok: false, erros: { c3: expect.any(String) } });
    expect(lerPreenchimento(campos, { c1: "1,2345" })).toMatchObject({ ok: false, erros: { c1: expect.any(String) } });
    expect(lerPreenchimento(campos, { c1: "1e999" })).toMatchObject({ ok: false, erros: { c1: expect.any(String) } });
  });
  it("recusa valor para campo que não existe mais no modelo (formulário aberto antes de a ficha mudar)", () => {
    const r = lerPreenchimento(campos, { c1: "5", c9: "7" });
    expect(r).toMatchObject({ ok: false, erros: { _form: "A ficha foi alterada. Volte e preencha de novo." } });
  });

  it("tipo errado (booleano, objeto, lista) em nota, número ou texto é erro, não campo vazio", () => {
    expect(lerPreenchimento(campos, { c2: true })).toMatchObject({ ok: false, erros: { c2: expect.any(String) } });
    expect(lerPreenchimento(campos, { c1: { a: 1 } })).toMatchObject({ ok: false, erros: { c1: expect.any(String) } });
    expect(lerPreenchimento(campos, { c3: ["x"] })).toMatchObject({ ok: false, erros: { c3: expect.any(String) } });
    expect(lerPreenchimento(campos, { c4: 5 })).toMatchObject({ ok: false, erros: { c4: expect.any(String) } });
  });

  it("número com mais de 12 dígitos inteiros é recusado no servidor", () => {
    expect(lerPreenchimento(campos, { c1: "9".repeat(13) })).toMatchObject({ ok: false, erros: { c1: expect.any(String) } });
    expect(lerPreenchimento(campos, { c1: "9".repeat(12) })).toMatchObject({ ok: true });
  });

  it("sim_nao aceita 'nao' como falso", () => {
    const r = lerPreenchimento(campos, { c4: "nao" });
    expect(r.ok && r.copia.find((c) => c.rotulo === "Edema")?.valor).toBe(false);
  });
});
