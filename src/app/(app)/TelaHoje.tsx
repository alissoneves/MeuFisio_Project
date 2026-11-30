import Link from "next/link";

type Props = {
  dataTexto: string;
  nomeOrg: string;
  pessoa: { singular: string; plural: string };
  totalPessoas: number;
};

/** Tela Hoje. A linha do dia com os atendimentos chega com a agenda (Fase 2). */
export function TelaHoje({ dataTexto, nomeOrg, pessoa, totalPessoas }: Props) {
  const um = totalPessoas === 1;
  return (
    <>
      <div>
        <h1 className="titulo-pagina">{dataTexto}</h1>
        <p className="saudacao">{nomeOrg}</p>
      </div>
      <section className="cartao hoje-vazio">
        <p style={{ margin: 0 }}>Nenhum atendimento hoje.</p>
        {totalPessoas === 0 ? (
          <Link className="botao-forte" href="/pacientes/novo">
            Cadastrar {pessoa.singular}
          </Link>
        ) : null}
      </section>
      {totalPessoas > 0 ? (
        <Link className="cartao hoje-total" href="/pacientes">
          <strong>{totalPessoas}</strong> {um ? pessoa.singular : pessoa.plural} {um ? "ativo" : "ativos"}
        </Link>
      ) : null}
    </>
  );
}
