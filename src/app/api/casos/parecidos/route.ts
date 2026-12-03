import { NextResponse } from "next/server";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const uuid = z.uuid();

/** Casos parecidos do próprio usuário (RPC `casos_parecidos`, limite padrão 3). */
export async function GET(request: Request) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ erro: "não autenticado" }, { status: 401 });

  const qs = new URL(request.url).searchParams;
  const texto = (qs.get("texto") ?? "").trim().slice(0, 1000);
  const regiao = qs.get("regiao") || null;
  const principal = qs.get("principal") || null;
  const excluir = qs.get("excluir") || null;
  if (excluir && !uuid.safeParse(excluir).success) {
    return NextResponse.json({ erro: "excluir inválido" }, { status: 400 });
  }
  if (texto.length < 4 && !regiao) return NextResponse.json({ casos: [] });

  const r = await supabase.rpc("casos_parecidos", {
    p_texto: texto,
    p_regiao: regiao,
    p_principal: principal,
    p_excluir: excluir,
  });
  if (r.error) return NextResponse.json({ erro: "falha na busca" }, { status: 500 });
  return NextResponse.json({ casos: r.data ?? [] });
}
