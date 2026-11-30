import { connection } from "next/server";
import { Suspense } from "react";
import { organizacaoAtual } from "@/lib/organizacao";
import { capitalizar, rotulos } from "@/lib/segmento";
import { NavInferior, type AbaNav } from "./NavInferior";

async function NavComRotulos({ ativa }: { ativa?: AbaNav }) {
  await connection(); // depende do usuário: só na requisição
  const org = await organizacaoAtual();
  const pessoas = org ? capitalizar(rotulos(org.segmento).pessoa.plural) : undefined;
  return <NavInferior ativa={ativa} rotuloPessoas={pessoas} />;
}

/** Barra inferior das telas logadas: o rótulo "Pacientes"/"Alunos" vem do segmento da organização. */
export function NavApp({ ativa }: { ativa?: AbaNav }) {
  return (
    <Suspense fallback={<NavInferior ativa={ativa} />}>
      <NavComRotulos ativa={ativa} />
    </Suspense>
  );
}
