import { dataDoInstante } from "@/lib/agenda";
import { formatarTamanho } from "@/lib/anexos";
import { FormAnexo } from "./FormAnexo";

export type AnexoResumo = { id: string; nome: string; tipo: string; tamanho: number; criado_em: string };

const dataBR = (iso: string) => dataDoInstante(new Date(iso)).split("-").reverse().join("/");

/** Fotos, exames e PDFs do paciente. Abrem por link assinado de 10 minutos; não se apagam (guarda do prontuário). */
export function AnexosDoPaciente({ pacienteId, anexos }: { pacienteId: string; anexos: AnexoResumo[] }) {
  return (
    <section className="cartao campos" aria-label="Anexos">
      <h2 className="rotulo-secao">Anexos</h2>
      {anexos.length === 0 ? (
        <p className="vazio">Nenhum anexo ainda.</p>
      ) : (
        <ul className="lista-links">
          {anexos.map((a) => (
            <li key={a.id}>
              <a href={`/pacientes/${pacienteId}/anexos/${a.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${a.nome}`}>
                {a.nome}
              </a>
              <br />
              <small className="vazio">{`${dataBR(a.criado_em)} · ${formatarTamanho(a.tamanho)}`}</small>
            </li>
          ))}
        </ul>
      )}
      <FormAnexo pacienteId={pacienteId} />
    </section>
  );
}
