"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { EmBreve } from "@/components/EmBreve";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import { persistirCaso } from "@/lib/casos/abrir";
import type { CasoLocal } from "@/lib/casos/tipos";
import { useLiberacoes } from "@/lib/liberacoes";
import { rotaAvaliacao } from "@/lib/rotas";

async function gravarNova(pacote: PacoteConteudo, diagnosticoId: string, texto: string): Promise<string> {
  const c: CasoLocal = {
    id: crypto.randomUUID(),
    tipo: "avaliacao",
    sexo: null,
    idade: null,
    queixa: texto.trim().slice(0, 1000),
    regiaoId: null,
    lado: null,
    diagnosticoId,
    estado: { diagnosticoId, etapas: {}, concluido: false },
    resultado: null,
    versaoConteudo: pacote.versao,
    status: "em_investigacao",
    principalId: diagnosticoId,
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 0,
    atualizadoEm: new Date().toISOString(),
  };
  await persistirCaso(c);
  return c.id;
}

/** `/avaliar/nova?diagnostico=…`: cria o caso de avaliação e abre a tela guiada. */
export function NovaAvaliacao({ diagnosticoId, texto }: { diagnosticoId: string; texto: string }) {
  const router = useRouter();
  const { pacote, carregando } = usePacoteConteudo();
  const lib = useLiberacoes();
  const [erro, setErro] = useState<string | null>(null);
  const criando = useRef(false);

  const diag = pacote && Object.hasOwn(pacote.diagnosticos, diagnosticoId) ? pacote.diagnosticos[diagnosticoId] : null;
  const pronto = Boolean(pacote && !lib.carregando);
  const liberado = diag ? lib.liberado(`area:${diag.area}`) : false;

  useEffect(() => {
    if (!pronto || !pacote || !diag || !liberado || criando.current) return;
    criando.current = true;
    gravarNova(pacote, diag.id, texto).then(
      (id) => router.replace(rotaAvaliacao(id)),
      () => {
        criando.current = false;
        setErro("Não foi possível criar o caso neste aparelho.");
      },
    );
  }, [pronto, pacote, diag, liberado, texto, router]);

  let msg: React.ReactNode = "Abrindo a avaliação…";
  if (!pacote && !carregando) msg = "Não foi possível carregar o conteúdo. Verifique a conexão.";
  else if (erro) msg = erro;
  else if (pronto && !diag) msg = "Diagnóstico não encontrado.";
  else if (pronto && !liberado)
    msg = (
      <>
        {diag?.nome} ainda não está disponível. <EmBreve />
      </>
    );

  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <p className="vazio" role="status">
          {msg}
        </p>
        {pronto && (!diag || !liberado) ? (
          <Link href="/avaliar" className="botao-secundario">
            Escolher outro diagnóstico
          </Link>
        ) : null}
      </main>
    </>
  );
}
