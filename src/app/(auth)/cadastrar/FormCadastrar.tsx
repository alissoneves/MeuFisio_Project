"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { mensagemDeErroAuth } from "@/lib/acesso";
import { Aviso, Botao, Campo, estiloCartao } from "@/components/auth/Formulario";

export function FormCadastrar({ cadastroPublico }: { cadastroPublico: boolean }) {
  const router = useRouter();
  const conviteDoLink = useSearchParams().get("convite") ?? "";
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    setEnviando(true);
    setErro(null);
    const supabase = criarClienteNavegador();
    const { data, error } = await supabase.auth.signUp({
      email: String(dados.get("email")),
      password: String(dados.get("senha")),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/confirmar`,
        data: {
          convite: String(dados.get("convite") ?? conviteDoLink).trim().toUpperCase(),
          nome: String(dados.get("nome")).trim(),
          aceitou_termos: true,
        },
      },
    });
    if (error) {
      setErro(mensagemDeErroAuth(error.message));
      setEnviando(false);
      return;
    }
    if (data.session) {
      // Sem confirmação de e-mail: já há sessão, então registra o aceite agora.
      const { error: erroTermos } = await supabase
        .from("perfis")
        .update({ termos_aceitos_em: new Date().toISOString() })
        .eq("id", data.session.user.id);
      if (erroTermos) {
        // Conta criada, mas o aceite não foi gravado: a tela de termos permite aceitar de novo.
        router.replace("/termos?aceitar=1");
        router.refresh();
        return;
      }
      router.replace("/"); router.refresh();
      return;
    }
    router.replace("/entrar?confirme=1"); router.refresh();
  }

  return (
    <form onSubmit={enviar} style={estiloCartao}>
      <h1 style={{ fontSize: 24, margin: 0 }}>Criar conta</h1>
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <Campo rotulo="Nome" name="nome" autoComplete="name" required />
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="email" required />
      <Campo rotulo="Senha (mínimo 8 caracteres)" name="senha" type="password" autoComplete="new-password" minLength={8} required />
      {cadastroPublico ? null : (
        <Campo rotulo="Código de convite" name="convite" defaultValue={conviteDoLink} autoCapitalize="characters" />
      )}
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14 }}>
        <input type="checkbox" name="termos" required style={{ marginTop: 3 }} />
        <span>
          Li e aceito os <Link href="/termos" style={{ color: "var(--verde-agua)" }}>Termos de uso</Link> e a{" "}
          <Link href="/privacidade" style={{ color: "var(--verde-agua)" }}>Política de privacidade</Link>.
        </span>
      </label>
      <Botao desabilitado={enviando}>Criar conta</Botao>
      <Link href="/entrar" style={{ color: "var(--verde-agua)" }}>Já tenho conta</Link>
    </form>
  );
}
