"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { podeMudarStatus, type StatusAtendimento } from "@/lib/agenda";
import type { ConflitoInfo, ResultadoAgendar } from "../acoes";

type Props = {
  status: StatusAtendimento;
  data: string;
  hora: string;
  mudar: (status: StatusAtendimento) => Promise<{ ok: boolean; erro?: string }>;
  remarcar: (form: FormData) => Promise<ResultadoAgendar>;
};

const ALVOS: { status: StatusAtendimento; rotulo: string }[] = [
  { status: "confirmado", rotulo: "Confirmar" },
  { status: "realizado", rotulo: "Realizado" },
  { status: "faltou", rotulo: "Faltou" },
  { status: "cancelado", rotulo: "Cancelar" },
  { status: "agendado", rotulo: "Reativar" },
];

export function AcoesAtendimento({ status, data, hora, mudar, remarcar }: Props) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [remarcando, setRemarcando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [conflitos, setConflitos] = useState<ConflitoInfo[]>([]);
  const formulario = useRef<HTMLFormElement>(null);

  // "Reativar" só faz sentido para faltou/cancelado; de confirmado, o caminho é "Reagendar".
  const alvos = ALVOS.filter((a) => podeMudarStatus(status, a.status) && (a.status !== "agendado" || status !== "confirmado"));

  function aplicar(proximo: StatusAtendimento) {
    setErro(null);
    iniciar(async () => {
      const r = await mudar(proximo);
      if (!r.ok) setErro(r.erro ?? "Não foi possível mudar o status.");
      else router.refresh();
    });
  }

  function salvarHorario(forcar: boolean) {
    if (!formulario.current) return;
    const dados = new FormData(formulario.current);
    if (forcar) dados.set("ignorar_conflito", "on");
    setErros({});
    setConflitos([]);
    iniciar(async () => {
      const r = await remarcar(dados);
      // No sucesso a ação redireciona para o detalhe; só chega aqui com erro ou aviso de conflito.
      if (r && !r.ok) {
        setErros(r.erros);
        setConflitos("conflitos" in r ? r.conflitos : []);
      }
    });
  }

  return (
    <section className="cartao" aria-label="Ações do atendimento">
      <div className="ficha-acoes">
        {alvos.map((a) => (
          <button key={a.status} type="button" className="botao-secundario" disabled={pendente} onClick={() => aplicar(a.status)}>
            {a.rotulo}
          </button>
        ))}
        {status !== "realizado" ? (
          <button type="button" className="botao-secundario" onClick={() => setRemarcando((v) => !v)} aria-expanded={remarcando}>
            Reagendar
          </button>
        ) : null}
      </div>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      {remarcando ? (
        <form
          ref={formulario}
          className="campos"
          onSubmit={(e) => {
            e.preventDefault();
            salvarHorario(false);
          }}
          noValidate
        >
          <label className="campo">
            <span>Nova data</span>
            <input name="data" type="date" defaultValue={data} aria-invalid={erros.data ? true : undefined} />
          </label>
          <label className="campo">
            <span>Nova hora</span>
            <input name="hora" type="time" defaultValue={hora} aria-invalid={erros.hora ? true : undefined} />
          </label>
          {erros.data || erros.hora || erros._form ? (
            <p role="alert" className="erro-campo">
              {erros.data ?? erros.hora ?? erros._form}
            </p>
          ) : null}
          {conflitos.length > 0 ? (
            <div role="alert" className="aviso-conflito">
              <p style={{ margin: 0 }}>
                Já existe atendimento nesse horário: {conflitos.map((c) => `${c.nome} às ${c.hora}`).join(", ")}. Você pode reagendar mesmo assim.
              </p>
              <button type="button" className="botao-secundario" disabled={pendente} onClick={() => salvarHorario(true)}>
                Reagendar mesmo assim
              </button>
            </div>
          ) : null}
          <button type="submit" className="botao-forte" disabled={pendente}>
            Salvar novo horário
          </button>
        </form>
      ) : null}
    </section>
  );
}
