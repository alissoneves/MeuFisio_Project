import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Cliente com service role: ignora RLS. Somente no servidor. */
export function criarClienteAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
