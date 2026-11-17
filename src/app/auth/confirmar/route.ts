import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { caminhoInterno } from "@/lib/acesso";

// Callback do link do e-mail (confirmação de cadastro e recuperação de senha).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = caminhoInterno(searchParams.get("next"));

  const supabase = await criarClienteServidor();
  let erro: string | null = null;
  if (code) {
    erro = (await supabase.auth.exchangeCodeForSession(code)).error?.message ?? null;
  } else if (tokenHash && type) {
    erro = (await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error?.message ?? null;
  } else {
    erro = "link inválido";
  }
  if (erro) return NextResponse.redirect(`${origin}/entrar?confirme=1`);

  // O aceite dos termos foi marcado no cadastro; grava a data ao confirmar o e-mail.
  const { data } = await supabase.auth.getUser();
  if (data.user?.user_metadata?.aceitou_termos === true) {
    await supabase
      .from("perfis")
      .update({ termos_aceitos_em: new Date().toISOString() })
      .eq("id", data.user.id)
      .is("termos_aceitos_em", null);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
