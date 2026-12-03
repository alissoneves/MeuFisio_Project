"use client";

import { useRef, useState, type FormEvent } from "react";
import { CampoSelect, CampoTexto } from "@/components/CampoForm";
import { LOCAIS, TIPOS, rotuloLocal, rotuloTipo, type LocalAtendimento, type TipoAtendimento } from "@/lib/agenda";
import { rotulos, type Segmento } from "@/lib/segmento";
import type { ConflitoInfo, ResultadoAgendar } from "./acoes";
import { MSG_SEM_REDE } from "@/lib/mensagens";

type Inicial = {
  paciente_id?: string;
  data?: string;
  hora?: string;
  tipo?: TipoAtendimento;
  local?: LocalAtendimento;
};

const DIAS_DA_SEMANA: { valor: string; rotulo: string }[] = [
  { valor: "1", rotulo: "Segunda" },
  { valor: "2", rotulo: "Terça" },
  { valor: "3", rotulo: "Quarta" },
  { valor: "4", rotulo: "Quinta" },
  { valor: "5", rotulo: "Sexta" },
  { valor: "6", rotulo: "Sábado" },
  { valor: "0", rotulo: "Domingo" },
];

type Props = {
  segmento: Segmento;
  pacientes: { id: string; nome: string }[];
  inicial?: Inicial;
  acao: (form: FormData) => Promise<ResultadoAgendar>;
};

export function FormAtendimento({ segmento, pacientes, inicial, acao }: Props) {
  const r = rotulos(segmento);
  const formulario = useRef<HTMLFormElement>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [conflitos, setConflitos] = useState<ConflitoInfo[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [local, setLocal] = useState<LocalAtendimento>(
    inicial?.local ?? (segmento === "domiciliar" ? "domicilio" : "consultorio"),
  );
  const [repetir, setRepetir] = useState(false);

  async function enviar(forcar: boolean) {
    if (!formulario.current) return;
    const dados = new FormData(formulario.current);
    if (forcar) dados.set("ignorar_conflito", "on");
    setEnviando(true);
    setErros({});
    setConflitos([]);
    try {
      const resultado = await acao(dados);
      // No sucesso a ação redireciona para a agenda; só chega aqui com erro ou aviso de conflito.
      if (resultado && !resultado.ok) {
        setErros(resultado.erros);
        setConflitos("conflitos" in resultado ? resultado.conflitos : []);
      }
    } catch {
      setErros({ _form: MSG_SEM_REDE });
    } finally {
      setEnviando(false);
    }
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void enviar(false);
  }

  return (
    <form ref={formulario} onSubmit={aoEnviar} className="formulario" noValidate>
      <section className="cartao campos">
        <CampoSelect rotulo="Paciente" nome="paciente_id" erros={erros} defaultValue={inicial?.paciente_id ?? ""}>
          <option value="">Escolha o paciente</option>
          {pacientes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </CampoSelect>
        <CampoTexto rotulo="Data" nome="data" erros={erros} type="date" defaultValue={inicial?.data ?? ""} />
        <CampoTexto rotulo="Hora" nome="hora" erros={erros} type="time" defaultValue={inicial?.hora ?? ""} />
        <CampoTexto rotulo="Duração (minutos)" nome="duracao_min" erros={erros} type="number" defaultValue="50" min={5} max={480} />
      </section>

      <section className="cartao campos">
        <CampoSelect
          rotulo="Tipo"
          nome="tipo"
          erros={erros}
          defaultValue={inicial?.tipo ?? (segmento === "pilates" ? "aula" : "sessao")}
        >
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {rotuloTipo(t, segmento)}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect
          rotulo="Local"
          nome="local"
          erros={erros}
          value={local}
          onChange={(e) => setLocal(e.target.value as LocalAtendimento)}
        >
          {LOCAIS.map((l) => (
            <option key={l} value={l}>
              {rotuloLocal(l, segmento)}
            </option>
          ))}
        </CampoSelect>
        {local === "domicilio" ? (
          <CampoTexto
            rotulo="Endereço da visita"
            nome="endereco"
            erros={erros}
            placeholder="Em branco usa o endereço do paciente"
          />
        ) : null}
        <CampoTexto rotulo="Valor (R$)" nome="valor" erros={erros} inputMode="decimal" placeholder="120,00" />
      </section>

      <section className="cartao campos">
        <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 600 }}>
          <input type="checkbox" name="repetir" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} />
          Repetir toda semana
        </label>
        {repetir ? (
          <>
            <fieldset className="grupo-dias">
              <legend>Nos dias</legend>
              {DIAS_DA_SEMANA.map((dia) => (
                <label key={dia.valor} className="dia-da-semana">
                  <input type="checkbox" name="dias" value={dia.valor} />
                  {dia.rotulo}
                </label>
              ))}
            </fieldset>
            {erros.dias ? (
              <p role="alert" className="erro-campo">
                {erros.dias}
              </p>
            ) : null}
            <CampoTexto rotulo="Repetir até" nome="ate" erros={erros} type="date" />
          </>
        ) : null}
      </section>

      {conflitos.length > 0 ? (
        <div role="alert" className="aviso-conflito">
          <p style={{ margin: 0 }}>
            Já existe atendimento nesse horário: {conflitos.map((c) => `${c.nome} às ${c.hora}`).join(", ")}. Você pode
            agendar mesmo assim.
          </p>
          <button type="button" className="botao-secundario" disabled={enviando} onClick={() => void enviar(true)}>
            Agendar mesmo assim
          </button>
        </div>
      ) : null}
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        Agendar {r.unidade.singular}
      </button>
    </form>
  );
}
