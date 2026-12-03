"use client";

import { useState } from "react";
import { EmBreve } from "./EmBreve";

export type LadoMapa = "direito" | "esquerdo" | "central";
export type Vista = "frente" | "costas";
export type SelecaoMapa = { regiaoId: string; lado: LadoMapa };

export const REGIOES_MAPA = [
  "cabeca_atm",
  "cervical",
  "toracica",
  "lombar",
  "ombro",
  "cotovelo",
  "punho_mao",
  "quadril",
  "joelho",
  "tornozelo_pe",
] as const;

const NOMES: Record<(typeof REGIOES_MAPA)[number], string> = {
  cabeca_atm: "Cabeça e ATM",
  cervical: "Coluna cervical",
  toracica: "Coluna torácica",
  lombar: "Coluna lombar",
  ombro: "Ombro",
  cotovelo: "Cotovelo",
  punho_mao: "Punho e mão",
  quadril: "Quadril",
  joelho: "Joelho",
  tornozelo_pe: "Tornozelo e pé",
};

/** Pontos na silhueta (viewBox 120×270), com o lado do paciente visto de frente (direito à esquerda da tela). */
type Ponto = { regiaoId: (typeof REGIOES_MAPA)[number]; x: number; y: number; bilateral: boolean };
const PONTOS: Ponto[] = [
  { regiaoId: "cabeca_atm", x: 60, y: 18, bilateral: false },
  { regiaoId: "cervical", x: 60, y: 44, bilateral: false },
  { regiaoId: "toracica", x: 60, y: 84, bilateral: false },
  { regiaoId: "lombar", x: 60, y: 122, bilateral: false },
  { regiaoId: "ombro", x: 33, y: 57, bilateral: true },
  { regiaoId: "cotovelo", x: 24, y: 98, bilateral: true },
  { regiaoId: "punho_mao", x: 14, y: 150, bilateral: true },
  { regiaoId: "quadril", x: 40, y: 150, bilateral: true },
  { regiaoId: "joelho", x: 46, y: 200, bilateral: true },
  { regiaoId: "tornozelo_pe", x: 45, y: 252, bilateral: true },
];
/** Coluna torácica e lombar só aparecem de costas. */
const SO_COSTAS = new Set(["toracica", "lombar"]);

type Alvo = { regiaoId: string; lado: LadoMapa; x: number; y: number };

function alvos(vista: Vista): Alvo[] {
  const out: Alvo[] = [];
  for (const p of PONTOS) {
    if (vista === "frente" && SO_COSTAS.has(p.regiaoId)) continue;
    if (!p.bilateral) {
      out.push({ regiaoId: p.regiaoId, lado: "central", x: p.x, y: p.y });
      continue;
    }
    // De frente o lado direito do paciente fica à esquerda da tela; de costas, à direita.
    const xDireito = vista === "frente" ? p.x : 120 - p.x;
    out.push({ regiaoId: p.regiaoId, lado: "direito", x: xDireito, y: p.y });
    out.push({ regiaoId: p.regiaoId, lado: "esquerdo", x: 120 - xDireito, y: p.y });
  }
  return out;
}

const nomeRegiao = (id: string) => NOMES[id as keyof typeof NOMES] ?? id;
const nomeCompleto = (a: { regiaoId: string; lado: LadoMapa }) =>
  a.lado === "central" ? nomeRegiao(a.regiaoId) : `${nomeRegiao(a.regiaoId)} ${a.lado}`;
/** Rótulo curto: "Ombro D", "Coluna lombar". */
export const rotuloSelecao = (a: { regiaoId: string; lado: LadoMapa | null }) =>
  a.lado === "direito" || a.lado === "esquerdo"
    ? `${nomeRegiao(a.regiaoId)} ${a.lado === "direito" ? "D" : "E"}`
    : nomeRegiao(a.regiaoId);

const METADE =
  "M60,38 L55,38 L54.5,46 C47,48.5 39,49.5 32,53 C25.5,56.5 22.5,63 21.5,73 L19,99 C17.5,112 15.5,124 13.5,137 L11.5,151 C10.5,157 12.5,162.5 16,159.5 L19,150 C21.5,138 24,124 26.5,111 L29.5,92 L31,105 C31.5,116 31.5,126 33.5,136 C35,146 36,153 37,161 L39,200 C40,220 40.5,236 41.5,250 L40.5,263 C40,266 49,266 50,263 L51,250 C52.5,232 54.5,212 56,182 L60,168 Z";

type Props = {
  vista: Vista;
  selecionado?: { regiaoId: string; lado: LadoMapa | null };
  regioesLiberadas: (id: string) => boolean;
  aoSelecionar(sel: SelecaoMapa): void;
};

/** Silhueta 2D frente/costas com áreas tocáveis (≥ 44×44 px) para as 10 regiões. */
export function MapaCorpo({ vista: vistaInicial, selecionado, regioesLiberadas, aoSelecionar }: Props) {
  const [vista, setVista] = useState<Vista>(vistaInicial);
  const [marcado, setMarcado] = useState<{ regiaoId: string; lado: LadoMapa | null; bloqueado: boolean } | null>(
    selecionado ? { ...selecionado, bloqueado: false } : null,
  );
  const lista = alvos(vista);
  const ponto = marcado
    ? (lista.find((a) => a.regiaoId === marcado.regiaoId && (a.lado === marcado.lado || a.lado === "central")) ?? null)
    : null;

  function tocar(a: Alvo) {
    const liberada = regioesLiberadas(a.regiaoId);
    setMarcado({ regiaoId: a.regiaoId, lado: a.lado, bloqueado: !liberada });
    if (liberada) aoSelecionar({ regiaoId: a.regiaoId, lado: a.lado });
  }

  return (
    <div className="mapa-corpo">
      <div className="mapa-vistas" role="group" aria-label="Vista">
        {(["frente", "costas"] as const).map((v) => (
          <button
            key={v}
            type="button"
            className={v === vista ? "pill on" : "pill"}
            aria-pressed={v === vista}
            onClick={() => setVista(v)}
          >
            {v === "frente" ? "Frente" : "Costas"}
          </button>
        ))}
      </div>

      <div className="mapa-palco">
        <svg viewBox="0 0 120 270" className="mapa-silhueta" aria-hidden="true" focusable="false">
          <ellipse cx="60" cy="21" rx="12.5" ry="15.5" />
          <path d={METADE} />
          <path d={METADE} transform="translate(120,0) scale(-1,1)" />
          {ponto ? (
            <>
              <circle cx={ponto.x} cy={ponto.y} r="6" className="mapa-pulso" />
              <circle cx={ponto.x} cy={ponto.y} r="4.5" className="mapa-ponto" />
            </>
          ) : null}
        </svg>
        {lista.map((a) => (
          <button
            key={`${a.regiaoId}-${a.lado}`}
            type="button"
            className="mapa-alvo"
            style={{ left: `${(a.x / 120) * 100}%`, top: `${(a.y / 270) * 100}%` }}
            aria-label={nomeCompleto(a)}
            onClick={() => tocar(a)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>

      <p className="mapa-rotulo" aria-live="polite">
        {marcado ? (
          <>
            <b>{rotuloSelecao(marcado)}</b>
            {marcado.bloqueado ? <EmBreve /> : null}
          </>
        ) : (
          <span>Toque onde dói</span>
        )}
      </p>
    </div>
  );
}
