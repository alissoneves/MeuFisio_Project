import { NextResponse } from "next/server";
import { z } from "zod";
import { ErroRepositorio, gravarCaso, obterCaso } from "@/lib/casos/repositorio";
import { CasoLocalSchema, type CasoLocal } from "@/lib/casos/tipos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/** Recebe um caso da fila offline do aparelho (upsert com controle de `revisao`). */
export async function PUT(request: Request, { params }: { params: Promise<{ casoId: string }> }) {
  const { casoId } = await params;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ erro: "não autenticado" }, { status: 401 });

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido" }, { status: 400 });
  }
  const validado = CasoLocalSchema.safeParse(corpo);
  if (!validado.success) {
    return NextResponse.json({ erro: "caso inválido", detalhes: validado.error.issues }, { status: 400 });
  }
  if (validado.data.id !== casoId) {
    return NextResponse.json({ erro: "id do corpo difere da URL" }, { status: 400 });
  }

  try {
    const r = await gravarCaso(supabase, data.user.id, validado.data as CasoLocal);
    if (r.tipo === "conflito") return NextResponse.json({ atual: r.atual }, { status: 409 });
    if (r.tipo === "nao_encontrado") return NextResponse.json({ erro: "caso não encontrado" }, { status: 404 });
    return NextResponse.json({ numero: r.numero });
  } catch (e) {
    if (e instanceof ErroRepositorio) return NextResponse.json({ erro: "falha ao gravar" }, { status: 500 });
    throw e;
  }
}

/** Caso do servidor, para abrir num aparelho que não tem a cópia local. */
export async function GET(_request: Request, { params }: { params: Promise<{ casoId: string }> }) {
  const { casoId } = await params;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ erro: "não autenticado" }, { status: 401 });
  if (!z.uuid().safeParse(casoId).success) return NextResponse.json({ erro: "id inválido" }, { status: 400 });
  try {
    const caso = await obterCaso(casoId);
    if (!caso) return NextResponse.json({ erro: "caso não encontrado" }, { status: 404 });
    return NextResponse.json({ caso });
  } catch (e) {
    if (e instanceof ErroRepositorio) return NextResponse.json({ erro: "falha ao ler" }, { status: 500 });
    throw e;
  }
}
