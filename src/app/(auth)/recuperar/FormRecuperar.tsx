"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { mensagemDeErroAuth } from "@/lib/acesso";
import { Aviso, Botao, Campo, estiloCartao } from "@/components/auth/Formulario";

export function FormRecuperar() {
  const router = useRouter();
  const nova = useSearchParams().get("nova") === "1";
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setEnviando(true);
    setErro(null);
    const auth = criarClienteNavegador().auth;
    if (nova) {
      const { error } = await auth.updateUser({ password: String(dados.get("senha")) });
      if (error) {
        setErro(mensagemDeErroAuth(error.message));
        setEnviando(false);
        return;
      }
      router.replace("/"); router.refresh();
      return;
    }
    const { error } = await auth.resetPasswordForEmail(String(dados.get("email")), {
      redirectTo: `${window.location.origin}/auth/confirmar?next=${encodeURIComponent("/recuperar?nova=1")}`,
    });
    setEnviando(false);
    if (error) setErro(mensagemDeErroAuth(error.message));
    else setAviso("Se o e-mail estiver cadastrado, enviamos um link para redefinir a senha.");
  }

  return (
    <form onSubmit={enviar} style={estiloCartao}>
      <h1 style={{ fontSize: 24, margin: 0 }}>{nova ? "Nova senha" : "Recuperar senha"}</h1>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      {aviso ? <Aviso tipo="info">{aviso}</Aviso> : null}
      {nova ? (
        <Campo rotulo="Nova senha (mínimo 8 caracteres)" name="senha" type="password" autoComplete="new-password" minLength={8} required />
      ) : (
        <Campo rotulo="E-mail" name="email" type="email" autoComplete="email" required />
      )}
      <Botao desabilitado={enviando}>{nova ? "Salvar senha" : "Enviar link"}</Botao>
      <Link href="/entrar" style={{ color: "var(--verde-agua)" }}>Voltar para entrar</Link>
    </form>
  );
}
