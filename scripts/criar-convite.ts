import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Uso: npm run convite:criar -- [email]
// Cria um convite válido por 14 dias (service role) e imprime o código.
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  const email = process.argv[2] || null;
  const codigo = randomBytes(9).toString("base64url");
  const expira_em = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const supabase = createClient(url, chave, { auth: { persistSession: false } });
  const { error } = await supabase.from("convites").insert({ codigo, email, expira_em });
  if (error) throw new Error(error.message);
  console.log(codigo);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
