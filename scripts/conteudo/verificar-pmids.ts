import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { ArtigosSchema } from "../../src/conteudo/schema";
import { titulosIguais } from "../../src/conteudo/pmids";

// Consulta o PubMed (rede). Não é chamado pelos testes nem pelo build.
async function main() {
  const artigos = ArtigosSchema.parse(parse(readFileSync("conteudo/artigos.yaml", "utf8")) ?? {});
  const pmids = Object.keys(artigos);
  if (pmids.length === 0) {
    console.log("Nenhum PMID em conteudo/artigos.yaml.");
    return;
  }
  const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${pmids.join(",")}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`PubMed respondeu ${res.status}`);
  const json = (await res.json()) as { result?: Record<string, { title?: string; error?: string }> };
  let falhas = 0;
  for (const pmid of pmids) {
    const r = json.result?.[pmid];
    if (!r || r.error || !r.title) {
      console.error(` - PMID ${pmid}: não existe no PubMed`);
      falhas++;
    } else if (!titulosIguais(r.title, artigos[pmid].titulo)) {
      console.error(` - PMID ${pmid}: título diverge\n     yaml:   ${artigos[pmid].titulo}\n     pubmed: ${r.title}`);
      falhas++;
    }
  }
  if (falhas > 0) process.exit(1);
  console.log(`${pmids.length} PMID(s) verificados.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
