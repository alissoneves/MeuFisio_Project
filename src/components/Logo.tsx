import { SimboloLogo } from "./SimboloLogo";

export function Logo({ tamanho = 34, comPalavra = true }: { tamanho?: number; comPalavra?: boolean }) {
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
        <span className="logo-palavra" style={{ fontSize: tamanho * 0.7, fontWeight: 800, letterSpacing: "-0.04em" }}>
          MeuFisio
        </span>
      ) : null}
    </div>
  );
}
