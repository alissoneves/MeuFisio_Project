import { spawnSync } from "node:child_process";
import { join } from "node:path";

// Aplica as migrations no banco remoto sem shell (funciona no Windows) e sem
// imprimir a URL de conexão.
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL não definida (.env.local).");
  process.exit(1);
}
const cli = join(process.cwd(), "node_modules", "supabase", "dist", "supabase.js");
const r = spawnSync(process.execPath, [cli, "db", "push", `--remote=${url}`, "--yes"], {
  stdio: "inherit",
});
process.exit(r.status ?? 1);
