import { validarBase } from "../../src/conteudo/validar";
import { avaliarCasoExemplo } from "../../src/motor/investigacao";

const { erros } = validarBase("conteudo", { avaliarCasoExemplo });
if (erros.length > 0) {
  console.error(`Base de conteúdo inválida (${erros.length} erro(s)):`);
  for (const e of erros) console.error(` - ${e}`);
  process.exit(1);
}
console.log("Base de conteúdo válida.");
