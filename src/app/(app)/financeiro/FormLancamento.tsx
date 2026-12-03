"use client";

import { useState, type FormEvent } from "react";
import { CampoSelect, CampoTexto } from "@/components/CampoForm";
import { FORMAS, rotuloForma } from "@/lib/financeiro";
import type { ResultadoAcao } from "@/lib/pacientes";
import { MSG_SEM_REDE } from "@/lib/mensagens";

type Props = {
  categorias: { id: string; nome: string; tipo: string }[];
  hoje: string;
  acao: (form: FormData) => Promise<ResultadoAcao>;
};

export function FormLancamento({ categorias, hoje, acao }: Props) {
  const [tipo, setTipo] = useState("receita");
  const [pago, setPago] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    try {
      const r = await acao(new FormData(e.currentTarget));
      // No sucesso a ação redireciona para o financeiro; só chega aqui com erro.
      if (r && !r.ok) setErros(r.erros);
    } catch {
      setErros({ _form: MSG_SEM_REDE });
    } finally {
      setEnviando(false);
    }
  }

  const doTipo = categorias.filter((c) => c.tipo === "ambas" || c.tipo === tipo);

  return (
    <form className="campos" onSubmit={enviar} noValidate>
      <section className="cartao campos">
        <CampoSelect rotulo="Tipo" nome="tipo" erros={erros} value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="receita">Receita</option>
          <option value="despesa">Despesa</option>
        </CampoSelect>
        <CampoTexto rotulo="Descrição" nome="descricao" erros={erros} autoComplete="off" />
        <CampoTexto rotulo="Valor" nome="valor" erros={erros} inputMode="decimal" placeholder="120,00" />
        <CampoTexto rotulo="Vencimento" nome="vencimento" erros={erros} type="date" defaultValue={hoje} />
        <CampoSelect rotulo="Categoria" nome="categoria_id" erros={erros} defaultValue="" key={tipo}>
          <option value="">Sem categoria</option>
          {doTipo.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </CampoSelect>
        <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <input type="checkbox" name="pago" checked={pago} onChange={(e) => setPago(e.target.checked)} />
          <span>Já foi pago</span>
        </label>
        {pago ? (
          <>
            <CampoTexto rotulo="Data do pagamento" nome="pago_em" erros={erros} type="date" defaultValue={hoje} />
            <CampoSelect rotulo="Forma de pagamento" nome="forma" erros={erros} defaultValue="">
              <option value="">Escolha</option>
              {FORMAS.map((f) => (
                <option key={f} value={f}>
                  {rotuloForma(f)}
                </option>
              ))}
            </CampoSelect>
          </>
        ) : null}
      </section>
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        Salvar lançamento
      </button>
    </form>
  );
}
