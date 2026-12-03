"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Aviso, Botao, Campo, estiloCartao } from "@/components/auth/Formulario";
import { criarConvite, definirCadastroPublico, type Convite } from "./acoes";

export function PainelConvites({ convites, cadastroPublico }: { convites: Convite[]; cadastroPublico: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [publico, setPublico] = useState(cadastroPublico);
  const [pendente, iniciar] = useTransition();

  function criar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    iniciar(async () => {
      try {
        const r = await criarConvite({
          email: String(dados.get("email") ?? ""),
          diasValidade: Number(dados.get("dias") || 14),
        });
        setLink(r.link);
        setErro(null);
      } catch (x) {
        setErro((x as Error).message);
      }
    });
  }

  function alternar(v: boolean) {
    setPublico(v);
    iniciar(async () => {
      try {
        await definirCadastroPublico(v);
      } catch (x) {
        setPublico(!v);
        setErro((x as Error).message);
      }
    });
  }

  return (
    <div style={estiloCartao}>
      <h1 style={{ fontSize: 24, margin: 0 }}>Convites</h1>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <input type="checkbox" checked={publico} onChange={(e) => alternar(e.target.checked)} />
        Cadastro público (sem convite)
      </label>
      <form onSubmit={criar} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Campo rotulo="E-mail (opcional)" name="email" type="email" />
        <Campo rotulo="Validade (dias)" name="dias" type="number" min={1} max={365} defaultValue={14} />
        <Botao desabilitado={pendente}>Gerar convite</Botao>
      </form>
      {link ? <Aviso tipo="info">Link do convite: {link}</Aviso> : null}
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {convites.map((c) => (
          <li key={c.codigo} style={{ padding: 10, border: "1px solid var(--borda)", borderRadius: 12, fontSize: 14 }}>
            <strong>{c.codigo}</strong> {c.email ? `· ${c.email}` : ""}
            <br />
            <span style={{ color: "var(--muted)" }}>
              {c.usado_em ? "Usado" : `Expira em ${new Date(c.expira_em).toLocaleDateString("pt-BR")}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
