import { valorEmReais } from "@/lib/whatsapp";

type Resumo = { recebido: number; aReceber: number; emAtraso: number; despesas: number; resultado: number };

/** Os cinco números do mês. O resultado fica vermelho quando é negativo. */
export function ResumoMes({ resumo }: { resumo: Resumo }) {
  const itens: { rotulo: string; valor: number; negativo?: boolean; atraso?: boolean }[] = [
    { rotulo: "Recebido", valor: resumo.recebido },
    { rotulo: "A receber", valor: resumo.aReceber },
    { rotulo: "Em atraso", valor: resumo.emAtraso, atraso: resumo.emAtraso > 0 },
    { rotulo: "Despesas", valor: resumo.despesas },
    { rotulo: "Resultado", valor: resumo.resultado, negativo: resumo.resultado < 0 },
  ];
  return (
    <section className="resumo-mes" aria-label="Resumo do mês">
      {itens.map((i) => (
        <div key={i.rotulo} className={`cartao resumo-valor${i.negativo ? " negativo" : ""}${i.atraso ? " atraso" : ""}`}>
          <span className="rotulo-secao">{i.rotulo}</span>
          <strong>{valorEmReais(i.valor)}</strong>
        </div>
      ))}
    </section>
  );
}
