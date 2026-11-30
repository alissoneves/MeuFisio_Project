export type MotivoErro = "permissao" | "sem-fala" | "indisponivel";

export type Transcritor = {
  suportado: boolean;
  /** `aoTexto` recebe o texto acumulado da sessão de ditado; `final` é verdadeiro quando o último trecho foi confirmado. */
  iniciar(
    aoTexto: (texto: string, final: boolean) => void,
    aoErro: (motivo: MotivoErro) => void,
    /** O navegador encerrou o reconhecimento (silêncio, rede, limite): a tela volta ao estado parado. */
    aoFim?: () => void,
  ): void;
  parar(): void;
};

type ResultadoReconhecimento = { isFinal: boolean; 0: { transcript: string } };
type EventoResultado = { resultIndex: number; results: ArrayLike<ResultadoReconhecimento> };
type Reconhecimento = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: EventoResultado) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type Construtor = new () => Reconhecimento;

/**
 * Ditado gratuito pela API de voz do navegador (sem servidor nosso, sem áudio guardado).
 * Onde ela não existe (ex.: Firefox), `suportado` é falso e a tela esconde o botão.
 */
export function criarTranscritor(janela: Window): Transcritor {
  const j = janela as unknown as { SpeechRecognition?: Construtor; webkitSpeechRecognition?: Construtor };
  const Classe = j.SpeechRecognition ?? j.webkitSpeechRecognition;
  let atual: Reconhecimento | null = null;

  return {
    suportado: Classe !== undefined,
    iniciar(aoTexto, aoErro, aoFim) {
      if (!Classe) {
        aoErro("indisponivel");
        return;
      }
      const r = new Classe();
      r.lang = "pt-BR";
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        const trechos = Array.from(e.results);
        const texto = trechos.map((t) => t[0].transcript.trim()).join(" ").trim();
        aoTexto(texto, trechos.length > 0 && trechos[trechos.length - 1].isFinal);
      };
      r.onerror = (e) => {
        if (e.error === "aborted") return; // parar() dispara esse erro em alguns navegadores
        if (e.error === "not-allowed" || e.error === "service-not-allowed") aoErro("permissao");
        else if (e.error === "no-speech") aoErro("sem-fala");
        else aoErro("indisponivel");
      };
      r.onend = () => aoFim?.();
      atual = r;
      r.start();
    },
    parar() {
      atual?.stop();
    },
  };
}

/** Acrescenta um trecho ao texto com um só espaço entre eles. */
export function juntarTrechos(base: string, trecho: string): string {
  const t = trecho.trim();
  if (!t) return base.trim() === "" ? "" : base;
  return base.trim() === "" ? t : `${base.replace(/\s+$/, "")} ${t}`;
}
