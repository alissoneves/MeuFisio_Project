"use client";

import { primeiroNome, renderizarModelo, urlWhatsAppComTexto, valorEmReais } from "@/lib/whatsapp";

type Devedor = {
  paciente_id: string;
  nome: string;
  telefone: string | null;
  total: number;
  vencido: number;
  emAtraso: boolean;
};

type Props = {
  devedor: Devedor;
  /** Texto do modelo "cobranca" da organização. */
  modelo: string;
  registrar: (pacienteId: string) => Promise<void>;
};

export function CobrarWhatsApp({ devedor, modelo, registrar }: Props) {
  const texto = renderizarModelo(modelo, {
    nome: devedor.nome,
    primeiro_nome: primeiroNome(devedor.nome),
    valor: valorEmReais(devedor.vencido),
  });
  return (
    <div className="cartao lanc-linha">
      <span>
        <strong>{devedor.nome}</strong>
        <br />
        <small className="vazio">
          {devedor.vencido < devedor.total
            ? `${valorEmReais(devedor.total)} em aberto, ${valorEmReais(devedor.vencido)} vencido`
            : valorEmReais(devedor.total)}
        </small>
        {devedor.emAtraso ? <span className="selo-lanc atraso">Em atraso</span> : null}
        {devedor.vencido === 0 ? (
          <>
            <br />
            <small className="vazio">Nada vencido ainda.</small>
          </>
        ) : devedor.telefone ? null : (
          <>
            <br />
            <small className="vazio">Sem telefone cadastrado.</small>
          </>
        )}
      </span>
      {devedor.telefone && devedor.vencido > 0 ? (
        <a
          className="botao-whats"
          href={urlWhatsAppComTexto(devedor.telefone, texto)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void registrar(devedor.paciente_id)}
        >
          Cobrar no WhatsApp
        </a>
      ) : (
        <button type="button" className="botao-secundario" disabled>
          Cobrar no WhatsApp
        </button>
      )}
    </div>
  );
}
