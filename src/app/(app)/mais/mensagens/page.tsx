import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { modelosDaOrganizacao } from "@/lib/modelos-mensagem";
import { MODELOS_PADRAO, TIPOS_MENSAGEM } from "@/lib/whatsapp";
import { FormModelo } from "./FormModelo";
import { restaurarModelo, salvarModelo } from "./acoes";

async function Modelos() {
  await connection();
  const modelos = await modelosDaOrganizacao();
  return (
    <>
      {TIPOS_MENSAGEM.map((tipo) => (
        <FormModelo
          key={tipo}
          tipo={tipo}
          texto={modelos[tipo]}
          padrao={MODELOS_PADRAO[tipo]}
          salvar={salvarModelo}
          restaurar={restaurarModelo}
        />
      ))}
    </>
  );
}

export default function PaginaMensagens() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Mensagens do WhatsApp</h1>
        <p className="saudacao">
          Edite o texto de cada mensagem. As variáveis entre chaves são trocadas pelos dados do atendimento na hora de enviar.
        </p>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Modelos />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
