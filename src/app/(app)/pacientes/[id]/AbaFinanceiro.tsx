import Link from "next/link";
import { somar, type Lancamento } from "@/lib/financeiro";
import { valorEmReais } from "@/lib/whatsapp";
import type { PacoteDoPaciente } from "../../financeiro/acoes";

/** Pacotes (com saldo de sessões) e o que o paciente ainda deve. */
export function AbaFinanceiro({
  pacienteId,
  pacotes,
  aReceber,
  desativar,
}: {
  pacienteId: string;
  pacotes: PacoteDoPaciente[];
  aReceber: Lancamento[];
  desativar: (id: string) => Promise<void>;
}) {
  const total = somar(aReceber.map((l) => l.valor));
  return (
    <>
      <section className="cartao campos" aria-label="Pacotes">
        <h2 className="rotulo-secao">Pacotes</h2>
        {pacotes.length === 0 ? (
          <p className="vazio">Nenhum pacote vendido.</p>
        ) : (
          <ul className="lista-links">
            {pacotes.map((p) => (
              <li key={p.id}>
                <strong>{p.nome}</strong>
                {!p.ativo ? <span className="selo-lanc cancelado">Inativo</span> : p.saldo === 0 ? <span className="selo-lanc aberto">Esgotado</span> : null}
                <br />
                <small className="vazio">{`${p.saldo} de ${p.sessoes_total} sessões`}</small>
                {p.ativo && p.saldo > 0 ? (
                  <form action={desativar.bind(null, p.id)}>
                    <button type="submit" className="botao-secundario" aria-label={`Desativar pacote ${p.nome}`}>
                      Desativar pacote
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <Link className="botao-forte" href={`/pacientes/${pacienteId}/pacote/novo`}>
          Vender pacote
        </Link>
      </section>
      <section className="cartao campos" aria-label="A receber">
        <h2 className="rotulo-secao">A receber</h2>
        {aReceber.length === 0 ? (
          <p className="vazio">Nada a receber deste paciente.</p>
        ) : (
          <p>{`A receber: ${valorEmReais(total)}`}</p>
        )}
      </section>
    </>
  );
}
