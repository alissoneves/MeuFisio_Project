import Link from "next/link";
import { dataDoInstante } from "@/lib/agenda";
import type { PontoEvolucao } from "@/lib/avaliacoes";
import { descreverData, type TipoMensagem } from "@/lib/whatsapp";
import type { FichaPreenchida } from "../../mais/fichas/acoes";
import { EnviarQuestionario } from "./EnviarQuestionario";
import type { ResultadoAcao } from "@/lib/pacientes";
import { HistoricoFichas } from "./HistoricoFichas";
import { ReenvioSelect } from "./ReenvioSelect";

export type GrupoAvaliacao = { escala_id: string; nome: string; pontos: PontoEvolucao[] };
export type EscalaDisponivel = { id: string; nome: string; paciente: boolean };

function textoVariacao(v: number | null): string {
  if (v === null) return "—";
  if (v === 0) return "0";
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`;
}

type Props = {
  pacienteId: string;
  telefone: string | null;
  primeiroNome: string;
  modelo: string;
  historico: GrupoAvaliacao[];
  escalas: EscalaDisponivel[];
  criar: (pacienteId: string, escalaId: string) => Promise<{ ok: true; caminho: string } | { ok: false; erro: string }>;
  registrar: (pacienteId: string, atendimentoId: string | null, tipo: TipoMensagem) => Promise<void>;
  /** Modelos de ficha ativos da organização e as fichas já preenchidas deste paciente. */
  modelosFicha?: { id: string; nome: string }[];
  fichas?: FichaPreenchida[];
  /** Lembretes de reenvio do paciente e a ação que os programa. */
  reenvios?: { escala_id: string; intervalo_dias: number; proximo_em: string }[];
  programar?: (pacienteId: string, escalaId: string, intervalo: number | null) => Promise<ResultadoAcao>;
};

/** Histórico por escala (tabela com barras), aplicar escala no app e enviar questionário ao paciente. */
export function AbaAvaliacoes({ pacienteId, telefone, primeiroNome, modelo, historico, escalas, criar, registrar, modelosFicha = [], fichas = [], reenvios = [], programar }: Props) {
  return (
    <>
      <section className="cartao campos" aria-label="Evolução">
        <h2 className="rotulo-secao">Evolução</h2>
        {historico.length === 0 ? <p className="vazio">Nenhuma avaliação registrada ainda.</p> : null}
        {historico.map((g) => (
          <table key={g.escala_id} className="fluxo-semanal">
            <caption className="rotulo-secao">{`Evolução: ${g.nome}`}</caption>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Escore</th>
                <th scope="col">Variação</th>
                <th scope="col">Origem</th>
              </tr>
            </thead>
            <tbody>
              {g.pontos.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{descreverData(dataDoInstante(new Date(p.criado_em)))}</th>
                  <td>
                    <span>{`${p.total}/${p.maximo}`}</span>
                    <span className="barra-fluxo realizado" aria-hidden="true" style={{ width: `${p.maximo > 0 ? (p.total / p.maximo) * 100 : 0}%` }} />
                  </td>
                  <td>{textoVariacao(p.variacao)}</td>
                  <td>{p.origem === "paciente" ? "Respondida pelo paciente" : "Aplicada por você"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </section>
      <section className="cartao campos" aria-label="Fichas">
        <h2 className="rotulo-secao">Fichas</h2>
        {modelosFicha.length === 0 ? (
          <p className="vazio">
            Você ainda não criou fichas. <Link href="/mais/fichas">Criar fichas</Link>
          </p>
        ) : (
          <ul className="lista-links">
            {modelosFicha.map((m) => (
              <li key={m.id}>
                <Link href={`/pacientes/${pacienteId}/ficha/${m.id}`} aria-label={`Preencher ${m.nome}`}>
                  {`Preencher: ${m.nome}`}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <HistoricoFichas fichas={fichas} />
      </section>
      <section className="cartao campos" aria-label="Aplicar escala">
        <h2 className="rotulo-secao">Aplicar escala</h2>
        <ul className="lista-links">
          {escalas.map((e) => (
            <li key={e.id}>
              <Link href={`/pacientes/${pacienteId}/avaliar/${e.id}`} aria-label={`Aplicar ${e.nome}`}>
                {e.nome}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="cartao campos" aria-label="Enviar ao paciente">
        <h2 className="rotulo-secao">Enviar ao paciente</h2>
        {escalas
          .filter((e) => e.paciente)
          .map((e) => (
            <div key={e.id} className="campos">
              <EnviarQuestionario
                pacienteId={pacienteId}
                escalaId={e.id}
                nomeEscala={e.nome}
                telefone={telefone}
                primeiroNome={primeiroNome}
                modelo={modelo}
                criar={criar}
                registrar={registrar}
              />
              {programar ? (
                <ReenvioSelect
                  pacienteId={pacienteId}
                  escalaId={e.id}
                  nomeEscala={e.nome}
                  atual={reenvios.find((r) => r.escala_id === e.id)?.intervalo_dias ?? null}
                  programar={programar}
                />
              ) : null}
            </div>
          ))}
      </section>
    </>
  );
}
