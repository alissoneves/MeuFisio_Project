import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";

export default function PaginaAgenda() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Agenda</h1>
        <p className="vazio">A agenda chega na próxima etapa.</p>
      </main>
      <NavApp ativa="agenda" />
    </>
  );
}
