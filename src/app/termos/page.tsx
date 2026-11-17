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
          O MeuFisio é uma ferramenta de estudo para estudantes de fisioterapia. Ele organiza raciocínio
          clínico e conteúdo educacional, e não substitui avaliação, diagnóstico ou conduta de um
          profissional habilitado.
        </p>
        <h2 style={{ fontSize: 18 }}>Uso permitido</h2>
        <p>
          Use o aplicativo apenas para fins de estudo. Não insira dados que identifiquem pacientes reais
          (nome, documento, contato). Cada conta é pessoal e o cadastro é feito por convite.
        </p>
        <h2 style={{ fontSize: 18 }}>Conteúdo</h2>
        <p>
          O conteúdo clínico é revisado em linguagem educacional e pode conter erros ou ficar
          desatualizado. Confirme sempre em fontes primárias e com seu professor ou supervisor.
        </p>
        <h2 style={{ fontSize: 18 }}>Responsabilidade</h2>
        <p>
          O serviço é oferecido como está. Não nos responsabilizamos por decisões clínicas tomadas com
          base no aplicativo. Podemos alterar estes termos, avisando pelo aplicativo.
        </p>
        <Suspense>
          <Aceite searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
