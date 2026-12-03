import Link from "next/link";
import type { ReactNode } from "react";
import { semanaDe } from "@/lib/agenda";
import { DIAS_DA_SEMANA, adesaoSemanal, descreverPrescricao, diasPrescritos } from "@/lib/exercicios";
import type { TipoMensagem } from "@/lib/whatsapp";
import type { ProgramaDoPaciente } from "../../exercicios/acoes";
import { EnviarProgramaLink } from "./EnviarProgramaLink";

type Props = {
  pacienteId: string;
  telefone: string | null;
  primeiroNome: string;
  modelo: string;
  /** Data de hoje (YYYY-MM-DD, São Paulo): a adesão conta da segunda-feira até hoje. */
  hoje: string;
  programas: ProgramaDoPaciente[];
  criarLink: (programaId: string) => Promise<{ ok: true; caminho: string } | { ok: false; erro: string }>;
  registrar: (pacienteId: string, atendimentoId: string | null, tipo: TipoMensagem) => Promise<void>;
  encerrar: (programaId: string) => Promise<void>;
  /** Lista "Para o próximo atendimento", mostrada acima dos programas. */
  proximoAtendimento?: ReactNode;
};

/** Programas de exercícios do paciente: prescrição, adesão da semana, última dor e envio do link. */
export function AbaExercicios({ pacienteId, telefone, primeiroNome, modelo, hoje, programas, criarLink, registrar, encerrar, proximoAtendimento }: Props) {
  const segunda = semanaDe(hoje)[0];
  return (
    <>
      {proximoAtendimento}
      {programas.length === 0 ? <p className="vazio">Nenhum programa de exercícios ainda.</p> : null}
      {programas.map((p) => {
        const prescritos = diasPrescritos(p, segunda, hoje);
        const adesao = adesaoSemanal(prescritos, p.registros_execucao.map((r) => r.data));
        const ultima = [...p.registros_execucao].filter((r) => r.dor !== null).sort((a, b) => b.data.localeCompare(a.data))[0];
        return (
          <section key={p.id} className="cartao campos" aria-label={`Programa ${p.nome}`}>
            <h2 className="rotulo-secao">
              {p.nome}
              {p.ativo ? null : <span className="selo-lanc cancelado">Encerrado</span>}
            </h2>
            <p className="vazio">{[...p.dias_semana].sort().map((d) => DIAS_DA_SEMANA[d]).join(", ")}</p>
            <ul className="lista-links">
              {[...p.programa_itens]
                .sort((a, b) => a.ordem - b.ordem)
                .map((i) => (
                  <li key={i.id}>
                    <strong>{i.exercicios?.nome ?? "Exercício"}</strong>
                    <br />
                    <small className="vazio">{descreverPrescricao(i)}</small>
                  </li>
                ))}
            </ul>
            <p>
              {adesao.percentual === null
                ? "Adesão da semana: sem dias prescritos até agora"
                : `Adesão da semana: ${adesao.feitos} de ${adesao.prescritos} dias (${adesao.percentual}%)`}
            </p>
            {ultima ? <p>{`Última dor informada: ${ultima.dor}/10`}</p> : null}
            {p.ativo ? (
              <>
                <EnviarProgramaLink
                  pacienteId={pacienteId}
                  programaId={p.id}
                  nomePrograma={p.nome}
                  telefone={telefone}
                  primeiroNome={primeiroNome}
                  modelo={modelo}
                  criar={criarLink}
                  registrar={registrar}
                />
                <form action={encerrar.bind(null, p.id)}>
                  <button type="submit" className="botao-secundario" aria-label={`Encerrar programa ${p.nome}`}>
                    Encerrar programa
                  </button>
                </form>
              </>
            ) : null}
          </section>
        );
      })}
      <Link className="botao-forte" href={`/pacientes/${pacienteId}/programa/novo`}>
        Novo programa
      </Link>
    </>
  );
}
