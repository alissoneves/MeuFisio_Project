import { CabecalhoApp } from "@/components/CabecalhoApp";
import { TemaToggle } from "@/components/TemaToggle";

export default function Home() {
  return (
    <>
      <CabecalhoApp acao={<TemaToggle />} />
      <main style={{ padding: "0 16px" }}>
        <p style={{ color: "var(--muted)" }}>Qual é o caso de hoje?</p>
      </main>
    </>
  );
}
