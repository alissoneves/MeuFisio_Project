"use client";

/** Arquivar pede confirmação: o paciente sai da lista, mas o histórico fica guardado. */
export function BotaoArquivar({ acao, pessoa }: { acao: () => Promise<void>; pessoa: string }) {
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!window.confirm(`Arquivar este ${pessoa}? Ele sai da lista, mas o histórico fica guardado.`)) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" className="botao-secundario">
        Arquivar {pessoa}
      </button>
    </form>
  );
}
