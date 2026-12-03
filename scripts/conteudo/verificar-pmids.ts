import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { ArtigosSchema } from "../../src/conteudo/schema";
import { lotes, titulosIguais } from "../../src/conteudo/pmids";

// Consulta o PubMed (rede). Não é chamado pelos testes nem pelo build.
const TAMANHO_LOTE = 200;
const INTERVALO_MS = 340; // ~3 requisições por segundo
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Resumo = { title?: string; error?: string };

async function consultar(ids: string[]): Promise<Record<string, Resumo>> {
  const corpo = new URLSearchParams({ db: "pubmed", retmode: "json", id: ids.join(",") });
  if (process.env.NCBI_API_KEY) corpo.set("api_key", process.env.NCBI_API_KEY);
  const res = await fetch("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: corpo,
  });
  if (!res.ok) throw new Error(`PubMed respondeu ${res.status}`);
  const json = (await res.json()) as { result?: Record<string, Resumo> };
  return json.result ?? {};
}

async function main() {
  const lido = ArtigosSchema.safeParse(parse(readFileSync("conteudo/artigos.yaml", "utf8")) ?? {});
  if (!lido.success) {
    console.error("conteudo/artigos.yaml inválido:");
    for (const i of lido.error.issues) console.error(` - ${i.path.join(".") || "(raiz)"}: ${i.message}`);
    process.exit(1);
  }
  const artigos = lido.data;
  const pmids = Object.keys(artigos);
  if (pmids.length === 0) {
    console.log("Nenhum PMID em conteudo/artigos.yaml.");
    return;
  }
  let falhas = 0;
  const grupos = lotes(pmids, TAMANHO_LOTE);
  for (let g = 0; g < grupos.length; g++) {
    if (g > 0) await dormir(INTERVALO_MS);
    const result = await consultar(grupos[g]);
    for (const pmid of grupos[g]) {
      const r = result[pmid];
      if (!r || r.error || !r.title) {
        console.error(` - PMID ${pmid}: não existe no PubMed`);
        falhas++;
      } else if (!titulosIguais(r.title, artigos[pmid].titulo)) {
        console.error(` - PMID ${pmid}: título diverge\n     yaml:   ${artigos[pmid].titulo}\n     pubmed: ${r.title}`);
        falhas++;
      }
    }
  }
  if (falhas > 0) process.exit(1);
  console.log(`${pmids.length} PMID(s) verificados.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
