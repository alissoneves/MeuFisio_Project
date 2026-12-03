"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CampoArea, CampoTexto } from "@/components/CampoForm";
import { dataDoInstante, horaCurta } from "@/lib/agenda";
import { AVISO_IA, type SaidaIA } from "@/lib/ia/evolucao";
import { juntarTrechos, type Transcritor } from "@/lib/ia/transcricao";
import type { ResultadoAcao } from "@/lib/pacientes";
import { descreverData } from "@/lib/whatsapp";
import type { EvolucaoCompleta } from "../../../prontuario/acoes";
import { Ditado } from "./Ditado";
import { MSG_SEM_REDE } from "@/lib/mensagens";

type Campo = "subjetivo" | "objetivo" | "avaliacao" | "plano" | "dor" | "condutas";
type Acao = (atendimentoId: string, form: FormData) => Promise<ResultadoAcao>;

type Props = {
  atendimentoId: string;
  evolucao: EvolucaoCompleta | null;
  salvar: Acao;
  assinar: Acao;
  adendo: (evolucaoId: string, form: FormData) => Promise<ResultadoAcao>;
  criarTranscritor?: () => Transcritor;
};

const Marca = () => <small className="vazio">Sugerido pela IA</small>;

function quando(iso: string): string {
  const d = new Date(iso);
  return `${descreverData(dataDoInstante(d))} às ${horaCurta(d)}`;
}

export function FormEvolucao({ atendimentoId, evolucao, salvar, assinar, adendo, criarTranscritor }: Props) {
  const router = useRouter();
  const [campos, setCampos] = useState({
    subjetivo: evolucao?.subjetivo ?? "",
    objetivo: evolucao?.objetivo ?? "",
    avaliacao: evolucao?.avaliacao ?? "",
    plano: evolucao?.plano ?? "",
    dor: evolucao?.dor == null ? "" : String(evolucao.dor),
    condutas: (evolucao?.condutas ?? []).join(", "),
  });
  const [textoLivre, setTextoLivre] = useState("");
  const baseDitado = useRef("");
  const [daIA, setDaIA] = useState<Set<Campo>>(new Set());
  const [origemIA, setOrigemIA] = useState(evolucao?.origem === "ia");
  const [aviso, setAviso] = useState(false);
  const [anterior, setAnterior] = useState<{ campos: typeof campos; origemIA: boolean } | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroIA, setErroIA] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [organizando, setOrganizando] = useState(false);

  // Evolução assinada: só leitura, com os adendos.
  if (evolucao?.assinada_em) return <Assinada evolucao={evolucao} adendo={adendo} />;

  function mudar(campo: Campo, valor: string) {
    setCampos((c) => ({ ...c, [campo]: valor }));
    setStatus(null);
    setDaIA((s) => {
      if (!s.has(campo)) return s;
      const n = new Set(s);
      n.delete(campo);
      return n;
    });
  }

  function formulario(): FormData {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    f.set("origem", origemIA ? "ia" : "manual");
    return f;
  }

  async function organizar() {
    setOrganizando(true);
    setErroIA(null);
    try {
      const r = await fetch("/api/ia/evolucao", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transcricao: textoLivre, atendimentoId }),
      });
      const corpo = (await r.json()) as { sugestao?: SaidaIA; erro?: string };
      if (!r.ok || !corpo.sugestao) {
        setErroIA(corpo.erro ?? "Não foi possível organizar com a IA. Seu ditado foi mantido.");
      } else {
        const s = corpo.sugestao;
        // O que a IA devolve vazio não apaga o que o profissional já escreveu; e dá para desfazer tudo.
        setAnterior({ campos, origemIA });
        setCampos({
          subjetivo: s.subjetivo || campos.subjetivo,
          objetivo: s.objetivo || campos.objetivo,
          avaliacao: s.avaliacao || campos.avaliacao,
          plano: s.plano || campos.plano,
          dor: s.dor == null ? campos.dor : String(s.dor),
          condutas: s.condutas.length ? s.condutas.join(", ") : campos.condutas,
        });
        const marcados = new Set<Campo>();
        if (s.subjetivo) marcados.add("subjetivo");
        if (s.objetivo) marcados.add("objetivo");
        if (s.avaliacao) marcados.add("avaliacao");
        if (s.plano) marcados.add("plano");
        if (s.dor != null) marcados.add("dor");
        if (s.condutas.length) marcados.add("condutas");
        setDaIA(marcados);
        setOrigemIA(true);
        setAviso(true);
        setStatus(null);
      }
    } catch {
      setErroIA("Sem conexão com a IA. Seu ditado foi mantido.");
    }
    setOrganizando(false);
  }

  async function enviar(acao: Acao, assina: boolean) {
    setOcupado(true);
    setErros({});
    setStatus(null);
    try {
      const r = await acao(atendimentoId, formulario());
      if (r.ok) {
        if (assina) router.refresh();
        else {
          setStatus("Rascunho salvo.");
          router.refresh();
        }
      } else {
        setErros(r.erros);
      }
    } catch {
      // Sem rede: o texto continua nos campos para tentar de novo.
      setErros({ _form: MSG_SEM_REDE });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="campos">
      <section className="cartao campos" aria-label="Ditado">
        <h2 className="rotulo-secao">Ditado ou texto livre</h2>
        <Ditado
          criar={criarTranscritor}
          aoIniciar={() => {
            baseDitado.current = textoLivre;
          }}
          aoTexto={(t) => setTextoLivre(juntarTrechos(baseDitado.current, t))}
        />
        <div className="campo">
          <label htmlFor="texto-livre">Texto livre ou ditado</label>
          <textarea id="texto-livre" rows={5} value={textoLivre} onChange={(e) => setTextoLivre(e.target.value)} />
        </div>
        <button
          type="button"
          className="botao-secundario"
          disabled={!textoLivre.trim() || organizando}
          onClick={() => void organizar()}
        >
          Organizar com IA
        </button>
        {erroIA ? (
          <p role="alert" className="erro-campo">
            {erroIA}
          </p>
        ) : null}
        {aviso ? (
          <>
            <p className="aviso-conflito">{AVISO_IA}</p>
            <div className="ficha-acoes">
              <button
                type="button"
                className="botao-secundario"
                onClick={() => {
                  setDaIA(new Set());
                  setAnterior(null);
                }}
              >
                Aceitar sugestões
              </button>
              {anterior ? (
                <button
                  type="button"
                  className="botao-secundario"
                  onClick={() => {
                    setCampos(anterior.campos);
                    setOrigemIA(anterior.origemIA);
                    setDaIA(new Set());
                    setAviso(false);
                    setAnterior(null);
                  }}
                >
                  Desfazer sugestão
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </section>

      <section className="cartao campos" aria-label="Evolução">
        <h2 className="rotulo-secao">Evolução</h2>
        {(
          [
            ["subjetivo", "Subjetivo"],
            ["objetivo", "Objetivo"],
            ["avaliacao", "Avaliação"],
            ["plano", "Plano"],
          ] as const
        ).map(([campo, rotulo]) => (
          <div key={campo}>
            <CampoArea
              rotulo={rotulo}
              nome={campo}
              erros={erros}
              rows={4}
              value={campos[campo]}
              onChange={(e) => mudar(campo, e.target.value)}
            />
            {daIA.has(campo) ? <Marca /> : null}
          </div>
        ))}
        <div>
          <CampoTexto
            rotulo="Dor (0 a 10)"
            nome="dor"
            erros={erros}
            type="number"
            inputMode="numeric"
            value={campos.dor}
            onChange={(e) => mudar("dor", e.target.value)}
          />
          {daIA.has("dor") ? <Marca /> : null}
        </div>
        <div>
          <CampoTexto
            rotulo="Condutas (separe por vírgula)"
            nome="condutas"
            erros={erros}
            value={campos.condutas}
            onChange={(e) => mudar("condutas", e.target.value)}
          />
          {daIA.has("condutas") ? <Marca /> : null}
        </div>
      </section>

      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      {status ? <p role="status">{status}</p> : null}
      <div className="ficha-acoes">
        <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => void enviar(salvar, false)}>
          Salvar rascunho
        </button>
        <button
          type="button"
          className="botao-forte"
          disabled={ocupado}
          onClick={() => {
            // A assinatura não se desfaz: um toque sem querer não pode assinar.
            if (!window.confirm("Assinar a evolução? Depois de assinada, ela não pode ser alterada: só dá para corrigir por adendo.")) return;
            void enviar(assinar, true);
          }}
        >
          Assinar
        </button>
      </div>
    </div>
  );
}

function Assinada({ evolucao, adendo }: { evolucao: EvolucaoCompleta; adendo: Props["adendo"] }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);

  async function adicionar() {
    setOcupado(true);
    setErros({});
    const f = new FormData();
    f.set("texto", texto);
    const r = await adendo(evolucao.id, f);
    if (r.ok) {
      setTexto("");
      router.refresh();
    } else {
      setErros(r.erros);
    }
    setOcupado(false);
  }

  const linhas: [string, string][] = [
    ["Subjetivo", evolucao.subjetivo],
    ["Objetivo", evolucao.objetivo],
    ["Avaliação", evolucao.avaliacao],
    ["Plano", evolucao.plano],
  ];

  return (
    <div className="campos">
      <section className="cartao lista-dados" aria-label="Evolução assinada">
        <p className="vazio">{`Assinada em ${quando(evolucao.assinada_em as string)}`}</p>
        <dl className="lista-dados" style={{ margin: 0 }}>
          {linhas
            .filter(([, v]) => v)
            .map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt>{rotulo}</dt>
                <dd style={{ whiteSpace: "pre-wrap" }}>{valor}</dd>
              </div>
            ))}
          {evolucao.dor != null ? (
            <div>
              <dt>Dor</dt>
              <dd>{`${evolucao.dor}/10`}</dd>
            </div>
          ) : null}
          {evolucao.condutas.length ? (
            <div>
              <dt>Condutas</dt>
              <dd>{evolucao.condutas.join(", ")}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="cartao campos" aria-label="Adendos">
        <h2 className="rotulo-secao">Adendos</h2>
        {evolucao.adendos.length === 0 ? (
          <p className="vazio">Nenhum adendo. Correções entram aqui, sem alterar o que foi assinado.</p>
        ) : (
          <ul className="lista-links">
            {evolucao.adendos.map((a) => (
              <li key={a.id}>
                <span>{a.texto}</span>
                <br />
                <small className="vazio">{quando(a.criado_em)}</small>
              </li>
            ))}
          </ul>
        )}
        <CampoArea
          rotulo="Novo adendo"
          nome="texto"
          erros={erros}
          rows={3}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        {erros._form ? (
          <p role="alert" className="erro-campo">
            {erros._form}
          </p>
        ) : null}
        <button type="button" className="botao-forte" disabled={ocupado} onClick={() => void adicionar()}>
          Adicionar adendo
        </button>
      </section>
    </div>
  );
}
