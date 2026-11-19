import { createClient } from "@supabase/supabase-js";
import { dadosNovoConvite } from "../src/lib/acesso";

// Uso: npm run convite:criar -- [email]
// Cria um convite válido por 14 dias (service role) e imprime o código.
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  const email = process.argv[2] || null;
  const convite = dadosNovoConvite(email);
  const supabase = createClient(url, chave, { auth: { persistSession: false } });
  const { error } = await supabase.from("convites").insert(convite);
  if (error) throw new Error(error.message);
  console.log(convite.codigo);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
