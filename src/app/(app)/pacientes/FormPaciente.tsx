"use client";

import { useState, type FormEvent } from "react";
import { CampoArea, CampoTexto } from "@/components/CampoForm";
import { formatarTelefone, type DadosPaciente, type ResultadoAcao } from "@/lib/pacientes";
import { capitalizar, rotulos, type Segmento } from "@/lib/segmento";
import { MSG_SEM_REDE } from "@/lib/mensagens";

type Inicial = Partial<Omit<DadosPaciente, "consentimento">>;

type Props = {
  segmento: Segmento;
  /** Presente na edição: o consentimento já foi registrado no cadastro. */
  inicial?: Inicial;
  acao: (form: FormData) => Promise<ResultadoAcao>;
};

export function FormPaciente({ segmento, inicial, acao }: Props) {
  const r = rotulos(segmento);
  const edicao = inicial !== undefined;
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    try {
      const resultado = await acao(new FormData(e.currentTarget));
      // No sucesso a ação redireciona para a ficha; só chega aqui com erro.
      if (resultado && !resultado.ok) setErros(resultado.erros);
    } catch {
      setErros({ _form: MSG_SEM_REDE });
    } finally {
      setEnviando(false);
    }
  }

  const v = (campo: keyof Inicial) => (inicial?.[campo] as string | null | undefined) ?? "";
  const obrigatorioEndereco = r.enderecoObrigatorio;

  const identificacao = (
    <section className="cartao campos" key="identificacao">
      <h2 className="rotulo-secao">Identificação</h2>
      <CampoTexto rotulo="Nome" nome="nome" erros={erros} defaultValue={v("nome")} autoComplete="off" />
      <CampoTexto rotulo="Nascimento" nome="nascimento" erros={erros} type="date" defaultValue={v("nascimento")} />
      <CampoTexto rotulo="CPF (opcional)" nome="cpf" erros={erros} inputMode="numeric" defaultValue={v("cpf")} />
    </section>
  );
  const contato = (
    <section className="cartao campos" key="contato">
      <h2 className="rotulo-secao">Contato</h2>
      <CampoTexto
        rotulo="Telefone"
        nome="telefone"
        erros={erros}
        type="tel"
        placeholder="(11) 98765-4321"
        defaultValue={formatarTelefone(inicial?.telefone ?? null)}
      />
      <CampoTexto rotulo="E-mail" nome="email" erros={erros} type="email" defaultValue={v("email")} />
      <CampoTexto
        rotulo="Contato de emergência ou cuidador"
        nome="contato_emergencia_nome"
        erros={erros}
        defaultValue={v("contato_emergencia_nome")}
      />
      <CampoTexto
        rotulo="Telefone do contato de emergência"
        nome="contato_emergencia_telefone"
        erros={erros}
        type="tel"
        defaultValue={v("contato_emergencia_telefone")}
      />
    </section>
  );
  const endereco = (
    <section className="cartao campos" key="endereco">
      <h2 className="rotulo-secao">Endereço{obrigatorioEndereco ? " do atendimento" : ""}</h2>
      <CampoTexto rotulo="CEP" nome="cep" erros={erros} inputMode="numeric" defaultValue={v("cep")} />
      <CampoTexto rotulo="Logradouro" nome="logradouro" erros={erros} defaultValue={v("logradouro")} />
      <CampoTexto rotulo="Número" nome="numero" erros={erros} defaultValue={v("numero")} />
      <CampoTexto rotulo="Complemento" nome="complemento" erros={erros} defaultValue={v("complemento")} />
      <CampoTexto rotulo="Bairro" nome="bairro" erros={erros} defaultValue={v("bairro")} />
      <CampoTexto rotulo="Cidade" nome="cidade" erros={erros} defaultValue={v("cidade")} />
      <CampoTexto rotulo="UF" nome="uf" erros={erros} maxLength={2} defaultValue={v("uf")} />
      <CampoTexto rotulo="Ponto de referência" nome="referencia" erros={erros} defaultValue={v("referencia")} />
    </section>
  );
  const saude = (
    <section className="cartao campos" key="saude">
      <h2 className="rotulo-secao">Saúde</h2>
      <CampoArea rotulo="Queixa principal" nome="queixa_principal" erros={erros} defaultValue={v("queixa_principal")} />
      <CampoArea
        rotulo="Diagnóstico clínico"
        nome="diagnostico_clinico"
        erros={erros}
        defaultValue={v("diagnostico_clinico")}
      />
      <CampoTexto rotulo="Convênio" nome="convenio" erros={erros} defaultValue={v("convenio")} />
      <CampoArea rotulo="Observações" nome="observacoes" erros={erros} defaultValue={v("observacoes")} />
    </section>
  );

  return (
    <form onSubmit={enviar} className="formulario" noValidate>
      {obrigatorioEndereco ? [identificacao, endereco, contato, saude] : [identificacao, contato, endereco, saude]}
      {edicao ? null : (
        <section className="cartao campos">
          <h2 className="rotulo-secao">Consentimento</h2>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <input type="checkbox" name="consentimento" aria-describedby={erros.consentimento ? "erro-consentimento" : undefined} />
            <span>
              {capitalizar(r.pessoa.singular)} autorizou o registro dos seus dados de saúde para o atendimento (LGPD).
            </span>
          </label>
          {erros.consentimento ? (
            <p role="alert" id="erro-consentimento" className="erro-campo">
              {erros.consentimento}
            </p>
          ) : null}
        </section>
      )}
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        {edicao ? "Salvar alterações" : `Cadastrar ${r.pessoa.singular}`}
      </button>
    </form>
  );
}
