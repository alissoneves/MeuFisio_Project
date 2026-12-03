import { SimboloLogo } from "./SimboloLogo";

export function Logo({
  tamanho = 34,
  comPalavra = true,
  escalaPalavra = 0.7,
}: {
  tamanho?: number;
  comPalavra?: boolean;
  /** Tamanho da palavra em relação ao símbolo. */
  escalaPalavra?: number;
}) {
  return (
    <div className="logo" style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span
        className="logo-marca"
        style={{
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho * 0.3,
          background: "var(--logo-marca-bg)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <SimboloLogo tamanho={Math.round(tamanho * 0.76)} />
      </span>
      {comPalavra ? (
        <span className="logo-palavra" style={{
            fontFamily: "var(--fonte-marca), var(--fonte-manrope), sans-serif",
            fontSize: tamanho * escalaPalavra,
            fontWeight: 700,
            letterSpacing: "-0.02em",
          }}>
          MeuFisio
        </span>
      ) : null}
    </div>
  );
}
