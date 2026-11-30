import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { Botao, estiloCartao } from "@/components/auth/Formulario";
import { aceitarTermos } from "./acoes";

async function Aceite({ searchParams }: { searchParams: Promise<{ aceitar?: string }> }) {
  const { aceitar } = await searchParams;
  if (aceitar !== "1") return null;
  return (
    <form action={aceitarTermos} style={{ ...estiloCartao, margin: "16px auto" }}>
      <p style={{ margin: 0, color: "var(--muted)" }}>
        Para continuar, aceite os Termos de uso e a Política de privacidade.
      </p>
      <Botao>Li e aceito</Botao>
    </form>
  );
}

export default function TermosPage({ searchParams }: { searchParams: Promise<{ aceitar?: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "0 16px 32px", lineHeight: 1.6 }}>
        {/* revisar com advogado de LGPD antes de vender */}
        <h1 style={{ fontSize: 24 }}>Termos de uso</h1>
        <p>
          O MeuFisio é uma ferramenta de gestão para fisioterapeutas: agenda, prontuário, avaliações, exercícios e financeiro. Ele não
          substitui o seu julgamento clínico nem as normas da sua profissão.
        </p>
        <h2 style={{ fontSize: 18 }}>Sua conta</h2>
        <p>
          O cadastro é feito por convite e a conta é pessoal. Você é responsável por manter a senha em segredo e pelo que acontece na
          sua conta.
        </p>
        <h2 style={{ fontSize: 18 }}>Dados dos seus pacientes</h2>
        <p>
          Você é responsável pelos dados dos seus pacientes: deve informá-los sobre o uso do MeuFisio e registrar o consentimento deles.
          Registre apenas o que for necessário ao atendimento. A evolução assinada não pode ser alterada, e correções são feitas por
          adendo, conforme a Política de privacidade.
        </p>
        <h2 style={{ fontSize: 18 }}>Ditado e sugestões de IA</h2>
        <p>
          O ditado por voz e a organização do texto com IA são apoios opcionais. Revise sempre o resultado antes de salvar. A decisão
          clínica é sempre do profissional. Ao usar esses recursos, você concorda com o envio descrito na Política de privacidade.
        </p>
        <h2 style={{ fontSize: 18 }}>Responsabilidade</h2>
        <p>
          O serviço é oferecido como está, e podem ocorrer falhas ou indisponibilidade. Não nos responsabilizamos por decisões
          clínicas ou financeiras tomadas com base no aplicativo. Podemos alterar estes termos, avisando pelo aplicativo.
        </p>
        <Suspense>
          <Aceite searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
