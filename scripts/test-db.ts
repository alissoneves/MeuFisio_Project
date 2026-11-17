import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { analisarTap } from "./lib/tap";

// Executa cada supabase/tests/*.test.sql (begin ... rollback) como uma query
// simples e analisa a saída TAP do pgTAP. Sem Docker.
async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL não definida (.env.local).");
  const dir = join(process.cwd(), "supabase", "tests");
  const pedidos = process.argv.slice(2).map((a) => a.replace(/^.*[\/]/, ""));
  const arquivos = pedidos.length > 0 ? pedidos : readdirSync(dir).filter((f) => f.endsWith(".test.sql")).sort();
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  let falhou = false;
  try {
    for (const arquivo of arquivos) {
      console.log(`# ${arquivo}`);
      try {
        const resultados = await sql.unsafe(readFileSync(join(dir, arquivo), "utf8")).simple();
        const linhas: string[] = [];
        for (const r of resultados as unknown as Record<string, unknown>[][]) {
          for (const row of r) {
            const v = Object.values(row)[0];
            if (typeof v === "string") linhas.push(v);
          }
        }
        linhas.forEach((l) => console.log(l));
        const { problemas } = analisarTap(linhas);
        if (problemas.length > 0) {
          falhou = true;
          console.error(`FALHA em ${arquivo}: ${problemas.join("; ")}`);
        }
      } catch (e) {
        falhou = true;
        console.error(`ERRO em ${arquivo}: ${(e as Error).message}`);
        await sql.unsafe("rollback").simple().catch(() => {});
      }
    }
  } finally {
    await sql.end();
  }
  process.exit(falhou ? 1 : 0);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
