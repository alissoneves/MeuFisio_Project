import { Logo } from "./Logo";

/** Topo das telas de entrar, cadastrar e recuperar: a marca grande, centralizada, com a frase do produto. */
export function CabecalhoAuth() {
  return (
    <header className="cabecalho-auth">
      <Logo tamanho={96} escalaPalavra={0.5} />
      <p>Gestão do dia a dia do fisioterapeuta</p>
    </header>
  );
}
