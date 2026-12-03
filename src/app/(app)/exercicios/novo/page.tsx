import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { criarExercicio } from "../acoes";
import { FormExercicio } from "../FormExercicio";

export default function PaginaNovoExercicio() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Novo exercício</h1>
        <FormExercicio acao={criarExercicio} />
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
