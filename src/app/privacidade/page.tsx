import { CabecalhoApp } from "@/components/CabecalhoApp";

export default function PrivacidadePage() {
  return (
    <>
      <CabecalhoApp />
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "0 16px 32px", lineHeight: 1.6 }}>
        {/* revisar com advogado de LGPD antes de vender */}
        <h1 style={{ fontSize: 24 }}>Política de privacidade</h1>
        <p>
          Tratamos seus dados conforme a Lei Geral de Proteção de Dados (LGPD). Coletamos apenas o
          necessário para o funcionamento do MeuFisio.
        </p>
        <h2 style={{ fontSize: 18 }}>Dados que coletamos</h2>
        <p>
          E-mail, nome de exibição, os casos de estudo que você registra e o seu progresso de revisão.
          Registramos também a data em que você aceitou estes termos.
        </p>
        <h2 style={{ fontSize: 18 }}>Como usamos</h2>
        <p>
          Os dados servem para autenticar você, guardar seus casos e agendar revisões. Não vendemos nem
          compartilhamos seus dados com terceiros para publicidade.
        </p>
        <h2 style={{ fontSize: 18 }}>Dados de pacientes</h2>
        <p>
          Não registre informações que identifiquem pacientes reais. Use casos simulados ou dados
          anonimizados.
        </p>
        <h2 style={{ fontSize: 18 }}>Seus direitos</h2>
        <p>
          Você pode pedir acesso, correção ou exclusão dos seus dados a qualquer momento, entrando em
          contato com quem te convidou para o MeuFisio.
        </p>
      </main>
    </>
  );
}
