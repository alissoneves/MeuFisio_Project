import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";

export const estiloCartao: CSSProperties = {
  maxWidth: 420,
  margin: "8px auto 32px",
  padding: "0 16px",
  display: "flex",
  flexDirection: "column",
  gap: 14,
};

export const estiloInput: CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 12,
  border: "1px solid var(--borda)",
  background: "var(--card)",
  color: "var(--fg)",
  fontSize: 16,
};

export function Campo({ rotulo, ...props }: { rotulo: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14, color: "var(--muted)" }}>
      {rotulo}
      <input {...props} style={estiloInput} />
    </label>
  );
}

export function Botao({ children, desabilitado }: { children: ReactNode; desabilitado?: boolean }) {
  return (
    <button
      type="submit"
      disabled={desabilitado}
      style={{
        padding: "13px 16px",
        borderRadius: 12,
        border: 0,
        background: "var(--verde-agua)",
        color: "#fff",
        fontSize: 16,
        fontWeight: 600,
        opacity: desabilitado ? 0.6 : 1,
      }}
    >
      {children}
    </button>
  );
}

export function Aviso({ tipo, children }: { tipo: "erro" | "info"; children: ReactNode }) {
  return (
    <p
      role={tipo === "erro" ? "alert" : "status"}
      style={{
        margin: 0,
        padding: "10px 12px",
        borderRadius: 12,
        fontSize: 14,
        border: "1px solid var(--borda)",
        background: "var(--card)",
        color: tipo === "erro" ? "#d64545" : "var(--fg)",
      }}
    >
      {children}
    </p>
  );
}
