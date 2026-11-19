import { Icone } from "./icones/Icone";

/** Lembrete de privacidade junto de campos de texto livre (spec 6.3). */
export function AvisoPrivacidade() {
  return (
    <p className="aviso-privacidade">
      <Icone nome="alerta" tamanho={14} />
      Não escreva o nome nem dados que identifiquem o paciente.
    </p>
  );
}
