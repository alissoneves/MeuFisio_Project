import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { destinoDeAcesso, resolverTemOrganizacao, rotaDesativada } from "@/lib/acesso";

export async function proxy(request: NextRequest) {
  let resposta = NextResponse.next({ request });
  let logado = false;
  let emailConfirmado = false;
  let termosAceitos = false;
  let temOrganizacao = false;

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (lista) => {
            lista.forEach(({ name, value }) => request.cookies.set(name, value));
            resposta = NextResponse.next({ request });
            lista.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
          },
        },
      },
    );
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      logado = true;
      emailConfirmado = Boolean(data.user.email_confirmed_at);
      // As duas consultas são independentes: uma ida só ao banco.
      const [{ data: perfil }, { data: vinculo, error: erroVinculo }] = await Promise.all([
        supabase.from("perfis").select("termos_aceitos_em").eq("id", data.user.id).maybeSingle(),
        supabase.from("membros").select("org_id").eq("user_id", data.user.id).limit(1),
      ]);
      termosAceitos = Boolean(perfil?.termos_aceitos_em);
      temOrganizacao = resolverTemOrganizacao(vinculo, erroVinculo);
    }
  } catch {
    // Supabase inacessível: trata como não logado.
  }

  const { pathname } = request.nextUrl;
  const destino = destinoDeAcesso({ logado, emailConfirmado, termosAceitos, temOrganizacao }, pathname);
  if (!destino) {
    if (!rotaDesativada(pathname)) return resposta;
    if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "Não encontrado." }, { status: 404 });
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }
  const redirecionar = NextResponse.redirect(new URL(destino, request.url));
  resposta.cookies.getAll().forEach((c) => redirecionar.cookies.set(c));
  return redirecionar;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|serwist|favicon.ico|icone.svg|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json)$).*)",
  ],
};
