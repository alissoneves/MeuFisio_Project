import type { ReactNode } from "react";
import { Logo } from "./Logo";

export function CabecalhoApp({ acao }: { acao?: ReactNode }) {
  return (
    <header
      className="cabecalho-app"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 20,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "14px 16px",
        background: "var(--bg)",
      }}
    >
      <Logo />
      {acao ? <div className="cabecalho-acao">{acao}</div> : null}
    </header>
  );
}
