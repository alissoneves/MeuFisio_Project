import { mkdirSync, writeFileSync } from "node:fs";
import { compilarBase } from "../../src/conteudo/compilar";

const pacote = compilarBase("conteudo");
mkdirSync("public/conteudo", { recursive: true });
writeFileSync(`public/conteudo/${pacote.versao}.json`, JSON.stringify(pacote));
writeFileSync("public/conteudo/atual.json", JSON.stringify({ versao: pacote.versao }));
console.log(`Conteúdo compilado: versão ${pacote.versao}`);
