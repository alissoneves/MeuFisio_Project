import { describe, expect, it, vi } from "vitest";
import { criarTranscritor, juntarTrechos } from "@/lib/ia/transcricao";

type Resultado = { isFinal: boolean; 0: { transcript: string } };

class ReconhecimentoFalso {
  static ultima: ReconhecimentoFalso;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: ((e: { resultIndex: number; results: Resultado[] }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    ReconhecimentoFalso.ultima = this;
  }
}

const janelaCom = (nome: "SpeechRecognition" | "webkitSpeechRecognition") =>
  ({ [nome]: ReconhecimentoFalso }) as unknown as Window;

describe("criarTranscritor", () => {
  it("sem a API do navegador não é suportado", () => {
    expect(criarTranscritor({} as Window).suportado).toBe(false);
  });

  it("usa a API com prefixo, em português do Brasil, contínua e com parciais", () => {
    const t = criarTranscritor(janelaCom("webkitSpeechRecognition"));
    expect(t.suportado).toBe(true);
    t.iniciar(vi.fn(), vi.fn());
    const r = ReconhecimentoFalso.ultima;
    expect(r.lang).toBe("pt-BR");
    expect(r.continuous).toBe(true);
    expect(r.interimResults).toBe(true);
    expect(r.start).toHaveBeenCalled();
  });

  it("entrega o texto parcial e o final", () => {
    const t = criarTranscritor(janelaCom("SpeechRecognition"));
    const aoTexto = vi.fn();
    t.iniciar(aoTexto, vi.fn());
    const r = ReconhecimentoFalso.ultima;
    r.onresult!({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "paciente refere" } }] });
    r.onresult!({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "paciente refere dor" } }] });
    expect(aoTexto).toHaveBeenNthCalledWith(1, "paciente refere", false);
    expect(aoTexto).toHaveBeenNthCalledWith(2, "paciente refere dor", true);
  });

  it("traduz os erros do navegador", () => {
    const t = criarTranscritor(janelaCom("SpeechRecognition"));
    const aoErro = vi.fn();
    t.iniciar(vi.fn(), aoErro);
    const r = ReconhecimentoFalso.ultima;
    r.onerror!({ error: "not-allowed" });
    r.onerror!({ error: "service-not-allowed" });
    r.onerror!({ error: "no-speech" });
    r.onerror!({ error: "network" });
    expect(aoErro.mock.calls.map((c) => c[0])).toEqual(["permissao", "permissao", "sem-fala", "indisponivel"]);
  });

  it("avisa quando o navegador encerra o reconhecimento sozinho", () => {
    const t = criarTranscritor(janelaCom("SpeechRecognition"));
    const aoFim = vi.fn();
    t.iniciar(vi.fn(), vi.fn(), aoFim);
    ReconhecimentoFalso.ultima.onend!();
    expect(aoFim).toHaveBeenCalledTimes(1);
  });

  it("parar chama stop", () => {
    const t = criarTranscritor(janelaCom("SpeechRecognition"));
    t.iniciar(vi.fn(), vi.fn());
    t.parar();
    expect(ReconhecimentoFalso.ultima.stop).toHaveBeenCalled();
  });
});

describe("juntarTrechos", () => {
  it("junta com um espaço, sem duplicar nem começar com espaço", () => {
    expect(juntarTrechos("", "oi")).toBe("oi");
    expect(juntarTrechos("a ", " b")).toBe("a b");
    expect(juntarTrechos("a", "")).toBe("a");
    expect(juntarTrechos("", "  ")).toBe("");
  });
});
