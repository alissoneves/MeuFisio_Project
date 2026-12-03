import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <main className="pagina">
      <h1 className="titulo-pagina">Página não encontrada</h1>
      <p className="vazio">O endereço não existe ou o item foi removido.</p>
      <Link className="botao-forte" href="/">
        Voltar ao início
      </Link>
    </main>
  );
}
