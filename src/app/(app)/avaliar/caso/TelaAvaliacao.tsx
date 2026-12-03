"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BarraSeguranca } from "@/components/BarraSeguranca";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { EtapaChecklist } from "@/components/EtapaChecklist";
import { EtapaEscala } from "@/components/EtapaEscala";
import { EtapaMedida } from "@/components/EtapaMedida";
import { FichaPaciente } from "@/components/FichaPaciente";
import { ResumoAvaliacao } from "@/components/ResumoAvaliacao";
import { RoteiroEtapas } from "@/components/RoteiroEtapas";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import { lerCaso, persistirCaso } from "@/lib/casos/abrir";
import { listarPendentes, salvarLocal, sincronizarAgora } from "@/lib/casos/fila-offline";
import { AVISO_CONFLITO, useRecargaPorConflito } from "@/lib/casos/useConflito";
import type { CasoLocal } from "@/lib/casos/tipos";
import { progressoAvaliacao, resumoAvaliacao, type EstadoAvaliacao } from "@/motor/avaliacao";

type Situacao = "carregando" | "pronto" | "nao_encontrado" | "diagnostico_indisponivel";
type DadosEtapa = EstadoAvaliacao["etapas"][string];

const estadoDe = (c: CasoLocal) => c.estado as EstadoAvaliacao;
const SEXO: Record<string, string> = { F: "F", M: "M", outro: "Outro" };

/** Resultado = resumo calculado com a versão atual do conteúdo. */
function comDerivados(c: CasoLocal, pacote: PacoteConteudo): CasoLocal {
  return { ...c, resultado: resumoAvaliacao(estadoDe(c), pacote), principalId: c.diagnosticoId, redFlag: false };
}
const chaveDerivados = (c: CasoLocal) => JSON.stringify([c.resultado, c.principalId, c.redFlag, c.versaoConteudo]);

export function TelaAvaliacao({ casoId }: { casoId: string }) {
  const { pacote, carregando } = usePacoteConteudo();
  const [caso, setCaso] = useState<CasoLocal | null>(null);
  const [situacao, setSituacao] = useState<Situacao>("carregando");
  const [atualizado, setAtualizado] = useState(false);
  const [fichaFeita, setFichaFeita] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const ultimo = useRef<CasoLocal | null>(null);
  const recarga = useRecargaPorConflito(casoId, () => setAviso(AVISO_CONFLITO));

  useEffect(() => {
    if (!pacote) return;
    let vivo = true;
    (async () => {
      const lido = await lerCaso(casoId);
      if (!vivo) return;
      if (!lido || lido.tipo !== "avaliacao") return setSituacao("nao_encontrado");
      const diagId = estadoDe(lido).diagnosticoId;
      if (!Object.hasOwn(pacote.diagnosticos, diagId)) return setSituacao("diagnostico_indisponivel");
      let c = lido;
      if (c.versaoConteudo !== pacote.versao) {
        // Etapas que saíram do roteiro deixam de valer (escalas: valores inválidos já são ignorados pelo motor).
        const validas = new Set(pacote.diagnosticos[diagId].etapas.map((e) => e.id));
        const etapas = Object.fromEntries(Object.entries(estadoDe(c).etapas).filter(([id]) => validas.has(id)));
        const removidos = Object.keys(estadoDe(c).etapas).length - Object.keys(etapas).length;
        const antes = JSON.stringify(c.resultado);
        c = { ...c, estado: { ...estadoDe(c), etapas }, versaoConteudo: pacote.versao };
        if (removidos > 0 || (c.resultado != null && antes !== JSON.stringify(resumoAvaliacao(estadoDe(c), pacote))))
          setAtualizado(true);
      }
      const derivado = comDerivados(c, pacote);
      if (chaveDerivados(derivado) !== chaveDerivados(lido)) await persistirCaso(derivado).catch(() => undefined);
      if (!vivo) return;
      ultimo.current = derivado;
      setCaso(derivado);
      setFichaFeita(
        derivado.sexo !== null || derivado.idade !== null || Object.keys(estadoDe(derivado).etapas).length > 0,
      );
      setSituacao("pronto");
    })();
    return () => {
      vivo = false;
    };
  }, [pacote, casoId, recarga]);

  function alterar(fn: (c: CasoLocal) => CasoLocal) {
    if (!ultimo.current || !pacote) return;
    const novo = comDerivados(fn(ultimo.current), pacote);
    ultimo.current = novo;
    setCaso(novo);
    setAviso(null);
    void persistirCaso(novo).catch(() => setAviso("Não foi possível salvar no aparelho."));
  }
  const alterarEstado = (fn: (e: EstadoAvaliacao) => EstadoAvaliacao) =>
    alterar((c) => ({ ...c, estado: fn(estadoDe(c)) }));
  const alterarEtapa = (id: string, fn: (d: DadosEtapa) => DadosEtapa) =>
    alterarEstado((e) => ({ ...e, etapas: { ...e.etapas, [id]: fn(e.etapas[id] ?? {}) } }));

  async function salvar() {
    if (!ultimo.current) return;
    try {
      await salvarLocal(ultimo.current);
      const { conflitos } = await sincronizarAgora();
      if (conflitos.some((c) => c.id === casoId)) return; // a tela recarrega e avisa
      const pendente = (await listarPendentes()).some((p) => p.id === casoId);
      setAviso(pendente ? "Salvo no aparelho. Será enviado quando houver conexão." : "Salvo em Meus casos.");
    } catch {
      setAviso("Não foi possível salvar no aparelho.");
    }
  }

  const cabecalho = (
    <CabecalhoApp
      acao={
        situacao === "pronto" ? (
          <button type="button" className="botao-secundario" onClick={salvar}>
            Salvar
          </button>
        ) : undefined
      }
    />
  );

  if (situacao !== "pronto" || !caso || !pacote) {
    const msg =
      situacao === "nao_encontrado"
        ? "Caso não encontrado."
        : situacao === "diagnostico_indisponivel"
          ? "O diagnóstico deste caso não está mais no conteúdo do app."
          : !pacote && !carregando
            ? "Não foi possível carregar o conteúdo. Verifique a conexão."
            : "Carregando…";
    return (
      <>
        {cabecalho}
        <main className="pagina">
          <p className="vazio" role="status">
            {msg}
          </p>
          {situacao === "nao_encontrado" || situacao === "diagnostico_indisponivel" ? (
            <Link href="/casos" className="botao-secundario">
              Ir para Meus casos
            </Link>
          ) : null}
        </main>
      </>
    );
  }

  const estado = estadoDe(caso);
  const diag = pacote.diagnosticos[estado.diagnosticoId];
  const progresso = progressoAvaliacao(estado, pacote);
  const abertaId = aberta ?? progresso.atualId ?? diag.etapas[0]?.id ?? null;
  const etapa = diag.etapas.find((e) => e.id === abertaId);
  const dados = (etapa && estado.etapas[etapa.id]) || {};
  const indiceAberta = diag.etapas.findIndex((e) => e.id === abertaId);
  const proxima = diag.etapas[indiceAberta + 1];
  const subtitulo = [
    diag.nome,
    [caso.sexo ? SEXO[caso.sexo] : null, caso.idade !== null ? `${caso.idade}a` : null].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      {cabecalho}
      <BarraSeguranca itens={diag.seguranca} />
      <main className="pagina">
        <div>
          <p className="subtitulo-caso">{subtitulo}</p>
          <h1 className="titulo-pagina">Avaliação guiada</h1>
        </div>
        {atualizado ? (
          <p className="cartao aviso" role="status">
            O conteúdo foi atualizado desde a última vez.
          </p>
        ) : null}
        {aviso ? (
          <p className="vazio" role="status">
            {aviso}
          </p>
        ) : null}

        {!fichaFeita ? (
          <FichaPaciente
            sexo={caso.sexo}
            idade={caso.idade}
            aoPular={() => setFichaFeita(true)}
            aoConcluir={(f) => {
              alterar((c) => ({ ...c, sexo: f.sexo, idade: f.idade }));
              setFichaFeita(true);
            }}
          />
        ) : estado.concluido ? (
          <ResumoAvaliacao
            resumo={resumoAvaliacao(estado, pacote)}
            diagnostico={diag}
            pacote={pacote}
            observacao={caso.anotacoes}
            aoObservar={(t) => alterar((c) => ({ ...c, anotacoes: t.slice(0, 5000) }))}
            aoVoltar={() => alterarEstado((e) => ({ ...e, concluido: false }))}
          />
        ) : (
          <>
            <RoteiroEtapas etapas={progresso.etapas} abertaId={abertaId} aoAbrir={setAberta} />
            {etapa?.tipo === "checklist" ? (
              <EtapaChecklist
                key={etapa.id}
                titulo={etapa.titulo}
                itens={etapa.itens}
                marcados={dados.checklist ?? {}}
                aoMarcar={(item, v) =>
                  alterarEtapa(etapa.id, (d) => ({ ...d, checklist: { ...(d.checklist ?? {}), [item]: v } }))
                }
              />
            ) : etapa?.tipo === "medida" ? (
              <EtapaMedida
                key={etapa.id}
                titulo={etapa.titulo}
                rotulo={etapa.medida.rotulo}
                unidade={etapa.medida.unidade}
                valor={dados.medida ?? null}
                aoMudar={(v) => alterarEtapa(etapa.id, (d) => ({ ...d, medida: v }))}
              />
            ) : etapa?.tipo === "escala" && Object.hasOwn(pacote.escalas, etapa.escala) ? (
              <EtapaEscala
                key={etapa.id}
                escala={pacote.escalas[etapa.escala]}
                hash={pacote.hashes[`escala:${etapa.escala}`]}
                respostas={dados.escala ?? {}}
                totalDigitado={dados.medida ?? null}
                aoResponder={(item, valor) =>
                  alterarEtapa(etapa.id, (d) => ({ ...d, escala: { ...(d.escala ?? {}), [item]: valor } }))
                }
                aoDigitarTotal={(v) => alterarEtapa(etapa.id, (d) => ({ ...d, medida: v }))}
              />
            ) : null}
            <div className="acoes-linha">
              {proxima ? (
                <button type="button" className="botao-secundario" onClick={() => setAberta(proxima.id)}>
                  Próxima etapa
                </button>
              ) : null}
              <button
                type="button"
                className="botao-primario"
                onClick={() => alterarEstado((e) => ({ ...e, concluido: true }))}
              >
                Concluir avaliação
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
}
