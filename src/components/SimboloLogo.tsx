import { useId } from "react";

/** M e F unidos: a última perna do M é a haste do F. O trajeto sai do ponto verde e chega ao anel azul. */
export function SimboloLogo({ tamanho = 24 }: { tamanho?: number }) {
  const id = `logo-g-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 64 64" width={tamanho} height={tamanho} role="img" aria-label="MeuFisio" focusable="false">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="8" y1="12" x2="56" y2="50">
          <stop offset="0" stopColor="#3ee6a8" />
          <stop offset="1" stopColor="#1fb6d4" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#${id})`} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 47V20L23 34L37 20V47" />
        <path d="M37 20H55" />
        <path d="M37 33.5H50" />
      </g>
      <circle cx="9" cy="47" r="5.5" fill="#3ee6a8" />
      <circle cx="37" cy="47" r="6" fill="#0f2a22" stroke="#1fb6d4" strokeWidth="3.8" />
    </svg>
  );
}
