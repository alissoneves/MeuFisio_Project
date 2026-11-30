"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";
import {
  VARIAVEIS,
  renderizarModelo,
  rotuloMensagem,
  type TipoMensagem,
  type Variaveis,
} from "@/lib/whatsapp";

/** Dados de exemplo da prévia. */
const EXEMPLO: Variaveis = {
  nome: "Lourdes Pereira",
  primeiro_nome: "Lourdes",
  data: "terça, 1 de dezembro",
  hora: "09:30",
  endereco: "R. Itapura, 412",
  profissional: "Ana",
  valor: "R$ 120,00",
  link: "meufisio.app/c/abc123",
};

type Props = {
  tipo: TipoMensagem;
  texto: string;
  padrao: string;
  salvar: (tipo: TipoMensagem, texto: string) => Promise<ResultadoAcao>;
  restaurar: (tipo: TipoMensagem) => Promise<void>;
};

export function FormModelo({ tipo, texto: inicial, padrao, salvar, restaurar }: Props) {
  const router = useRouter();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const jaFocou = useRef(false); // sem ter editado o texto, a variável vai para o fim, não para o início
  const [texto, setTexto] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  function inserir(variavel: string) {
    const marcador = `{${variavel}}`;
    const el = area.current;
    const usarCursor = el !== null && jaFocou.current;
    const inicio = usarCursor ? el.selectionStart : texto.length;
    const fim = usarCursor ? el.selectionEnd : texto.length;
    setTexto(texto.slice(0, inicio) + marcador + texto.slice(fim));
    setSalvo(false);
  }

  async function aoSalvar() {
    setOcupado(true);
    setErro(null);
    setSalvo(false);
    const r = await salvar(tipo, texto);
    if (r.ok) setSalvo(true);
    else setErro(r.erros.texto ?? r.erros._form ?? "Não foi possível salvar.");
    setOcupado(false);
  }

  async function aoRestaurar() {
    setOcupado(true);
    await restaurar(tipo);
    setTexto(padrao);
    setErro(null);
    setSalvo(false);
    setOcupado(false);
    router.refresh();
  }

  return (
    <section className="cartao campos">
      <div className="campo">
        <label htmlFor={id}>{rotuloMensagem(tipo)}</label>
        <textarea
          id={id}
          ref={area}
          onFocus={() => {
            jaFocou.current = true;
          }}
          rows={4}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setSalvo(false);
          }}
          aria-invalid={erro ? true : undefined}
        />
      </div>
      <div className="botoes-whats" aria-label="Variáveis disponíveis">
        {VARIAVEIS.map((v) => (
          <button key={v} type="button" className="botao-secundario" onClick={() => inserir(v)}>
            {`{${v}}`}
          </button>
        ))}
      </div>
      <p className="previa-mensagem">{renderizarModelo(texto, EXEMPLO)}</p>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      {salvo ? <p role="status">Salvo.</p> : null}
      <div className="ficha-acoes">
        <button type="button" className="botao-forte" disabled={ocupado} onClick={() => void aoSalvar()}>
          Salvar
        </button>
        <button type="button" className="botao-secundario" disabled={ocupado} onClick={() => void aoRestaurar()}>
          Restaurar o padrão
        </button>
      </div>
    </section>
  );
}
