"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AvisoPrivacidade } from "@/components/AvisoPrivacidade";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { MapaCorpo, type LadoMapa, type SelecaoMapa } from "@/components/MapaCorpo";
import { NavInferior } from "@/components/NavInferior";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import { salvarLocal, sincronizarAgora } from "@/lib/casos/fila-offline";
import type { CasoLocal } from "@/lib/casos/tipos";
import { useLiberacoes } from "@/lib/liberacoes";
import { interpretarTexto } from "@/motor/texto";
import { rotaInvestigacao } from "@/lib/rotas";

const LADOS: readonly LadoMapa[] = ["direito", "esquerdo", "central"];

type Props = { texto: string; regiao: string | null; lado: string | null };

function novoCaso(pacote: PacoteConteudo, texto: string, regiaoId: string, ladoPedido: LadoMapa | null): CasoLocal {
  const queixa = texto.trim().slice(0, 1000);
  const lado = pacote.regioes[regiaoId].lados ? ladoPedido : "central";
  const lido = queixa ? interpretarTexto(queixa, pacote) : null;
  const preRespostas = lido && lido.caminho === "investigar" && lido.regioes[0] === regiaoId ? lido.preRespostas : {};
  return {
    id: crypto.randomUUID(),
    tipo: "investigacao",
    sexo: null,
    idade: null,
    queixa,
    regiaoId,
    lado,
    diagnosticoId: null,
    estado: { regiaoId, lado, respostas: preRespostas, testes: {}, alertasVistos: [], encerrado: false },
    resultado: null,
    versaoConteudo: pacote.versao,
    status: "em_investigacao",
    principalId: null,
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 0,
    atualizadoEm: new Date().toISOString(),
  };
}

/** Grava o caso novo no aparelho, dispara o envio e devolve o id. */
async function gravarNovo(pacote: PacoteConteudo, q: string, regiaoId: string, l: LadoMapa | null): Promise<string> {
  const c = novoCaso(pacote, q, regiaoId, l);
  await salvarLocal(c);
  void sincronizarAgora();
  return c.id;
}

/** `/investigar/novo`: com região válida cria o caso e abre; sem região, mostra o mapa do corpo. */
export function NovaInvestigacao({ texto, regiao, lado }: Props) {
  const router = useRouter();
  const { pacote, carregando } = usePacoteConteudo();
  const lib = useLiberacoes();
  const [queixa, setQueixa] = useState(texto);
  const [erro, setErro] = useState<string | null>(null);
  const criando = useRef(false);

  const disponivel = (id: string) => Boolean(pacote && Object.hasOwn(pacote.regioes, id)) && lib.liberado(`regiao:${id}`);
  const ladoPedido = LADOS.includes(lado as LadoMapa) ? (lado as LadoMapa) : null;
  const direto = Boolean(pacote && !lib.carregando && regiao && disponivel(regiao));

  function criar(regiaoId: string, l: LadoMapa | null, q: string) {
    if (!pacote || criando.current) return;
    criando.current = true;
    gravarNovo(pacote, q, regiaoId, l).then(
      (id) => router.replace(rotaInvestigacao(id)),
      () => {
        criando.current = false;
        setErro("Não foi possível criar o caso neste aparelho.");
      },
    );
  }

  useEffect(() => {
    if (!direto || !regiao || !pacote || criando.current) return;
    criando.current = true;
    gravarNovo(pacote, texto, regiao, ladoPedido).then(
      (id) => router.replace(rotaInvestigacao(id)),
      () => {
        criando.current = false;
        setErro("Não foi possível criar o caso neste aparelho.");
      },
    );
  }, [direto, regiao, pacote, texto, ladoPedido, router]);

  const esperando = !pacote || lib.carregando || direto;

  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Onde dói?</h1>
        {erro ? (
          <p className="erro" role="alert">
            {erro}
          </p>
        ) : null}
        {!pacote && !carregando ? (
          <p className="vazio">Não foi possível carregar o conteúdo. Verifique a conexão.</p>
        ) : esperando && regiao ? (
          <p className="vazio" role="status">
            Abrindo o caso…
          </p>
        ) : (
          <>
            <label className="campo">
              <span>Queixa (opcional)</span>
              <input
                type="text"
                value={queixa}
                maxLength={1000}
                placeholder="ex.: dor ao levantar o braço"
                onChange={(e) => setQueixa(e.target.value)}
              />
            </label>
            <AvisoPrivacidade />
            <MapaCorpo
              vista="frente"
              regioesLiberadas={disponivel}
              aoSelecionar={(s: SelecaoMapa) => criar(s.regiaoId, s.lado, queixa)}
            />
          </>
        )}
      </main>
      <NavInferior />
    </>
  );
}
