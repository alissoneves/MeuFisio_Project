import { ROTULOS_SECAO, SECOES } from "@/lib/relatorio";

/** Formulário comum (POST): o navegador baixa o PDF direto, sem JavaScript. */
export function FormRelatorio({ pacienteId, de, ate }: { pacienteId: string; de: string; ate: string }) {
  return (
    <form className="campos" method="post" action={`/pacientes/${pacienteId}/relatorio/pdf`}>
      <section className="cartao campos">
        <div className="campo">
          <label htmlFor="rel-de">De</label>
          <input id="rel-de" name="de" type="date" defaultValue={de} required />
        </div>
        <div className="campo">
          <label htmlFor="rel-ate">Até</label>
          <input id="rel-ate" name="ate" type="date" defaultValue={ate} required />
        </div>
        <fieldset className="campo">
          <legend>O que entra no relatório</legend>
          {SECOES.filter((s) => s !== "resumo" && s !== "proximos").map((s) => (
            <label key={s} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" name="secoes" value={s} defaultChecked />
              {ROTULOS_SECAO[s]}
            </label>
          ))}
        </fieldset>
      </section>
      <section className="cartao campos">
        <input type="hidden" name="secoes" value="resumo" />
        <input type="hidden" name="secoes" value="proximos" />
        <div className="campo">
          <label htmlFor="rel-resumo">Resumo da evolução (opcional)</label>
          <textarea id="rel-resumo" name="resumo" rows={5} maxLength={2000} placeholder="Escreva em linguagem simples para o paciente." />
        </div>
        <div className="campo">
          <label htmlFor="rel-proximos">Próximos passos (opcional)</label>
          <textarea id="rel-proximos" name="proximos" rows={3} maxLength={1000} />
        </div>
      </section>
      <button type="submit" className="botao-forte">
        Gerar PDF
      </button>
    </form>
  );
}
