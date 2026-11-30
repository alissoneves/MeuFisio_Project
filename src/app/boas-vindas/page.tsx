import { CabecalhoApp } from "@/components/CabecalhoApp";
import { FormBoasVindas } from "./FormBoasVindas";

export default function PaginaBoasVindas() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Bem-vindo ao MeuFisio</h1>
        <p className="saudacao">Conte como você atende para ajustarmos o app ao seu dia a dia.</p>
        <FormBoasVindas />
      </main>
    </>
  );
}
