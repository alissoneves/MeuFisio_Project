"use client";

import { useState, type FormEvent } from "react";
import { CampoSelect, CampoTexto } from "@/components/CampoForm";
import { lerValor } from "@/lib/atendimentos";
import { FORMAS, parcelar, rotuloForma } from "@/lib/financeiro";
import type { ResultadoAcao } from "@/lib/pacientes";
import { valorEmReais } from "@/lib/whatsapp";

type Props = {
  hoje: string;
  acao: (form: FormData) => Promise<ResultadoAcao>;
};

export function FormPacote({ hoje, acao }: Props) {
  const [valor, setValor] = useState("");
  const [parcelas, setParcelas] = useState("1");
  const [pago, setPago] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    const r = await acao(new FormData(e.currentTarget));
    // No sucesso a ação redireciona para a ficha; só chega aqui com erro.
    if (r && !r.ok) setErros(r.erros);
    setEnviando(false);
  }

  const n = Number(parcelas);
  const total = lerValor(valor);
  let divisao: string | null = null;
  if (n > 1 && total !== null && total > 0) {
    const p = parcelar(total, n, hoje);
    divisao =
      p[0].valor === p[1].valor
        ? `${n} parcelas de ${valorEmReais(p[0].valor)}`
        : `1ª de ${valorEmReais(p[0].valor)} e ${n - 1} de ${valorEmReais(p[1].valor)}`;
  }

  return (
    <form className="campos" onSubmit={enviar} noValidate>
      <section className="cartao campos">
        <CampoTexto rotulo="Nome do pacote" nome="nome" erros={erros} autoComplete="off" placeholder="Pacote de 10 sessões" />
        <CampoTexto rotulo="Quantidade de sessões" nome="sessoes_total" erros={erros} type="number" inputMode="numeric" />
        <CampoTexto
          rotulo="Valor total"
          nome="valor"
          erros={erros}
          inputMode="decimal"
          placeholder="800,00"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        <CampoSelect rotulo="Parcelas" nome="parcelas" erros={erros} value={parcelas} onChange={(e) => setParcelas(e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((v) => (
            <option key={v} value={v}>
              {v === "1" ? "À vista" : `${v}x`}
            </option>
          ))}
        </CampoSelect>
        {divisao ? <p className="vazio">{divisao}</p> : null}
        <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <input type="checkbox" name="pago" checked={pago} onChange={(e) => setPago(e.target.checked)} />
          <span>A primeira parcela já foi paga</span>
        </label>
        {pago ? (
          <CampoSelect rotulo="Forma de pagamento" nome="forma" erros={erros} defaultValue="">
            <option value="">Escolha</option>
            {FORMAS.map((f) => (
              <option key={f} value={f}>
                {rotuloForma(f)}
              </option>
            ))}
          </CampoSelect>
        ) : null}
      </section>
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        Vender pacote
      </button>
    </form>
  );
}
