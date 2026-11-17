import { Icone } from "./icones/Icone";

export function Logo({ tamanho = 34 }: { tamanho?: number }) {
  return (
    <div className="logo" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span
        className="logo-marca"
        style={{
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho * 0.32,
          background: "var(--logo-marca-bg)",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icone nome="logo" tamanho={Math.round(tamanho * 0.65)} strokeWidth={2.2} />
      </span>
      <span className="logo-palavra" style={{ fontSize: tamanho * 0.56, letterSpacing: "-0.4px" }}>
        <span style={{ fontWeight: 300 }}>Meu</span>
        <b style={{ fontWeight: 800, color: "var(--logo-destaque)" }}>Fisio</b>
      </span>
    </div>
  );
}
