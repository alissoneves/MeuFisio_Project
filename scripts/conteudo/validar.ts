import { validarBase } from "../../src/conteudo/validar";

// A regra de casos-exemplo será conectada pela Task 4 (avaliarCasoExemplo).
const { erros } = validarBase("conteudo");
if (erros.length > 0) {
  console.error(`Base de conteúdo inválida (${erros.length} erro(s)):`);
  for (const e of erros) console.error(` - ${e}`);
  process.exit(1);
}
console.log("Base de conteúdo válida.");
