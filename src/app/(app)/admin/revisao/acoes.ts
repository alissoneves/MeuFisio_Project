"use server";

import { z } from "zod";
import { exigirPapel } from "@/lib/papel";
import { extrairIdYoutube } from "@/lib/revisao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/** ID global de item do conteúdo, ex.: `pergunta:ombro.local_dor`, `termo:adm`. */
const Item = z.string().max(200).regex(/^[a-z]+:[a-z0-9_]+(\.[a-z0-9_]+)*$/, "Item inválido.");
const Hash = z.string().regex(/^[a-f0-9]{6,64}$/i, "Hash inválido.");
const IdTeste = z.string().max(100).regex(/^[a-z0-9_]+$/, "Teste inválido.");
const ItemLiberacao = z.string().regex(/^(area|regiao):[a-z0-9_]+$/, "Item de liberação inválido.");

function validar<T>(s: z.ZodType<T>, v: unknown): T {
  const r = s.safeParse(v);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Dados inválidos.");
  return r.data;
}

function falhou(error: { message: string } | null) {
  if (error) throw new Error("Não foi possível salvar. Tente de novo.");
}

export async function marcarRevisado(item: string, hash: string): Promise<{ ok: true }> {
  const uid = await exigirPapel("revisor", "admin");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("revisoes").upsert({
    item: validar(Item, item),
    hash: validar(Hash, hash),
    revisado_por: uid,
    revisado_em: new Date().toISOString(),
  });
  falhou(error);
  return { ok: true };
}

export async function desmarcarRevisado(item: string): Promise<{ ok: true }> {
  await exigirPapel("revisor", "admin");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("revisoes").delete().eq("item", validar(Item, item));
  falhou(error);
  return { ok: true };
}

export async function enviarSugestao(item: string, texto: string): Promise<{ ok: true }> {
  const uid = await exigirPapel("revisor", "admin");
  const t = validar(z.string().trim().min(3, "Sugestão muito curta.").max(2000, "Sugestão muito longa."), texto);
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("sugestoes").insert({ item: validar(Item, item), texto: t, autor: uid });
  falhou(error);
  return { ok: true };
}

/** URL vazia remove o vídeo; senão precisa ser um link do YouTube. */
export async function definirVideo(testeId: string, url: string): Promise<{ ok: true; youtubeId: string | null }> {
  const uid = await exigirPapel("revisor", "admin");
  const id = validar(IdTeste, testeId);
  const supabase = await criarClienteServidor();
  if (!url.trim()) {
    const { error } = await supabase.from("videos").delete().eq("teste_id", id);
    falhou(error);
    return { ok: true, youtubeId: null };
  }
  const youtubeId = extrairIdYoutube(url);
  if (!youtubeId) throw new Error("Link do YouTube inválido.");
  const { error } = await supabase
    .from("videos")
    .upsert({ teste_id: id, youtube_id: youtubeId, atualizado_por: uid });
  falhou(error);
  return { ok: true, youtubeId };
}

export async function marcarSugestaoAplicada(id: string): Promise<{ ok: true }> {
  await exigirPapel("admin");
  // `sugestoes` não tem policy de update: o servidor usa a chave de serviço após checar o papel.
  const { error } = await criarClienteAdmin()
    .from("sugestoes")
    .update({ aplicada: true })
    .eq("id", validar(z.uuid(), id));
  falhou(error);
  return { ok: true };
}

export async function definirLiberacao(item: string, liberado: boolean): Promise<{ ok: true }> {
  await exigirPapel("admin");
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("liberacoes")
    .upsert({ item: validar(ItemLiberacao, item), liberado: validar(z.boolean(), liberado) });
  falhou(error);
  return { ok: true };
}
