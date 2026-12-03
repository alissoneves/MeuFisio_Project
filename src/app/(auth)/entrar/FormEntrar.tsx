"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { mensagemDeErroAuth } from "@/lib/acesso";
import { Aviso, Botao, Campo, estiloCartao } from "@/components/auth/Formulario";

export function FormEntrar() {
  const router = useRouter();
  const confirme = useSearchParams().get("confirme") === "1";
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setEnviando(true);
    setErro(null);
    const { error } = await criarClienteNavegador().auth.signInWithPassword({
      email: String(dados.get("email")),
      password: String(dados.get("senha")),
    });
    if (error) {
      setErro(mensagemDeErroAuth(error.message));
      setEnviando(false);
      return;
    }
    router.replace("/"); router.refresh();
  }

  return (
    <form onSubmit={enviar} style={estiloCartao}>
      <h1 style={{ fontSize: 24, margin: 0 }}>Entrar</h1>
      {confirme ? <Aviso tipo="info">Confirme seu e-mail pelo link que enviamos e depois entre.</Aviso> : null}
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="email" required />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      <Botao desabilitado={enviando}>Entrar</Botao>
      <Link href="/recuperar" style={{ color: "var(--verde-agua)" }}>Esqueci minha senha</Link>
      <Link href="/cadastrar" style={{ color: "var(--verde-agua)" }}>Tenho um convite: criar conta</Link>
    </form>
  );
}
