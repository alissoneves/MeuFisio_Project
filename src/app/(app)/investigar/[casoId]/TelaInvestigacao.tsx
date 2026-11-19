"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertaRedFlag } from "@/components/AlertaRedFlag";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { CartaoPergunta } from "@/components/CartaoPergunta";
import { CartaoTestes } from "@/components/CartaoTestes";
import { FichaPaciente } from "@/components/FichaPaciente";
import { GavetaHipoteses } from "@/components/GavetaHipoteses";
import { ResultadoInvestigacao } from "@/components/ResultadoInvestigacao";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { PacoteConteudo } from "@/conteudo/schema";
import { enviarCaso, listarPendentes, obterLocal, salvarLocal, sincronizar } from "@/lib/casos/fila-offline";
import type { CasoLocal, Sexo } from "@/lib/casos/tipos";
import {
  limparOrfaos,
  proximoPasso,
  resultadoInvestigacao,
  type EstadoInvestigacao,
  type ResultadoInvestigacao as Resultado,
  type ResultadoTeste,
} from "@/motor/investigacao";

type Situacao = "carregando" | "pronto" | "nao_encontrado" | "regiao_indisponivel";

const estadoDe = (c: CasoLocal) => c.estado as EstadoInvestigacao;

/** Hipóteses (id + nível) e encaminhamento: o que o estudante perceberia como "resultado mudou". */
function assinatura(r: unknown): string {
  const x = r as Partial<Resultado> | null;
  if (!x || !Array.isArray(x.hipoteses)) return "";
  return JSON.stringify([x.hipoteses.map((h) => [h.condicaoId, h.nivel]), Boolean(x.encaminhar)]);
}

/** Recalcula o que é derivado do estado: resultado, principal, red flag e hipótese final inicial. */
function comDerivados(c: CasoLocal, pacote: PacoteConteudo): CasoLocal {
  const estado = estadoDe(c);
  const r = resultadoInvestigacao(estado, pacote);
  const principal = r.dadosInsuficientes ? null : (r.hipoteses[0] ?? null);
  const noResultado = proximoPasso(estado, pacote).tipo === "resultado";
  return {
    ...c,
    resultado: r,
    principalId: principal?.condicaoId ?? null,
    redFlag: r.encaminhar,
    hipoteseFinal: c.hipoteseFinal ?? (noResultado && principal ? principal.nome : null),
  };
}

const chaveDerivados = (c: CasoLocal) =>
  JSON.stringify([c.resultado, c.principalId, c.redFlag, c.hipoteseFinal, c.versaoConteudo]);

async function persistir(c: CasoLocal): Promise<void> {
  await salvarLocal(c);
  void sincronizar(enviarCaso).catch(() => undefined);
}

async function lerCaso(id: string): Promise<CasoLocal | null> {
  const local = await obterLocal(id).catch(() => undefined);
  if (local) return local;
  try {
    const r = await fetch(`/api/casos/${encodeURIComponent(id)}`);
    if (r.ok) return ((await r.json()) as { caso: CasoLocal }).caso;
  } catch {
    /* offline e sem cópia local */
  }
  return null;
}

export function TelaInvestigacao({ casoId }: { casoId: string }) {
  const { pacote, carregando } = usePacoteConteudo();
  const [caso, setCaso] = useState<CasoLocal | null>(null);
  const [situacao, setSituacao] = useState<Situacao>("carregando");
  const [atualizado, setAtualizado] = useState(false);
  const [fichaFeita, setFichaFeita] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const ultimo = useRef<CasoLocal | null>(null);

  useEffect(() => {
    if (!pacote) return;
    let vivo = true;
    (async () => {
      const lido = await lerCaso(casoId);
      if (!vivo) return;
      if (!lido || lido.tipo !== "investigacao") return setSituacao("nao_encontrado");
      if (!Object.hasOwn(pacote.regioes, estadoDe(lido).regiaoId)) {
        setCaso(lido);
        return setSituacao("regiao_indisponivel");
      }
      let c = lido;
      if (c.versaoConteudo !== pacote.versao) {
        const { estado, removidos } = limparOrfaos(estadoDe(c), pacote);
        const mudou = removidos > 0 || (c.resultado != null && assinatura(c.resultado) !== assinatura(resultadoInvestigacao(estado, pacote)));
        c = { ...c, estado, versaoConteudo: pacote.versao };
        if (mudou) setAtualizado(true);
      }
      const derivado = comDerivados(c, pacote);
      if (chaveDerivados(derivado) !== chaveDerivados(lido)) await persistir(derivado).catch(() => undefined);
      if (!vivo) return;
      ultimo.current = derivado;
      setCaso(derivado);
      setFichaFeita(
        derivado.sexo !== null || derivado.idade !== null || Object.keys(estadoDe(derivado).respostas).length > 0,
      );
      setSituacao("pronto");
    })();
    return () => {
      vivo = false;
    };
  }, [pacote, casoId]);

  function alterar(fn: (c: CasoLocal) => CasoLocal) {
    if (!ultimo.current || !pacote) return;
    const novo = comDerivados(fn(ultimo.current), pacote);
    ultimo.current = novo;
    setCaso(novo);
    setAviso(null);
    void persistir(novo).catch(() => setAviso("Não foi possível salvar no aparelho."));
  }
  const alterarEstado = (fn: (e: EstadoInvestigacao) => EstadoInvestigacao) =>
    alterar((c) => ({ ...c, estado: fn(estadoDe(c)) }));

  async function salvar() {
    if (!ultimo.current) return;
    try {
      await salvarLocal(ultimo.current);
      await sincronizar(enviarCaso).catch(() => undefined);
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
        : situacao === "regiao_indisponivel"
          ? "A região deste caso não está mais no conteúdo do app."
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
          {situacao === "nao_encontrado" || situacao === "regiao_indisponivel" ? (
            <Link href="/casos" className="botao-secundario">
              Ir para Meus casos
            </Link>
          ) : null}
        </main>
      </>
    );
  }

  const estado = estadoDe(caso);
  const regiao = pacote.regioes[estado.regiaoId];
  const passo = proximoPasso(estado, pacote);
  const resultado = resultadoInvestigacao(estado, pacote);
  const podeContinuar = estado.encerrado && proximoPasso({ ...estado, encerrado: false }, pacote).tipo !== "resultado";
  const lado = estado.lado === "direito" ? " D" : estado.lado === "esquerdo" ? " E" : "";
  const verResultado = () => alterarEstado((e) => ({ ...e, encerrado: true }));

  return (
    <>
      {cabecalho}
      <main className="pagina pagina-investigar">
        <p className="subtitulo-caso">
          <b>
            {regiao.nome}
            {lado}
          </b>
          {caso.queixa ? ` · ${caso.queixa}` : null}
        </p>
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
            aoConcluir={(f: { sexo: Sexo | null; idade: number | null }) => {
              alterar((c) => ({ ...c, sexo: f.sexo, idade: f.idade }));
              setFichaFeita(true);
            }}
          />
        ) : passo.tipo === "pergunta" ? (
          <CartaoPergunta
            key={passo.pergunta.id}
            pergunta={passo.pergunta}
            regiaoId={regiao.id}
            hash={pacote.hashes[`pergunta:${regiao.id}.${passo.pergunta.id}`]}
            aoResponder={(opcaoId) =>
              alterarEstado((e) => ({ ...e, respostas: { ...e.respostas, [passo.pergunta.id]: opcaoId } }))
            }
            aoVerResultado={verResultado}
          />
        ) : passo.tipo === "testes" ? (
          <CartaoTestes
            testes={passo.testes}
            hashes={pacote.hashes}
            aoRegistrar={(testeId: string, r: ResultadoTeste) =>
              alterarEstado((e) => ({ ...e, testes: { ...e.testes, [testeId]: r } }))
            }
            aoVerResultado={verResultado}
          />
        ) : passo.tipo === "resultado" ? (
          <ResultadoInvestigacao
            resultado={resultado}
            regiaoId={regiao.id}
            pacote={pacote}
            aoContinuar={podeContinuar ? () => alterarEstado((e) => ({ ...e, encerrado: false })) : undefined}
          />
        ) : null}
      </main>

      {passo.tipo === "alerta" ? (
        <AlertaRedFlag
          alerta={passo.alerta}
          aoEntender={() =>
            alterarEstado((e) => ({ ...e, alertasVistos: [...e.alertasVistos, passo.alerta.chave] }))
          }
        />
      ) : null}

      {fichaFeita && passo.tipo !== "resultado" ? (
        <GavetaHipoteses
          hipoteses={resultado.hipoteses}
          regiaoId={regiao.id}
          hashes={pacote.hashes}
          semDados={resultado.dadosInsuficientes}
        />
      ) : null}
    </>
  );
}
